// host_test: loads the built PatchMind VST3 the way a DAW does and checks it end to end. Audio runs on its own
// thread at real speed while the message loop runs the page:
//   1. the page loads and the starter rack plays with the host's transport running,
//   2. DAW MIDI on channel 1 reaches the page,
//   3. the state is saved and restored into a second instance, which plays again,
//   4. the plugin window opens (screenshot it with an X tool while it is up); on Windows the test reads the screen
//      and fails if the window is blank white.
// Prints the level of each stage and writes the first instance's output to pm_host_test.wav.
//   pm_host_test <path/to/PatchMind.vst3> [seconds the window stays open]
#include <juce_audio_formats/juce_audio_formats.h>
#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_gui_extra/juce_gui_extra.h>
#include <atomic>
#include <iostream>
#include <mutex>
#include <thread>
#if JUCE_WINDOWS
 #define NOMINMAX
 #include <windows.h>
#endif

namespace {
// Windows: how much of a screen area is plain white (a web view that lost its window shows nothing but white).
// Returns -1 where the screen can't be read.
double whiteShare (juce::Rectangle<int> r) {
   #if JUCE_WINDOWS
    const int W = GetSystemMetrics (SM_CXSCREEN), H = GetSystemMetrics (SM_CYSCREEN);
    r = r.getIntersection ({ 0, 0, W, H }); if (r.isEmpty()) return -1;
    HDC scr = GetDC (nullptr), mem = CreateCompatibleDC (scr); HBITMAP bmp = CreateCompatibleBitmap (scr, r.getWidth(), r.getHeight());
    auto old = SelectObject (mem, bmp); BitBlt (mem, 0, 0, r.getWidth(), r.getHeight(), scr, r.getX(), r.getY(), SRCCOPY);
    BITMAPINFO bi {}; bi.bmiHeader.biSize = sizeof (bi.bmiHeader); bi.bmiHeader.biWidth = r.getWidth(); bi.bmiHeader.biHeight = -r.getHeight();
    bi.bmiHeader.biPlanes = 1; bi.bmiHeader.biBitCount = 32; bi.bmiHeader.biCompression = BI_RGB;
    std::vector<uint32_t> px ((size_t) r.getWidth() * (size_t) r.getHeight());
    const int got = GetDIBits (mem, bmp, 0, (UINT) r.getHeight(), px.data(), &bi, DIB_RGB_COLORS);
    SelectObject (mem, old); DeleteObject (bmp); DeleteDC (mem); ReleaseDC (nullptr, scr);
    if (got <= 0) return -1;
    size_t white = 0; for (auto v : px) if ((v & 0xf0f0f0) == 0xf0f0f0) white++;
    { // and keep a picture of it, for CI to publish
        juce::Image img (juce::Image::RGB, r.getWidth(), r.getHeight(), false); juce::Image::BitmapData bd (img, juce::Image::BitmapData::writeOnly);
        for (int y = 0; y < r.getHeight(); y++) for (int x = 0; x < r.getWidth(); x++) { const auto v = px[(size_t) y * (size_t) r.getWidth() + (size_t) x]; bd.setPixelColour (x, y, juce::Colour ((juce::uint8) (v >> 16), (juce::uint8) (v >> 8), (juce::uint8) v)); }
        juce::File f = juce::File::getCurrentWorkingDirectory().getChildFile ("pm_window.png"); f.deleteFile();
        juce::FileOutputStream os (f); juce::PNGImageFormat png; png.writeImageToStream (img, os);
    }
    return (double) white / (double) px.size();
   #else
    juce::ignoreUnused (r); return -1;
   #endif
}

struct Transport : juce::AudioPlayHead {
    std::atomic<double> ppq { 0 }, bpm { 120 };
    std::atomic<bool> playing { true };
    juce::Optional<PositionInfo> getPosition() const override {
        PositionInfo p;
        p.setBpm (bpm.load()); p.setPpqPosition (ppq.load()); p.setIsPlaying (playing.load()); p.setTimeSignature (TimeSignature { 4, 4 });
        return p;
    }
};

// plays a plugin at real speed on its own thread, keeping level statistics and (optionally) a recording
struct Player {
    juce::AudioPluginInstance& p; Transport& tp; const double sr = 48000; const int bs = 512;
    std::thread th; std::atomic<bool> run { true };
    std::mutex m; double sum = 0, peak = 0; long cnt = 0; bool bad = false; std::vector<float> rec; bool recording = false;
    std::vector<juce::MidiMessage> pending;
    Player (juce::AudioPluginInstance& pi, Transport& t, bool record) : p (pi), tp (t), recording (record) {
        th = std::thread ([this] {
            juce::AudioBuffer<float> buf (juce::jmax (2, p.getTotalNumInputChannels() + 2), bs);
            auto next = std::chrono::steady_clock::now();
            while (run) {
                juce::MidiBuffer mb;
                { std::lock_guard<std::mutex> l (m); for (auto& e : pending) mb.addEvent (e, 0); pending.clear(); }
                buf.clear();
                { const juce::ScopedLock cl (p.getCallbackLock()); p.processBlock (buf, mb); }
                if (tp.playing) tp.ppq = tp.ppq + bs * tp.bpm / 60.0 / sr;
                {
                    std::lock_guard<std::mutex> l (m);
                    for (int i = 0; i < bs; i++) for (int c = 0; c < 2; c++) {
                        const float v = buf.getSample (c, i); if (! std::isfinite (v)) { bad = true; continue; }
                        sum += (double) v * v; cnt++; peak = std::max (peak, (double) std::abs (v));
                        if (recording && rec.size() < (size_t) (sr * 2 * 600)) rec.push_back (v);
                    }
                }
                next += std::chrono::microseconds ((long) (1e6 * bs / sr)); std::this_thread::sleep_until (next);
            }
        });
    }
    ~Player() { run = false; th.join(); }
    void midi (const juce::MidiMessage& e) { std::lock_guard<std::mutex> l (m); pending.push_back (e); }
    // level since the last call
    double take (double& pk) { std::lock_guard<std::mutex> l (m); const double r = std::sqrt (sum / std::max (1L, cnt)); pk = peak; sum = 0; peak = 0; cnt = 0; return r; }
};

void pump (double seconds) { juce::MessageManager::getInstance()->runDispatchLoopUntil ((int) (seconds * 1000)); }
int fail (const juce::String& s) { std::cerr << "FAIL: " << s << std::endl; return 1; }

// waits until the page has started and the rack is heard; returns the seconds it took, or -1
double waitForSound (Player& pl, double limit) {
    double pk; pl.take (pk);
    for (double t = 0; t < limit; t += 0.5) { pump (0.5); const double r = pl.take (pk); if (r > 0.003) return t; }
    return -1;
}
}

int main (int argc, char** argv) {
    if (argc < 2) return fail ("usage: pm_host_test <plugin.vst3> [window seconds]");
    juce::ScopedJuceInitialiser_GUI gui;
    juce::AudioPluginFormatManager fm;
    fm.addFormat (std::make_unique<juce::VST3PluginFormat>());
    juce::OwnedArray<juce::PluginDescription> types;
    juce::VST3PluginFormat vst3;
    vst3.findAllTypesForFile (types, argv[1]);
    if (types.isEmpty()) return fail ("no plugin found in " + juce::String (argv[1]));
    std::cout << "found: " << types[0]->name << " (" << types[0]->category << "), instrument " << (int) types[0]->isInstrument << std::endl;
    juce::String err;
    auto make = [&] { auto q = fm.createPluginInstance (*types[0], 48000, 512, err); return q; };
    Transport tp;
    auto p = make(); if (! p) return fail ("could not create: " + err);
    p->setPlayHead (&tp); p->enableAllBuses(); p->prepareToPlay (48000, 512);
    double pk = 0;
    {
        Player pl (*p, tp, true);
        // 1. the page loads and the rack plays with the transport running
        const double t = waitForSound (pl, 90);
        if (t < 0) return fail ("no sound within 90 s of loading (the page did not start, or the starter rack is silent)");
        pump (6); const double play = pl.take (pk);
        std::cout << "starter rack: heard after " << t << " s; then rms " << play << ", peak " << pk << std::endl;
        if (pk > 4) return fail ("output far above 0 dBFS");
        // 2. transport stopped: the rack goes quiet; MIDI from the DAW still reaches the page
        tp.playing = false; pump (4); const double stopped = pl.take (pk);
        std::cout << "transport stopped: rms " << stopped << std::endl;
        for (int i = 0; i < 8; i++) { pl.midi (juce::MidiMessage::noteOn (1, 48 + (i % 4) * 3, (juce::uint8) 100)); pump (0.25); pl.midi (juce::MidiMessage::noteOff (1, 48 + (i % 4) * 3)); pump (0.25); }
        const double played = pl.take (pk);
        std::cout << "notes from the DAW while stopped: rms " << played << ", peak " << pk << std::endl;
        if (! (played > 0.01)) return fail ("notes from the DAW are not heard");
        tp.playing = true; pump (4); pl.take (pk);
        if (pl.bad) return fail ("NaN or infinity in the output");
        // write the recording
        juce::File wav = juce::File::getCurrentWorkingDirectory().getChildFile ("pm_host_test.wav"); wav.deleteFile();
        if (auto os = std::unique_ptr<juce::OutputStream> (wav.createOutputStream())) {
            juce::WavAudioFormat wf; auto opts = juce::AudioFormatWriterOptions{}.withSampleRate (48000).withNumChannels (2).withBitsPerSample (24);
            if (auto w = wf.createWriterFor (os, opts)) {
                std::lock_guard<std::mutex> l (pl.m); const int n = (int) pl.rec.size() / 2; juce::AudioBuffer<float> b (2, n);
                for (int i = 0; i < n; i++) { b.setSample (0, i, pl.rec[(size_t) i * 2]); b.setSample (1, i, pl.rec[(size_t) i * 2 + 1]); }
                w->writeFromAudioSampleBuffer (b, 0, n); std::cout << "wrote " << wav.getFullPathName() << " (" << n / 48000.0 << " s)" << std::endl;
            }
        }
    }
    // 3. state round trip into a fresh instance
    juce::MemoryBlock st; p->getStateInformation (st);
    std::cout << "state: " << st.getSize() << " bytes" << std::endl;
    if (st.getSize() < 200) return fail ("the saved state is nearly empty: the page did not save its patch");
    auto q = make(); if (! q) return fail ("second instance: " + err);
    q->setPlayHead (&tp); q->enableAllBuses(); q->prepareToPlay (48000, 512);
    q->setStateInformation (st.getData(), (int) st.getSize());
    {
        Player pl (*q, tp, false);
        const double t = waitForSound (pl, 90);
        if (t < 0) return fail ("the restored instance makes no sound");
        pump (4); const double r = pl.take (pk);
        std::cout << "restored instance: heard after " << t << " s; rms " << r << std::endl;
        juce::MemoryBlock st2; q->getStateInformation (st2);
        std::cout << "restored state: " << st2.getSize() << " bytes" << std::endl;
    }
    q.reset();
    // 4. the plugin window
    const int secs = argc > 2 ? std::atoi (argv[2]) : 0;
    if (secs > 0) {
        Player pl (*p, tp, false);
        std::unique_ptr<juce::AudioProcessorEditor> ed (p->createEditorIfNeeded());
        if (! ed) return fail ("no editor");
        juce::DocumentWindow w ("PatchMind", juce::Colours::black, 0); w.setUsingNativeTitleBar (true);
        w.setContentNonOwned (ed.get(), true); w.setTopLeftPosition (0, 0); w.setAlwaysOnTop (true); w.setVisible (true); w.toFront (true);
        std::cout << "window open " << ed->getWidth() << "x" << ed->getHeight() << " for " << secs << " s" << std::endl << std::flush;
        pump (secs);
        const double r = pl.take (pk); std::cout << "with the window open: rms " << r << std::endl;
        const double ws = whiteShare (ed->getScreenBounds().reduced (40));
        if (ws >= 0) std::cout << "plugin window: " << juce::roundToInt (ws * 100) << "% plain white" << std::endl;
        if (ws > 0.9) return fail ("the plugin window shows nothing (the page is not drawn in it)");
        w.clearContentComponent(); ed.reset();
    }
    p.reset();
    std::cout << "PASS" << std::endl;
    return 0;
}

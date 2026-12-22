// Loads the built PatchMind Rack VST3 the way a DAW does and checks it:
// plays the starter patch from MIDI, saves and restores its state into a
// second instance, plays a host-transport bar, and opens the rack window
// (screenshot it with an X tool while it is up). Exits non-zero on failure.
//   pm_host_test <path/to/PatchMind Rack.vst3> [seconds the window stays open]
#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_gui_extra/juce_gui_extra.h>
#include <iostream>

namespace {
struct Transport : juce::AudioPlayHead {
    double ppq = 0, bpm = 120;
    bool playing = true;
    juce::Optional<PositionInfo> getPosition() const override {
        PositionInfo p;
        p.setBpm (bpm);
        p.setPpqPosition (ppq);
        p.setIsPlaying (playing);
        p.setTimeSignature (TimeSignature { 4, 4 });
        return p;
    }
};

double render (juce::AudioPluginInstance& p, Transport& tp, double seconds, const std::vector<std::pair<int, juce::MidiMessage>>& events, double& peak) {
    const double sr = 48000;
    const int bs = 512;
    juce::AudioBuffer<float> buf (juce::jmax (2, p.getTotalNumInputChannels() + 2), bs);
    double sum = 0;
    long cnt = 0;
    peak = 0;
    const int blocks = (int) (seconds * sr / bs);
    for (int b = 0; b < blocks; b++) {
        juce::MidiBuffer mb;
        for (auto& e : events) if (e.first / bs == b) mb.addEvent (e.second, e.first % bs);
        buf.clear();
        if (! p.getPluginDescription().isInstrument)   // the FX plugin: a plucked figure on its input
            for (int i = 0; i < bs; i++) {
                const double t = (b * bs + i) / sr;
                const float x = (float) (0.3 * std::exp (-std::fmod (t * 4, 1.0) * 3) * std::sin (2 * juce::MathConstants<double>::pi * 196 * t));
                buf.setSample (0, i, x);
                buf.setSample (1, i, x);
            }
        p.processBlock (buf, mb);
        if (tp.playing) tp.ppq += bs * tp.bpm / 60.0 / sr;
        for (int c = 0; c < 2; c++)
            for (int i = 0; i < bs; i++) {
                const double v = buf.getSample (c, i);
                if (! std::isfinite (v)) return -1;
                sum += v * v; cnt++;
                peak = juce::jmax (peak, std::abs (v));
            }
    }
    return std::sqrt (sum / juce::jmax (1L, cnt));
}

int fail (const juce::String& s) { std::cerr << "FAIL: " << s << std::endl; return 1; }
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
    std::cout << "found: " << types[0]->name << " (" << types[0]->category << "), instrument " << (int) types[0]->isInstrument
              << ", ins " << types[0]->numInputChannels << ", outs " << types[0]->numOutputChannels << std::endl;
    juce::String err;
    auto make = [&] { return fm.createPluginInstance (*types[0], 48000, 512, err); };
    auto p = make();
    if (! p) return fail ("could not create: " + err);
    Transport tp;
    p->setPlayHead (&tp);
    p->enableAllBuses();
    p->prepareToPlay (48000, 512);
    std::cout << "params: " << p->getParameters().size() << " (" << p->getParameters()[0]->getName (32) << ")" << std::endl;

    // starter patch: MIDI-CV -> VOICE -> MIX DESK -> MONITOR, played on channel 1
    double pk = 0;
    tp.playing = false;
    const bool fx = ! types[0]->isInstrument;
    double quiet = render (*p, tp, 0.3, {}, pk);
    if (fx) {
        double wet = render (*p, tp, 3.0, {}, pk);
        std::cout << "FX starter patch (Live Granular Cloud) on a plucked input: rms " << wet << ", peak " << pk << std::endl;
        if (! (wet > 0.01)) return fail ("the FX plugin passes no sound");
        if (pk > 1.0001) return fail ("output exceeds 0 dBFS");
        std::cout << "PASS" << std::endl;
        return 0;
    }
    std::vector<std::pair<int, juce::MidiMessage>> ev = {
        { 0, juce::MidiMessage::noteOn (1, 45, (juce::uint8) 100) },
        { 48000, juce::MidiMessage::noteOff (1, 45) } };
    double on = render (*p, tp, 1.0, ev, pk);
    std::cout << "starter patch: silent " << quiet << ", note rms " << on << ", peak " << pk << std::endl;
    if (quiet > 1e-3) return fail ("noise before any note");
    if (! (on > 0.01)) return fail ("the starter patch makes no sound from MIDI");
    if (pk > 1.0001) return fail ("output exceeds 0 dBFS");

    // drums on channel 2 (SEND 1) while the host transport runs
    tp.playing = true; tp.ppq = 0;
    std::vector<std::pair<int, juce::MidiMessage>> dr;
    for (int i = 0; i < 8; i++) dr.push_back ({ i * 12000, juce::MidiMessage::noteOn (2, 36 + (i % 2) * 2, (juce::uint8) 110) });
    double drums = render (*p, tp, 2.0, dr, pk);
    std::cout << "drums on channel 2 (SEND 1): rms " << drums << std::endl;
    if (! (drums > 0.005)) return fail ("MIDI channel 2 does not reach MIDI DRUMS (SEND 1)");

    // macro parameter is automatable
    p->getParameters()[0]->setValueNotifyingHost (0.5f);
    render (*p, tp, 0.05, {}, pk);   // the processor picks it up in the next block

    // state round trip into a fresh instance
    juce::MemoryBlock st;
    p->getStateInformation (st);
    std::cout << "state: " << st.getSize() << " bytes" << std::endl;
    auto q = make();
    q->setPlayHead (&tp);
    q->enableAllBuses();
    q->prepareToPlay (48000, 512);
    q->setStateInformation (st.getData(), (int) st.getSize());
    juce::MessageManager::getInstance()->runDispatchLoopUntil (300);
    tp.playing = false;
    double on2 = render (*q, tp, 1.0, ev, pk);
    std::cout << "restored instance: note rms " << on2 << std::endl;
    if (! (on2 > 0.01)) return fail ("restored state makes no sound");
    juce::MemoryBlock st2;
    q->getStateInformation (st2);
    if (st2.getSize() != st.getSize()) return fail ("state changed size after a round trip");
    std::cout << "macro 1 after restore: " << q->getParameters()[0]->getValue() << std::endl;
    if (std::abs (q->getParameters()[0]->getValue() - 0.5f) > 1e-3) return fail ("macro value not restored");

    // the rack window
    const int secs = argc > 2 ? juce::String (argv[2]).getIntValue() : 0;
    if (secs > 0) {
        std::unique_ptr<juce::AudioProcessorEditor> ed (p->createEditorIfNeeded());
        if (! ed) return fail ("no editor");
        juce::DocumentWindow w ("PatchMind Rack test", juce::Colours::black, 0);
        w.setUsingNativeTitleBar (true);
        w.setContentNonOwned (ed.get(), true);
        w.setTopLeftPosition (0, 0);
        w.setVisible (true);
        std::cout << "editor open: " << ed->getWidth() << " x " << ed->getHeight() << std::endl;
        // keep the audio running so the window's displays move
        const auto end = juce::Time::getMillisecondCounter() + (juce::uint32) secs * 1000;
        tp.playing = true;
        int n = 0;
        while (juce::Time::getMillisecondCounter() < end) {
            std::vector<std::pair<int, juce::MidiMessage>> e2;
            if (n++ % 40 == 0) e2.push_back ({ 0, juce::MidiMessage::noteOn (1, 45 + (n / 40) % 5 * 3, (juce::uint8) 100) });
            render (*p, tp, 0.0107, e2, pk);
            juce::MessageManager::getInstance()->runDispatchLoopUntil (10);
        }
        w.clearContentComponent();
        ed.reset();
        // what the window left in the saved state: its module list
        juce::MemoryBlock st3;
        p->getStateInformation (st3);
        // a hosted VST3's state is the host's XML around the plugin's own chunk
        int nmods = -1;
        if (auto xml = juce::AudioProcessor::getXmlFromBinary (st3.getData(), (int) st3.getSize()))
            if (auto* comp = xml->getChildByName ("IComponent")) {
                juce::MemoryBlock mb;
                mb.fromBase64Encoding (comp->getAllSubText());
                const char* d = static_cast<const char*> (mb.getData());
                const char key[] = "[3,";
                auto* hit = std::search (d, d + mb.getSize(), key, key + 3);
                if (hit != d + mb.getSize()) nmods = juce::String (hit + 3, 6).getIntValue();
            }
        std::cout << "after the window: " << nmods << " modules in the saved rack" << std::endl;
    }
    p->releaseResources();
    q->releaseResources();
    std::cout << "PASS" << std::endl;
    return 0;
}

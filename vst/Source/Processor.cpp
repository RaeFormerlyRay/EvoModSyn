#include "Processor.h"
#include "PageHost.h"
#include "Editor.h"

PatchMindProcessor::BusesProperties PatchMindProcessor::makeBuses() {
    BusesProperties b;
   #if PM_IS_EFFECT
    b = b.withInput ("Input", juce::AudioChannelSet::stereo(), true);
   #endif
    b = b.withOutput ("Output", juce::AudioChannelSet::stereo(), true);
    for (int i = 1; i <= 3; i++) b = b.withInput ("Sidechain " + juce::String (i), juce::AudioChannelSet::stereo(), false);
    return b;
}

PatchMindProcessor::PatchMindProcessor() : AudioProcessor (makeBuses()) {}
PatchMindProcessor::~PatchMindProcessor() { pageHost.reset(); cx.reset(); }

bool PatchMindProcessor::isBusesLayoutSupported (const BusesLayout& l) const {
    if (l.getMainOutputChannelSet() != juce::AudioChannelSet::stereo()) return false;
    for (auto& s : l.inputBuses) if (! s.isDisabled() && s != juce::AudioChannelSet::stereo() && s != juce::AudioChannelSet::mono()) return false;
    return true;
}

PageHost& PatchMindProcessor::page() {
    if (! pageHost) pageHost = std::make_unique<PageHost> (*this);
    return *pageHost;
}

void PatchMindProcessor::prepareToPlay (double rate, int block) {
    scratch.setSize (2, juce::jmax (block, 128) * 2);
    if (cx && rate == sr) return;
    sr = rate;
    // a new engine; the page (if it is running) reloads and builds its graph again on it
    auto fresh = std::make_unique<wa::Context> (rate);
    {
        const juce::ScopedLock l (getCallbackLock());
        std::swap (cx, fresh);
    }
    auto old = std::shared_ptr<wa::Context> (fresh.release());
    juce::MessageManager::callAsync ([this, old] { (void) old; if (onContextChanged) onContextChanged(); else page().reload(); });
}

void PatchMindProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi) {
    juce::ScopedNoDenormals nd;
    const int n = buffer.getNumSamples();
    if (! cx) { buffer.clear(); return; }
    const double t0 = cx->frame.load() / sr;
    // MIDI, stamped with the engine's clock
    for (const auto m : midi) {
        const auto msg = m.getMessage(); if (msg.getRawDataSize() > 3 || msg.isSysEx()) continue;
        int s1, n1, s2, n2; midiFifo.prepareToWrite (1, s1, n1, s2, n2);
        if (n1 + n2 < 1) break;
        Midi& e = midiBuf[(size_t) (n1 ? s1 : s2)]; e.t = t0 + m.samplePosition / sr; e.n = msg.getRawDataSize(); std::memcpy (e.b, msg.getRawData(), (size_t) e.n);
        midiFifo.finishedWrite (1);
    }
    // transport
    if (auto* ph = getPlayHead()) if (auto pos = ph->getPosition()) {
        trHost = true;
        if (auto b = pos->getBpm()) trBpm = *b;
        if (auto q = pos->getPpqPosition()) trPpq = *q;
        trPlaying = pos->getIsPlaying(); trTime = t0;
    }
    if (isStandalone()) trHost = false;
    // inputs: the main input (effect) then the side-chains, two channels each
    inPtrs.clear();
    const int nb = getBusCount (true);
    for (int b = 0; b < nb; b++) {
        auto* bus = getBus (true, b); const int first = getChannelIndexInProcessBlockBuffer (true, b, 0), nc = bus && bus->isEnabled() ? bus->getNumberOfChannels() : 0;
        for (int c = 0; c < 2; c++) inPtrs.push_back (nc ? buffer.getReadPointer (first + juce::jmin (c, nc - 1)) : nullptr);
    }
    // the engine reads its inputs before writing the outputs, but they share memory: copy the inputs first
    if (scratch.getNumChannels() < (int) inPtrs.size() || scratch.getNumSamples() < n) scratch.setSize ((int) inPtrs.size(), n, false, false, true);
    for (size_t c = 0; c < inPtrs.size(); c++) if (inPtrs[c]) { scratch.copyFrom ((int) c, 0, inPtrs[c], n); inPtrs[c] = scratch.getReadPointer ((int) c); }
    outPtrs = { buffer.getWritePointer (0), buffer.getWritePointer (1) };
    cx->render (outPtrs.data(), 2, inPtrs.data(), (int) inPtrs.size(), n);
    for (int c = 2; c < buffer.getNumChannels(); c++) buffer.clear (c, 0, n);
    midi.clear();
}

juce::var PatchMindProcessor::takeMidi() {
    juce::Array<juce::var> out;
    int s1, n1, s2, n2; const int ready = midiFifo.getNumReady(); midiFifo.prepareToRead (ready, s1, n1, s2, n2);
    auto add = [&] (int i) { const Midi& e = midiBuf[(size_t) i]; juce::Array<juce::var> a; a.add (e.t); for (int k = 0; k < e.n; k++) a.add ((int) e.b[k]); out.add (a); };
    for (int i = 0; i < n1; i++) add (s1 + i);
    for (int i = 0; i < n2; i++) add (s2 + i);
    midiFifo.finishedRead (n1 + n2);
    return out;
}

juce::var PatchMindProcessor::transport() {
    auto* o = new juce::DynamicObject();
    o->setProperty ("host", trHost.load()); o->setProperty ("playing", trPlaying.load()); o->setProperty ("bpm", trBpm.load());
    o->setProperty ("ppq", trPpq.load()); o->setProperty ("t", trTime.load());
    return o;
}

juce::AudioProcessorEditor* PatchMindProcessor::createEditor() { return new PatchMindEditor (*this); }

void PatchMindProcessor::getStateInformation (juce::MemoryBlock& dest) {
    juce::MemoryOutputStream mo (dest, false);
    juce::GZIPCompressorOutputStream z (mo, 6);
    z.writeString ("PMW1");
    z.writeString (getState());
}

void PatchMindProcessor::setStateInformation (const void* data, int size) {
    juce::MemoryInputStream mi (data, (size_t) size, false);
    juce::GZIPDecompressorInputStream z (mi);
    if (z.readString() != "PMW1") return;
    setState (z.readString());
    juce::MessageManager::callAsync ([this] { page().reload(); });
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new PatchMindProcessor(); }

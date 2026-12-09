#include "PluginProcessor.h"
#include "PluginEditor.h"
#if PM_IS_EFFECT
 #include "default_state_fx.h"   // opens on a patch that processes the track's audio
#else
 #include "default_state.h"      // the rack window's starter patch
#endif

using namespace pmcat;

juce::AudioProcessor::BusesProperties PatchMindProcessor::makeBuses() {
    auto stereo = juce::AudioChannelSet::stereo();
    BusesProperties b;
#if PM_IS_EFFECT
    // the track's audio is BUS 1 (the AUDIO IN module); sidechains are BUS 2-4
    b = b.withInput ("Input", stereo, true);
#else
    b = b.withInput ("Audio In (BUS 1)", stereo, false);
#endif
    b = b.withOutput ("Output", stereo, true);
    b = b.withInput ("BUS 2", stereo, false).withInput ("BUS 3", stereo, false).withInput ("BUS 4", stereo, false);
    return b;
}

PatchMindProcessor::PatchMindProcessor()
    : AudioProcessor (makeBuses()), ctl ((size_t) CTL_SIZE, 0.0), mon ((size_t) MON_SIZE, 0.0) {
    formats.registerBasicFormats();
    for (int i = 0; i < 8; i++) {
        auto* p = new juce::AudioParameterFloat (juce::ParameterID { "macro" + juce::String (i + 1), 1 },
                                                 "Macro " + juce::String (i + 1),
                                                 juce::NormalisableRange<float> (0.0f, 100.0f), 0.0f,
                                                 juce::AudioParameterFloatAttributes().withLabel ("%"));
        macros[(size_t) i] = p;
        addParameter (p);
    }
    engine = PmEngine::create();
    engine->setControl ({ ctl.data(), CTL_SIZE, 1 }, { mon.data(), MON_SIZE, 1 });
    for (int k = 0; k < NFILES; k++) defaultSlot (k, 48000.0);
    engine->setSampleRate (48000.0);
    engineRate = 48000.0;
    applyDefaultPatch();
}

PatchMindProcessor::~PatchMindProcessor() {
    alive->store (false);
    loader.removeAllJobs (true, 4000);
}

void PatchMindProcessor::applyDefaultPatch() {
    for (auto& c : pmDefaultCtl) ctl[(size_t) c.index] = c.value;
    uiState = pmDefaultUiState;
}

bool PatchMindProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const {
    if (layouts.getMainOutputChannelSet() != juce::AudioChannelSet::stereo()) return false;
    for (auto& in : layouts.inputBuses)
        if (! in.isDisabled() && in != juce::AudioChannelSet::stereo() && in != juce::AudioChannelSet::mono()) return false;
    return true;
}

// a buffer~ that has no file: 1 s of stereo silence; TAPE gets 64 s to record into
void PatchMindProcessor::defaultSlot (int k, double sr) {
    Slot s;
    s.ch = 2;
    s.n = (int) std::ceil (sr * (fileIsTape[k] ? 64.0 : 1.0));
    s.data.assign ((size_t) s.n * 2, 0.0f);
    installSlot (k, std::move (s));
}

void PatchMindProcessor::installSlot (int k, Slot&& s) {
    Slot old;
    {
        const juce::SpinLock::ScopedLockType sl (slotLock);
        old = std::move (slots[(size_t) k]);
        slots[(size_t) k] = std::move (s);
        auto& n = slots[(size_t) k];
        engine->setFile (k, { n.data.data(), n.n, n.ch });
    }
    // old samples are freed here, outside the lock
}

void PatchMindProcessor::prepareToPlay (double sampleRate, int samplesPerBlock) {
    inScratch.assign ((size_t) (8 * juce::jmax (1, samplesPerBlock)), 0.0f);
    if (sampleRate != engineRate) {
        const juce::SpinLock::ScopedLockType sl (slotLock);
        engine->setSampleRate (sampleRate);
        engineRate = sampleRate;
    }
    // an empty TAPE buffer is 64 s at the running rate
    for (int k = 0; k < NFILES; k++)
        if (! fileInfo[(size_t) k].loaded && fileIsTape[k] && slots[(size_t) k].n != (int) std::ceil (sampleRate * 64.0))
            defaultSlot (k, sampleRate);
}

void PatchMindProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi) {
    juce::ScopedNoDenormals noDenormals;
    const int n = buffer.getNumSamples();
    const juce::SpinLock::ScopedTryLockType sl (slotLock);
    // four stereo buses: BUS 1 is the main input (effect) or the optional Audio In bus (instrument)
    const float* in[8] = {};
    for (int b = 0; b < 4; b++) {
        auto* bus = getBus (true, b);
        if (bus == nullptr || ! bus->isEnabled()) continue;
        auto bb = getBusBuffer (buffer, true, b);
        if (bb.getNumChannels() > 0) {
            in[b * 2] = bb.getReadPointer (0);
            in[b * 2 + 1] = bb.getReadPointer (juce::jmin (1, bb.getNumChannels() - 1));
        }
    }
    // copy the inputs first: the output buffer can share their memory
    std::array<const float*, 8> src {};
    if (inScratch.size() < (size_t) (8 * n)) inScratch.resize ((size_t) (8 * n));   // only if the host exceeds its block size
    for (int c = 0; c < 8; c++)
        if (in[c]) {
            std::memcpy (inScratch.data() + c * n, in[c], sizeof (float) * (size_t) n);
            src[(size_t) c] = inScratch.data() + c * n;
        }
    auto outBus = getBusBuffer (buffer, false, 0);
    float* outL = outBus.getNumChannels() > 0 ? outBus.getWritePointer (0) : nullptr;
    float* outR = outBus.getNumChannels() > 1 ? outBus.getWritePointer (1) : nullptr;
    if (! sl.isLocked() || outL == nullptr) {   // a file is being swapped in: skip one block
        buffer.clear();
        return;
    }

    // transport: the host's, or a free-running clock when there is none (standalone)
    double bpm = freeBpm.load(), ppq0 = 0;
    bool playing = false, haveHost = false;
    if (auto* ph = getPlayHead())
        if (auto pos = ph->getPosition())
            if (auto ppq = pos->getPpqPosition()) {
                haveHost = true;
                ppq0 = *ppq;
                playing = pos->getIsPlaying();
                if (auto b = pos->getBpm()) bpm = *b;
            }
    hostTransport = haveHost;
    if (! haveHost) {
        playing = freeRun.load();
        ppq0 = freePpq;
        if (playing) freePpq += n * bpm / (60.0 * engineRate);
    }
    ctl[(size_t) RUN] = playing ? 1.0 : 0.0;
    for (int i = 0; i < 8; i++) ctl[(size_t) (MAC + i)] = macros[(size_t) i]->get() / 100.0;
    const double ppqPerSample = bpm / (60.0 * engineRate);

    auto it = midi.cbegin();
    const auto end = midi.cend();
    double ins[8];
    for (int i = 0; i < n; i++) {
        // MIDI bytes go into the control buffer's ring, as the Max device's [peek~] writer does:
        // channel 1 and 10-16 play THIS TRK, channels 2-9 play SEND 1-8
        while (it != end && (*it).samplePosition <= i) {
            const auto m = (*it).getMessage();
            ++it;
            if (m.isSysEx() || m.isMetaEvent()) continue;
            const int chn = m.getChannel();
            const int port = (chn >= 2 && chn <= 9) ? chn - 1 : 0;
            const auto* raw = m.getRawData();
            for (int b = 0; b < m.getRawDataSize(); b++) {
                ctl[(size_t) (FIFO + fifoPos)] = (port * 256 + raw[b] + 1) / 4096.0;
                fifoPos = (fifoPos + 1) % 1024;
                ctl[(size_t) FIFO_WR] = (fifoPos == 0 ? 1024 : fifoPos) / 4096.0;
            }
        }
        double phase = lastPhase;
        if (playing) {
            const double p = (ppq0 + i * ppqPerSample) / 4.0;
            phase = p - std::floor (p);
        }
        for (int c = 0; c < 8; c++) ins[c] = src[(size_t) c] ? (double) src[(size_t) c][i] : 0.0;
        double l, r;
        engine->tick (phase, ins, l, r);
        outL[i] = (float) l;
        if (outR) outR[i] = (float) r;
        lastPhase = phase;
    }
    midi.clear();
}

// ------------------------------------------------------------ the window's side
void PatchMindProcessor::pokeControl (int frame, const juce::Array<juce::var>& values, int seq) {
    for (int i = 0; i < values.size(); i++) {
        const int at = frame + i;
        // the window writes knobs, cables, flags, routes and gestures, never the MIDI ring or the transport
        if (at < 0 || at >= CTL_SIZE || (at >= MAC && at < MOD) || (at >= FIFO_WR && at < SCR)) continue;
        ctl[(size_t) at] = (double) values.getReference (i);
    }
    pokeSeq = juce::jmax (pokeSeq.load(), seq);
}

std::vector<std::byte> PatchMindProcessor::snapshot() const {
    const int np = CTL_SIZE;   // the whole control buffer: gen~ writes switches, CDJ cues and take lengths there too
    std::vector<std::byte> out (sizeof (int32_t) * 4 + sizeof (float) * (size_t) (MON_SIZE + np));
    int32_t head[4] = { (int32_t) pokeSeq.load(), MON_SIZE, np, 0 };
    std::memcpy (out.data(), head, sizeof (head));
    auto* f = reinterpret_cast<float*> (out.data() + sizeof (head));
    for (int i = 0; i < MON_SIZE; i++) f[i] = (float) mon[(size_t) i];
    for (int i = 0; i < np; i++) f[MON_SIZE + i] = (float) ctl[(size_t) i];
    return out;
}

juce::File PatchMindProcessor::droppedFilesFolder() const {
    return juce::File::getSpecialLocation (juce::File::userApplicationDataDirectory)
        .getChildFile ("PatchMind").getChildFile ("Dropped Audio");
}

void PatchMindProcessor::loadFile (int k, const juce::String& path, std::function<void (const FileInfo&)> done) {
    if (k < 0 || k >= NFILES) return;
    auto& cur = fileInfo[(size_t) k];
    if (cur.loaded && cur.path == path) {   // already in (a reopened window asks again)
        juce::MessageManager::callAsync ([this, k, done, a = alive] { if (a->load() && done) done (fileInfo[(size_t) k]); });
        return;
    }
    const int ticket = ++loadTicket[(size_t) k];
    auto a = alive;
    loader.addJob ([this, k, path, done, a, ticket] {
        FileInfo info;
        Slot s;
        info.path = path;
        juce::File f (path);
        info.name = f.getFileName();
        std::unique_ptr<juce::AudioFormatReader> rd (f.existsAsFile() ? formats.createReaderFor (f) : nullptr);
        if (rd == nullptr) info.error = f.existsAsFile() ? "Can't read this audio format" : "File not found";
        else if (rd->lengthInSamples > (juce::int64) 48000 * 60 * 30) info.error = "Longer than 30 minutes";
        else {
            s.n = (int) rd->lengthInSamples;
            s.ch = (int) juce::jlimit (1u, 2u, rd->numChannels);   // buffer~ ---pmf is stereo
            s.data.assign ((size_t) s.n * (size_t) s.ch, 0.0f);
            float* dst[2] = { s.data.data(), s.ch > 1 ? s.data.data() + s.n : nullptr };
            rd->read (dst, s.ch, 0, s.n);
            info.n = s.n;
            info.ch = s.ch;
            info.sr = rd->sampleRate > 0 ? rd->sampleRate : 44100.0;
            info.loaded = true;
        }
        auto shared = std::make_shared<std::pair<FileInfo, Slot>> (std::move (info), std::move (s));
        juce::MessageManager::callAsync ([this, k, done, a, ticket, shared] {
            if (! a->load() || ticket != loadTicket[(size_t) k]) return;   // closed, or a newer file was asked for
            auto& [inf, sl] = *shared;
            if (inf.loaded) installSlot (k, std::move (sl));
            fileInfo[(size_t) k] = inf;
            fileInfo[(size_t) k].loaded = inf.loaded;
            if (done) done (fileInfo[(size_t) k]);
        });
    });
}

PatchMindProcessor::Analysis PatchMindProcessor::analyse (int k, int n, double sr, bool bands) const {
    Analysis r;
    if (k < 0 || k >= NFILES) return r;
    const auto& s = slots[(size_t) k];
    n = juce::jlimit (0, s.n, n);
    if (sr <= 0) sr = engineRate;
    const float* x = s.data.data();   // channel 0, as files.js reads it
    // 400 bins, the peak of 192 samples each (files.js fileOverview)
    const int bins = 400, win = 192;
    r.peaks.resize (bins);
    for (int b = 0; b < bins; b++) {
        const int at = (int) ((juce::int64) b * n / bins);
        float mx = 0;
        for (int j = at; j < juce::jmin (n, at + win); j++) mx = juce::jmax (mx, std::abs (x[j]));
        r.peaks[(size_t) b] = mx;
    }
    // RMS per hop over the first 3 minutes (files.js anaStep)
    r.hop = juce::jmax (64, (int) std::round (sr / 100.0));
    const int endAt = juce::jmin (n, (int) std::round (sr * 180.0));
    double acc = 0;
    int cnt = 0;
    for (int j = 0; j < endAt; j++) {
        acc += (double) x[j] * x[j];
        if (++cnt >= r.hop) { r.env.push_back ((float) std::sqrt (acc / cnt)); acc = 0; cnt = 0; }
    }
    if (bands && n > 0) {
        // the CDJ's three-band waveform, about 40 bins a second (files.js anaStep, unnormalised)
        const int nb = juce::jmax (200, juce::jmin (8000, (int) std::round (n / sr * 40)));
        const double per = (double) n / nb;
        const double k1 = 1 - std::exp (-2 * juce::MathConstants<double>::pi * 200 / sr);
        const double k2 = 1 - std::exp (-2 * juce::MathConstants<double>::pi * 2500 / sr);
        double l1 = 0, l2 = 0, pa = 0, pb = 0, pc = 0, bc = 0;
        for (int j = 0; j < n; j++) {
            const double v = x[j];
            l1 += (v - l1) * k1;
            l2 += (v - l2) * k2;
            pa = juce::jmax (pa, std::abs (l1));
            pb = juce::jmax (pb, std::abs (l2 - l1));
            pc = juce::jmax (pc, std::abs (v - l2));
            if (++bc >= per) {
                r.lo.push_back ((float) pa); r.mi.push_back ((float) pb); r.hi.push_back ((float) pc);
                pa = pb = pc = 0;
                bc -= per;
            }
        }
    }
    return r;
}

int PatchMindProcessor::resizeBuffer (int k, double ms) {
    if (k < 0 || k >= NFILES) return 0;
    const auto& old = slots[(size_t) k];
    Slot s;
    s.ch = juce::jmax (1, old.ch);
    s.n = juce::jlimit (1, (int) (engineRate * 60 * 30), (int) std::ceil (ms * engineRate / 1000.0));
    s.data.assign ((size_t) s.n * (size_t) s.ch, 0.0f);
    for (int c = 0; c < s.ch; c++)
        std::memcpy (s.data.data() + (size_t) c * (size_t) s.n, old.data.data() + (size_t) c * (size_t) old.n,
                     sizeof (float) * (size_t) juce::jmin (s.n, old.n));
    // it now holds a recording, not the file it was loaded from
    fileInfo[(size_t) k] = FileInfo();
    ++loadTicket[(size_t) k];
    const int n = s.n;
    installSlot (k, std::move (s));
    return n;
}

// ------------------------------------------------------------ saved with the project
void PatchMindProcessor::getStateInformation (juce::MemoryBlock& dest) {
    juce::ValueTree t ("PatchMindRack");
    t.setProperty ("version", 1, nullptr);
    t.setProperty ("ui", uiState, nullptr);
    // the control buffer, so the rack plays as saved even before its window is opened
    std::vector<double> c (ctl);
    std::fill (c.begin() + MAC, c.begin() + MOD, 0.0);
    std::fill (c.begin() + FIFO_WR, c.begin() + SCR, 0.0);
    juce::MemoryBlock packed;
    {
        juce::MemoryOutputStream mo (packed, false);
        juce::GZIPCompressorOutputStream gz (mo);
        gz.write (c.data(), c.size() * sizeof (double));
    }
    t.setProperty ("ctlz", juce::var (packed), nullptr);
    t.setProperty ("ctlSize", CTL_SIZE, nullptr);
    for (int k = 0; k < NFILES; k++)
        if (fileInfo[(size_t) k].loaded) t.setProperty ("file" + juce::String (k), fileInfo[(size_t) k].path, nullptr);
    t.setProperty ("freeBpm", freeBpm.load(), nullptr);
    for (int i = 0; i < 8; i++) t.setProperty ("macro" + juce::String (i + 1), macros[(size_t) i]->get(), nullptr);
    juce::MemoryOutputStream os (dest, false);
    t.writeToStream (os);
}

void PatchMindProcessor::setStateInformation (const void* data, int size) {
    auto t = juce::ValueTree::readFromData (data, (size_t) size);
    if (! t.isValid() || t.getType().toString() != "PatchMindRack") return;
    uiState = t.getProperty ("ui").toString();
    juce::MemoryBlock raw;
    if (auto* z = t.getProperty ("ctlz").getBinaryData()) {
        juce::MemoryInputStream mi (*z, false);
        juce::GZIPDecompressorInputStream gz (mi);
        juce::MemoryOutputStream mo (raw, false);
        mo.writeFromInputStream (gz, -1);
    }
    if ((int) t.getProperty ("ctlSize") == CTL_SIZE && raw.getSize() == (size_t) CTL_SIZE * sizeof (double)) {
        const auto* c = static_cast<const double*> (raw.getData());
        for (int i = 0; i < CTL_SIZE; i++)
            if (! ((i >= MAC && i < MOD) || (i >= FIFO_WR && i < SCR))) ctl[(size_t) i] = c[i];
    }
    if (t.hasProperty ("freeBpm")) freeBpm = (double) t.getProperty ("freeBpm");
    for (int i = 0; i < 8; i++)
        if (t.hasProperty ("macro" + juce::String (i + 1)))
            *macros[(size_t) i] = (float) t.getProperty ("macro" + juce::String (i + 1));
    for (int k = 0; k < NFILES; k++) {
        auto p = t.getProperty ("file" + juce::String (k)).toString();
        if (p.isNotEmpty()) loadFile (k, p, nullptr);
    }
    juce::MessageManager::callAsync ([this, a = alive] { if (a->load() && onStateRestored) onStateRestored(); });
}

juce::AudioProcessorEditor* PatchMindProcessor::createEditor() { return new PatchMindEditor (*this); }

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new PatchMindProcessor(); }

// PatchMind Rack as a VST3 / AU / standalone plugin: the Max for Live rack's
// gen~ engine (translated to C++ by gen2cpp.py) driven by the host's MIDI,
// transport and audio inputs, with the rack window running in a web view.
#pragma once
#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_audio_formats/juce_audio_formats.h>
#include "Engine.h"
#include "rack_catalog.h"
#include <array>
#include <atomic>

class PatchMindProcessor final : public juce::AudioProcessor {
public:
    PatchMindProcessor();
    ~PatchMindProcessor() override;

    void prepareToPlay (double sampleRate, int samplesPerBlock) override;
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout&) const override;
    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    using AudioProcessor::processBlock;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }
    const juce::String getName() const override { return JucePlugin_Name; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 8.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return "Rack"; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override;
    void setStateInformation (const void*, int) override;

    // ---- for the rack window (message thread)
    struct FileInfo {
        juce::String path, name, error;
        int n = 0, ch = 0;
        double sr = 0;
        bool loaded = false;
    };
    // what files.js used to measure by reading the buffer: the overview, the energy
    // envelope for the BPM finder and (for CDJ decks) a three-band waveform, of the
    // first n frames of buffer k as it is now (a loaded file or a recorded take)
    struct Analysis {
        std::vector<float> peaks, env, lo, mi, hi;
        int hop = 0;
    };
    Analysis analyse (int k, int n, double sr, bool bands) const;
    // buffer~ size <ms>: grow (or shrink) buffer k, keeping what it holds; returns the new frame count
    int resizeBuffer (int k, double ms);
    double getEngineRate() const { return engineRate; }
    void pokeControl (int frame, const juce::Array<juce::var>& values, int seq);
    void setUiState (const juce::String& s) { uiState = s; }
    const juce::String& getUiState() const { return uiState; }
    // loads file k (or reports it straight away if it is already in); done() runs on the message thread
    void loadFile (int k, const juce::String& path, std::function<void (const FileInfo&)> done);
    const FileInfo& getFileInfo (int k) const { return fileInfo[(size_t) k]; }
    // the window's feed: sequence number, then float32 monitor buffer and the control buffer
    std::vector<std::byte> snapshot() const;
    bool isStandalone() const { return wrapperType == wrapperType_Standalone; }
    bool hostHasTransport() const { return hostTransport.load(); }
    void setFreeTransport (bool run, double bpm) { freeRun = run; freeBpm = juce::jlimit (20.0, 300.0, bpm); }
    bool getFreeRun() const { return freeRun.load(); }
    double getFreeBpm() const { return freeBpm.load(); }
    juce::File droppedFilesFolder() const;
    // set when the host restores a saved state: an open window reloads itself
    std::function<void()> onStateRestored;

    juce::AudioFormatManager formats;

private:
    static BusesProperties makeBuses();
    struct Slot {
        std::vector<float> data;
        int n = 0, ch = 0;
    };
    void installSlot (int k, Slot&& s);
    void defaultSlot (int k, double sr);
    void applyDefaultPatch();

    std::unique_ptr<PmEngine> engine;
    std::vector<double> ctl, mon;
    std::vector<float> inScratch;
    std::array<Slot, (size_t) pmcat::NFILES> slots;
    std::array<FileInfo, (size_t) pmcat::NFILES> fileInfo;
    juce::SpinLock slotLock;
    std::array<juce::AudioParameterFloat*, 8> macros {};
    juce::String uiState;
    std::atomic<int> pokeSeq { 0 };
    int fifoPos = 0;
    double engineRate = 0, lastPhase = 0, freePpq = 0;
    std::atomic<bool> hostTransport { false }, freeRun { true };
    std::atomic<double> freeBpm { 120.0 };
    juce::ThreadPool loader { juce::ThreadPoolOptions{}.withThreadName ("PatchMind file loader").withNumberOfThreads (1) };
    std::shared_ptr<std::atomic<bool>> alive = std::make_shared<std::atomic<bool>> (true);
    std::array<int, (size_t) pmcat::NFILES> loadTicket {};

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (PatchMindProcessor)
};

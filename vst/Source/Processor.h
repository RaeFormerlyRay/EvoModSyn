// Processor.h: the plugin. The native engine (vst/engine) renders; the page (PageHost) runs the interface and modules.
#pragma once
#include <JuceHeader.h>
#include "../engine/wa.h"

class PageHost;

class PatchMindProcessor : public juce::AudioProcessor {
public:
    PatchMindProcessor();
    ~PatchMindProcessor() override;
    static BusesProperties makeBuses();

    void prepareToPlay (double sampleRate, int blockSize) override;
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout&) const override;
    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }
    const juce::String getName() const override { return JucePlugin_Name; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override;
    void setStateInformation (const void*, int) override;

    // ---- for the page (message thread)
    wa::Context* context() { return cx.get(); }
    double sampleRate() const { return sr; }
    juce::String getState() { const juce::ScopedLock l (stateLock); return state; }
    void setState (const juce::String& s) { const juce::ScopedLock l (stateLock); state = s; }
    bool isStandalone() const { return wrapperType == wrapperType_Standalone; }
    // MIDI and transport since the last call: [[time, bytes...], ...] and the latest transport
    juce::var takeMidi();
    juce::var transport();
    PageHost& page();
    std::function<void()> onContextChanged;  // a new engine (a new sample rate): the page must start again

private:
    std::unique_ptr<wa::Context> cx;
    std::unique_ptr<PageHost> pageHost;
    double sr = 0;
    juce::CriticalSection stateLock;
    juce::String state;
    struct Midi { double t; uint8_t b[3]; int n; };
    juce::AbstractFifo midiFifo { 4096 };
    std::vector<Midi> midiBuf = std::vector<Midi> (4096);
    std::atomic<double> trBpm { 0 }, trPpq { 0 }, trTime { 0 };
    std::atomic<bool> trPlaying { false }, trHost { false };
    std::vector<const float*> inPtrs;
    std::vector<float*> outPtrs;
    juce::AudioBuffer<float> scratch;
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (PatchMindProcessor)
};

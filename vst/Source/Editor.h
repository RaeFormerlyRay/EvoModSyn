// Editor.h: the plugin window. It only borrows the page from the processor (see PageHost).
#pragma once
#include <JuceHeader.h>
class PatchMindProcessor;

class PatchMindEditor : public juce::AudioProcessorEditor {
public:
    explicit PatchMindEditor (PatchMindProcessor&);
    ~PatchMindEditor() override;
    void resized() override;
    void paint (juce::Graphics& g) override { g.fillAll (juce::Colour (0xff1a1410)); }
private:
    PatchMindProcessor& proc;
};

// The rack window: the Max device's jsui script (rack_ui.js) running unchanged
// in a web view, with mgraphics mapped onto a canvas (web/shim.js) and its
// buffer~ / outlet / file calls answered by the plugin (web/host.js).
#pragma once
#include <juce_gui_extra/juce_gui_extra.h>
#include "PluginProcessor.h"

class PatchMindEditor final : public juce::AudioProcessorEditor {
public:
    explicit PatchMindEditor (PatchMindProcessor&);
    ~PatchMindEditor() override;
    void resized() override;
    void paint (juce::Graphics& g) override { g.fillAll (juce::Colour (0xff121316)); }

    static constexpr int rackW = 1280, rackH = 940;

private:
    juce::WebBrowserComponent::Options makeOptions();
    std::optional<juce::WebBrowserComponent::Resource> provide (const juce::String& url);
    void sendFileReady (int k, const PatchMindProcessor::FileInfo& info);

    PatchMindProcessor& proc;
    std::unique_ptr<juce::WebBrowserComponent> web;
    std::unique_ptr<juce::FileChooser> chooser;
    std::map<juce::String, juce::File> uploads;   // drag-and-drop files arriving in chunks
    std::shared_ptr<bool> alive = std::make_shared<bool> (true);

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (PatchMindEditor)
};

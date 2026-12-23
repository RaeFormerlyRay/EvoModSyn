// PageHost.h: the web view that runs PatchMind's page. It belongs to the processor, not to the editor, so the page
// (and with it every module and sequencer) keeps running while the plugin window is closed: then it waits in a
// small hidden window of its own.
#pragma once
#include <JuceHeader.h>

class PatchMindProcessor;

class PageHost : public juce::Component, private juce::Timer {
public:
    explicit PageHost (PatchMindProcessor&);
    ~PageHost() override;
    void reload();
    void attachTo (juce::Component* editor);  // nullptr: back to the hidden window
    void resized() override;
    static constexpr int pageW = 1440, pageH = 900;

private:
    void timerCallback() override;
    std::optional<juce::WebBrowserComponent::Resource> provide (const juce::String& url);
    juce::WebBrowserComponent::Options makeOptions();
    PatchMindProcessor& proc;
    std::unique_ptr<juce::WebBrowserComponent> web;
    std::unique_ptr<juce::ZipFile> zip;
    std::unique_ptr<juce::MemoryInputStream> zipStream;
    std::unique_ptr<juce::Component> keeper;
    std::unique_ptr<juce::FileChooser> chooser;
    bool loaded = false;
};

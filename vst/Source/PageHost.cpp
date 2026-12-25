#include "PageHost.h"
#include "Processor.h"
#include "BinaryData.h"
#include "../engine/wa_json.h"

namespace {
// the hidden window the page waits in while the plugin window is closed. It is shown (a hidden web view's page is
// slowed right down) but placed off the screen and made see-through.
struct Keeper : juce::Component {
    Keeper() {
        setOpaque (true); setInterceptsMouseClicks (false, false);
       #if ! JUCE_WINDOWS
        setAlpha (0.0f);   // on Windows this makes a layered window, and WebView2 made in one draws nothing but white
       #endif
    }
    void paint (juce::Graphics& g) override { g.fillAll (juce::Colours::black); }
};
const char* mimeOf (const juce::String& p) {
    if (p.endsWithIgnoreCase (".html")) return "text/html; charset=utf-8";
    if (p.endsWithIgnoreCase (".js")) return "text/javascript; charset=utf-8";
    if (p.endsWithIgnoreCase (".css")) return "text/css; charset=utf-8";
    if (p.endsWithIgnoreCase (".json")) return "application/json";
    if (p.endsWithIgnoreCase (".webp")) return "image/webp";
    if (p.endsWithIgnoreCase (".png")) return "image/png";
    if (p.endsWithIgnoreCase (".jpg") || p.endsWithIgnoreCase (".jpeg")) return "image/jpeg";
    if (p.endsWithIgnoreCase (".svg")) return "image/svg+xml";
    if (p.endsWithIgnoreCase (".wav")) return "audio/wav";
    if (p.endsWithIgnoreCase (".mp3")) return "audio/mpeg";
    if (p.endsWithIgnoreCase (".ogg")) return "audio/ogg";
    if (p.endsWithIgnoreCase (".woff2")) return "font/woff2";
    return "application/octet-stream";
}
}

PageHost::PageHost (PatchMindProcessor& p) : proc (p) {
    zipStream = std::make_unique<juce::MemoryInputStream> (BinaryData::web_zip, (size_t) BinaryData::web_zipSize, false);
    zip = std::make_unique<juce::ZipFile> (zipStream.get(), false);
   #if JUCE_WINDOWS
    // WebView2 counts a window off the screen as covered and slows its page down; this page is the instrument.
    // And it draws without the graphics card: the page's view is made in one window and moved into the plugin
    // window, and on real graphics cards it then showed only white (on machines without one it draws fine).
    // PM_WEBVIEW2_GPU=1 keeps the graphics card.
    if (juce::SystemStats::getEnvironmentVariable ("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", {}).isEmpty()) {
        const bool gpu = juce::SystemStats::getEnvironmentVariable ("PM_WEBVIEW2_GPU", {}).isNotEmpty();
        _wputenv_s (L"WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", gpu ? L"--disable-features=CalculateNativeWinOcclusion"
                                                                  : L"--disable-features=CalculateNativeWinOcclusion --disable-gpu --disable-gpu-compositing");
    }
   #endif
    web = std::make_unique<juce::WebBrowserComponent> (makeOptions());
    addAndMakeVisible (*web);
    setSize (pageW, pageH);
    attachTo (nullptr);
    reload();
    startTimerHz (100);
}

PageHost::~PageHost() { stopTimer(); if (auto* par = getParentComponent()) par->removeChildComponent (this); web.reset(); keeper.reset(); }

void PageHost::resized() { web->setBounds (getLocalBounds()); }

void PageHost::attachTo (juce::Component* editor) {
    if (auto* par = getParentComponent()) par->removeChildComponent (this);
    if (editor) { editor->addAndMakeVisible (this); setBounds (editor->getLocalBounds()); if (keeper) keeper->setVisible (false); return; }
    if (! keeper) { keeper = std::make_unique<Keeper>(); keeper->setSize (pageW, pageH); }
    keeper->addAndMakeVisible (this); setBounds (0, 0, pageW, pageH);
   #if JUCE_WINDOWS
    // a plain window off the screen: no layered or click-through styles, which WebView2 can't draw into
    if (! keeper->isOnDesktop()) keeper->addToDesktop (juce::ComponentPeer::windowIsTemporary);
   #else
    if (! keeper->isOnDesktop()) keeper->addToDesktop (juce::ComponentPeer::windowIsTemporary | juce::ComponentPeer::windowIgnoresMouseClicks | juce::ComponentPeer::windowIgnoresKeyPresses);
   #endif
    keeper->setTopLeftPosition (-30000, -30000);
    keeper->setVisible (true);
}

void PageHost::reload() {
    if (auto* c = proc.context()) c->reset();
    loaded = true;
    web->goToURL (juce::WebBrowserComponent::getResourceProviderRoot());
}

void PageHost::timerCallback() {
    auto* c = proc.context(); if (! c) return;
    auto* o = new juce::DynamicObject();
    o->setProperty ("t", c->now());
    o->setProperty ("sr", c->sampleRate);
    juce::Array<juce::var> ns;
    for (auto& n : c->takeNotices()) { juce::Array<juce::var> a; a.add (n.node); a.add (juce::String (n.kind)); a.add (juce::String (n.json)); ns.add (a); }
    if (! ns.isEmpty()) o->setProperty ("n", ns);
    auto m = proc.takeMidi(); if (m.size()) o->setProperty ("m", m);
    o->setProperty ("tr", proc.transport());
    web->emitEventIfBrowserIsVisible ("wa", juce::var (o));
}

std::optional<juce::WebBrowserComponent::Resource> PageHost::provide (const juce::String& url) {
    auto path = url.fromFirstOccurrenceOf ("/", false, false).upToFirstOccurrenceOf ("?", false, false).upToFirstOccurrenceOf ("#", false, false);
    if (path.isEmpty()) path = "index.html";
    if (path.startsWith ("__log/")) { std::fprintf (stderr, "[page] %s\n", juce::URL::removeEscapeChars (path.substring (6)).toRawUTF8()); return juce::WebBrowserComponent::Resource { {}, "text/plain" }; }
    path = juce::URL::removeEscapeChars (path);
    auto* e = zip->getEntry (path); if (! e) return std::nullopt;
    std::unique_ptr<juce::InputStream> in (zip->createStreamForEntry (*e)); if (! in) return std::nullopt;
    juce::MemoryBlock mb; in->readIntoMemoryBlock (mb);
    if (path == "index.html") { auto s = mb.toString().replace ("__PM_SR__", juce::String (proc.sampleRate() > 0 ? proc.sampleRate() : 48000.0)); mb.reset(); mb.append (s.toRawUTF8(), s.getNumBytesAsUTF8()); }
    std::vector<std::byte> v (mb.getSize()); std::memcpy (v.data(), mb.getData(), mb.getSize());
    return juce::WebBrowserComponent::Resource { std::move (v), mimeOf (path) };
}

juce::WebBrowserComponent::Options PageHost::makeOptions() {
    using O = juce::WebBrowserComponent::Options;
    using Done = juce::WebBrowserComponent::NativeFunctionCompletion;
    auto opts = O {}
        .withBackend (O::Backend::webview2)
        .withWinWebView2Options (O::WinWebView2 {}
            .withUserDataFolder (juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("PatchMindWebView2"))
            .withBackgroundColour (juce::Colour (0xff1a1410)))
        .withNativeIntegrationEnabled()
        .withKeepPageLoadedWhenBrowserIsHidden()
        .withResourceProvider ([this] (const juce::String& url) { return provide (url); });
    // the page's graph changes
    opts = opts.withNativeFunction ("wa_ops", [this] (const juce::Array<juce::var>& a, Done done) {
        auto* c = proc.context(); juce::String err;
        if (c && a.size()) err = juce::String (c->submit (a[0].toString().toStdString()));
        done (err);
    });
    // analysers' latest samples and compressors' reduction: [[id, size], ...]; a negative id asks for a reduction
    opts = opts.withNativeFunction ("wa_ana", [this] (const juce::Array<juce::var>& a, Done done) {
        auto* c = proc.context(); if (! c || ! a.size()) { done ({}); return; }
        auto ask = juce::JSON::parse (a[0].toString());
        auto* an = new juce::DynamicObject(); auto* rd = new juce::DynamicObject();
        if (auto* arr = ask.getArray()) for (auto& x : *arr) {
            const int id = (int) x[0], size = (int) x[1];
            if (id < 0) rd->setProperty (juce::String (-id), c->compressorReduction (-id));
            else { auto d = c->analyserData (id, juce::jmax (32, size)); if (! d.empty()) an->setProperty (juce::String (id), juce::String (wa::floatsB64 (d.data(), d.size()))); }
        }
        auto* o = new juce::DynamicObject(); o->setProperty ("a", an); o->setProperty ("r", rd);
        done (juce::var (o));
    });
    opts = opts.withNativeFunction ("pm_ready", [this] (const juce::Array<juce::var>&, Done done) {
        auto* o = new juce::DynamicObject();
        o->setProperty ("sr", proc.sampleRate());
        o->setProperty ("state", proc.getState());
        o->setProperty ("standalone", proc.isStandalone());
        o->setProperty ("effect", (bool) PM_IS_EFFECT);
        o->setProperty ("probe", juce::SystemStats::getEnvironmentVariable ("PM_PROBE", {}).isNotEmpty());
        done (juce::var (o));
    });
    opts = opts.withNativeFunction ("pm_log", [this] (const juce::Array<juce::var>& a, Done done) {
        auto* c = proc.context();
        if (a.size()) { std::cerr << "[page @" << juce::String (c ? c->now() : -1.0, 3) << "] " << a[0].toString() << std::endl; }
        done ({});
    });
    opts = opts.withNativeFunction ("pm_state", [this] (const juce::Array<juce::var>& a, Done done) {
        if (a.size()) proc.setState (a[0].toString());
        done ({});
    });
    return opts;
}

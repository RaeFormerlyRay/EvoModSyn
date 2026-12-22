#include "PluginEditor.h"
#include "BinaryData.h"

namespace {
std::vector<std::byte> bytesOf (const char* data, int size) {
    std::vector<std::byte> v ((size_t) size);
    std::memcpy (v.data(), data, (size_t) size);
    return v;
}
juce::var floatsToVar (const std::vector<float>& a) {
    juce::Array<juce::var> out;
    out.ensureStorageAllocated ((int) a.size());
    for (auto f : a) out.add ((double) f);
    return out;
}
}

PatchMindEditor::PatchMindEditor (PatchMindProcessor& p) : AudioProcessorEditor (p), proc (p) {
    web = std::make_unique<juce::WebBrowserComponent> (makeOptions());
    addAndMakeVisible (*web);
    // the rack is drawn at 1280 x 940 and scaled to the window
    setResizable (true, true);
    const double aspect = (double) rackW / rackH;
    if (auto* c = getConstrainer()) {
        c->setFixedAspectRatio (aspect);
        c->setSizeLimits (rackW / 2, rackH / 2, rackW * 2, rackH * 2);
    }
    setSize ((int) (rackW * 0.85), (int) (rackH * 0.85));
    web->goToURL (juce::WebBrowserComponent::getResourceProviderRoot());
    proc.onStateRestored = [this, a = alive] {
        if (*a) web->goToURL (juce::WebBrowserComponent::getResourceProviderRoot());
    };
}

PatchMindEditor::~PatchMindEditor() {
    *alive = false;
    proc.onStateRestored = nullptr;
}

void PatchMindEditor::resized() { web->setBounds (getLocalBounds()); }

juce::WebBrowserComponent::Options PatchMindEditor::makeOptions() {
    using O = juce::WebBrowserComponent::Options;
    auto opts = O {}
        .withBackend (O::Backend::webview2)
        .withWinWebView2Options (O::WinWebView2 {}
            .withUserDataFolder (juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("PatchMindWebView"))
            .withBackgroundColour (juce::Colour (0xff121316)))
        .withNativeIntegrationEnabled()
        .withKeepPageLoadedWhenBrowserIsHidden()
        .withResourceProvider ([this] (const juce::String& url) { return provide (url); });

    // the window is ready: hand it the saved rack (or the starter patch) and the transport mode
    opts = opts.withNativeFunction ("pm_ready", [this] (const juce::Array<juce::var>&, juce::WebBrowserComponent::NativeFunctionCompletion done) {
        auto* o = new juce::DynamicObject();
        o->setProperty ("state", proc.getUiState());
        o->setProperty ("standalone", proc.isStandalone());
        o->setProperty ("hostTransport", proc.hostHasTransport());
        o->setProperty ("freeRun", proc.getFreeRun());
        o->setProperty ("freeBpm", proc.getFreeBpm());
        o->setProperty ("platform", juce::SystemStats::getOperatingSystemName());
        done (juce::var (o));
    });
    // buffer~ ---pmctl writes: knobs, cables, flags, routes, gestures
    opts = opts.withNativeFunction ("pm_poke", [this] (const juce::Array<juce::var>& a, juce::WebBrowserComponent::NativeFunctionCompletion done) {
        if (a.size() >= 3 && a[2].isArray()) proc.pokeControl ((int) a[1], *a[2].getArray(), (int) a[0]);
        done ({});
    });
    // outlet 'state': saved with the project
    opts = opts.withNativeFunction ("pm_state", [this] (const juce::Array<juce::var>& a, juce::WebBrowserComponent::NativeFunctionCompletion done) {
        if (a.size() >= 1) proc.setUiState (a[0].toString());
        done ({});
    });
    // buffer~ replace <path>
    opts = opts.withNativeFunction ("pm_load", [this] (const juce::Array<juce::var>& a, juce::WebBrowserComponent::NativeFunctionCompletion done) {
        if (a.size() >= 2) {
            const int k = (int) a[0];
            proc.loadFile (k, a[1].toString(), [this, k, al = alive] (const PatchMindProcessor::FileInfo& inf) {
                if (*al) sendFileReady (k, inf);
            });
        }
        done ({});
    });
    // opendialog sound
    opts = opts.withNativeFunction ("pm_ask", [this] (const juce::Array<juce::var>&, juce::WebBrowserComponent::NativeFunctionCompletion done) {
        chooser = std::make_unique<juce::FileChooser> ("Load an audio file", juce::File(), proc.formats.getWildcardForAllFormats());
        chooser->launchAsync (juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectFiles,
                              [done] (const juce::FileChooser& fc) { done (fc.getResult().getFullPathName()); });
    });
    // SAVE / LOAD in the toolbar: rack patch files
    opts = opts.withNativeFunction ("pm_save", [this] (const juce::Array<juce::var>& a, juce::WebBrowserComponent::NativeFunctionCompletion done) {
        const auto text = a.size() ? a[0].toString() : juce::String();
        chooser = std::make_unique<juce::FileChooser> ("Save the rack", juce::File::getSpecialLocation (juce::File::userDocumentsDirectory).getChildFile ("rack.json"), "*.json");
        chooser->launchAsync (juce::FileBrowserComponent::saveMode | juce::FileBrowserComponent::warnAboutOverwriting,
                              [done, text] (const juce::FileChooser& fc) {
                                  auto f = fc.getResult();
                                  done (f != juce::File() && f.replaceWithText (text));
                              });
    });
    opts = opts.withNativeFunction ("pm_open", [this] (const juce::Array<juce::var>&, juce::WebBrowserComponent::NativeFunctionCompletion done) {
        chooser = std::make_unique<juce::FileChooser> ("Load a rack", juce::File(), "*.json;*.pmrack");
        chooser->launchAsync (juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectFiles,
                              [done] (const juce::FileChooser& fc) {
                                  auto f = fc.getResult();
                                  done (f.existsAsFile() ? f.loadFileAsString() : juce::String());
                              });
    });
    // a file dropped on the window: the page only sees its bytes, so they arrive in base64 chunks
    opts = opts.withNativeFunction ("pm_upload", [this] (const juce::Array<juce::var>& a, juce::WebBrowserComponent::NativeFunctionCompletion done) {
        if (a.size() < 4) { done ({}); return; }
        const auto id = a[0].toString(), name = juce::File::createLegalFileName (a[1].toString());
        auto it = uploads.find (id);
        if (it == uploads.end()) {
            auto dir = proc.droppedFilesFolder();
            dir.createDirectory();
            auto f = dir.getChildFile (name);
            f.deleteFile();
            it = uploads.emplace (id, f).first;
        }
        juce::MemoryOutputStream mo;
        juce::Base64::convertFromBase64 (mo, a[2].toString());
        it->second.appendData (mo.getData(), mo.getDataSize());
        juce::var res;
        if ((bool) a[3]) { res = it->second.getFullPathName(); uploads.erase (it); }
        done (res);
    });
    // the overview, BPM envelope and CDJ bands of what buffer k holds now
    opts = opts.withNativeFunction ("pm_analyze", [this] (const juce::Array<juce::var>& a, juce::WebBrowserComponent::NativeFunctionCompletion done) {
        if (a.size() < 4) { done ({}); return; }
        const auto r = proc.analyse ((int) a[0], (int) a[1], (double) a[2], (bool) a[3]);
        auto* o = new juce::DynamicObject();
        o->setProperty ("hop", r.hop);
        o->setProperty ("peaks", floatsToVar (r.peaks));
        o->setProperty ("env", floatsToVar (r.env));
        o->setProperty ("lo", floatsToVar (r.lo));
        o->setProperty ("mi", floatsToVar (r.mi));
        o->setProperty ("hi", floatsToVar (r.hi));
        done (juce::var (o));
    });
    // buffer~ size <ms> (CDJ REC makes room for a take)
    opts = opts.withNativeFunction ("pm_size", [this] (const juce::Array<juce::var>& a, juce::WebBrowserComponent::NativeFunctionCompletion done) {
        if (a.size() < 2) { done ({}); return; }
        auto* o = new juce::DynamicObject();
        o->setProperty ("n", proc.resizeBuffer ((int) a[0], (double) a[1]));
        o->setProperty ("sr", proc.getEngineRate());
        done (juce::var (o));
    });
    // standalone: the free-running transport
    opts = opts.withNativeFunction ("pm_transport", [this] (const juce::Array<juce::var>& a, juce::WebBrowserComponent::NativeFunctionCompletion done) {
        if (a.size() >= 2) proc.setFreeTransport ((bool) a[0], (double) a[1]);
        done ({});
    });
    return opts;
}

void PatchMindEditor::sendFileReady (int k, const PatchMindProcessor::FileInfo& inf) {
    auto* o = new juce::DynamicObject();
    o->setProperty ("k", k);
    o->setProperty ("path", inf.path);
    o->setProperty ("ok", inf.loaded);
    o->setProperty ("error", inf.error);
    o->setProperty ("n", inf.n);
    o->setProperty ("ch", inf.ch);
    o->setProperty ("sr", inf.sr);
    web->emitEventIfBrowserIsVisible ("pm_fileready", juce::var (o));
}

std::optional<juce::WebBrowserComponent::Resource> PatchMindEditor::provide (const juce::String& url) {
    auto path = url.upToFirstOccurrenceOf ("?", false, false).trimCharactersAtStart ("/");
    if (path.isEmpty()) path = "index.html";
    if (path == "snap") return juce::WebBrowserComponent::Resource { proc.snapshot(), "application/octet-stream" };
    struct F { const char* name; const char* data; int size; const char* mime; };
    const F files[] = {
        { "index.html", BinaryData::index_html, BinaryData::index_htmlSize, "text/html; charset=utf-8" },
        { "shim.js", BinaryData::shim_js, BinaryData::shim_jsSize, "text/javascript; charset=utf-8" },
        { "host.js", BinaryData::host_js, BinaryData::host_jsSize, "text/javascript; charset=utf-8" },
        { "rack_ui.js", BinaryData::rack_ui_js, BinaryData::rack_ui_jsSize, "text/javascript; charset=utf-8" },
    };
    for (auto& f : files)
        if (path == f.name) return juce::WebBrowserComponent::Resource { bytesOf (f.data, f.size), f.mime };
    return std::nullopt;
}

# PatchMind Rack as a VST3 / AU plugin

The Max for Live rack (`ableton/`) as a plugin that loads in any DAW, plus a
standalone app. Builds of the latest version are on the repository's
**vst-latest** release (see `INSTALL.txt` for where the files go).

## How it is made

Nothing here is a second copy of the rack. The build generates the plugin from
the Max device's own sources, so every change to the rack reaches the plugin:

* **Engine.** `gen2cpp.py` takes the flattened gen~ code that `ableton/build.py`
  puts into the device and translates it into one C++ struct
  (`rack_engine.h`), with gen~'s operators in `Source/gen_runtime.h`. The
  plugin runs it one sample at a time, feeding the host's MIDI into the same
  control-buffer ring and the host's transport in as the bar phase, exactly as
  the Max patcher does.
* **Window.** The jsui script (`rack_ui.js`) runs unchanged in a web view.
  `web/shim.js` maps mgraphics onto a canvas, and `web/host.js` stands in for
  Max: buffer~ reads and writes go to the plugin, `outlet()` messages become
  file dialogs and state saving, and mouse events become jsui's
  onclick / ondrag / ondblclick / onidle / onwheel.
* **Starter patch.** `tools/make_default.js` runs the window script headless to
  capture the starter patch, so a new plugin plays before its window is open.
  The FX plugin opens on the "Live Granular Cloud" preset.
* **State.** The project saves the window's state list (like the Max device's
  pattr) and the control buffer itself, so a project plays on load without
  opening the window. File paths are saved and reloaded.

## Differences from the Max device

* There are no separate MIDI Send / Audio Send devices: plugins cannot reach
  each other across tracks. MIDI channels 2-9 stand in for SEND 1-8, and audio
  comes in through the FX plugin's input (BUS 1) and sidechain inputs BUS 2-4.
* The 8 macros are plugin parameters instead of Live dials.
* Dropping a file on the window copies it into the user's PatchMind
  "Dropped Audio" folder first (a web view can read a dropped file but not its
  path). Clicking a module's screen opens a normal file dialog.
* VST3 and AU only: VST2 cannot be built any more (Steinberg withdrew its SDK),
  and there is no AAX build for Pro Tools.

## Building

Needs CMake 3.22+, a C++20 compiler, Python 3 and Node. JUCE is fetched.

    cmake -S ableton/vst -B build -DCMAKE_BUILD_TYPE=Release
    cmake --build build --config Release --target PatchMindRack_All PatchMindRackFX_All

Linux also needs the webkit2gtk-4.1, GTK 3, ALSA, X11 and freetype dev
packages; Windows needs the Microsoft.Web.WebView2 NuGet package (see
`.github/workflows/vst.yml`, which builds all three systems).

## Tests

* `node tests/equiv.js build/pm_engine_test` (after building the
  `pm_engine_test` target) plays a basic patch, the file modules and every
  factory preset through both the C++ engine and `ableton/tests/gensim.js`,
  and checks they produce the same samples.
* `pm_host_test <plugin.vst3> [seconds]` (in `build/pm_host_test_artefacts/`) loads a built VST3 like a DAW,
  plays MIDI, checks the sound, round-trips the state into a second instance,
  and with a number of seconds opens the rack window.
* `node tests/web_test.js build/generated` runs the window glue in Chromium
  against a stand-in for the plugin: startup, knobs, state, presets, dialogs
  and file loading.

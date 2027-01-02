# PatchMind as a VST3 / AU / standalone plugin: the browser version's own page (interface and modules) in a web view,
# its sound computed by the native engine in engine/.
#
#   cmake -B build -DCMAKE_BUILD_TYPE=Release
#   cmake --build build --config Release
#
# Needs python3 (to pack the page) and fetches JUCE; pass -DPM_JUCE_DIR=/path/to/JUCE to use a local copy instead.
cmake_minimum_required (VERSION 3.22)
project (PatchMind VERSION 2.0.0 LANGUAGES C CXX)

set (CMAKE_CXX_STANDARD 20)
set (CMAKE_CXX_STANDARD_REQUIRED ON)
set (CMAKE_OSX_DEPLOYMENT_TARGET "11.0" CACHE STRING "")
if (APPLE AND NOT CMAKE_OSX_ARCHITECTURES)
    set (CMAKE_OSX_ARCHITECTURES "arm64;x86_64" CACHE STRING "" FORCE)
endif ()

set (PM_JUCE_DIR "" CACHE PATH "A local JUCE checkout (otherwise it is downloaded)")
if (PM_JUCE_DIR)
    add_subdirectory ("${PM_JUCE_DIR}" juce)
else ()
    include (FetchContent)
    FetchContent_Declare (JUCE GIT_REPOSITORY https://github.com/juce-framework/JUCE.git GIT_TAG 9.0.7 GIT_SHALLOW TRUE)
    FetchContent_MakeAvailable (JUCE)
endif ()

# Windows: the page's web view starts in the hidden window and moves into the plugin window when it opens. JUCE
# leaves WebView2 drawing into the window it was made in, so the plugin window stayed white while the page played.
# Patched so the view follows its component to a new window.
set (_pm_jw "${PM_JUCE_DIR}")
if (NOT _pm_jw)
    set (_pm_jw "${juce_SOURCE_DIR}")
endif ()
set (_pm_wv2 "${_pm_jw}/modules/juce_gui_extra/native/juce_WebBrowserComponent_windows.cpp")
if (EXISTS "${_pm_wv2}")
    file (READ "${_pm_wv2}" _pm_src)
    if (NOT _pm_src MATCHES "PatchMind: follow the window")
        set (_pm_anchor "    void componentPeerChanged() override\n    {\n        componentMovedOrResized (true, true);\n    }")
        set (_pm_add "    void componentPeerChanged() override\n    {\n        // PatchMind: follow the window when the component moves to another one\n        if (webViewController != nullptr)\n            if (auto* peer = getPeer())\n            {\n                webViewController->put_ParentWindow ((HWND) peer->getNativeHandle());\n                webViewController->NotifyParentWindowPositionChanged();\n                setControlVisible (owner.isShowing());\n            }\n        componentMovedOrResized (true, true);\n    }")
        string (REPLACE "${_pm_anchor}" "${_pm_add}" _pm_new "${_pm_src}")
        if (_pm_new STREQUAL _pm_src)
            message (WARNING "PatchMind: could not patch ${_pm_wv2}; the plugin window may stay white on Windows")
        else ()
            file (WRITE "${_pm_wv2}" "${_pm_new}")
        endif ()
    endif ()
endif ()

# macOS: WebKit slows a web view that is not on screen (the plugin window closed, or a host that never opens it) to
# about one call a second, so the page's notes and changes reach the engine a second late and short notes vanish.
# The page is the instrument here, so its web view is told never to slow down. (JUCE has no option for it.)
set (_pm_juce "${PM_JUCE_DIR}")
if (NOT _pm_juce)
    set (_pm_juce "${juce_SOURCE_DIR}")
endif ()
set (_pm_wk "${_pm_juce}/modules/juce_gui_extra/native/juce_WebBrowserComponent_mac.mm")
if (EXISTS "${_pm_wk}")
    file (READ "${_pm_wk}" _pm_src)
    if (NOT _pm_src MATCHES "PatchMind: never throttled")
        set (_pm_anchor "[preferences setValue:@(true) forKey:@\"javaScriptCanAccessClipboard\"];")
        set (_pm_add "${_pm_anchor}\n        // PatchMind: never throttled when hidden\n        @try { [preferences setValue:@(false) forKey:@\"hiddenPageDOMTimerThrottlingEnabled\"]; [preferences setValue:@(false) forKey:@\"pageVisibilityBasedProcessSuppressionEnabled\"]; } @catch (NSException*) {}\n        if (@available (macOS 14.0, *)) [preferences setInactiveSchedulingPolicy:WKInactiveSchedulingPolicyNone];")
        string (REPLACE "${_pm_anchor}" "${_pm_add}" _pm_new "${_pm_src}")
        if (_pm_new STREQUAL _pm_src)
            message (WARNING "PatchMind: could not patch ${_pm_wk}; the page may lag while the plugin window is closed on macOS")
        else ()
            file (WRITE "${_pm_wk}" "${_pm_new}")
        endif ()
    endif ()
endif ()
find_package (Python3 REQUIRED COMPONENTS Interpreter)

set (ROOT "${CMAKE_CURRENT_SOURCE_DIR}/..")
set (GEN "${CMAKE_CURRENT_BINARY_DIR}/generated")

# ---- the page, packed into one zip
file (GLOB_RECURSE PM_PAGE CONFIGURE_DEPENDS "${ROOT}/src/*" "${ROOT}/assets/*" "${ROOT}/samples/*" "${CMAKE_CURRENT_SOURCE_DIR}/web/*")
add_custom_command (OUTPUT "${GEN}/web.zip"
    COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/tools/pack_web.py" "${ROOT}" "${GEN}/web.zip"
    DEPENDS ${PM_PAGE} "${ROOT}/index.html" "${CMAKE_CURRENT_SOURCE_DIR}/tools/pack_web.py"
    COMMENT "Packing the page" VERBATIM)
add_custom_target (pm_page DEPENDS "${GEN}/web.zip")
juce_add_binary_data (pm_web SOURCES "${GEN}/web.zip")
add_dependencies (pm_web pm_page)
set_target_properties (pm_web PROPERTIES POSITION_INDEPENDENT_CODE ON)

# ---- the engine (no JUCE in it)
file (GLOB PM_ENGINE CONFIGURE_DEPENDS engine/*.cpp engine/proc/*.cpp)
add_library (pm_engine STATIC ${PM_ENGINE})
target_include_directories (pm_engine PUBLIC engine)
set_target_properties (pm_engine PROPERTIES POSITION_INDEPENDENT_CODE ON)
if (MSVC)
    target_compile_options (pm_engine PRIVATE /O2 /fp:precise /bigobj)
    target_compile_definitions (pm_engine PUBLIC _USE_MATH_DEFINES)
else ()
    target_compile_options (pm_engine PRIVATE -O2 -fno-fast-math)
endif ()
# worklet processors register themselves from static objects: keep them all
if (MSVC)
    set (PM_ENGINE_LINK "$<LINK_LIBRARY:WHOLE_ARCHIVE,pm_engine>")
else ()
    set (PM_ENGINE_LINK "$<LINK_LIBRARY:WHOLE_ARCHIVE,pm_engine>")
endif ()

function (pm_plugin target name code is_effect formats)
    if (is_effect)
        set (synth FALSE)
        set (vst3cat Fx)
        set (aumain kAudioUnitType_MusicEffect)
    else ()
        set (synth TRUE)
        set (vst3cat Instrument Synth)
        set (aumain kAudioUnitType_MusicDevice)
    endif ()
    juce_add_plugin (${target}
        PRODUCT_NAME "${name}" COMPANY_NAME "PatchMind" BUNDLE_ID "com.patchmind.${target}"
        PLUGIN_MANUFACTURER_CODE Pmnd PLUGIN_CODE ${code} FORMATS ${formats}
        IS_SYNTH ${synth} NEEDS_MIDI_INPUT TRUE NEEDS_MIDI_OUTPUT FALSE IS_MIDI_EFFECT FALSE
        EDITOR_WANTS_KEYBOARD_FOCUS TRUE NEEDS_WEB_BROWSER TRUE NEEDS_WEBVIEW2 TRUE
        VST3_CATEGORIES ${vst3cat} AU_MAIN_TYPE ${aumain} COPY_PLUGIN_AFTER_BUILD FALSE)
    juce_generate_juce_header (${target})
    target_sources (${target} PRIVATE Source/Processor.cpp Source/Editor.cpp Source/PageHost.cpp)
    target_compile_definitions (${target} PUBLIC
        PM_IS_EFFECT=${is_effect} JUCE_WEB_BROWSER=1 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0
        JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING=1 JUCE_DISPLAY_SPLASH_SCREEN=0 JUCE_MODAL_LOOPS_PERMITTED=1)
    target_link_libraries (${target} PRIVATE ${PM_ENGINE_LINK} pm_web
        juce::juce_audio_utils juce::juce_gui_extra
        PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_warning_flags)
endfunction ()

set (PM_FORMATS VST3 Standalone)
set (PM_FX_FORMATS VST3)
if (APPLE)
    list (APPEND PM_FORMATS AU)
    list (APPEND PM_FX_FORMATS AU)
endif ()
pm_plugin (PatchMind "PatchMind" Pmw1 0 "${PM_FORMATS}")
pm_plugin (PatchMindFX "PatchMind FX" Pmw2 1 "${PM_FX_FORMATS}")

# ---- tests
add_executable (wa_render tests/wa_render.cpp)
target_link_libraries (wa_render PRIVATE ${PM_ENGINE_LINK})

# a minimal DAW stand-in that loads the built VST3 and checks it end to end (tests/host_test.cpp)
juce_add_console_app (pm_host_test PRODUCT_NAME "pm_host_test")
target_sources (pm_host_test PRIVATE tests/host_test.cpp)
target_compile_definitions (pm_host_test PRIVATE JUCE_MODAL_LOOPS_PERMITTED=1 JUCE_PLUGINHOST_VST3=1 JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0)
target_link_libraries (pm_host_test PRIVATE juce::juce_audio_processors juce::juce_gui_extra juce::juce_audio_formats
    juce::juce_recommended_config_flags juce::juce_recommended_warning_flags)
set_target_properties (pm_host_test PROPERTIES EXCLUDE_FROM_ALL TRUE)

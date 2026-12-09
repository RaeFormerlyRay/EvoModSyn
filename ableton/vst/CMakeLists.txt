# PatchMind Rack as a VST3 / AU / standalone plugin.
#
#   cmake -B build -DCMAKE_BUILD_TYPE=Release
#   cmake --build build --config Release
#
# Needs python3 and node (they generate the engine and the starter patch from
# the Max device's sources) and fetches JUCE. Pass -DPM_JUCE_DIR=/path/to/JUCE
# to use a local copy instead.
cmake_minimum_required (VERSION 3.22)
project (PatchMindRack VERSION 1.0.0 LANGUAGES C CXX)

set (CMAKE_CXX_STANDARD 20)
set (CMAKE_CXX_STANDARD_REQUIRED ON)
set (CMAKE_OSX_DEPLOYMENT_TARGET "11.0" CACHE STRING "")
if (APPLE AND NOT CMAKE_OSX_ARCHITECTURES)
    set (CMAKE_OSX_ARCHITECTURES "arm64;x86_64" CACHE STRING "" FORCE)
endif ()
set_property (GLOBAL PROPERTY USE_FOLDERS ON)

set (PM_JUCE_DIR "" CACHE PATH "A local JUCE checkout (otherwise it is downloaded)")
if (PM_JUCE_DIR)
    add_subdirectory ("${PM_JUCE_DIR}" juce)
else ()
    include (FetchContent)
    FetchContent_Declare (JUCE
        GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
        GIT_TAG 9.0.7
        GIT_SHALLOW TRUE)
    FetchContent_MakeAvailable (JUCE)
endif ()

find_package (Python3 REQUIRED COMPONENTS Interpreter)
find_program (NODE node REQUIRED)

# ---- generated from the Max device's sources: the C++ engine, layout constants,
# the rack window script and the starter patch
set (ABL "${CMAKE_CURRENT_SOURCE_DIR}/..")
set (GEN "${CMAKE_CURRENT_BINARY_DIR}/generated")
file (GLOB PM_GEN_INPUTS CONFIGURE_DEPENDS
    "${ABL}/dsp/*.genexpr" "${ABL}/ui/*.js" "${ABL}/*.py" "${ABL}/tools/presets.py")
add_custom_command (
    OUTPUT "${GEN}/rack_engine.h" "${GEN}/rack_catalog.h" "${GEN}/rack_ui.js" "${GEN}/default_state.h" "${GEN}/default_state_fx.h"
    COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/gen2cpp.py" "${GEN}"
    COMMAND "${NODE}" "${CMAKE_CURRENT_SOURCE_DIR}/tools/make_default.js" "${GEN}/rack_ui.js" "${GEN}/default_state.h"
    COMMAND "${NODE}" "${CMAKE_CURRENT_SOURCE_DIR}/tools/make_default.js" "${GEN}/rack_ui.js" "${GEN}/default_state_fx.h" "Live Granular Cloud"
    DEPENDS ${PM_GEN_INPUTS} "${CMAKE_CURRENT_SOURCE_DIR}/gen2cpp.py" "${CMAKE_CURRENT_SOURCE_DIR}/tools/make_default.js"
    COMMENT "Generating the rack engine from the gen~ code"
    VERBATIM)
add_custom_target (pm_generated DEPENDS "${GEN}/rack_engine.h" "${GEN}/rack_catalog.h" "${GEN}/rack_ui.js" "${GEN}/default_state.h" "${GEN}/default_state_fx.h")

# the engine: one big generated function, built once for both plugins
add_library (pm_engine STATIC Source/Engine.cpp)
add_dependencies (pm_engine pm_generated)
target_include_directories (pm_engine PUBLIC Source "${GEN}")
set_target_properties (pm_engine PROPERTIES POSITION_INDEPENDENT_CODE ON)
if (MSVC)
    target_compile_options (pm_engine PRIVATE /bigobj /O2 /fp:precise)
else ()
    target_compile_options (pm_engine PRIVATE -O2 -fno-fast-math)
endif ()

# the rack window: web page + the jsui script
juce_add_binary_data (pm_web SOURCES
    web/index.html web/shim.js web/host.js "${GEN}/rack_ui.js")
add_dependencies (pm_web pm_generated)
set_target_properties (pm_web PROPERTIES POSITION_INDEPENDENT_CODE ON)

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
        PRODUCT_NAME "${name}"
        COMPANY_NAME "PatchMind"
        BUNDLE_ID "com.patchmind.${target}"
        PLUGIN_MANUFACTURER_CODE Pmnd
        PLUGIN_CODE ${code}
        FORMATS ${formats}
        IS_SYNTH ${synth}
        NEEDS_MIDI_INPUT TRUE
        NEEDS_MIDI_OUTPUT FALSE
        IS_MIDI_EFFECT FALSE
        EDITOR_WANTS_KEYBOARD_FOCUS FALSE
        NEEDS_WEB_BROWSER TRUE
        NEEDS_WEBVIEW2 TRUE
        VST3_CATEGORIES ${vst3cat}
        AU_MAIN_TYPE ${aumain}
        COPY_PLUGIN_AFTER_BUILD FALSE)
    target_sources (${target} PRIVATE Source/PluginProcessor.cpp Source/PluginEditor.cpp)
    target_include_directories (${target} PRIVATE Source "${GEN}")
    add_dependencies (${target} pm_generated)
    target_compile_definitions (${target} PUBLIC
        PM_IS_EFFECT=${is_effect}
        JUCE_WEB_BROWSER=1
        JUCE_USE_CURL=0
        JUCE_VST3_CAN_REPLACE_VST2=0
        JUCE_USE_MP3AUDIOFORMAT=1
        JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING=1
        JUCE_DISPLAY_SPLASH_SCREEN=0)
    target_link_libraries (${target} PRIVATE
        pm_engine pm_web
        juce::juce_audio_utils juce::juce_audio_formats juce::juce_gui_extra
        PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_lto_flags juce::juce_recommended_warning_flags)
endfunction ()

set (PM_FORMATS VST3 Standalone)
if (APPLE)
    list (APPEND PM_FORMATS AU)
endif ()
pm_plugin (PatchMindRack "PatchMind Rack" Pmrk 0 "${PM_FORMATS}")
set (PM_FX_FORMATS VST3)
if (APPLE)
    list (APPEND PM_FX_FORMATS AU)
endif ()
pm_plugin (PatchMindRackFX "PatchMind Rack FX" Pmfx 1 "${PM_FX_FORMATS}")

# offline engine runner for tests/equiv.js (gen~ semantics check against the simulator)
add_executable (pm_engine_test tests/engine_main.cpp)
add_dependencies (pm_engine_test pm_generated)
target_include_directories (pm_engine_test PRIVATE Source "${GEN}")
target_compile_definitions (pm_engine_test PRIVATE PM_GENSIM_NOISE=1)
set_target_properties (pm_engine_test PROPERTIES EXCLUDE_FROM_ALL TRUE)

# a minimal DAW stand-in that loads the built VST3 and checks it (tests/host_test.cpp)
juce_add_console_app (pm_host_test PRODUCT_NAME "pm_host_test")
target_sources (pm_host_test PRIVATE tests/host_test.cpp)
target_compile_definitions (pm_host_test PRIVATE JUCE_MODAL_LOOPS_PERMITTED=1 JUCE_PLUGINHOST_VST3=1 JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0)
target_link_libraries (pm_host_test PRIVATE juce::juce_audio_processors juce::juce_gui_extra juce::juce_audio_utils
    PUBLIC juce::juce_recommended_config_flags)
set_target_properties (pm_host_test PROPERTIES EXCLUDE_FROM_ALL TRUE)

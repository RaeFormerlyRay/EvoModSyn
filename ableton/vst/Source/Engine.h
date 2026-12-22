// The rack DSP behind a small interface, so the big generated engine compiles
// in its own translation unit (Engine.cpp) and nothing else rebuilds with it.
#pragma once
#include "gen_runtime.h"
#include <memory>

struct PmEngine {
    virtual ~PmEngine() = default;
    virtual void setSampleRate (double sr) = 0;   // also clears the DSP state, like a gen~ recompile
    virtual void clearState() = 0;
    virtual void setControl (GenBuf ctl, GenBuf mon) = 0;
    virtual void setFile (int k, GenBufF buf) = 0;
    // one sample: phase = bar phase 0..1, in = the four stereo buses (8 values)
    virtual void tick (double phase, const double* in, double& outL, double& outR) = 0;

    static std::unique_ptr<PmEngine> create();
};

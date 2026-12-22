#include "Engine.h"
#include "rack_engine.h"
#include "rack_catalog.h"

namespace {
struct RackEngineImpl final : PmEngine {
    RackEngine e;
    void setSampleRate (double sr) override { e.samplerate = sr; e.clearState(); }
    void clearState() override { e.clearState(); }
    void setControl (GenBuf ctl, GenBuf mon) override { e.ctl = ctl; e.mon = mon; }
    void setFile (int k, GenBufF b) override {
        GenBufF* f[] = { &e.f0, &e.f1, &e.f2, &e.f3, &e.f4 };
        static_assert (pmcat::NFILES == 5, "update the file buffer list for a new NFILES");
        if (k >= 0 && k < pmcat::NFILES) *f[k] = b;
    }
    void tick (double phase, const double* in, double& l, double& r) override {
        e.tick (phase, in[0], in[1], in[2], in[3], in[4], in[5], in[6], in[7], l, r);
    }
};
}

std::unique_ptr<PmEngine> PmEngine::create() { return std::make_unique<RackEngineImpl>(); }

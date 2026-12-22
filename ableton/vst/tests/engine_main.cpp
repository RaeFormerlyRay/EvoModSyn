// Offline runner for the generated RackEngine, driven by a scenario on stdin
// (written by equiv.js). Writes the stereo output as raw float64 to stdout.
//   SR <rate>          sample rate (first line)
//   F <k> <n> <ch>     a file buffer k of n frames: a test tone (equiv.js makes the same)
//   W <index> <value>  write the control buffer
//   B <samples> <run>  run samples (phase advances at 120 BPM while run=1), Live-like audio on every input
#include "rack_engine.h"
#include "rack_catalog.h"
#include <cstdio>
#include <cstring>
#include <memory>
#include <vector>

int main() {
    auto e = std::make_unique<RackEngine>();
    std::vector<double> ctl (pmcat::CTL_SIZE, 0.0), mon (pmcat::MON_SIZE, 0.0);
    std::vector<std::vector<float>> files (pmcat::NFILES);
    e->ctl = { ctl.data(), pmcat::CTL_SIZE, 1 };
    e->mon = { mon.data(), pmcat::MON_SIZE, 1 };
    GenBufF* fb[] = { &e->f0, &e->f1, &e->f2, &e->f3, &e->f4 };
    double phase = 0, t0 = 0;
    long tot = 0;
    char cmd[8];
    std::vector<double> out;
    while (std::scanf ("%7s", cmd) == 1) {
        if (! std::strcmp (cmd, "SR")) { double sr; std::scanf ("%lf", &sr); e->samplerate = sr; e->clearState(); }
        else if (! std::strcmp (cmd, "W")) { long i; double v; std::scanf ("%ld %lf", &i, &v); ctl[(size_t) i] = v; }
        else if (! std::strcmp (cmd, "F")) {
            int k, n, ch; std::scanf ("%d %d %d", &k, &n, &ch);
            files[k].assign ((size_t) n * ch, 0.0f);
            for (int c = 0; c < ch; c++)
                for (int i = 0; i < n; i++) files[k][(size_t) c * n + i] = (float) (0.5 * std::sin (2 * M_PI * 220 * i / 44100.0) * (c ? 0.8 : 1.0));
            *fb[k] = { files[k].data(), n, ch };
        }
        else if (! std::strcmp (cmd, "B")) {
            long n; int run; std::scanf ("%ld %d", &n, &run);
            ctl[pmcat::RUN] = run;
            for (long i = 0; i < n; i++, tot++) {
                if (run) { phase += 120.0 / 240.0 / e->samplerate; if (phase >= 1) phase -= 1; }
                double t = tot / e->samplerate;
                double env = std::exp (-std::fmod (t * 4, 1.0) * 3);
                double x = 0.3 * env * (std::sin (2 * M_PI * 196 * t) + 0.6 * std::sin (2 * M_PI * 293.7 * t) + 0.3 * (std::fmod (t * 110, 1.0) - 0.5));
                double l, r;
                e->tick (phase, x, x, x, x, x, x, x, x, l, r);
                out.push_back (l); out.push_back (r);
            }
        }
    }
    (void) t0;
    std::fwrite (out.data(), sizeof (double), out.size(), stdout);
    return 0;
}

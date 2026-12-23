// wa_osc.cpp: OscillatorNode and PeriodicWave, band-limited the way browsers do it (tables with fewer partials for
// higher notes, read with linear interpolation, and a crossfade between neighbouring tables).
#include <algorithm>
#include <mutex>
#include "wa.h"
#include "wa_fft.h"
#include "wa_json.h"

namespace wa {

struct PeriodicWave {
  static constexpr int N = 4096, PER_OCT = 3, OCTS = 11, T = PER_OCT * OCTS + 1;  // the richest table holds N/2 partials
  std::vector<std::vector<float>> tab;  // tab[k] holds partials up to maxPartials(k)
  static double maxPartials(int k) { return (N / 2) * std::pow(2.0, -(double)k / PER_OCT); }
  void build(std::vector<float> re, std::vector<float> im, bool normalise) {
    const int H = N / 2; re.resize(H, 0.0f); im.resize(H, 0.0f);
    FFT fft(N); std::vector<std::complex<float>> x(N);
    tab.assign(T, std::vector<float>(N + 1));
    float scale = 1;
    for (int k = 0; k < T; k++) {
      const int lim = std::max(1, (int)maxPartials(k));
      std::fill(x.begin(), x.end(), std::complex<float>(0, 0));
      // x(t) = sum a_n cos(2 pi n t) + b_n sin(2 pi n t): an inverse transform with X[n] = (a_n - i b_n)/2 and its mirror
      for (int n = 1; n < H && n <= lim; n++) { x[n] = std::complex<float>(re[n], -im[n]) * 0.5f; x[N - n] = std::conj(x[n]); }
      fft.run(x.data(), true);
      for (int i = 0; i < N; i++) tab[k][i] = x[i].real();
      if (k == 0 && normalise) { float m = 0; for (int i = 0; i < N; i++) m = std::max(m, std::fabs(tab[0][i])); scale = m > 0 ? 1 / m : 1; }
    }
    for (auto& t : tab) { for (int i = 0; i < N; i++) t[i] *= scale; t[N] = t[0]; }
  }
};

PeriodicWavePtr makePeriodicWave(const std::vector<float>& re, const std::vector<float>& im, bool normalise) {
  auto w = std::make_shared<PeriodicWave>(); w->build(re, im, normalise); return w;
}

PeriodicWavePtr builtinWave(int type) {
  static PeriodicWavePtr cache[4]; static std::mutex m; std::lock_guard<std::mutex> g(m);
  if (cache[type]) return cache[type];
  const int H = PeriodicWave::N / 2; std::vector<float> re(H, 0.0f), im(H, 0.0f);
  for (int n = 1; n < H; n++) {
    const double pn = M_PI * n;
    switch (type) {
      case 0: im[n] = n == 1 ? 1.0f : 0.0f; break;
      case 1: im[n] = (float)(2.0 / pn * (1 - std::pow(-1.0, n))); break;              // square
      case 2: im[n] = (float)(std::pow(-1.0, n + 1) * 2.0 / pn); break;                // sawtooth
      case 3: im[n] = (float)(8 * std::sin(pn / 2) / (pn * pn)); break;                // triangle
    }
  }
  cache[type] = makePeriodicWave(re, im, type != 0);
  return cache[type];
}

struct OscillatorNode : Node {
  Param *freq, *det; PeriodicWavePtr wave; double phase = 0; double startT = -1, stopT = 1e300; bool ended = false;
  OscillatorNode() { setup(0, 1); isSource = true; freq = addParam("frequency", 440, -24000, 24000); det = addParam("detune", 0, -153600, 153600); wave = builtinWave(0); }
  void setData(const std::string& k, std::shared_ptr<void> d) override {
    if (k == "type") { std::string s = d ? *std::static_pointer_cast<std::string>(d) : ""; int t = s == "square" ? 1 : s == "sawtooth" ? 2 : s == "triangle" ? 3 : s == "sine" ? 0 : -1; if (t >= 0) wave = builtinWave(t); }
    if (k == "periodicWave" && d) wave = std::static_pointer_cast<PeriodicWave>(d);
  }
  void start(double when, double, double) override { if (startT < 0) startT = std::max(0.0, when); }
  void stop(double when) override { if (startT >= 0) stopT = std::max(0.0, when); }
  bool finished() const override { return ended || (startT >= 0 && stopT <= cx->now()); }
  bool active(int n) const override { return startT >= 0 && std::ceil(startT * cx->sampleRate - 1e-9) < (double)cx->frame.load(std::memory_order_relaxed) + n; }
  void process(int n) override {
    Bus& o = out[0]; o.setChannels(1);
    if (startT < 0 || ended) { o.zero(n); return; }
    const double sr = cx->sampleRate; const int64_t f0 = cx->frame.load(std::memory_order_relaxed);
    const double s = std::ceil(startT * sr - 1e-9) - (double)f0, e = std::ceil(stopT * sr - 1e-9) - (double)f0;
    if (e <= 0) { ended = true; o.zero(n); return; }
    const int a = (int)std::max(0.0, std::min((double)n, s)), b = (int)std::max(0.0, std::min((double)n, e));
    if (b <= a) { o.zero(n); return; }
    o.silent = false; float* y = o[0]; const PeriodicWave& W = *wave; const double nyq = sr / 2;
    for (int i = 0; i < a; i++) y[i] = 0;
    const bool flat = freq->constant && det->constant;
    double f = 0, inc = 0; int t0 = 0; float mix = 0;
    auto choose = [&](double fr) {
      f = std::max(-nyq, std::min(nyq, fr)); inc = f / sr * PeriodicWave::N;
      const double af = std::fabs(f) < 1 ? 1 : std::fabs(f), allowed = nyq / af;  // partials below Nyquist
      double k = std::log2((PeriodicWave::N / 2) / std::max(1.0, allowed)) * PeriodicWave::PER_OCT + 1; if (k < 0) k = 0;  // one range up, as Chromium does, so no partial reaches Nyquist
      if (k >= PeriodicWave::T - 1) { t0 = PeriodicWave::T - 2; mix = 1; } else { t0 = (int)k; mix = (float)(k - t0); }
    };
    if (flat) choose(freq->values[0] * std::pow(2.0, det->values[0] / 1200.0));
    const float* A0 = nullptr; const float* A1 = nullptr;
    for (int i = a; i < b; i++) {
      if (!flat || i == a) { if (!flat) choose(freq->values[i] * (det->values[i] == 0 ? 1.0 : std::pow(2.0, det->values[i] / 1200.0))); A0 = W.tab[t0].data(); A1 = W.tab[t0 + 1].data(); }
      const int k = (int)phase; const float fr = (float)(phase - k);
      const float v0 = A0[k] + (A0[k + 1] - A0[k]) * fr, v1 = A1[k] + (A1[k + 1] - A1[k]) * fr;
      y[i] = v0 + (v1 - v0) * mix;
      phase += inc; if (phase >= PeriodicWave::N) phase -= PeriodicWave::N * std::floor(phase / PeriodicWave::N); else if (phase < 0) phase += PeriodicWave::N * std::ceil(-phase / PeriodicWave::N); if (phase >= PeriodicWave::N) phase = 0;
    }
    for (int i = b; i < n; i++) y[i] = 0;
    if (b < n && e <= n) ended = true;
  }
};

Node* makeOscillator() { return new OscillatorNode(); }

}  // namespace wa

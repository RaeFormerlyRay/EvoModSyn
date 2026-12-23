// wa_nodes.cpp: the Web Audio node types, following the specification (and Chromium where the specification leaves room).
#include <algorithm>
#include <cstring>
#include "wa.h"
#include "wa_json.h"

namespace wa {

static inline std::string strOf(const std::shared_ptr<void>& d) { return d ? *std::static_pointer_cast<std::string>(d) : std::string(); }

// ---------------------------------------------------------------- sources: start, stop, ended
struct SourceNode : Node {
  double startT = -1, stopT = 1e300; bool ended = false;
  SourceNode() { isSource = true; }
  void start(double when, double, double) override { if (startT < 0) startT = std::max(0.0, when); }
  void stop(double when) override { if (startT >= 0) stopT = std::max(0.0, when); }
  bool finished() const override { return ended || (startT >= 0 && stopT <= cx->now()); }
  bool active(int n) const override { return startT >= 0 && std::ceil(startT * cx->sampleRate - 1e-9) < (double)cx->frame.load(std::memory_order_relaxed) + n; }
  // the part of this block in which the source plays: [a, b). false when silent for the whole block
  bool span(int n, int& a, int& b) {
    if (startT < 0 || ended) return false;
    const double sr = cx->sampleRate; const int64_t f0 = cx->frame.load(std::memory_order_relaxed);
    const double s = std::ceil(startT * sr - 1e-9) - (double)f0, e = std::ceil(stopT * sr - 1e-9) - (double)f0;
    a = (int)std::max(0.0, std::min((double)n, s)); b = (int)std::max(0.0, std::min((double)n, e));
    if (e <= 0) { ended = true; return false; }
    return b > a;
  }
  void silence(int n) { for (auto& o : out) { o.setChannels(1); o.zero(n); } }
};

// ---------------------------------------------------------------- Gain
struct GainNode : Node {
  Param* g;
  GainNode() { setup(1, 1); g = addParam("gain", 1, -3.4e38f, 3.4e38f); }
  void process(int n) override {
    Bus& i = in[0]; Bus& o = out[0]; o.setChannels(i.ch);
    if (i.silent || (g->constant && g->values[0] == 0)) { o.zero(n); return; }
    o.silent = false;
    for (int c = 0; c < i.ch; c++) { const float* s = i[c]; float* d = o[c];
      if (g->constant) { const float k = g->values[0]; for (int k2 = 0; k2 < n; k2++) d[k2] = s[k2] * k; }
      else for (int k2 = 0; k2 < n; k2++) d[k2] = s[k2] * g->values[k2]; }
  }
};

// ---------------------------------------------------------------- ConstantSource
struct ConstantNode : SourceNode {
  Param* off;
  ConstantNode() { setup(0, 1); off = addParam("offset", 1, -3.4e38f, 3.4e38f); }
  void process(int n) override {
    int a, b; if (!span(n, a, b)) { silence(n); return; }
    Bus& o = out[0]; o.setChannels(1); o.silent = false; float* d = o[0];
    for (int i = 0; i < n; i++) d[i] = (i >= a && i < b) ? off->values[i] : 0.0f;
  }
};

// ---------------------------------------------------------------- AudioBufferSource
struct BufferSourceNode : SourceNode {
  Param *rate, *det; std::shared_ptr<AudioData> buf; bool loop = false; double loopStart = 0, loopEnd = 0, offset = 0, dur = -1, pos = 0, played = 0; bool begun = false;
  BufferSourceNode() { setup(0, 1); rate = addParam("playbackRate", 1, -3.4e38f, 3.4e38f, false); det = addParam("detune", 0, -3.4e38f, 3.4e38f, false); }
  void setProp(const std::string& k, double v) override { if (k == "loop") loop = v != 0; else if (k == "loopStart") loopStart = v; else if (k == "loopEnd") loopEnd = v; }
  void setData(const std::string& k, std::shared_ptr<void> d) override { if (k == "buffer") buf = std::static_pointer_cast<AudioData>(d); }
  void start(double when, double off, double d) override { if (startT >= 0) return; startT = std::max(0.0, when); offset = std::max(0.0, off); dur = d; }
  void process(int n) override {
    int a, b; if (!span(n, a, b) || !buf || !buf->length) { silence(n); if (buf && !buf->length) ended = true; return; }
    const int nc = (int)buf->ch.size(), len = buf->length; Bus& o = out[0]; o.setChannels(std::max(1, nc)); o.zero(n); o.silent = false;
    const double bsr = buf->sampleRate, step = rate->values[0] * std::pow(2.0, det->values[0] / 1200.0) * bsr / cx->sampleRate;
    double ls = 0, le = len; if (loop && loopEnd > 0 && loopEnd > loopStart) { ls = std::max(0.0, loopStart * bsr); le = std::min((double)len, loopEnd * bsr); } else if (loop && loopStart > 0 && loopEnd <= 0) { ls = std::min((double)len, loopStart * bsr); }
    if (le <= ls) { ls = 0; le = len; }
    if (!begun) { begun = true; pos = offset * bsr; if (loop && pos >= le) pos = ls + std::fmod(pos - ls, le - ls); }
    const double maxPlay = dur >= 0 ? dur * cx->sampleRate : 1e300;
    for (int i = a; i < b; i++) {
      if (played >= maxPlay) { ended = true; break; }
      if (loop) { if (pos >= le) pos = ls + std::fmod(pos - ls, le - ls); else if (pos < 0) pos = le - std::fmod(-pos, le - ls); }
      else if (pos >= len || pos < 0) { ended = true; break; }
      const int k = (int)pos; const float f = (float)(pos - k);
      int k2 = k + 1; if (loop && k2 >= (int)le) k2 = (int)ls; if (k2 >= len) k2 = loop ? (int)ls : k;
      for (int c = 0; c < nc; c++) { const float* s = buf->ch[c].data(); o[c][i] = s[k] + (s[k2] - s[k]) * f; }
      pos += step; played += 1;
    }
  }
};

// ---------------------------------------------------------------- Delay (cycles through a delay work as in the browser)
struct DelayNode : Node {
  Param* dt; double maxT = 1; std::vector<std::vector<float>> ring; int size = 0, w = 0;
  DelayNode() { setup(1, 1); dt = addParam("delayTime", 0, 0, 1); }
  void setProp(const std::string& k, double v) override { if (k == "maxDelayTime") { maxT = std::max(1e-5, std::min(180.0, v)); dt->maxV = (float)maxT; alloc(2); } }
  void alloc(int ch) { size = (int)(maxT * cx->sampleRate) + 2 * Q + 4; while ((int)ring.size() < ch) ring.emplace_back(size, 0.0f); for (auto& r : ring) r.resize(size, 0.0f); }
  bool producesWithoutInput() const override { return false; }
  void process(int n) override {
    if (size == 0) alloc(2);
    Bus& i0 = in[0]; if ((int)ring.size() < i0.ch) alloc(i0.ch);
    for (size_t c = 0; c < ring.size(); c++) { float* r = ring[c].data(); const bool has = (int)c < i0.ch && !i0.silent; for (int i = 0; i < n; i++) { int p = w + i; if (p >= size) p -= size; r[p] = has ? i0[(int)c][i] : 0.0f; } }
    Bus& o = out[0]; const int ch = std::max(1, std::min((int)ring.size(), std::max(i0.ch, lastCh))); lastCh = i0.silent ? lastCh : i0.ch; o.setChannels(ch); o.silent = false;
    const double sr = cx->sampleRate;
    for (int i = 0; i < n; i++) {
      double d = dt->values[i] * sr; if (d > size - Q - 2) d = size - Q - 2; if (d < 0) d = 0;
      double rp = (double)(w + i) - d; while (rp < 0) rp += size; int k = (int)rp; const float f = (float)(rp - k); if (k >= size) k -= size; int k2 = k + 1; if (k2 >= size) k2 -= size;
      for (int c = 0; c < ch; c++) { const float* r = ring[c].data(); o[c][i] = r[k] + (r[k2] - r[k]) * f; }
    }
    w += n; if (w >= size) w -= size;
  }
  int lastCh = 1;
};

// ---------------------------------------------------------------- BiquadFilter
struct BiquadNode : Node {
  Param *f, *det, *q, *gn; int type = 0;  // lowpass highpass bandpass lowshelf highshelf peaking notch allpass
  std::vector<double> st;  // per channel x1 x2 y1 y2
  double b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  BiquadNode() { setup(1, 1); f = addParam("frequency", 350, 0, 24000); det = addParam("detune", 0, -153600, 153600); q = addParam("Q", 1, -3.4e38f, 3.4e38f); gn = addParam("gain", 0, -3.4e38f, 1541); }
  void setData(const std::string& k, std::shared_ptr<void> d) override {
    if (k != "type") return; static const char* T[] = {"lowpass", "highpass", "bandpass", "lowshelf", "highshelf", "peaking", "notch", "allpass"}; std::string s = strOf(d);
    for (int i = 0; i < 8; i++) if (s == T[i]) type = i;
  }
  bool producesWithoutInput() const override { return false; }
  void coef(double freq, double Q, double G) {
    const double nyq = cx->sampleRate * 0.5; double F = freq / nyq; F = std::max(0.0, std::min(1.0, F));
    const double A = std::pow(10.0, G / 40), w0 = M_PI * F, cs = std::cos(w0), sn = std::sin(w0);
    double B0 = 1, B1 = 0, B2 = 0, A0 = 1, A1 = 0, A2 = 0;
    switch (type) {
      case 0: case 1: {
        if (F >= 1) { B0 = type == 0 ? 1 : 0; break; } if (F <= 0) { B0 = type == 0 ? 0 : 1; break; }
        const double r = std::pow(10.0, Q / 20), al = sn / (2 * r);
        if (type == 0) { B0 = (1 - cs) / 2; B1 = 1 - cs; B2 = B0; } else { B0 = (1 + cs) / 2; B1 = -(1 + cs); B2 = B0; }
        A0 = 1 + al; A1 = -2 * cs; A2 = 1 - al; break; }
      case 2: { if (F <= 0 || F >= 1) { B0 = 0; break; } if (Q <= 0) { B0 = 1; break; } const double al = sn / (2 * Q); B0 = al; B2 = -al; A0 = 1 + al; A1 = -2 * cs; A2 = 1 - al; break; }
      case 3: case 4: {
        if (F >= 1) { B0 = type == 3 ? A * A : 1; break; } if (F <= 0) { B0 = type == 3 ? 1 : A * A; break; }
        const double al = sn / 2 * std::sqrt(2.0), k = 2 * std::sqrt(A) * al;
        if (type == 3) { B0 = A * ((A + 1) - (A - 1) * cs + k); B1 = 2 * A * ((A - 1) - (A + 1) * cs); B2 = A * ((A + 1) - (A - 1) * cs - k); A0 = (A + 1) + (A - 1) * cs + k; A1 = -2 * ((A - 1) + (A + 1) * cs); A2 = (A + 1) + (A - 1) * cs - k; }
        else { B0 = A * ((A + 1) + (A - 1) * cs + k); B1 = -2 * A * ((A - 1) + (A + 1) * cs); B2 = A * ((A + 1) + (A - 1) * cs - k); A0 = (A + 1) - (A - 1) * cs + k; A1 = 2 * ((A - 1) - (A + 1) * cs); A2 = (A + 1) - (A - 1) * cs - k; }
        break; }
      case 5: { if (F <= 0 || F >= 1) { B0 = 1; break; } if (Q <= 0) { B0 = A * A; break; } const double al = sn / (2 * Q); B0 = 1 + al * A; B1 = -2 * cs; B2 = 1 - al * A; A0 = 1 + al / A; A1 = -2 * cs; A2 = 1 - al / A; break; }
      case 6: { if (F <= 0 || F >= 1) { B0 = 1; break; } if (Q <= 0) { B0 = 0; break; } const double al = sn / (2 * Q); B0 = 1; B1 = -2 * cs; B2 = 1; A0 = 1 + al; A1 = -2 * cs; A2 = 1 - al; break; }
      case 7: { if (F <= 0 || F >= 1) { B0 = 1; break; } if (Q <= 0) { B0 = -1; break; } const double al = sn / (2 * Q); B0 = 1 - al; B1 = -2 * cs; B2 = 1 + al; A0 = 1 + al; A1 = -2 * cs; A2 = 1 - al; break; }
    }
    b0 = B0 / A0; b1 = B1 / A0; b2 = B2 / A0; a1 = A1 / A0; a2 = A2 / A0;
  }
  bool quiet = true;
  void process(int n) override {
    Bus& i = in[0]; Bus& o = out[0]; o.setChannels(i.ch);
    if ((int)st.size() < i.ch * 4) st.resize(i.ch * 4, 0.0);
    if (i.silent) { bool tail = false; for (double v : st) if (std::fabs(v) > 1e-9) { tail = true; break; } if (!tail) { o.zero(n); return; } }
    o.silent = false;
    const bool per = !(f->constant && det->constant && q->constant && gn->constant);
    if (!per) coef(f->values[0] * std::pow(2.0, det->values[0] / 1200.0), q->values[0], gn->values[0]);
    for (int c = 0; c < i.ch; c++) {
      double* s = &st[c * 4]; double x1 = s[0], x2 = s[1], y1 = s[2], y2 = s[3]; const float* x = i[c]; float* y = o[c];
      for (int k = 0; k < n; k++) {
        if (per && (c == 0 || true)) coef(f->values[k] * std::pow(2.0, det->values[k] / 1200.0), q->values[k], gn->values[k]);
        const double xv = i.silent ? 0.0 : x[k], yv = b0 * xv + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = xv; y2 = y1; y1 = (std::fabs(yv) < 1e-30) ? 0.0 : yv; y[k] = (float)yv;
      }
      s[0] = x1; s[1] = x2; s[2] = y1; s[3] = y2;
    }
  }
};

// ---------------------------------------------------------------- IIRFilter
struct IIRNode : Node {
  std::vector<double> ff, fb; std::vector<std::vector<double>> xs, ys; std::vector<int> wp;
  IIRNode() { setup(1, 1); }
  void setData(const std::string& k, std::shared_ptr<void> d) override {
    J j; if (!parseJson(strOf(d), j)) return;
    if (k == "feedforward") { ff.clear(); for (auto& v : j.a) ff.push_back(v.num()); }
    if (k == "feedback") { fb.clear(); for (auto& v : j.a) fb.push_back(v.num()); if (!fb.empty() && fb[0] != 0) { const double a0 = fb[0]; for (auto& v : fb) v /= a0; for (auto& v : ff) v /= a0; } }
  }
  bool producesWithoutInput() const override { return false; }
  void process(int n) override {
    Bus& i = in[0]; Bus& o = out[0]; o.setChannels(i.ch); o.silent = false;
    const int M = 32; while ((int)xs.size() < i.ch) { xs.emplace_back(M, 0.0); ys.emplace_back(M, 0.0); wp.push_back(0); }
    for (int c = 0; c < i.ch; c++) {
      auto& X = xs[c]; auto& Y = ys[c]; int p = wp[c];
      for (int k = 0; k < n; k++) {
        const double xv = i.silent ? 0 : i[c][k]; X[p] = xv; double y = 0;
        for (size_t m = 0; m < ff.size(); m++) y += ff[m] * X[(p - (int)m + M) % M];
        for (size_t m = 1; m < fb.size(); m++) y -= fb[m] * Y[(p - (int)m + M) % M];
        Y[p] = y; o[c][k] = (float)y; p = (p + 1) % M;
      }
      wp[c] = p;
    }
  }
};

// ---------------------------------------------------------------- WaveShaper
// Oversampling as in Chromium: '2x' and '4x' are delayed by 128 and 192 frames; the filters here are half-band
// windowed sincs, with the rest of that delay made up at the input.
struct HalfBand {
  static constexpr int N = 24, L = 2 * N + 1; float h[L]; std::vector<float> hu, hd; int pu = 0, pd = 0;
  HalfBand() { for (int k = 0; k < L; k++) { const double x = k - N, s = x == 0 ? 0.5 : std::sin(M_PI * 0.5 * x) / (M_PI * x), w = 0.42 - 0.5 * std::cos(2 * M_PI * k / (L - 1)) + 0.08 * std::cos(4 * M_PI * k / (L - 1)); h[k] = (float)(s * w); }
    double sum = 0; for (float v : h) sum += v; for (float& v : h) v = (float)(v / sum); hu.assign(64, 0); hd.assign(64, 0); }
  float run(std::vector<float>& H, int& p, float x) { p = (p + 1) & 63; H[p] = x; float y = 0; for (int k = 0; k < L; k++) y += h[k] * H[(p - k) & 63]; return y; }
  void up(float x, float& a, float& b) { a = run(hu, pu, 2 * x); b = run(hu, pu, 0); }
  float down(float a, float b) { run(hd, pd, a); return run(hd, pd, b); }
};
struct ShaperNode : Node {
  std::shared_ptr<FloatArray> curve; int over = 1;
  struct Chan { HalfBand s1, s2; std::vector<float> pad = std::vector<float>(256, 0.0f); int pw = 0; };
  std::vector<Chan> ch;
  ShaperNode() { setup(1, 1); }
  void setData(const std::string& k, std::shared_ptr<void> d) override {
    if (k == "curve") curve = std::static_pointer_cast<FloatArray>(d);
    if (k == "oversample") { auto s = strOf(d); over = s == "4x" ? 4 : s == "2x" ? 2 : 1; }
  }
  float shape(float x) const {
    const auto& c = curve->v; const int N = (int)c.size(); if (N == 1) return c[0];
    const float v = (N - 1) * 0.5f * (x + 1);
    if (v <= 0) return c[0]; if (v >= N - 1) return c[N - 1];
    const int k = (int)v; const float f = v - k; return c[k] + (c[k + 1] - c[k]) * f;
  }
  void process(int n) override {
    Bus& i = in[0]; Bus& o = out[0]; o.setChannels(i.ch);
    if (!curve || curve->v.empty()) { o.silent = i.silent; for (int c = 0; c < i.ch; c++) std::memcpy(o[c], i[c], n * sizeof(float)); return; }
    o.silent = false;
    if (over == 1) { for (int c = 0; c < i.ch; c++) for (int k = 0; k < n; k++) o[c][k] = shape(i.silent ? 0 : i[c][k]); return; }
    const int pad = over == 2 ? 128 - HalfBand::N : 192 - HalfBand::N - HalfBand::N / 2;  // the filters' own delay is N (2x) or N + N/2 (4x) input frames
    while ((int)ch.size() < i.ch) ch.emplace_back();
    for (int c = 0; c < i.ch; c++) {
      Chan& C = ch[c];
      for (int k = 0; k < n; k++) {
        C.pad[C.pw] = i.silent ? 0 : i[c][k]; const float x = C.pad[(C.pw - pad + 256) & 255]; C.pw = (C.pw + 1) & 255;
        float a, b; C.s1.up(x, a, b);
        if (over == 2) { o[c][k] = C.s1.down(shape(a), shape(b)); continue; }
        float a1, a2, b1, b2; C.s2.up(a, a1, a2); C.s2.up(b, b1, b2);
        const float da = C.s2.down(shape(a1), shape(a2)), db = C.s2.down(shape(b1), shape(b2));
        o[c][k] = C.s1.down(da, db);
      }
    }
  }
};

// ---------------------------------------------------------------- StereoPanner (equal power)
struct PannerNode : Node {
  Param* pan;
  PannerNode() { setup(1, 1); channelCount = 2; mode = CountMode::ClampedMax; pan = addParam("pan", 0, -1, 1); }
  void process(int n) override {
    Bus& i = in[0]; Bus& o = out[0]; o.setChannels(2);
    if (i.silent) { o.zero(n); return; } o.silent = false;
    for (int k = 0; k < n; k++) {
      const float p = pan->values[k];
      if (i.ch == 1) { const float x = (p + 1) * 0.5f, m = i[0][k]; o[0][k] = m * std::cos(x * (float)M_PI_2); o[1][k] = m * std::sin(x * (float)M_PI_2); }
      else { const float L = i[0][k], R = i[1][k];
        if (p <= 0) { const float x = p + 1; o[0][k] = L + R * std::cos(x * (float)M_PI_2); o[1][k] = R * std::sin(x * (float)M_PI_2); }
        else { const float x = p; o[0][k] = L * std::cos(x * (float)M_PI_2); o[1][k] = R + L * std::sin(x * (float)M_PI_2); } }
    }
  }
};

// ---------------------------------------------------------------- ChannelSplitter / ChannelMerger
struct SplitterNode : Node {
  SplitterNode() { setup(1, 6); channelCount = 6; mode = CountMode::Explicit; interp = Interp::Discrete; }
  void setProp(const std::string& k, double v) override { if (k == "numberOfOutputs") { int no = std::max(1, std::min(MAXCH, (int)v)); setup(1, no); channelCount = no; } }
  void process(int n) override {
    Bus& i = in[0];
    for (int c = 0; c < numOut; c++) { Bus& o = out[c]; o.setChannels(1); if (i.silent || c >= i.ch) { o.zero(n); continue; } o.silent = false; std::memcpy(o[0], i[c], n * sizeof(float)); }
  }
};
struct MergerNode : Node {
  MergerNode() { setup(6, 1); channelCount = 1; mode = CountMode::Explicit; }
  void setProp(const std::string& k, double v) override { if (k == "numberOfInputs") { int ni = std::max(1, std::min(MAXCH, (int)v)); setup(ni, 1); } }
  void process(int n) override {
    Bus& o = out[0]; o.setChannels(numIn); o.silent = true;
    for (int c = 0; c < numIn; c++) { Bus& i = in[c]; if (i.silent) { std::fill(o[c], o[c] + n, 0.0f); continue; } o.silent = false; std::memcpy(o[c], i[0], n * sizeof(float)); }
  }
};

// ---------------------------------------------------------------- Analyser (records; the page computes spectra)
struct AnalyserNode : Node {
  static constexpr int R = 32768; std::vector<float> ring = std::vector<float>(R, 0.0f); std::atomic<int> w{0}; Bus mono;
  AnalyserNode() { setup(1, 1); channelCount = 2; mode = CountMode::Max; pullAlways = true; }
  void process(int n) override {
    Bus& i = in[0]; Bus& o = out[0]; o.setChannels(i.ch); o.silent = i.silent;
    for (int c = 0; c < i.ch; c++) std::memcpy(o[c], i[c], n * sizeof(float));
    mono.setChannels(1); mono.zero(n); mixInto(mono, i, n, Interp::Speakers);
    int p = w.load(std::memory_order_relaxed); const float* m = mono[0];
    for (int k = 0; k < n; k++) { ring[p] = mono.silent ? 0.0f : m[k]; p = (p + 1) & (R - 1); }
    w.store(p, std::memory_order_release);
  }
  std::vector<float> latest(int size) const {
    size = std::max(1, std::min(R, size)); std::vector<float> v(size); int p = w.load(std::memory_order_acquire);
    for (int k = 0; k < size; k++) v[k] = ring[(p - size + k + R) & (R - 1)];
    return v;
  }
};

// ---------------------------------------------------------------- MediaStreamSource: one of the plugin's input buses
struct MediaNode : Node {
  int bus = 0;
  MediaNode() { setup(0, 1); isSource = true; }
  bool finished() const override { return false; }
  void setProp(const std::string& k, double v) override { if (k == "bus") bus = std::max(0, (int)v); }
  void process(int n) override {
    Bus& o = out[0]; o.setChannels(2); const int c0 = bus * 2;
    if (!cx->hostIn || c0 >= cx->hostInCount) { o.zero(n); return; }
    o.silent = false;
    for (int c = 0; c < 2; c++) { const float* s = cx->hostIn[std::min(c0 + c, cx->hostInCount - 1)]; if (s) std::memcpy(o[c], s + cx->hostOffset, n * sizeof(float)); else std::fill(o[c], o[c] + n, 0.0f); }
  }
};

void attachProcessor(WorkletProc* p);

// ---------------------------------------------------------------- AudioWorkletNode: runs a processor ported to C++
struct WorkletNode : Node {
  std::unique_ptr<WorkletProc> proc; std::vector<int> outCh; bool alive = true; std::vector<Param*> plist; std::string name;
  WorkletNode() { pullAlways = true; }
  void setData(const std::string& k, std::shared_ptr<void> d) override {
    if (k != "config") return;
    J j; if (!parseJson(strOf(d), j)) return;
    name = j["name"].s; const int ni = (int)j["numberOfInputs"].num(1), no = (int)j["numberOfOutputs"].num(1); setup(ni, no);
    for (auto& c : j["outputChannelCount"].a) outCh.push_back((int)c.num(1));
    for (auto& p : j["parameterDescriptors"].a) {
      Param* q = addParam(p["name"].s, (float)p["defaultValue"].num(0), (float)p["minValue"].num(-3.4e38), (float)p["maxValue"].num(3.4e38), p["automationRate"].s != "k-rate");
      plist.push_back(q);
    }
    for (auto& kv : j["parameterData"].o) if (auto* q = param(kv.first)) { q->intrinsic = kv.second.num(); q->last = q->intrinsic; }
    std::string opts = "{}"; if (j.has("processorOptionsJson")) opts = j["processorOptionsJson"].s;
    if (auto f = findProcessor(name)) { proc.reset(f(opts, cx->sampleRate)); if (proc) { proc->cx = cx; proc->node = this; attachProcessor(proc.get()); } }
  }
  bool producesWithoutInput() const override { return true; }
  bool finished() const override { return !alive; }
  void message(const std::string& json, const std::shared_ptr<const J>& parsed) override {
    if (json.find("\"end\":1") != std::string::npos && json.size() < 16) { alive = false; return; }  // E.endNode: the module has gone
    if (proc && !(parsed && proc->message(parsed))) proc->message(json);
  }
  void process(int n) override {
    for (int k = 0; k < numOut; k++) {
      int ch = k < (int)outCh.size() ? outCh[k] : (numIn == 1 && numOut == 1 ? std::max(1, in[0].ch) : 1);
      out[k].setChannels(ch); out[k].zero(n);
    }
    if (!proc || !alive) return;
    for (auto& o : out) o.silent = false;
    if (!proc->process(in, out, plist.data(), n)) alive = false;
  }
};

// ---------------------------------------------------------------- creators in other files
Node* makeOscillator();
Node* makeCompressor();
Node* makeConvolver();
Node* makeScriptProcessor();

Node* makeNode(Context& cx, const std::string& t, const std::string&, std::string& err) {
  Node* n = nullptr;
  if (t == "gain") n = new GainNode(); else if (t == "const") n = new ConstantNode(); else if (t == "bufsrc") n = new BufferSourceNode();
  else if (t == "delay") n = new DelayNode(); else if (t == "biquad") n = new BiquadNode(); else if (t == "iir") n = new IIRNode();
  else if (t == "shaper") n = new ShaperNode(); else if (t == "panner") n = new PannerNode(); else if (t == "splitter") n = new SplitterNode();
  else if (t == "merger") n = new MergerNode(); else if (t == "analyser") n = new AnalyserNode(); else if (t == "media") n = new MediaNode();
  else if (t == "worklet") n = new WorkletNode(); else if (t == "osc") n = makeOscillator(); else if (t == "comp") n = makeCompressor();
  else if (t == "convolver") n = makeConvolver(); else if (t == "script") n = makeScriptProcessor();
  if (!n) { err = "unknown node type"; return nullptr; }
  n->type = t; n->cx = &cx;
  if (t == "biquad") n->params[0]->maxV = (float)(cx.sampleRate / 2);
  if (t == "delay") n->setProp("maxDelayTime", 1);
  return n;
}

std::vector<float> Context::analyserData(int id, int size) {
  auto* a = dynamic_cast<AnalyserNode*>(byId(id)); if (!a) return {};
  return a->latest(size);
}

}  // namespace wa

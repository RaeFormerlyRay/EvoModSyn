// hw.h: the C++ side of src/hwcore.js. Lib is HW.Lib (the building blocks every hardware-style core shares), Runner is
// HW.runner (splits each block at the notes' exact samples), HwProc is the AudioWorkletProcessor that load() makes.
// The ports follow the JavaScript line by line, with the same numbers in the same order, so they sound the same
// (tests/core_equiv.js checks each one against the page's own processor).
#pragma once
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <functional>
#include <memory>
#include <string>
#include <unordered_map>
#include <vector>
#include "../wa.h"
#include "../wa_json.h"

namespace wa {
namespace hw {

constexpr double PI = 3.14159265358979323846;
// JavaScript's arithmetic where it differs from C++'s
inline int32_t i32(double x) { if (!(x == x) || std::isinf(x)) return 0; if (x > -2147483648.0 && x < 2147483648.0) return (int32_t)x; return (int32_t)(uint32_t)(int64_t)std::fmod(std::trunc(x), 4294967296.0); }
inline double jround(double x) { return std::floor(x + 0.5); }
inline double jmod(double a, double b) { return std::fmod(a, b); }
inline bool finite(double x) { return std::isfinite(x); }
template <class T> inline T jmin(T a, T b) { return (a < b || a != a) ? a : b; }
template <class T> inline T jmax(T a, T b) { return (a > b || a != a) ? a : b; }

struct Lib {
  double sr; static constexpr int N = 4096; std::vector<float> SIN; uint32_t seed = 1234567;
  explicit Lib(double rate) : sr(rate), SIN(N + 2) { for (int i = 0; i < N + 2; i++) SIN[i] = (float)std::sin(2 * PI * i / N); }
  virtual ~Lib() = default;
  static double clamp(double x, double a = 0, double b = 1) { return x < a ? a : x > b ? b : x; }
  double sin(double p) const { p = (p - std::floor(p)) * N; const int i = (int)p; return SIN[i] + ((double)SIN[i + 1] - SIN[i]) * (p - i); }
  double rnd() { seed = seed * 1664525u + 1013904223u; return seed / 4294967296.0; }
  double noise() { return rnd() * 2 - 1; }
  static double mtof(double m) { return 440 * std::pow(2.0, (m - 69) / 12); }
  static double tanh(double x) { if (x > 3) return 1; if (x < -3) return -1; const double q = x * x; return x * (27 + q) / (27 + 9 * q); }
  static double blep(double t, double d) { if (t < d) { t /= d; return t + t - t * t - 1; } if (t > 1 - d) { t = (t - 1) / d; return t * t + t + t + 1; } return 0; }
  static double saw(double p, double d) { return 2 * p - 1 - blep(p, d); }
  static double sqr(double p, double d, double w = 0.5) { double q = p + 1 - w; if (q >= 1) q -= 1; return (p < w ? 1 : -1) + blep(p, d) - blep(q, d) - (2 * w - 1); }
  static double tri(double p) { return 1 - 4 * std::fabs(p - 0.5); }
  double lp1(double f) const { return 1 - std::exp(-2 * PI * f / sr); }
};

struct Env {
  const Lib* L; double v = 0, a = 0, d = 0, s = 0, r = 0, n = 0; int st = 0;
  explicit Env(const Lib* l = nullptr) : L(l) {}
  void on(double A, double D, double S, double R, double dur, bool hard = false) { const double sr = L->sr; a = 1 / std::max(1.0, A * sr); d = 1 - std::exp(-1 / std::max(1.0, D * sr / 4)); s = S; r = 1 - std::exp(-1 / std::max(1.0, R * sr / 4)); n = dur * sr; st = 1; if (hard) v = 0; }
  void off() { if (st) st = 3; }
  double next() {
    if (!st) return 0;
    if (st < 3 && --n <= 0) st = 3;
    if (st == 1) { v += a; if (v >= 1) { v = 1; st = 2; } } else if (st == 2) v += (s - v) * d;
    else { v -= v * r; if (v < 0.0002) { v = 0; st = 0; } }
    return v;
  }
};

struct SVF {
  const Lib* L; double a = 0, b = 0, bp = 0, hp = 0, g = 0, k = 0, h = 0;
  explicit SVF(const Lib* l = nullptr) : L(l) { if (L) set(1000, 0.7); }
  void set(double f, double q) { g = std::tan(PI * Lib::clamp(f, 16, L->sr * 0.45) / L->sr); k = 1 / q; h = 1 / (1 + g * (g + k)); }
  double run(double x) { const double HP = (x - (g + k) * a - b) * h, BP = g * HP + a, lp = g * BP + b; a = g * HP + BP; b = g * BP + lp; bp = BP; hp = HP; return lp; }
  void clear() { a = b = 0; }
};

struct Ladder {
  const Lib* L; double s[4] = {0, 0, 0, 0}, G = 0, k = 0, c = 0, last = 0;
  explicit Ladder(const Lib* l = nullptr) : L(l) { if (L) set(1000, 0); }
  void set(double f, double res) { const double g = std::tan(PI * Lib::clamp(f, 16, L->sr * 0.42) / L->sr); G = g / (1 + g); k = res * 4; c = 1 + res * 1.4; }
  double run(double x) { double y = Lib::tanh(x * c - k * Lib::tanh(last == last ? last : 0)); for (int i = 0; i < 4; i++) { const double v = (y - s[i]) * G, o = v + s[i]; s[i] = o + v; y = o; } last = y; return y; }
};

struct Delay {
  int n = 1, w = 0; std::vector<float> b;
  Delay() : b(1, 0.0f) {}
  Delay(const Lib* L, double sec) { n = 1 << (int)std::ceil(std::log2(sec * L->sr + 4)); b.assign(n, 0.0f); }
  void put(double x) { b[w] = (float)x; w = (w + 1) & (n - 1); }
  double get(double d) const { const double p = w - 1 - d + n * 2.0; const double i = std::floor(p), f = p - i; const int m = n - 1, j = i32(i); return b[j & m] * (1 - f) + b[(j + 1) & m] * f; }
};

// chorus, ping-pong delay and a hall, fed by three sends; sleeps when the tails have died away
struct Space {
  const Lib* L; Delay c, dl, dr; double ph = 0, t, T, fb = 0.4, la = 0, lb = 0, ha = 0, hb = 0, g = 0.82, damp = 0.35, quiet = 1e9, oL = 0, oR = 0, tone, e = NAN; bool sleep = false;
  struct Line { int n; std::vector<float> b; int i = 0; double y = 0; }; struct Ap { std::vector<float> b; int i = 0; };
  std::vector<Line> ln; std::vector<Ap> ap; double o[8] = {0};
  explicit Space(const Lib* l) : L(l), c(l, 0.05), dl(l, 3), dr(l, 3) {
    const double sr = L->sr; t = T = 0.3 * sr; tone = L->lp1(4200);
    for (int n : {1123, 1327, 1559, 1733, 1997, 2239, 2477, 2741}) { const int m = (int)jround(n * sr / 44100); ln.push_back({m, std::vector<float>(m, 0.0f)}); }
    for (int n : {142, 107, 379, 277}) ap.push_back({std::vector<float>((size_t)jround(n * sr / 44100), 0.0f)});
  }
  // NAN leaves a setting as it is
  void set(double time, double fb_, double size, double damp_, double tone_) {
    if (time == time) T = Lib::clamp(time, 0.01, 2.8) * L->sr; if (fb_ == fb_) fb = fb_; if (size == size) g = 0.6 + 0.375 * std::pow(size, 0.6); if (damp_ == damp_) damp = damp_; if (tone_ == tone_) tone = L->lp1(tone_);
  }
  void run(double cho, double del, double rev) {
    const double sr = L->sr, a = std::fabs(cho) + std::fabs(del) + std::fabs(rev);
    if (a > 1e-5) quiet = 0; else if (++quiet > sr * 0.05) { if (std::fmod(quiet, 512) == 0 && e < 1e-5) sleep = true; } if (a > 1e-5) sleep = false;
    if (sleep || quiet > 1e8) { oL = oR = 0; return; }
    ph += 0.6 / sr; if (ph > 1) ph -= 1;
    c.put(cho); const double m = L->sin(ph), n = L->sin(ph + 0.33), c1 = c.get((0.009 + 0.0035 * m) * sr), c2 = c.get((0.012 + 0.004 * n) * sr);
    t += (T - t) * 0.0004; const double x1 = dl.get(t), x2 = dr.get(t); la += (x1 - la) * tone; lb += (x2 - lb) * tone; ha += (la - ha) * 0.02; hb += (lb - hb) * 0.02;
    const double d1 = la - ha, d2 = lb - hb; dl.put(Lib::tanh(del + d2 * fb)); dr.put(Lib::tanh(d1 * fb * 1.02));
    double x = rev + (d1 + d2) * 0.12; for (auto& p : ap) { const double y = p.b[p.i], w = x + y * 0.6; p.b[p.i] = (float)w; x = y - w * 0.6; if (++p.i >= (int)p.b.size()) p.i = 0; }
    double s = 0; for (int i = 0; i < 8; i++) { Line& l = ln[i]; l.y += (l.b[l.i] - l.y) * (1 - damp); o[i] = l.y; s += l.y; } s *= 0.25;
    for (int i = 0; i < 8; i++) { Line& l = ln[i]; l.b[l.i] = (float)(x * 0.35 + (o[i] - s) * g); if (++l.i >= l.n) l.i = 0; }
    const double L1 = c1 + d1 + (o[0] - o[2] + o[4] - o[6]) * 0.6, R1 = c2 + d2 + (o[1] - o[3] + o[5] - o[7]) * 0.6; e = (e == e ? e : 0) * 0.9995 + (std::fabs(L1) + std::fabs(R1)) * 0.0005; oL = L1; oR = R1;
  }
};

// a list of voices with stealing: a free one, or the oldest
template <class V> V& pick(std::vector<V>& vs) { V* b = &vs[0]; for (auto& v : vs) { if (!v.on) return v; if (v.age < b->age) b = &v; } return *b; }

// ---------------------------------------------------------------- records with named fields (the cores' sound objects)
// A JavaScript object such as a track's sound: numbers by key, NAN where the key is missing (undefined), strings as a
// number that is equal for equal strings and true unless empty. An array value [a, b] fills key and key_1.
inline bool truthy(double x) { return x == x && x != 0; }
inline double jval(const J& j) {
  if (j.isNum()) return j.n;
  if (j.t == J::Str) { if (j.s.empty()) return 0; uint32_t h = 2166136261u; for (unsigned char c : j.s) h = (h ^ c) * 16777619u; return 1e6 + h; }
  return NAN;
}
struct Keys {
  std::unordered_map<std::string, int> ix; int n = 0;
  Keys(std::initializer_list<const char*> names) { for (auto* k : names) ix[k] = n++; }
  int operator()(const std::string& k) const { auto it = ix.find(k); return it == ix.end() ? -1 : it->second; }
};
struct Rec {
  std::vector<double> v;
  Rec() = default;
  explicit Rec(const Keys& K) : v(K.n, NAN) {}
  double operator[](int k) const { return v[k]; }
  double& operator[](int k) { return v[k]; }
  void assign(const J& o, const Keys& K) {
    if (v.size() < (size_t)K.n) v.resize(K.n, NAN);
    for (auto& kv : o.o) { const int i = K(kv.first); if (i < 0) continue;
      if (kv.second.t == J::Arr) { v[i] = kv.second.a.empty() ? NAN : jval(kv.second.a[0]); const int j = K(kv.first + "_1"); if (j >= 0) v[j] = kv.second.a.size() > 1 ? jval(kv.second.a[1]) : NAN; }
      else v[i] = jval(kv.second); }
  }
  // own keys over a prototype's
  static Rec over(const Rec& proto, const Rec& own) { Rec r = proto; for (size_t i = 0; i < r.v.size() && i < own.v.size(); i++) if (own.v[i] == own.v[i]) r.v[i] = own.v[i]; return r; }
};

// a core's settings object S: Object.assign(S, o) for the keys it lists
struct Fields {
  std::vector<std::pair<const char*, double*>> f;
  Fields(std::initializer_list<std::pair<const char*, double*>> l) : f(l) {}
  void assign(const J& o) const { for (auto& p : f) if (o.has(p.first)) *p.second = jval(o[p.first]); }
};
#define F_(k) {#k, &k}

// ---------------------------------------------------------------- a core and the processor that runs it
struct Core {
  virtual ~Core() = default;
  float junk[Q] = {0};  // where a missing control output goes
  float* cvAt(std::vector<float*>* cv, size_t k) { return cv && k < cv->size() ? (*cv)[k] : junk; }
  virtual void set(const J& o) = 0;
  virtual void on(const J&) {}
  virtual void render(float* oL, float* oR, int a, int c, const float* iL, const float* iR, const float* kL, std::vector<float*>* cv) = 0;
  virtual bool msg(std::string&) { return false; }   // what the page's screen shows: a JSON object
  virtual void data(const std::shared_ptr<const J>&, const J&) {}  // keep the first to keep the second (it is part of it)
};

// a JSON object written field by field (for msg)
struct Obj {
  std::string& s; bool first = true;
  explicit Obj(std::string& out) : s(out) { s = "{"; }
  Obj& num(const char* k, double v) { char b[48]; if (std::isfinite(v)) snprintf(b, 48, "%.9g", v); else snprintf(b, 48, "null"); s += first ? "\"" : ",\""; s += k; s += "\":"; s += b; first = false; return *this; }
  Obj& raw(const char* k, const std::string& v) { s += first ? "\"" : ",\""; s += k; s += "\":"; s += v; first = false; return *this; }
  Obj& arr(const char* k, const double* v, int n) { std::string a = "["; char b[40]; for (int i = 0; i < n; i++) { if (std::isfinite(v[i])) snprintf(b, 40, "%s%.6g", i ? "," : "", v[i]); else snprintf(b, 40, "%snull", i ? "," : ""); a += b; } return raw(k, a + "]"); }
  std::string& done() { s += "}"; return s; }
};

// the shared library of one kind of core in one context (the page's worklet scope keeps one per kind too)
template <class LibT> LibT& libFor(Context* cx, const std::string& kind, double sr) {
  static std::unordered_map<std::string, std::unique_ptr<LibT>> m; char k[64]; snprintf(k, 64, "%p/", (void*)cx);
  auto& p = m[k + kind]; if (!p || p->sr != sr) p.reset(new LibT(sr)); return *p;
}

struct HwProc : WorkletProc {
  std::function<Core*(Context*, double)> make; std::unique_ptr<Core> c; int run = 1, n16 = 0; double sr; std::vector<float> z = std::vector<float>(Q, 0.0f); std::vector<float*> cvp; std::string out;
  explicit HwProc(double rate) : sr(rate) {}
  void ready() { if (!c) c.reset(make(cx, sr)); }
  // events wait in q (a few at a time) as pointers into their message
  struct Ev { double t; std::shared_ptr<const J> m; const J* e; };
  std::vector<Ev> q2;
  bool message(const std::shared_ptr<const J>& p) override {
    ready(); const J& d = *p;
    if (d.has("run")) run = (int)d["run"].num(run);
    if (d.has("set")) c->set(d["set"]);
    if (d.has("ev")) { const J& e = d["ev"]; const double t = e["t"].num(); size_t i = q2.size(); while (i > 0 && q2[i - 1].t > t) i--; q2.insert(q2.begin() + i, Ev{t, p, &e}); }
    if (d.has("data")) c->data(p, d["data"]);
    return true;
  }
  bool process(std::vector<Bus>& in, std::vector<Bus>& outs, Param**, int n) override {
    ready(); const double t0 = cx->frame.load(std::memory_order_relaxed) / sr;
    const bool has0 = !in.empty() && !in[0].silent;
    const float* iL = has0 ? in[0][0] : z.data(); const float* iR = has0 ? (in[0].ch > 1 ? in[0][1] : iL) : iL;
    const float* kL = in.size() > 1 && !in[1].silent ? in[1][0] : z.data();
    float* oL = outs[0][0]; float* oR = outs[0].ch > 1 ? outs[0][1] : z.data();
    std::vector<float*>* cv = nullptr; if (outs.size() > 1) { cvp.resize(outs[1].ch); for (int k = 0; k < outs[1].ch; k++) cvp[k] = outs[1][k]; cv = &cvp; }
    if (!run) {
      std::fill(oL, oL + n, 0.0f); std::fill(oR, oR + n, 0.0f); if (cv) for (auto* p : *cv) std::fill(p, p + n, 0.0f);
      while (!q2.empty() && q2.front().t < t0) q2.erase(q2.begin());
    } else {
      int a = 0;
      while (!q2.empty()) { const int f = (int)jround((q2.front().t - t0) * sr); if (f >= n) break; const int b = std::max(a, f); if (b > a) c->render(oL, oR, a, b, iL, iR, kL, cv); a = b; Ev e = std::move(q2.front()); q2.erase(q2.begin()); c->on(*e.e); }
      if (a < n) c->render(oL, oR, a, n, iL, iR, kL, cv);
      for (int i = 0; i < n; i++) { if (!(oL[i] < 8 && oL[i] > -8)) oL[i] = 0; if (!(oR[i] < 8 && oR[i] > -8)) oR[i] = 0; }
    }
    if (++n16 % 16 == 0 && run && c->msg(out)) post(out);
    return true;
  }
};

// registers processor hw-<kind>, whose core is CoreT(lib); LibT is the library its kind shares
template <class LibT, class CoreT> struct Define {
  explicit Define(const char* kind) {
    const std::string k = kind;
    registerProcessor("hw-" + k, [k](const std::string&, double sr) -> WorkletProc* {
      auto* p = new HwProc(sr); p->make = [k](Context* cx, double rate) -> Core* { return new CoreT(libFor<LibT>(cx, k, rate)); }; return p; });
  }
};

}  // namespace hw
}  // namespace wa

// The workshop's building blocks (src/parts.js): the shared kit of the cores, and the runner that gives each core its
// channels, events, gates and outputs. The cores themselves are in parts_*.cpp, one file for each of the page's files.
#pragma once
#include <functional>
#include <map>
#include <memory>
#include <string>
#include <cstring>
#include "hw.h"
#include "exp2tab.h"

namespace wa {
namespace parts {
using namespace hw;

// ---------------------------------------------------------------- the kit (Kit in parts.js), on top of hwcore's Lib
struct Kit : Lib {
  double X[4097];
  explicit Kit(double rate) : Lib(rate) { for (int i = 0; i < 4097; i++) std::memcpy(&X[i], &kExp2Tab[i], 8); } // V8's values: std::pow rounds ~400 entries differently
  double exp2(double x) const {
    if (x > 20) x = 20; else if (x < -30) return 0;
    const double f = std::floor(x), r = (x - f) * 4096; const int i = (int)r; const double y = X[i] + (X[i + 1] - X[i]) * (r - i);
    const int fi = (int)f; return f >= 0 ? y * (double)(1 << fi) : y / (double)(1 << -fi);
  }
  double note(double m) const { return 440 * exp2((m - 69) / 12); }
  double tan(double f) const { return tan(f, sr); }
  static double tan(double f, double r) { double x = PI * f / r; if (x > 1.4) x = 1.4; else if (x < 0.0005) x = 0.0005; const double q = x * x; return x * (945 - 105 * q + q * q) / (945 - 420 * q + 15 * q * q); }
  double co(double tc) const { return tc > 0 ? 1 - std::exp(-1 / (tc * sr)) : 1; }
  static double mix(double a, double b, double t) { return a + (b - a) * t; }
  static double asym(double x, double b) { return Lib::tanh(x + b) - Lib::tanh(b); }
  static double hash(double n) { const double s = std::sin(n * 127.1 + 311.7) * 43758.5453; return s - std::floor(s); }
  static double now(double t) { return 0.5 * t * t; }
  static double next(double t) { return -0.5 * (1 - t) * (1 - t); }
  static double timbre(double x) {
    const double s = x < 0 ? -1 : 1, a = x * s;
    return s * (5 * a - (a > 0.6 ? 12 * (0.8333 * a - 0.5) : 0) - (a > 2.994 ? 27.777 * (0.3768 * a - 1.1281) : 0) - (a > 5.46 ? 21.428 * (0.2829 * a - 1.5446) : 0) + (a > 1.8 ? 17.647 * (0.5743 * a - 1.0338) : 0) + (a > 4.08 ? 36.363 * (0.2673 * a - 1.0907) : 0));
  }
  static double lambert(double x) {
    double w = x < 1 ? x * (1 - x * 0.6) : std::log(x) - std::log(std::log(x) + 1); if (w < 0) w = 0;
    for (int i = 0; i < 3; i++) { const double e = std::exp(w), p = w * e - x; w -= p / (e * (w + 1)); }
    return w;
  }
  double cutoff(double f, double note_, double key, double cv, double amt) const { return f * exp2((note_ - 60) / 12 * key + (cv == cv ? cv : 0) * amt * 7); }
  double R2() const { return sr * 2; }
  static double cap(double f, double top) { return f < 8 ? 8 : f > top ? top : f; }
};

// a slow wander between -1 and 1
struct Wander {
  Kit* L; double a = 0, b = 0, x, d;
  Wander(Kit* l, double hz, double seed = NAN) : L(l), d(hz / l->sr) { x = seed == seed ? seed : L->rnd(); b = L->noise(); }
  double next(double n = 1) { x += d * n; if (x >= 1) { x -= 1; a = b; b = L->noise(); } const double t = x; return a + (b - a) * t * t * (3 - 2 * t); }
};
struct Pink {
  Kit* L; double p[7] = {0};
  explicit Pink(Kit* l) : L(l) {}
  double next() { const double w = L->noise(); p[0] = 0.99886 * p[0] + w * 0.0555179; p[1] = 0.99332 * p[1] + w * 0.0750759; p[2] = 0.969 * p[2] + w * 0.153852; p[3] = 0.8665 * p[3] + w * 0.3104856; p[4] = 0.55 * p[4] + w * 0.5329522; p[5] = -0.7616 * p[5] - w * 0.016898; const double y = p[0] + p[1] + p[2] + p[3] + p[4] + p[5] + p[6] + w * 0.5362; p[6] = w * 0.115926; return y * 0.16; }
};
struct Hilbert {
  double s[34] = {0}, d = 0, re = NAN, im = NAN;
  void run(double x) {
    static const double A[4] = {0.4794008655, 0.8762184935, 0.976597589, 0.9974992559}, B[4] = {0.1617584983, 0.7330289323, 0.9453497003, 0.9905991566}; double u = x, v = x;
    for (int k = 0; k < 4; k++) { const int i = k * 4; const double y = A[k] * (u + s[i + 3]) - s[i + 1]; s[i + 1] = s[i]; s[i] = u; s[i + 3] = s[i + 2]; s[i + 2] = y; u = y; const int j = 16 + i; const double z = B[k] * (v + s[j + 3]) - s[j + 1]; s[j + 1] = s[j]; s[j] = v; s[j + 3] = s[j + 2]; s[j + 2] = z; v = z; }
    re = d; d = u; im = v;
  }
};
// four one-poles in a row (twice the rate); taps p0..p4 for pole mixing
struct Lad {
  const Kit* L; double a = 0, b = 0, c = 0, d = 0, p0 = 0, p1 = 0, p2 = 0, p3 = 0, p4 = 0, k = 0, ota = 0, bias = 0, h = 0, G = 0;
  explicit Lad(const Kit* l) : L(l) { set(1000, 0); }
  void set(double f, double k_) { const double g = Kit::tan(Kit::cap(f, L->R2() * 0.4), L->R2()); h = 1 / (1 + g); G = g * h; k = k_; }
  double run(double x) {
    const double S = (((a * G + b) * G + c) * G + d) * h, G4 = G * G * G * G; double u = x - k * (G4 * x + S) / (1 + k * G4); u = truthy(bias) ? Lib::tanh(u + bias) - Lib::tanh(bias) : Lib::tanh(u); p0 = u; double v; const double o = ota;
    if (o > 0) { v = Lib::tanh((u - a) * o) * G / o; u = v + a; a = u + v; p1 = u; v = Lib::tanh((u - b) * o) * G / o; u = v + b; b = u + v; p2 = u; v = Lib::tanh((u - c) * o) * G / o; u = v + c; c = u + v; p3 = u; v = Lib::tanh((u - d) * o) * G / o; u = v + d; d = u + v; }
    else { v = (u - a) * G; u = v + a; a = u + v; p1 = u; v = (u - b) * G; u = v + b; b = u + v; p2 = u; v = (u - c) * G; u = v + c; c = u + v; p3 = u; v = (u - d) * G; u = v + d; d = u + v; }
    return p4 = u;
  }
};
// Sallen-Key with the clipper in the loop (Korg-35)
struct K35 {
  const Kit* L; bool hp; double a = 0, b = 0, c = 0, h = 0, G = 0, k = 0, al = 0, clip = 1, bp = NAN;
  K35(const Kit* l, bool hp_) : L(l), hp(hp_) { set(1000, 0); clip = 1; }
  void set(double f, double k_) { const double g = Kit::tan(Kit::cap(f, L->R2() * 0.4), L->R2()); h = 1 / (1 + g); G = g * h; k = k_ < 0.01 ? 0.01 : k_; al = 1 / (1 - k_ * G + k_ * G * G); }
  double run(double x) {
    const double cl = clip;
    if (!hp) { double v = (x - a) * G; const double y = v + a; a = y + v; double u = al * (y + c * (k - k * G) * h - b * h); u = Lib::tanh(u * cl) / cl; v = (u - c) * G; const double l = v + c; c = l + v; v = (k * l - b) * G; b += 2 * v; bp = u - l; return l; }
    double v = (x - a) * G; const double lo = v + a; a = lo + v; const double y1 = x - lo; const double u = al * (y1 + c * h - b * G * h); const double y = Lib::tanh(k * u * cl) / cl; v = (y - b) * G; const double l = v + b; b = l + v; v = (y - l - c) * G; c += 2 * v; bp = l; return y / k;
  }
};
// the TB-303's diode ladder (after Open303's TeeBeeFilter)
struct Acid {
  const Kit* L; double a = 0, b = 0, c = 0, d = 0, x1 = 0, y1 = 0, hc, B = 0, g = 0, k = 0;
  explicit Acid(const Kit* l) : L(l) { set(500, 0); hc = std::exp(-2 * PI * 45 / L->R2()); }
  void set(double f, double r) {
    const double w = Kit::cap(f, 16000) / L->R2() * 0.70710678 * 1, x = w, s = (1 - std::exp(-3 * (r > 1 ? 1 : r))) / (1 - std::exp(-3.0)) * (r > 1 ? r : 1);
    B = (0.00045522346 + 6.192218867 * x) / (1 + 12.358354 * x + 4.4156345 * x * x);
    const double kk = x * (x * (x * (x * (x * (x + 7198.69969) - 5837.79171) - 476.47308) + 614.95611) + 213.87126) + 16.998792; const double gg = (kk / 17 - 1) * s + 1; g = gg * (1 + s); k = kk * s * 1.12;
  }
  static double shape(double x) { const double q = x > 1.4 ? 1.4 : x < -1.4 ? -1.4 : x; return q - q * q * q / 6; }
  double run(double x) { const double fb = k * shape(d), y = 0.5 * (1 + hc) * (fb - x1) + hc * y1; x1 = fb; y1 = y; const double u = x - y; a += 2 * B * (u - a + b); b += B * (a - 2 * b + c); c += B * (b - 2 * c + d); d += B * (c - 2 * d); return 2 * g * d; }
};
// two integrators: lp, bp, hp
struct Sv {
  const Kit* L; double a = 0, b = 0, lp = 0, bp = 0, hp = 0, soft = 0.3, g = 0, k = 0;
  explicit Sv(const Kit* l) : L(l) { set(1000, 1); }
  void set(double f, double q) { g = Kit::tan(Kit::cap(f, L->R2() * 0.4), L->R2()); k = 1 / q; }
  double run(double x) { const double kk = k + soft * bp * bp, h = (x - (g + kk) * a - b) / (1 + g * (g + kk)), bb = g * h + a, l = g * bb + b; a = g * h + bb; b = g * bb + l; if (a > 4) a = 4; else if (a < -4) a = -4; hp = h; bp = bb; return lp = l; }
};

// ---------------------------------------------------------------- what a core sees
// S: the settings sent with set (type, octave and so on), any key, numbers or arrays. Keys are looked up once, by id
struct SMap {
  std::vector<std::string> keys; std::vector<J> vals; std::vector<double> num;
  int id(const std::string& k) { for (size_t i = 0; i < keys.size(); i++) if (keys[i] == k) return (int)i; keys.push_back(k); vals.emplace_back(); num.push_back(NAN); return (int)keys.size() - 1; }
  double operator[](int i) const { return num[i]; }
  const J& arr(int i) const { return vals[i]; }
  void assign(const J& o) { for (auto& kv : o.o) { const int i = id(kv.first); vals[i] = kv.second; num[i] = jval(kv.second); } }
  void setNum(int i, double v) { vals[i] = J(); vals[i].t = J::Num; vals[i].n = v; num[i] = v; }
};
// an event: a note, a clock, a gate. Missing fields are NaN
struct Ev { std::string port; double on = NAN, vel = NAN, acc = NAN, slide = NAN, midi = NAN, step = NAN, dur = NAN, voice = NAN, id = NAN, t = 0; bool off = false; };
inline bool has(double x) { return x == x; }
// an AudioParam's values for this block: one value when it does not move
struct PArr { const float* p = nullptr; int len = 1; float operator[](int i) const { return p[i]; } };
struct Ctx {
  const float* I[16] = {nullptr}; float* O[16] = {nullptr}; double V[32] = {0}; PArr P[32]; SMap* S = nullptr;
};
struct Core {
  virtual ~Core() = default;
  virtual void set(SMap&) {}
  virtual void ev(const std::string&, const Ev&, SMap&) {}
  virtual void run(Ctx& c, int a, int b) = 0;
  virtual bool msg(Obj&) { return false; }
};
struct Def {
  std::vector<std::string> ins; std::vector<std::pair<std::string, int>> gates; std::vector<std::pair<std::string, bool>> outs;  // outs: name, is cv
  std::vector<std::string> pars; std::vector<std::string> fast;
  std::function<Core*(Kit&, SMap&, int v, int side)> make;
};
// registers "part-<kind>"
void define(const char* kind, Def d);
struct Reg { Reg(const char* kind, Def d) { define(kind, std::move(d)); } };

}  // namespace parts
}  // namespace wa

// studio.h: Studio's Lib2 (src/studio.js) in C++: the building blocks of the studio gear cores, on top of hw::Lib.
#pragma once
#include <cstring>
#include "hw.h"

namespace wa {
namespace hw {

// a table made by StudioLib::stage or by hand, read with look()
struct Curve { std::vector<float> t; double swing = 1, k = 0; };

struct StudioLib : Lib {
  std::vector<double> LA = std::vector<double>(1002), LD = std::vector<double>(1002);
  explicit StudioLib(double rate) : Lib(rate) {
    for (int i = 0; i < 1002; i++) { const double q = i / 50.0, c = q != 0 ? 1 / std::tanh(q) : 0; LA[i] = q < 0.03 ? q / 3 : c - 1 / q; LD[i] = q < 0.03 ? 1.0 / 3 : 1 / (q * q) - c * c + 1; }
  }
  static double db(double x) { return 20 * std::log10(x < 1e-7 ? 1e-7 : x); }
  static double amp(double d) { return std::pow(10.0, d / 20); }
  double co(double t) const { return 1 - std::exp(-1 / std::max(1.0, t * sr)); }
  // one common-cathode valve stage for grid voltages -swing..+swing
  struct StageOpt { double Bp = 280, Rp = 100e3, bias = -1.4, swing = 4; };
  static Curve stage(const char* name, StageOpt o, int N = 513) {
    struct Tube { const char* n; double mu, ex, kg, kp, kvb; };
    static const Tube TUBES[] = {{"ax7", 101.24, 1.267, 1002.9, 699.73, 300}, {"at7", 60, 1.35, 460, 300, 300}, {"au7", 21.5, 1.3, 1180, 84, 300}, {"ef", 70, 1.35, 760, 500, 320}, {"dj8", 28, 1.3, 330, 320, 300}};
    const Tube* tb = &TUBES[0]; for (auto& x : TUBES) if (!std::strcmp(x.n, name)) tb = &x;
    const double mu = tb->mu, ex = tb->ex, kg = tb->kg, kp = tb->kp, kvb = tb->kvb;
    auto ip = [&](double vg, double vp) { if (vp <= 0) return 0.0; const double e = vp / kp * std::log1p(std::exp(std::min(60.0, kp * (1 / mu + vg / std::sqrt(kvb + vp * vp))))); return e > 0 ? 2 * std::pow(e, ex) / kg : 0.0; };
    auto solve = [&](double vg) { if (vg > 0) vg = vg / (1 + vg * 2.4); double lo = 0, hi = o.Bp; for (int i = 0; i < 26; i++) { const double v = (lo + hi) / 2; if (o.Bp - o.Rp * ip(vg, v) > v) lo = v; else hi = v; } return lo; };
    Curve T; T.t.resize(N); const double v0 = solve(o.bias), k = (solve(o.bias - 0.02) - solve(o.bias + 0.02)) / 0.04;
    for (int i = 0; i < N; i++) { const double x = ((double)i / (N - 1) * 2 - 1) * o.swing; T.t[i] = (float)((v0 - solve(o.bias + x)) / (truthy(k) ? k : 1)); }
    T.swing = o.swing; T.k = k; return T;
  }
  static double look(const Curve& T, double x) { const int n = (int)T.t.size() - 1; const double p = (x / T.swing + 1) * 0.5 * n; if (p <= 0) return T.t[0]; if (p >= n) return T.t[n]; const int i = (int)p; return T.t[i] + ((double)T.t[i + 1] - T.t[i]) * (p - i); }
};

// cookbook biquad; set() does nothing when nothing changed
enum BqType { BQ_NONE = 0, BQ_LP, BQ_HP, BQ_BP, BQ_NT, BQ_PK, BQ_LS, BQ_HS, BQ_AP, BQ_6L, BQ_6H };
struct Biquad {
  const Lib* L = nullptr; double z1 = 0, z2 = 0, b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0; int t = -1; double f = NAN, q = NAN, g = NAN;
  Biquad() = default;
  explicit Biquad(const Lib* l) : L(l) {}
  Biquad& set(int ty, double fr, double Q = 0.7071, double G = 0) {
    const double sr = L->sr; fr = Lib::clamp(fr, 5, sr * 0.47); if (t == ty && f == fr && q == Q && g == G) return *this; t = ty; f = fr; q = Q; g = G;
    const double w = 2 * PI * fr / sr, c = std::cos(w), s = std::sin(w), al = s / (2 * Q), A = std::pow(10.0, G / 40); double B0, B1, B2, A0, A1, A2;
    if (ty == BQ_6L || ty == BQ_6H) { const double k = std::tan(w / 2), n = 1 / (1 + k); b0 = ty == BQ_6L ? k * n : n; b1 = ty == BQ_6L ? k * n : -n; b2 = 0; a1 = (k - 1) * n; a2 = 0; return *this; }
    if (ty == BQ_PK) { B0 = 1 + al * A; B1 = A1 = -2 * c; B2 = 1 - al * A; A0 = 1 + al / A; A2 = 1 - al / A; }
    else if (ty == BQ_LS || ty == BQ_HS) { const double r = 2 * std::sqrt(A) * al, m = ty == BQ_LS ? 1 : -1; B0 = A * ((A + 1) - m * (A - 1) * c + r); B1 = m * 2 * A * ((A - 1) - m * (A + 1) * c); B2 = A * ((A + 1) - m * (A - 1) * c - r); A0 = (A + 1) + m * (A - 1) * c + r; A1 = -m * 2 * ((A - 1) + m * (A + 1) * c); A2 = (A + 1) + m * (A - 1) * c - r; }
    else { A0 = 1 + al; A1 = -2 * c; A2 = 1 - al; if (ty == BQ_LP) { B0 = B2 = (1 - c) / 2; B1 = 1 - c; } else if (ty == BQ_HP) { B0 = B2 = (1 + c) / 2; B1 = -(1 + c); } else if (ty == BQ_BP) { B0 = al; B1 = 0; B2 = -al; } else if (ty == BQ_NT) { B0 = B2 = 1; B1 = -2 * c; } else { B0 = 1 - al; B1 = -2 * c; B2 = 1 + al; } }
    b0 = B0 / A0; b1 = B1 / A0; b2 = B2 / A0; a1 = A1 / A0; a2 = A2 / A0; return *this;
  }
  double run(double x) { const double y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; if (z1 < 1e-20 && z1 > -1e-20) z1 = 0; return y; }
  void clear() { z1 = z2 = 0; }
};

struct AllPass {
  std::vector<float> b; int i = 0; double a = 0;
  AllPass() : b(1, 0.0f) {}
  AllPass(int k, double a_) : b(std::max(1, k), 0.0f), a(a_) {}
  double run(double x) { const double z = b[i], y = a * x + z; b[i] = (float)(x - a * y); if (++i >= (int)b.size()) i = 0; return y; }
};

// two samples for every one and back again through half-band all-passes, so a shaper does not alias
struct Twice {
  double u[8] = {0}, d[8] = {0};
  static double ap(double* s, int i, double x, double a) { const double y = a * (x - s[i + 1]) + s[i]; s[i] = x; s[i + 1] = y; return y; }
  template <class F> double run(double x, F&& f) {
    const double p = ap(u, 2, ap(u, 0, x, 0.0798664262), 0.545353651), q = ap(u, 6, ap(u, 4, x, 0.283829345), 0.834411891);
    const double a = f(p), b = f(q); const double r1 = ap(d, 2, ap(d, 0, b, 0.0798664262), 0.545353651); const double r2 = ap(d, 6, ap(d, 4, a, 0.283829345), 0.834411891); return 0.5 * (r1 + r2);
  }
};

// transformer: the core saturates on low notes first
struct Iron {
  double lo = 0, c = 0, dc = 0;
  Iron() = default;
  explicit Iron(const Lib* L) : c(L->lp1(90)) {}
  double run(double x, double amt) { lo += (x - lo) * c; const double f = lo * (1 + amt * 3), s = Lib::tanh(f) / (1 + amt * 3 * 0.55) + 0.06 * amt * lo * lo; const double y = x + (s - lo) * amt; dc += (y - dc) * 0.0008; return y - dc; }
};

// Jiles-Atherton hysteresis, second-order Runge-Kutta
struct Hyst {
  const StudioLib* L = nullptr; double M = 0, H = 0, dH = 0, Ms = 0, a = 0, c = 0, k = 0, al = 0;
  Hyst() = default;
  explicit Hyst(const StudioLib* l) : L(l) { set(0.5, 0.5, 0.5); }
  void set(double drive, double sat, double bias) { Ms = 0.5 + 1.5 * (1 - sat); a = Ms / (0.01 + 6 * drive); c = std::max(0.03, std::sqrt(bias) - 0.01); k = 0.47875; al = 0.0016; }
  double f(double M_, double H_, double dH_) const {
    const double Q = (H_ + al * M_) / a; double q = Q < 0 ? -Q : Q; if (q > 19.9) q = 19.9; const double p = q * 50; const int i = (int)p; const double t = p - i;
    const double la = L->LA[i] + (L->LA[i + 1] - L->LA[i]) * t, Ld = L->LD[i] + (L->LD[i + 1] - L->LD[i]) * t, Md = Ms * (Q < 0 ? -la : la) - M_, d = dH_ >= 0 ? 1 : -1, x = c * Ms / a * Ld;
    const double t1 = (d > 0) == (Md > 0) ? (1 - c) * Md / ((1 - c) * d * k - al * Md) : 0; return dH_ * (t1 + x) / (1 - al * x);
  }
  double run(double h) { const double d = h - H, k1 = f(M, H, d), k2 = f(M + k1 * 0.5, H + d * 0.5, d); double m = M + k2; if (!(m < 4 && m > -4)) m = 0; M = m; H = h; return m; }
};

// speed error of a tape transport: drift, wow, flutter
struct Transport {
  Lib* L = nullptr; double a = 0, b = 0, c = 0, d = 0, t = NAN, wow = NAN, flut = NAN; int n = 0;
  Transport() = default;
  explicit Transport(Lib* l) : L(l) { a = L->rnd(); b = L->rnd(); c = L->rnd(); }
  void run(double rate = 1) { const double sr = L->sr; a += 0.63 * rate / sr; b += 6.9 * rate / sr; c += 11.3 * rate / sr; if ((n++ & 255) == 0) t = L->noise(); d += (t - d) * 0.00008; wow = 0.7 * L->sin(a) + 2.2 * d; flut = 0.6 * L->sin(b) + 0.4 * L->sin(c); }
};

// true while a module has something to do: input, or a tail of `sec` seconds after it
struct Awake {
  double n = 0, max = 0;
  Awake() = default;
  Awake(const Lib* L, double sec) : max(sec * L->sr) {}
  bool on(int a, int b, std::initializer_list<const float*> bufs) { for (const float* x : bufs) for (int i = a; i < b; i += 4) if (x[i] > 1e-6 || x[i] < -1e-6) { n = 0; return true; } n += b - a; return n < max; }
};

// slow meter for the display
struct Vu {
  double v = 0, p = 0, c = 0, d = 0;
  Vu() = default;
  Vu(const StudioLib* L, double t = 0.3) : c(L->co(t / 2.3)), d(1 - 1 / (L->sr * 0.4)) {}
  void run(double x) { const double a = x < 0 ? -x : x; v += (a - v) * c; p = a > p ? a : p * d; }
};

// P follows S: numbers glide so that knobs never zip; hard ones jump. step() every 16 samples
struct Glide {
  struct K { double* s; double* p; bool hard; };
  std::vector<K> ks; double c = 0;
  void init(const Lib* L, std::initializer_list<K> list, double t = 0.02) { ks = list; c = 1 - std::exp(-16 / (t * L->sr)); for (auto& k : ks) *k.p = *k.s; }
  void step() { for (auto& k : ks) if (!k.hard) { const double d = *k.s - *k.p; *k.p = d < 1e-6 && d > -1e-6 ? *k.s : *k.p + d * c; } for (auto& k : ks) if (k.hard) *k.p = *k.s; }
};

// declares S.name and P.name, and lists them for Fields and Glide
#define SP_DECL(k, v) double k = v, P_##k = v;
#define SP_FIELD(k, v) {#k, &k},
#define SP_GLIDE(k, v) {&k, &P_##k, false},

}  // namespace hw
}  // namespace wa

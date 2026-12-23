// Marrow (src/marrow.js): a wavetable voice with mutators, ladder and state-variable filters.
// Satchel (src/satchel.js): eight small engines, eight effects and a four-track loop tape.
#include "hw.h"

namespace wa {
namespace hw {
namespace {

constexpr int MN = 1024;
using Table = std::vector<float>;
std::vector<std::vector<Table>> marrowWaves() {
  auto H = [](const std::vector<double>& list) { Table t(MN + 1); double p = 0; std::vector<double> y(MN, 0.0);
    for (int i = 0; i < MN; i++) { double v = 0; for (size_t h = 0; h < list.size(); h++) if (list[h] != 0) v += list[h] * std::sin(2 * PI * i * (h + 1) / MN); t[i] = (float)v; p = std::max(p, std::fabs(v)); }
    for (int i = 0; i < MN; i++) t[i] = (float)(t[i] / (p != 0 ? p : 1)); t[MN] = t[0]; return t; };
  auto mk = [&](int n, const std::function<double(int)>& f) { std::vector<double> l(n); for (int i = 0; i < n; i++) l[i] = f(i + 1); return H(l); };
  auto bump = [](double c, double w) { return [c, w](int h) { const double q = (h - c) / w; return std::exp(-(q * q)); }; };
  auto odd = [](int h) { return (double)(h % 2); };
  std::vector<std::vector<Table>> W(6);
  W[0] = {mk(1, [](int) { return 1.0; }), mk(3, [](int h) { const double a[3] = {1, 0.3, 0.1}; return a[h - 1]; }), mk(12, [&](int h) { return odd(h) / h / h * (h % 4 == 1 ? 1 : -1); }), mk(6, [](int h) { return 1.0 / h / h; }),
          mk(8, [](int h) { return 1 / std::pow(h, 1.6); }), mk(16, [](int h) { return 1 / std::pow(h, 1.4); }), mk(24, [](int h) { return 1 / std::pow(h, 1.25); }), mk(32, [](int h) { return 1.0 / h; })};
  W[1] = {mk(1, [](int) { return 1.0; }), mk(9, [&](int h) { return odd(h) / h / h; }), mk(9, [&](int h) { return odd(h) / h; }), mk(21, [&](int h) { return odd(h) / std::pow(h, 1.2); }), mk(31, [&](int h) { return odd(h) / h; }),
          mk(15, [&](int h) { return odd(h) * (h < 4 ? 0.4 : 0.35 / std::sqrt((double)h)); }), mk(20, [](int h) { return std::sin(PI * h * 0.3) / h; }), mk(28, [](int h) { return std::sin(PI * h * 0.15) / h; })};
  W[2] = {mk(32, [](int h) { return 1.0 / h; }), mk(32, [](int h) { return 1 / std::pow(h, 0.85); }), mk(28, [](int h) { return (h % 3 ? 1 : 0.2) / h; }), mk(28, [](int h) { return (h % 4 ? 0.7 : 1.3) / h; }),
          mk(24, [](int h) { return (h % 2 ? 1 : 0.9) / std::pow(h, 0.7); }), mk(30, [](int h) { return std::fabs(std::cos(h * 0.9)) / std::pow(h, 0.7); }), mk(24, [](int h) { return h < 3 ? 0.8 : 0.35 / std::sqrt((double)h); }),
          mk(24, [](int h) { return std::fabs(std::sin(h * 1.3)) / std::pow(h, 0.6); })};
  for (double c : {2.0, 3.0, 4.0, 5.5, 7.0, 9.0, 11.0, 14.0}) { auto b1 = bump(c, 1.6), b2 = bump(c * 1.8, 2); W[3].push_back(mk(26, [=](int h) { return b1(h) + 0.55 / h + 0.35 * b2(h); })); }
  for (auto& l : std::vector<std::vector<double>>{{1, 0.6, 0.4}, {1, 0.2, 0.8, 0.1, 0.4}, {0.8, 1, 0.6, 0.7, 0.3}, {0.6, 0.9, 1, 0.8, 0.6, 0.4}, {1, 0.1, 0.7, 0.1, 0.6, 0.1, 0.5}, {0.5, 0.8, 0.9, 1, 0.8, 0.7, 0.5, 0.4}, {1, 0.9, 0.4, 0.7, 0.3, 0.6, 0.2, 0.5}, {0.7, 0.7, 0.8, 0.8, 0.9, 0.7, 0.6, 0.5, 0.5, 0.4}}) W[4].push_back(H(l));
  const int S5[8] = {3, 5, 7, 9, 11, 13, 15, 17}; for (int k = 0; k < 8; k++) { const int s = S5[k]; W[5].push_back(mk(20 + k, [=](int h) { return (0.4 + std::fabs(std::sin(h * s * 1.7))) / std::pow(h, 0.95 - k * 0.04); })); }
  return W;
}
struct MarrowLib : Lib { std::vector<std::vector<Table>> W; explicit MarrowLib(double sr) : Lib(sr), W(marrowWaves()) {} };

struct Marrow : Core {
  MarrowLib& L; const double sr;
  double set_ = 0, sc1 = 0.3, sc2 = 0.5, mt1 = 0, md1 = 0.3, mt2 = 0, md2 = 0.3, o2 = 0, dt = 0.1, o3 = 1, o3o = -12, l1s = 0.8, l2s = 0.6, l3 = 0.3, ring = 0, noise = 0, cut = 1500, res = 0.2, morph = 0, f2 = 0.6, rt = 0, fenv = 0.3, sen = 0.2,
         atk = 0.01, dec = 0.6, sus = 0.6, rel = 0.4, fat = 0.01, fde = 0.6, fsu = 0.3, r1 = 0.4, d1 = 1, a1 = 0.2, r2 = 2, d2 = 0, a2 = 0, width = 0.6, cho = 0.3, del = 0.1, rev = 0.2, level = 0.6, gl = 0, bpm = 120, warm = 0.2;
  Fields S{{"set", &set_}, F_(sc1), F_(sc2), F_(mt1), F_(md1), F_(mt2), F_(md2), F_(o2), F_(dt), F_(o3), F_(o3o), {"l1", &l1s}, {"l2", &l2s}, F_(l3), F_(ring), F_(noise), F_(cut), F_(res), F_(morph), F_(f2), F_(rt), F_(fenv), F_(sen),
           F_(atk), F_(dec), F_(sus), F_(rel), F_(fat), F_(fde), F_(fsu), F_(r1), F_(d1), F_(a1), F_(r2), F_(d2), F_(a2), F_(width), F_(cho), F_(del), F_(rev), F_(level), F_(gl), F_(bpm), F_(warm)};
  struct Out { double f = 0, s1 = 0, s2 = 0, m1 = 0, m2 = 0, g = 0, l = 0, r = 0; };
  struct Voice { bool on = false; double age = 0, p[4] = {0}; Env am, fe, me; Ladder ld; SVF sv; Out o; double st[6] = {0}; double f = 0, c = 0, vel = 0, pn = 0; };
  std::vector<Voice> V; Space sp; double age = 0, l1 = 0, l2 = 0, dc = 0, lf = NAN; int tk = 0;
  explicit Marrow(MarrowLib& l) : L(l), sr(l.sr), V(8), sp(&l) { for (auto& v : V) { v.am = Env(&L); v.fe = Env(&L); v.me = Env(&L); v.ld = Ladder(&L); v.sv = SVF(&L); } }
  static double scan(const std::vector<Table>& t, double a, double q) {
    a = Lib::clamp(a) * 6.999; const int i = (int)a; const double m = a - i; q -= std::floor(q); const double x = q * MN; const int j = (int)x; const double f = x - j; const Table& A = t[i]; const Table& B = t[i + 1];
    const double u = A[j] + ((double)A[j + 1] - A[j]) * f; return u + (B[j] + ((double)B[j + 1] - B[j]) * f - u) * m;
  }
  double bend(double type, double p, double a) const {
    if (type == 4) { const double w = 0.5 + a * 0.45; return p < w ? p * 0.5 / w : 0.5 + (p - w) * 0.5 / (1 - w); }
    if (type == 5) { const double w = 1 + a * 3; const double q = (p - 0.5) * w + 0.5; return q < 0 ? 0 : q > 1 ? 0.9999 : q; }
    if (type == 3) { const double q = p * (1 + a * 3); return q - std::floor(q); }
    if (type == 1) return p + a * 0.35 * L.sin(p) + 1;
    return p;
  }
  double mut(const std::vector<Table>& t, double a, double ty, double am, double p, double d, double* st) {
    if (!truthy(ty)) return scan(t, a, p);
    if (ty == 2) { double y = scan(t, a, p); for (int i = 0; i < 2; i++) { const double e = d * (1 + (i ? -1 : 1) * am * am * 0.018); st[i] += e; if (st[i] >= 1) st[i] -= 1; y += scan(t, a, st[i]) * 0.8; } return y * 0.45; }
    if (ty == 6) { const double h = 1 + std::floor(am * 5.99); return scan(t, a, p) * (1 - am * 0.6) + scan(t, a, p * h) * am * 0.6; }
    if (ty == 7) return (scan(t, a, p) - scan(t, a, p + 0.02 + am * 0.46) * 0.85) * 0.75;
    double y = scan(t, a, bend(ty, p, am)); if (ty == 3) { const double e = std::min(1.0, (1 - p) * 12); y *= e; } return y;
  }
  void set(const J& o) override { S.assign(o); sp.set(45 / bpm, 0.42, 0.6, NAN, NAN); }
  bool msg(std::string& s) override { int n = 0; for (auto& v : V) if (v.on) n++; Obj(s).num("v", n).done(); return true; }
  void on(const J& e) override {
    Voice& v = pick(V); v.f = Lib::mtof(e["midi"].num(NAN)); v.c = gl > 0.01 && truthy(lf) ? lf : v.f; lf = v.f;
    if (!v.on) { for (int i = 0; i < 4; i++) v.p[i] = i == 1 ? 0.3 : 0; for (int i = 0; i < 6; i++) v.st[i] = L.rnd(); v.sv.clear(); for (double& x : v.ld.s) x = 0; }
    v.on = true; v.age = ++age; v.vel = e["vel"].num(NAN); v.pn = (std::fmod(age, 4) - 1.5) / 1.5; const double dur = e["dur"].num(NAN); v.am.on(atk, dec, sus, rel, dur, false); v.fe.on(fat, fde, fsu, rel, dur, true); ctl(v);
  }
  void ctl(Voice& v) {
    Out& o = v.o; const double x1 = L.sin(l1) * a1, x2 = L.sin(l2 + v.age * 0.13) * a2; auto m = [&](double d) { return (d1 == d ? x1 : 0) + (d2 == d ? x2 : 0); };
    v.c += (v.f - v.c) * (gl > 0.01 ? 1 - std::exp(-16 / (gl * gl * 0.5 * sr)) : 1); const double e = v.fe.v; o.f = v.c * std::pow(2.0, m(4) * std::fabs(m(4))) / sr;
    o.s1 = sc1 + m(1) * 0.6 + e * sen; o.s2 = sc2 + m(1) * 0.6 + e * sen; o.m1 = Lib::clamp(md1 + m(2) * 0.6); o.m2 = Lib::clamp(md2 + m(2) * 0.6);
    const double fc = jmin(12000.0, cut * std::pow(2.0, fenv * e * 5 + m(3) * 2.5 + (v.vel - 0.8))); v.ld.set(fc, res); v.sv.set(jmin(12000.0, 60 * std::pow(160.0, f2)), 0.9); o.g = (0.4 + 0.6 * v.vel) * (1 + std::min(0.0, m(5)));
    const double p = Lib::clamp(v.pn * width * 0.6 + m(6), -1, 1); o.l = std::cos((p + 1) * PI / 4) * 1.3; o.r = std::sin((p + 1) * PI / 4) * 1.3;
  }
  void render(float* oL, float* oR, int a, int b, const float*, const float*, const float*, std::vector<float*>*) override {
    const double lv = level * level * 1.6, r2_ = std::pow(2.0, (o2 + dt * dt * 0.6) / 12), r3 = std::pow(2.0, o3o / 12), mo = morph * 2; const std::vector<Table>& t = L.W[std::max(0, std::min(5, (int)set_))];
    for (int i = a; i < b; i++) {
      const bool k = (tk = (tk + 1) & 15) == 0; if (k) { l1 += 16 * r1 / sr; l2 += 16 * r2 / sr; if (l1 >= 1) l1 -= 1; if (l2 >= 1) l2 -= 1; } double l = 0, r = 0;
      for (auto& v : V) {
        if (!v.on) continue; const double am = v.am.next(); v.fe.next(); if (!v.am.st) { v.on = false; continue; } if (k) ctl(v);
        const Out& o = v.o; double* p = v.p; const double d = std::min(0.2, o.f), d2_ = std::min(0.2, d * r2_), d3 = std::min(0.2, d * r3); p[0] += d; if (p[0] >= 1) p[0] -= 1; p[1] += d2_; if (p[1] >= 1) p[1] -= 1; p[2] += d3; if (p[2] >= 1) p[2] -= 1;
        const double y1 = mut(t, o.s1, mt1, o.m1, p[0], d, v.st), y2 = l2s > 0.01 || ring > 0.01 ? mut(t, o.s2, mt2, o.m2, p[1], d2_, v.st + 3) : 0,
                     y3 = l3 < 0.01 ? 0 : o3 == 0 ? L.sin(p[2]) : o3 == 1 ? Lib::tri(std::fmod(p[2] + 0.25, 1)) : o3 == 2 ? -Lib::saw(p[2], d3) : Lib::sqr(p[2], d3) * 0.8;
        double x = (y1 * l1s + y2 * l2s + y3 * l3 + y1 * y2 * ring) * 0.55; if (noise > 0.01) x += L.noise() * noise * 0.3; if (warm > 0.01) x = Lib::tanh(x * (1 + warm * 4)) / (1 + warm * 2);
        double y = v.ld.run(x); const double z = truthy(rt) ? x : y, q = v.sv.run(z), w = mo < 1 ? q * (1 - mo) + v.sv.bp * mo : v.sv.bp * (2 - mo) + v.sv.hp * (mo - 1);
        y = rt == 0 ? w : rt == 1 ? (y + w) * 0.7 : y; y *= am * o.g; l += y * o.l; r += y * o.r;
      }
      const double mm = (l + r) * 0.5; dc += (mm - dc) * 0.0008; sp.run(mm * cho * 0.6, mm * del * 0.55, mm * rev * 0.6); oL[i] = (float)(Lib::tanh((l - dc) * 0.9 + sp.oL) * lv); oR[i] = (float)(Lib::tanh((r - dc) * 0.9 + sp.oR) * lv);
    }
  }
};
Define<MarrowLib, Marrow> regMarrow("marrow");

struct Satchel : Core {
  Lib& L; const double sr;
  double eng = 0, c1 = 0.4, c2 = 0.4, c3 = 0.3, c4 = 0.3, atk = 0.005, dec = 0.4, sus = 0.5, rel = 0.3, gl = 0, lfo = 0, lrate = 3, lamt = 0, fx = 0, f1 = 0.5, f2 = 0.4, mix = 0.4, tape = 1, t1 = 0.8, t2 = 0.8, t3 = 0.8, t4 = 0.8, tlev = 0.7, level = 0.6, bpm = 120;
  Fields S{F_(eng), F_(c1), F_(c2), F_(c3), F_(c4), F_(atk), F_(dec), F_(sus), F_(rel), F_(gl), F_(lfo), F_(lrate), F_(lamt), F_(fx), F_(f1), F_(f2), F_(mix), F_(tape), F_(t1), F_(t2), F_(t3), F_(t4), F_(tlev), F_(level), F_(bpm)};
  struct Voice { bool on = false; double age = 0; Env am; double p[8] = {0}; Delay d; bool hasD = false; double lp = 0, fb = 0; SVF f; double x = 0, t = 0, c = 0, vel = 0; };
  struct Track { std::vector<float> b; double has = 0; };
  std::vector<Voice> V; Delay del, de2; SVF sf, sg; Space sp; int max; Track T[4];
  double age = 0, lp = 0, lr = 0, lv = 0, hold = 0, hy = 0, ev = 0, dt, pos = 0, len = 0, rec = -1, left = 0, wp = 0, dc = 0, tp = 1, fb1 = 0, lf = NAN; int k = 0;
  explicit Satchel(Lib& l) : L(l), sr(l.sr), V(6), del(&l, 2.2), de2(&l, 0.4), sf(&l), sg(&l), sp(&l) { max = (int)std::floor(sr * 16.1); dt = 0.3 * sr; for (auto& v : V) { v.am = Env(&L); v.f = SVF(&L); v.d = Delay(&L, 0.06); } }
  double osc(Voice& v, double d, double a, double b, double c, double e) {
    double* p = v.p; p[0] += d; if (p[0] >= 1) p[0] -= 1; const double q = p[0]; auto sub = [&]() { p[7] += d / 2; if (p[7] >= 1) p[7] -= 1; return L.sin(p[7]); };
    switch ((int)eng) {
      case 0: { double y = 0; const int n = 2 + i32(a * 4.99); for (int i = 0; i < n; i++) { const double g = d * (1 + (std::fmod(i * 0.618, 1) - 0.5) * b * b * 0.03 + L.sin(lp * 0.13 + i * 0.37) * c * 0.004); p[i + 1] += g; if (p[i + 1] >= 1) p[i + 1] -= 1; y -= Lib::saw(p[i + 1], g); } y = y / std::sqrt((double)n) * 0.6; return y + sub() * e * 0.7; }
      case 1: {
        if (!v.hasD) { v.hasD = true; std::fill(v.d.b.begin(), v.d.b.end(), 0.0f); v.d.w = 0; }
        if (v.x > 0.001) v.x *= 0.998; const double s = v.d.get(std::max(2.0, 1 / d - 1.1 - (1 - b) * 0.6)); v.lp += (s - v.lp) * (0.3 + 0.65 * (1 - b * 0.8)); const double g = std::pow(0.001, 1 / (d * sr * (0.3 + a * a * 7)));
        v.d.put(L.noise() * v.x * (0.4 + c * 0.6) + v.lp * std::min(0.9996, g)); v.f.set(180 + e * 900, 1.2); v.f.run(v.lp); return v.lp * 2.6 + v.f.bp * e * 2;
      }
      case 2: { p[1] += d * (1 + b * b * 0.012); if (p[1] >= 1) p[1] -= 1; const double w = 0.5 + 0.44 * Lib::clamp(a + c * 0.5 * L.sin(lp * 0.21)); const double y = (Lib::sqr(q, d, w) + (b > 0.02 ? Lib::sqr(p[1], d, 1 - w) : 0)) * 0.42; return y + sub() * e * 0.7; }
      case 3: { const double o = 1 + i32(a * 3.99), st = std::pow(2.0, 2 + (1 - b) * 5), h = L.sin(q) * 0.7 + L.sin(q * o * 2) * 0.35; double y = jround(h * st) / st; y = y * (1 - c) + y * L.sin(q * 3) * c; v.lp += (y - v.lp) * (1 - e * 0.93); return v.lp * 0.95; }
      case 4: { const double w = 0.5 - a * 0.46, r = q < w ? q * 0.5 / w : 0.5 + (q - w) * 0.5 / (1 - w); p[1] += d * (1 + c * 0.006); if (p[1] >= 1) p[1] -= 1; const double z = p[1], r2 = z < w ? z * 0.5 / w : 0.5 + (z - w) * 0.5 / (1 - w);
        auto g = [&](double x) { return L.sin(x + 0.25) * (1 - b * 0.5) + L.sin(x * 2 + 0.25) * b * 0.5; }; const double y = (g(r) + (c > 0.02 ? g(r2) : 0)) * 0.55; return y + sub() * e * 0.7; }
      case 5: { double y = 0; for (int i = 0; i < 3; i++) { const double g = d * (1 + (i - 1) * a * a * 0.012) * (i == 2 && b > 0.5 ? 1.498 : 1); p[i + 1] += g; if (p[i + 1] >= 1) p[i + 1] -= 1; y -= Lib::saw(p[i + 1], g); } y = Lib::tanh(y * (0.4 + c * 2.5)); v.lp += (y - v.lp) * (1 - e * 0.97); v.fb += (v.lp - v.fb) * (1 - e * 0.97); return v.fb * 0.75; }
      case 6: { static constexpr double R[5] = {1, 1, 2, 3, 4}; const double r = R[std::min(4, i32(a * 5))]; p[1] += d * r; if (p[1] >= 1) p[1] -= 1; const double m = L.sin(p[1] + v.fb * c * 0.4); v.fb = (v.fb + m) / 2; const double y = L.sin(q + m * b * v.am.v * 0.6 / std::max(1.0, r * 0.7)); v.lp += (y - v.lp) * (1 - e * 0.9); return v.lp; }
      default: {
        const int i = i32(a * 3.99); const double vb = c > 0.05 ? L.sin(lp * 2) * c * 0.01 : 0; p[2] += d * vb; const double z = std::fmod(std::fmod(q + p[2], 1) + 1, 1);
        const double y = i == 0 ? Lib::sqr(z, d, 0.25) * 0.8 : i == 1 ? Lib::sqr(z, d) * 0.7 : i == 2 ? jround(Lib::tri(z) * 7.5) / 7.5 : -Lib::saw(z, d), s = std::pow(2.0, 6 - b * 4.5); v.lp += (jround(y * s) / s - v.lp) * 0.5; return v.lp * 0.8;
      }
    }
  }
  void set(const J& o) override { S.assign(o); sp.set(0.3, 0.3, 0.25 + f1 * 0.5, 0.6 - f2 * 0.5, 3000); }
  bool any() const { for (auto& t : T) if (truthy(t.has)) return true; return false; }
  bool msg(std::string& s) override { int n = 0; for (auto& v : V) if (v.on) n++; const double has[4] = {T[0].has, T[1].has, T[2].has, T[3].has};
    Obj(s).num("pos", truthy(len) ? pos / len : 0).arr("has", has, 4).num("rec", left > 0 ? rec : -1).num("lf", lv).num("v", n).num("len", len / sr).done(); return true; }
  void on(const J& e) override {
    if (e.has("rec") && e["rec"].t != J::Null) {
      if (truthy(e["stop"].num(NAN))) { left = 0; return; }
      const double n = std::min((double)max, jround(e["len"].num(NAN) * sr)); if (n != len) { if (!any()) len = n; } if (!truthy(len)) len = n;
      const int r = (int)e["rec"].num(); if (r < 0 || r > 3) return; Track& t = T[r]; if (t.b.empty()) t.b.assign(max, 0.0f); if (!truthy(e["over"].num(NAN))) std::fill(t.b.begin(), t.b.end(), 0.0f);
      t.has = 1; rec = r; left = len; pos = 0; wp = 0; return;
    }
    if (e.has("wipe") && e["wipe"].t != J::Null) { const int w = (int)e["wipe"].num(); if (w < 0 || w > 3) return; Track& t = T[w]; if (!t.b.empty()) std::fill(t.b.begin(), t.b.end(), 0.0f); t.has = 0; if (!any()) len = 0; return; }
    if (truthy(e["bar"].num(NAN))) { if (truthy(len) && !truthy(left) && std::fabs(tape - 1) < 0.01) pos = 0; return; }
    Voice& v = pick(V); const double f = Lib::mtof(e["midi"].num(NAN)); v.t = f; v.c = gl > 0.01 && truthy(lf) ? lf : f; lf = f;
    if (!v.on) { for (double& x : v.p) x = 0; v.lp = v.fb = 0; for (int i = 1; i < 7; i++) v.p[i] = eng == 0 ? L.rnd() : 0; }
    if (eng == 7 && c4 > 0.1) v.c = f / 2; v.x = 0.9; if (v.hasD) std::fill(v.d.b.begin(), v.d.b.end(), 0.0f); v.on = true; v.age = ++age; v.vel = e["vel"].num(NAN); v.am.on(atk, dec, sus, rel, e["dur"].num(NAN), false);
  }
  void render(float* oL, float* oR, int a, int b, const float*, const float*, const float*, std::vector<float*>*) override {
    const double lev = level * level * 1.6, glc = 1 - std::exp(-1 / ((0.002 + gl * gl * 0.4) * sr)), tl[4] = {t1, t2, t3, t4};
    for (int i = a; i < b; i++) {
      if ((k = (k + 1) & 15) == 0) { const double q = lp; lp += 16 * lrate / sr; if (std::floor(lp) != std::floor(q)) lr = L.noise(); lv = lfo == 0 ? 0 : lfo == 3 ? lv + (lr - lv) * 0.01 : L.sin(lp); if (lp > 1e5) lp = 0; }
      const double la = lamt * lv, pm = lfo == 1 ? 1 + la * la * (la > 0 ? 1 : la < 0 ? -1 : la) * 0.06 + la * 0.004 : 1, cm = lfo == 3 ? la * 0.6 : 0; double y = 0; const double cc1 = Lib::clamp(c1 + cm), cc2 = Lib::clamp(c2 - cm * 0.7);
      for (auto& v : V) { if (!v.on) continue; const double am = v.am.next(); if (!v.am.st) { v.on = false; continue; } v.c += (v.t - v.c) * glc; y += osc(v, std::min(0.2, v.c * pm / sr), cc1, cc2, c3, c4) * am * (0.4 + 0.6 * v.vel); }
      if (lfo == 2) y *= 1 - lamt * (0.5 + 0.5 * lv); y *= 0.75; const double dry = y; double r = 0, l = 0;
      switch ((int)fx) {
        case 1: sp.run(0, 0, y * 0.9); l = sp.oL; r = sp.oR; break;
        case 2: { dt += ((0.06 + f1 * f1 * 1.2) * sr - dt) * 0.0003; const double z = del.get(dt); fb1 += (z - fb1) * 0.35; del.put(Lib::tanh(y + fb1 * f2 * 0.85)); l = z; r = del.get(dt * 0.75); break; }
        case 3: { dt = dt + ((0.004 + f1 * 0.05) * sr - dt) * 0.001; const double z = del.get(dt), z2 = de2.get(dt * 1.37); del.put(Lib::tanh(y + z2 * f2 * 0.8)); de2.put(Lib::tanh(y - z * f2 * 0.8)); l = z * 0.9; r = z2 * 0.9; break; }
        case 4: { sf.set(120 * std::pow(60.0, f1), 0.9); const double z = sf.run(Lib::tanh(y * (1 + f2 * 9)) * (1.1 - f2 * 0.4)); l = r = z; break; }
        case 5: { sf.set(600 + f1 * 2200, 1.6); hold -= 1; if (hold <= 0) { hold += 5; hy = y + L.noise() * f2 * 0.05 * std::min(1.0, std::fabs(y) * 8); } sf.run(Lib::tanh(hy * 3)); l = r = sf.bp * 0.8; break; }
        case 6: { ev += (std::fabs(y) - ev) * (std::fabs(y) > ev ? 0.01 : 0.0004); sf.set(90 * std::pow(70.0, Lib::clamp(f1 + ev * f2 * 1.6)), 2.2); l = r = sf.run(y) * 1.1; break; }
        case 7: { fb1 += (0.1 + f1 * 5) / sr; const double z = L.sin(fb1), w = (0.004 + 0.0035 * f2 * z) * sr; del.put(y); l = del.get(w + 4) * (0.7 + 0.3 * z); r = del.get(0.009 * sr - w) * (0.7 - 0.3 * z); sf.set(500 + 1500 * (0.5 + 0.5 * z * f2), 1.5); sf.run((l + r) * 0.5); l = l * 0.6 + sf.bp * 0.6; r = r * 0.6 + sf.bp * 0.6; break; }
        default: break;
      }
      const double mx = truthy(fx) ? mix : 0; l = dry * (1 - mx) + l * mx * 1.2; r = dry * (1 - mx) + r * mx * 1.2;
      if (truthy(len)) {
        double z = 0; const double ipd = std::floor(pos), f = pos - ipd; const int ip = (int)ipd, jp = (int)std::fmod(ipd + 1, len);
        for (int n = 0; n < 4; n++) { const Track& t = T[n]; if (!truthy(t.has)) continue; z += (t.b[ip] + ((double)t.b[jp] - t.b[ip]) * f) * tl[n]; }
        if (left > 0) { std::vector<float>& t = T[(int)rec].b; const int w = (int)wp; const double e = std::min(std::min(1.0, wp / 200), left / 200); t[w] = (float)Lib::tanh(t[w] + (l + r) * 0.5 * e); wp++; if (--left <= 0) wp = 0; }
        tp += ((left > 0 ? 1 : tape) - tp) * 0.0002; pos += tp; if (pos >= len) pos -= len; else if (pos < 0) pos += len; z *= tlev; l += z; r += z;
      }
      dc += ((l + r) * 0.5 - dc) * 0.0006; oL[i] = (float)(Lib::tanh((l - dc) * 1.3) * lev); oR[i] = (float)(Lib::tanh((r - dc) * 1.3) * lev);
    }
  }
};
Define<Lib, Satchel> regSatchel("satchel");

}  // namespace
}  // namespace hw
}  // namespace wa

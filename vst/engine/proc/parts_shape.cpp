// The workshop's amplifiers and benders (src/partshape.js): VCA, Shaper, RingMod, Dimension and Feedback.
#include "parts.h"

namespace wa {
namespace parts {
namespace {

inline double fa(double x) { return std::fabs(x); }
inline double frac1(double x) { return std::fmod(x, 1.0); }  // JS x % 1 for x >= 0

// ======================= VCA =======================
struct VCA : Core {
  enum { IN, CV, GATE, AM, DUCK, CHOKE, PAN };
  enum { OUT, REST, ENV };
  enum { gain, open, curve, drive, am, duck, pan, att, rel, trem, rate, chr, level };
  Kit& L; int side; double sr, g = 0, ev_ = 0, k = 0, dk = 0, ph = 0, a_ = 0, b_ = 0, l = 0, l2 = 0, sag = 0, sw = 0, pk = 0, vel = NAN; bool seen = false, on = false, chk = false; int kType;
  VCA(Kit& lk, SMap& S, int side_) : L(lk), side(side_), sr(lk.sr) { kType = S.id("type"); }
  void ev(const std::string& p, const Ev& e, SMap&) override {
    if (p == "GATE") { seen = true; on = truthy(e.on); if (on) { vel = 0.35 + 0.65 * e.vel; pk = 1; } } else if (p == "CHOKE") chk = truthy(e.on);
  }
  bool msg(Obj& o) override { o.num("g", g).num("on", on ? 1 : 0).num("dk", dk); return true; }
  void run(Ctx& C, int a, int b) override {
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const float *x = C.I[IN], *cv = C.I[CV], *amI = C.I[AM], *dkI = C.I[DUCK], *pn = C.I[PAN];
    const double c = V[chr], at = L.co(V[att] * 0.4), rl = L.co(V[rel] * 0.3), dr = 1 + V[drive] * V[drive] * 9, md = 1 / std::pow(dr, 0.7), cu = V[curve], lv = V[level] * 1.4; const bool fr = !cv && !seen;
    for (int i = a; i < b; i++) {
      const double dry = x ? x[i] : 0; ev_ += on ? (vel - ev_) * at : -ev_ * rl; pk *= 0.9994;
      double gg = fr ? 1 : V[open] + (1 - V[open]) * ((cv ? cv[i] : 0) + ev_); if (T != 6 && gg < 0) gg = 0; if (gg > 1.5) gg = 1.5; const double sg = gg < 0 ? -1 : 1, ag = gg * sg;
      gg = sg * (cu < 0.5 ? Kit::mix(std::sqrt(ag), ag, cu * 2) : Kit::mix(ag, ag * ag * ag, cu * 2 - 1));
      if (chk) k += (1 - k) * 0.02; else k *= 0.995; gg *= 1 - k;
      if (dkI) { const double e = std::min(1.0, fa(dkI[i]) * 2.4); dk += (e - dk) * (e > dk ? 0.02 : 0.00025); gg *= 1 - dk * V[duck]; }
      if (V[trem] > 0.002) { ph += V[rate] / sr; if (ph >= 1) ph -= 1; gg *= 1 - V[trem] * (0.5 + 0.5 * L.sin(ph)); }
      if (amI) gg *= 1 - V[am] + V[am] * (0.5 + amI[i]) * 1.3;
      if (T == 7) { const double e = fa(dry); sw += ((e > 0.02 ? 1 : 0) - sw) * (e > 0.02 ? L.co(0.05 + c * 1.6) : 0.0008); gg *= sw * sw; }
      else if (T == 8) { const double want = gg > c * 0.8 ? 1 : 0; sw += (want - sw) * 0.02; gg = sw * (gg > 0.6 ? gg : 0.8); }
      else if (T == 9) gg *= 1 + pk * pk * pk * c * 2.2;
      g += (gg - g) * (T == 3 ? (gg > g ? 0.006 : 0.0002 + (1 - g) * 0.0002 + (1 - c) * 0.003) : 0.12); gg = g; const double u = dry * 2 * V[gain] * dr; double y;
      switch (T) {
        case 0: y = Kit::asym(u * 0.7, c * 0.5) * 1.4 * gg; break;
        case 1: y = (u + c * 0.004 * L.noise()) * gg; y = y > 1.6 ? 1.6 : y < -1.6 ? -1.6 : y; break;
        case 2: { const double kk = 0.6 + c * 2; y = Lib::tanh(u * kk) / kk * gg * (1 + c * 0.5); break; }
        case 3: { const double f = L.tan(Lib::clamp(60 * L.exp2(gg * 8.4), 30, sr * 0.4)), h = f / (1 + f); double v = (Lib::tanh(u * 0.8) * 1.25 - a_) * h; double o = v + a_; a_ = o + v; v = (o - b_) * h; o = v + b_; b_ = o + v; y = o * (0.15 + gg); break; }
        case 4: { sag += (fa(u) * gg - sag) * 0.0004; const double bi = 0.35 + sag * c * 1.4; y = (Lib::tanh(u * 0.8 * gg + bi) - Lib::tanh(bi)) * 1.5 / (1 + sag * c); break; }
        case 5: { const double th = (1 - gg) * (0.25 + c); const double z = u, m = fa(z) - th * 0.8; y = m > 0 ? (z < 0 ? -m : m) * (0.4 + gg * 0.6) : 0; y = Lib::tanh(y); break; }
        case 6: y = Lib::tanh(u) * 1.2 * (fa(gg) < c * 0.1 ? 0 : gg); break;
        case 10: { l += (u - l) * 0.035; l2 += (u - l2) * 0.28; const double lo = l, mi = l2 - lo, hi = u - l2, s = c * 0.45; auto q = [&](double z) { z = (gg - z) / (1 - z); return z < 0 ? 0 : z; }; y = lo * gg + mi * q(s) + hi * q(s * 1.8); break; }
        default: y = Lib::tanh(u * 0.8) * 1.25 * gg;
      }
      y *= md; double p = 1; if (side) { const double z = Lib::clamp(V[pan] + (pn ? pn[i] : 0), -1, 1); p = std::sqrt(1 + side * z); if (p > 1.3) p = 1.3; } y *= 0.5;
      C.O[OUT][i] = (float)(Lib::clamp(y, -1.2, 1.2) * p * lv); C.O[REST][i] = (float)(dry * (1 - std::min(1.0, fa(gg))) * lv); C.O[ENV][i] = (float)(gg > 1 ? 1 : gg);
    }
  }
};
Reg rVCA("VCA", Def{{"IN", "CV", "GATE", "AM", "DUCK", "CHOKE", "PAN"}, {{"GATE", 2}, {"CHOKE", 5}}, {{"OUT", false}, {"REST", false}, {"ENV", true}},
                     {"gain", "open", "curve", "drive", "am", "duck", "pan", "att", "rel", "trem", "rate", "chr", "level"}, {},
                     [](Kit& L, SMap& S, int, int side) -> Core* { return new VCA(L, S, side); }});

// ======================= SHAPER =======================
constexpr double VT = 0.025864;
struct Quick {  // the diode equations are solved once, then read from a table
  std::vector<double> T; double k = 1;
  template <class F> void build(F f, double top) { T.assign(4098, 0); k = 4096 / top; for (int i = 0; i < 4098; i++) T[i] = f(i / k); }
  double operator()(double x) const { const double s = x < 0 ? -1 : 1; x *= s * k; if (x > 4096) return s * (T[4096] + (T[4096] - T[4095]) * (x - 4096)); const int i = (int)x; return s * (T[i] + (T[i + 1] - T[i]) * (x - i)); }
};
struct ShaperTables {
  Quick lock, serge;
  ShaperTables() {
    lock.build([](double x) { const double s = x < 0 ? -1 : 1, al = 1, be = 1.5 / VT, D = 7.5e3 * 1e-17 / VT; x *= s; const double z = be * x; return s * (al * x - VT * Kit::lambert(D * std::exp(z > 60 ? 60 : z)) * 1); }, 3);
    serge.build([](double x) { const double s = x < 0 ? -1 : 1; x *= s; const double n = 1.752 * VT, z = x / n; return s * (x - 2 * n * Kit::lambert(33e3 * 2.52e-9 / n * std::exp(z > 60 ? 60 : z))); }, 10);
  }
};
const ShaperTables& shaperTables() { static const ShaperTables t; return t; }

struct Shaper : Core {
  enum { IN, FOLD, BIAS, CHAR, CLK, OFF };
  enum { OUT, GRIT, GATE };
  enum { fold, lean, chr, follow, tone, bias, mix, level };
  Kit& L; const ShaperTables& Q; double sr, x1 = 0, h = 0, ph = 0, pc = 0, e = 0, dc = 0, t1 = 0, t2 = 0, off = 0, w = 0, d = NAN; bool by = false; int kType;
  Shaper(Kit& lk, SMap& S) : L(lk), Q(shaperTables()), sr(lk.sr) { kType = S.id("type"); }
  void ev(const std::string&, const Ev& ev, SMap&) override { by = truthy(ev.on); }
  bool msg(Obj& o) override { o.num("d", d).num("e", e).num("x", x1).num("by", by ? 1 : 0); return true; }
  double shapeAt(int T, double x, double dd, double c, double self) const {
    switch (T) {
      case 0: { const double k = 0.35 + dd * dd * 6; return Kit::mix(Kit::timbre(x * k) * 0.24, Kit::timbre(x * k + 0.6) * 0.24 - Kit::timbre(0.6) * 0.24, c); }
      case 1: { double y = x * (0.35 + dd * dd * 6) * 0.9; const int n = 1 + (int)jround(c * 5); for (int k = 0; k < n; k++) y = Q.serge(y); return Lib::tanh(y * 2.4); }
      case 2: { double y = x * (0.25 + dd * dd * 5) * 0.7; const int n = 1 + (int)jround(c * 3); for (int k = 0; k < n; k++) y = Q.lock(y) * (k ? 1.6 : 1.2); return Lib::tanh(y * 2.2); }
      case 3: { double p = x * (0.5 + dd * dd * 8) * 0.25 + 0.25; p -= std::floor(p); const double t = 1 - 4 * fa(p - 0.5); return Kit::mix(t, -L.sin(p + 0.25), c); }
      case 4: return L.sin(x * (0.16 + dd * dd * 2.6) + c * 0.5);
      case 5: { double p = x * (0.5 + dd * dd * 5) * 0.5 + 0.5; p -= std::floor(p); const double q = p * 2 - 1, y = (q < 0 ? -1 : 1) * 4 * fa(q) * (1 - fa(q)); return Kit::mix(Lib::tanh(x * (1 + dd * 3)), y, 0.3 + c * 0.7); }
      case 6: { const double y = x * (1 + dd * dd * 24), lo = -1 + c * 0.9; return y > 1 ? 1 : y < lo ? lo : y; }
      case 7: { const double y = x * (0.9 + dd * dd * 14); return Kit::asym(y, c * 1.1) * (1 - 0.25 * c); }
      case 8: { const double y = x * (1 + dd * dd * 40), a = 0.35 + c * 0.65; return y > 0 ? a * (1 - std::exp(-y / a)) : -(1 - std::exp(y)); }
      case 9: { const double y = fa(x) * 1.6 - 0.5, hh = (x > 0 ? x : 0) * 1.8 - 0.4, r = Kit::mix(hh, y, c); return Kit::mix(x, Lib::tanh(r * (1 + dd * 2)), std::min(1.0, dd * 2)); }
      case 10: { const double n = 2 + c * 7; const int k = (int)n; const double f = n - k, y = x > 1 ? 1 : x < -1 ? -1 : x, th = std::acos(y), A = std::cos(k * th), B = std::cos((k + 1) * th); return Kit::mix(y, Kit::mix(A, B, f), dd) * (1 - dd * 0.2); }
      case 11: { const double n = std::pow(2.0, 1 + (1 - dd) * 11); return jround(x * n) / n; }
      case 13: {
        const int q = (int)jround(Lib::clamp(x, -1, 1) * 127) + 128, m = 1 << (int)jround(dd * 6); const int sel = std::min(3, i32(c * 4)); int r;
        switch (sel) { case 0: r = q ^ (m * 3); break; case 1: r = q ^ (q >> (1 + (int)jround(dd * 5))); break; case 2: r = q & ~(m - 1); break; default: r = (q * (1 + (int)jround(dd * 7))) & 255; }
        return ((r & 255) - 128) / 128.0;
      }
      case 14: { const double y = x * (2 + dd * dd * 60), g = c * 0.5; const double z = fa(y) - g * (1 + 3 * self); return z > 0 ? Lib::tanh((y < 0 ? -z * 0.7 : z)) : 0; }
      case 15: { const double y = x * (1 + dd * dd * 7), ww = ((y + 1) / 2 - std::floor((y + 1) / 2)) * 2 - 1; return Kit::mix(ww, L.sin(ww * 0.5) * 1, c); }
      default: return x;
    }
  }
  void run(Ctx& C, int a, int b) override {
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const float *x = C.I[IN], *fo = C.I[FOLD], *bi = C.I[BIAS], *ck = C.I[CLK], *chI = C.I[CHAR];
    const double c = Lib::clamp(V[chr] + (chI ? chI[a] : 0)), tn = L.lp1(V[tone] * 1.3), lev = V[level] * 0.6; const bool bright = V[tone] > 17000, hold = T == 12 || T == 11; const int N = T == 11 || T == 12 || T == 13 ? 1 : 4;
    for (int i = a; i < b; i++) {
      const double dry = x ? x[i] : 0; e += (fa(dry) * 2 - e) * (fa(dry) * 2 > e ? 0.01 : 0.0006); double dd = V[fold] + (fo ? fo[i] : 0) + e * V[follow] * 0.8 - V[follow] * 0.2; dd = dd < 0 ? 0 : dd > 1 ? 1 : dd; d = dd;
      double u = dry * 2 + V[lean] * 0.7 + (bi ? bi[i] * V[bias] * 2 : 0);
      if (hold) {
        bool take = false;
        if (ck) { take = ck[i] > 0 && pc <= 0; pc = ck[i]; }
        else { const double f = T == 12 ? 90 * L.exp2((1 - dd) * 7.6) : 400 * L.exp2(c * 6.9); ph += f / sr * (T == 12 ? 1 + c * L.noise() : 1); if (ph >= 1) { ph -= std::floor(ph); take = true; } }
        if (take) h = u; u = h;
      }
      double y = 0; const double x0 = x1; for (int n = 1; n <= N; n++) y += shapeAt(T, N == 1 ? u : x0 + (u - x0) * n / N, dd, c, e); y /= N; x1 = u; dc += (y - dc) * 0.0007; y -= dc;
      if (!bright) { t1 += (y - t1) * tn; y = t1; } off += ((by ? 1 : 0) - off) * 0.01; const double m = V[mix] * (1 - off), ww = dry * 2;
      C.O[OUT][i] = (float)(Lib::clamp(ww + (y - ww) * m, -1.6, 1.6) * lev); C.O[GRIT][i] = (float)(Lib::clamp(y - ww * 0.8, -1.5, 1.5) * lev); C.O[GATE][i] = u > 0.02 ? 1.f : 0.f;
    }
  }
};
Reg rShaper("Shaper", Def{{"IN", "FOLD", "BIAS", "CHAR", "CLK", "OFF"}, {{"OFF", 5}}, {{"OUT", false}, {"GRIT", false}, {"GATE", true}},
                           {"fold", "lean", "chr", "follow", "tone", "bias", "mix", "level"}, {},
                           [](Kit& L, SMap& S, int, int) -> Core* { return new Shaper(L, S); }});

// ======================= RING MOD =======================
struct RingMod : Core {
  enum { IN, WITH, RATE, AMT, RESET };
  enum { OUT, OTHER, OSC };
  enum { amt, ratio, hz, wave, chr, fb, follow, mix, level };
  Kit& L; double sr, t = 60, p = 0, q = 0; Hilbert h; Delay d; double e = 0, y = 0, dc = 0, dc2 = 0, a_ = 0, b_ = 0, hzv = NAN; int kType;
  RingMod(Kit& lk, SMap& S) : L(lk), sr(lk.sr), d(&lk, 0.05) { kType = S.id("type"); }
  void ev(const std::string& pt, const Ev& ev, SMap&) override { if (!truthy(ev.on)) return; if (pt == "NOTE") t = ev.midi; else { p = 0; q = 0; } }
  bool msg(Obj& o) override { o.num("hz", hzv).num("e", e); return true; }
  void run(Ctx& C, int a, int b) override {
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const float *x = C.I[IN], *w = C.I[WITH], *rI = C.I[RATE], *aI = C.I[AMT];
    const double c = V[chr], am = Lib::clamp(V[amt] + (aI ? aI[a] : 0)), f0 = std::min(sr * 0.4, L.note(t + (rI ? rI[a] * 36 : 0)) * V[ratio]), fs = V[hz] * (rI ? L.exp2(rI[a] * 3) : 1);
    hzv = T == 8 ? fs : f0; const double dd = f0 / sr, wv = V[wave] * 2, lv = V[level] * 1.45;
    for (int i = a; i < b; i++) {
      p += dd; if (p >= 1) p -= 1; const double s = L.sin(p), o = wv < 1 ? Kit::mix(s, Lib::tri(frac1(p + 0.25)), wv) : Kit::mix(Lib::tri(frac1(p + 0.25)), Lib::sqr(p, dd), wv - 1); C.O[OSC][i] = (float)(o * 0.4);
      const double dry = x ? x[i] : 0; const double A = dry * 2 + y * V[fb] * 0.8, B = w ? w[i] * 2 : o; e += (fa(dry) * 2 - e) * (fa(dry) * 2 > e ? 0.02 : 0.0004); double yy = 0, z = 0;
      switch (T) {
        case 0: yy = A * B; z = yy; yy += A * c * 0.25; z = A * (1 - B) * 0.6; break;
        case 1: { const double k = c * 0.35; auto D = [&](double v) { v = fa(v) - k; return v > 0 ? v * v / (v + 0.3) * 1.4 : 0; }; yy = D(B + A * 0.5) + D(B - A * 0.5) * -1; yy *= 1.6; z = D(A + B * 0.5) - D(A - B * 0.5); break; }
        case 2: { a_ += (A - a_) * 0.005; const double qq = Lib::tanh((A - a_) * (1 + c * 2.5)), r = Lib::tanh(B * (1 + c * 1.5)); yy = Lib::tanh(qq * r * 1.5 + c * 0.1 * r); z = qq * 0.7 + yy * 0.3; break; }
        case 3: { const double k = 2 + (1 - c) * 30, qq = Lib::tanh(A * k), r = Lib::tanh(B * k); yy = -qq * r * 0.7; z = (qq + r) * 0.35; break; }
        case 4: case 5: { const double k = c * 0.5, m = (A + B) / 2, f = std::sqrt((A - B) * (A - B) / 4 + k * k * 0.25), lo = m - f, hi = m + f; yy = T == 4 ? lo : hi; z = T == 4 ? hi : lo; break; }
        case 6: yy = Lib::tanh((A - B + (c - 0.4)) * 12) * 0.7; z = A > B ? A : 0; break;
        case 7: { const double k = (A + B + A * B * 0.25) * (0.3 + c * 1.6); yy = Kit::timbre(k) * 0.24; z = L.sin(k * 0.3); break; }
        case 8: { q += fs / sr; q -= std::floor(q); h.run(A); const double Cc = L.sin(q + 0.25), Z = L.sin(q), up = h.re * Cc - h.im * Z, dn = h.re * Cc + h.im * Z; yy = Kit::mix(up, dn, c); z = Kit::mix(dn, up, c); break; }
        case 9: { d.put(A); const double k = c * c * 0.006 * sr; yy = d.get(2 + k * (1 + B)); z = d.get(2 + k * (1 - B)); break; }
        case 10: { const double g = B > (c - 0.4) * 2 ? 1 : 0; b_ += (g - b_) * 0.25; yy = A * b_; z = A * (1 - b_); break; }
        case 11: { const int qq = (int)jround(Lib::clamp(A, -1, 1) * 127) + 128, r = (int)jround(Lib::clamp(B, -1, 1) * 127) + 128, k = i32(c * 4), v = k == 0 ? qq & r : k == 1 ? qq | r : k == 2 ? qq ^ r : (qq * r) >> 7; yy = ((v & 255) - 128) / 140.0; z = ((~v & 255) - 128) / 140.0; break; }
      }
      const double g = 1 - V[follow] + V[follow] * std::min(1.0, e * 1.6); dc += (yy - dc) * 0.0008; yy = (yy - dc) * g; dc2 += (z - dc2) * 0.0008; z = (z - dc2) * g; y = Lib::tanh(yy); yy = Kit::mix(dry * 2, yy, am);
      C.O[OUT][i] = (float)(Lib::tanh((yy * V[mix] + dry * 2 * (1 - V[mix])) * 0.8) * 0.6 * lv); C.O[OTHER][i] = (float)(Lib::tanh(z * 0.8) * 0.6 * lv);
    }
  }
};
Reg rRing("RingMod", Def{{"IN", "WITH", "RATE", "AMT", "RESET"}, {{"RESET", 4}}, {{"OUT", false}, {"OTHER", false}, {"OSC", false}},
                          {"amt", "ratio", "hz", "wave", "chr", "fb", "follow", "mix", "level"}, {},
                          [](Kit& L, SMap& S, int, int) -> Core* { return new RingMod(L, S); }});

// ======================= DIMENSION =======================
struct Dimension : Core {
  enum { IN, RATE, DEPTH, WIDTH, OFF };
  enum { OUT, SIDE };
  enum { amt, depth, rate, width, tone, low, fb, hiss, level };
  Kit& L; int side; double sr; Delay d; double ph = 0, p2 = 0, l = 0, t = 0; Wander w0, w1; double y = 0, x = 0, g = 1, lf = 0, hs = 0, t2 = 0; bool by = false; int kType, kMode;
  Dimension(Kit& lk, SMap& S, int side_) : L(lk), side(side_), sr(lk.sr), d(&lk, 0.12), w0(&lk, 0.8, 0.3), w1(&lk, 0.5, 0.7) { kType = S.id("type"); kMode = S.id("mode"); }
  void ev(const std::string&, const Ev& ev, SMap&) override { by = truthy(ev.on); }
  bool msg(Obj& o) override { o.num("ph", ph).num("by", by ? 1 : 0); return true; }
  void run(Ctx& C, int a, int b) override {
    static const double R1[6] = {4.3, 11.7, 17.9, 23.3, 31.9, 43.1}, R2[6] = {6.1, 9.3, 19.9, 26.3, 29.7, 47.7};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const double ms = sr / 1000, s = side ? side : 1; const float *xi = C.I[IN], *dI = C.I[DEPTH], *wI = C.I[WIDTH], *rI = C.I[RATE];
    const double D = Lib::clamp(V[depth] + (dI ? dI[a] : 0)), W = Lib::clamp(V[width] + (wI ? wI[a] : 0), 0, 1.6), rt = V[rate] * (rI ? L.exp2(rI[a] * 4) : 1), tn = L.lp1(V[tone]), lo = L.lp1(V[low]);
    const int M = i32(S[kMode]); const int n = b - a; const double wa1 = w0.next(n), wa2 = w1.next(n);
    static const double HZ0[4] = {0.25, 0.5, 0.25, 0.5}, DP0[4] = {1.1, 1.1, 2.2, 3}; const double hz = T == 0 ? (M >= 0 && M < 4 ? HZ0[M] : NAN) : T == 2 ? 0.513 : T == 3 ? 0.863 : rt;
    for (int i = a; i < b; i++) {
      const double u = xi ? xi[i] : 0; ph += hz / sr; if (ph >= 1) ph -= 1; p2 += 6.1 / sr; if (p2 >= 1) p2 -= 1; const double lfo = Lib::tri(frac1(ph + 0.25)), hsv = V[hiss] > 0.01 ? L.noise() * V[hiss] * V[hiss] * 0.0012 : 0;
      d.put(Lib::tanh((u + y * V[fb] * 0.75) * 1.1) / 1.1 + hsv); double yy = 0;
      switch (T) {
        case 0: { const double dp = (M >= 0 && M < 4 ? DP0[M] : NAN) * (0.4 + D * 1.3), A = d.get((5.5 + dp * lfo * s) * ms), B = d.get((5.5 - dp * lfo * s) * ms); lf += (B - lf) * 0.05; yy = A - (B - lf) * 0.5; break; }
        case 1: { const double k = 0.4 + D * 1.6; yy = (d.get((s > 0 ? 9.7 : 12.1) * k * ms) - d.get((s > 0 ? 17.3 : 14.9) * k * ms) * 0.8 + d.get((s > 0 ? 23.9 : 27.1) * k * ms) * 0.6 - d.get((s > 0 ? 33.1 : 30.7) * k * ms) * 0.45) * 0.75; break; }
        case 2: case 3: yy = d.get((3.5 + 1.85 * (0.4 + D * 1.2) * lfo * s) * ms); break;
        case 4: { for (int k = 0; k < 3; k++) { const double m = L.sin(ph + k / 3.0) * 1.6 + L.sin(p2 + k / 3.0) * 0.32; yy += d.get((7 + m * (0.3 + D * 1.4) * (s > 0 ? 1 : -1) + k) * ms) * (k == 0 ? 1 : s > 0 ? (k == 1 ? 0.9 : 0.3) : (k == 1 ? 0.3 : 0.9)); } yy *= 0.6; break; }
        case 5: { const double c = s * (2 + D * 26), sp = 1 - L.exp2(c / 1200), W0 = 40 * ms; x += sp; if (x >= W0) x -= W0; if (x < 0) x += W0; const double x2 = std::fmod(x + W0 / 2, W0), gg = 1 - fa(x / W0 * 2 - 1), g2 = 1 - gg; yy = d.get(x + 4) * std::sqrt(gg) + d.get(x2 + 4) * std::sqrt(g2); yy *= 0.85; break; }
        case 6: { const double to = (18 + (s > 0 ? 9 : 0) + (s > 0 ? wa1 : wa2) * D * 12) * ms; t += (to - t) * (t != 0 && t == t ? 0.0006 : 1); yy = d.get(t); break; }
        case 7: yy = s > 0 ? d.get((0.4 + D * 34) * ms) : u; break;
        case 8: { const double k = 0.3 + D * 1.7; const double* R = s > 0 ? R1 : R2; for (int j = 0; j < 6; j++) yy += d.get(R[j] * k * ms) * (0.62 - j * 0.08) * (j & 1 ? -1 : 1); break; }
        case 9: { const double an = L.sin(ph) * s, fr = L.sin(ph + 0.25), gg = 0.62 + 0.38 * an - (1 - fr) * 0.08 * D; yy = d.get((0.35 * (1 - an) + 0.05) * ms) * gg * (1.1 - D * 0.3); lf += (yy - lf) * (0.35 + 0.3 * an + 0.25 * (fr + 1) / 2); yy = lf * 1.3; break; }
      }
      l += (yy - l) * tn; yy = l; y = yy; g += ((by ? 0 : 1) - g) * 0.004; const double k = V[amt] * g; const bool sole = T == 7 || T == 9;
      const double o = sole ? Kit::mix(u, yy, k) : (u + yy * k * W) * (1 - k * 0.25); double sd = o - u; t2 += (sd - t2) * lo; sd -= t2;
      C.O[OUT][i] = (float)(Lib::clamp(u + sd, -1.3, 1.3) * V[level] * 1.4); C.O[SIDE][i] = (float)(sd * V[level]);
    }
  }
};
Reg rDim("Dimension", Def{{"IN", "RATE", "DEPTH", "WIDTH", "OFF"}, {{"OFF", 4}}, {{"OUT", false}, {"SIDE", false}},
                           {"amt", "depth", "rate", "width", "tone", "low", "fb", "hiss", "level"}, {},
                           [](Kit& L, SMap& S, int, int side) -> Core* { return new Dimension(L, S, side); }});

// ======================= FEEDBACK =======================
struct Feedback : Core {
  enum { IN, RETURN, AMT, TIME, HOLD, KILL, INGATE };
  enum { OUT, SEND, ENV };
  enum { amt, time, lo, hi, chr, drive, limit, mix, level };
  struct AP { std::vector<float> b; int i = 0; };
  Kit& L; int side; double sr; Delay d; double D = 0, l = 0, h = 0, lim = 1, e = 0, ph = 0, gi = 1, k = 0, x = 0; AP ap[3]; SVF sv; double hold = 0, q = 0, qn = 0, f = 700, zc = 0, pz = 0;
  bool hd = false, kl = false, th = false, op = false; int kType, kSync, kBpm;
  Feedback(Kit& lk, SMap& S, int side_) : L(lk), side(side_), sr(lk.sr), d(&lk, 2.2), sv(&lk) {
    const int N[3] = {241, 557, 1009}; for (int j = 0; j < 3; j++) ap[j].b.assign(N[j] + (side > 0 ? 23 : 0), 0.0f);
    kType = S.id("type"); kSync = S.id("sync"); kBpm = S.id("bpm");
  }
  void ev(const std::string& p, const Ev& ev, SMap&) override { if (p == "HOLD") hd = truthy(ev.on); else if (p == "KILL") kl = truthy(ev.on); else { th = true; op = truthy(ev.on); } }
  bool msg(Obj& o) override { o.num("e", e).num("lim", lim).num("hd", hd ? 1 : 0).num("D", D / sr); return true; }
  void run(Ctx& C, int a, int b) override {
    static const double SY[7] = {0, 0.125, 0.25, 1 / 3.0, 0.5, 0.75, 1};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const double s = side ? side : 1; const float *xi = C.I[IN], *rt = C.I[RETURN], *tI = C.I[TIME], *aI = C.I[AMT]; const double c = V[chr];
    double sec = V[time]; const double sy = S[kSync]; if (truthy(sy)) { const double bpm = S[kBpm]; const int si = i32(sy); sec = 60 / (truthy(bpm) ? bpm : 120) * (si >= 0 && si < 7 ? SY[si] : NAN); }
    if (tI) sec *= L.exp2(tI[a] * 2); if (T == 7) sec = Lib::clamp(sec * 0.1 * (1 + (c - 0.35) * 0.1), 0.0004, 0.1);
    double Dt = Lib::clamp(sec * sr - (rt ? 260 + 144 : 0), 1, 2 * sr); if (T == 0) Dt *= 1 + s * c * 0.12; if (!truthy(D)) D = Dt;
    const double lop = L.lp1(V[lo]), hip = L.lp1(V[hi]), am = Lib::clamp(V[amt] + (aI ? aI[a] : 0), 0, 1.3), dr = 1 + V[drive] * V[drive] * 5, ceil = 0.12 + V[limit] * 0.75, lag = T == 1 ? 0.00025 : 0.0012; if (T == 3) sv.set(f, 1 + c * 14);
    for (int i = a; i < b; i++) {
      const double dry = xi ? xi[i] : 0; D += (Dt - D) * lag; ph += 0.9 / sr; if (ph >= 1) ph -= 1; hold += ((hd ? 1 : 0) - hold) * 0.003; gi += ((th && !op ? 0 : 1) - gi) * 0.003; k += ((kl ? 1 : 0) - k) * 0.004;
      const double z = d.get(D * (T == 1 ? 1 + c * c * 0.012 * (L.sin(ph) + 0.3 * L.sin(ph * 7)) : 1) + 1); double y = rt ? rt[i] * 2 : z;
      switch (T) {
        case 1: y = Lib::tanh(y * dr * 1.15) / dr / 1.08; break;
        case 2: y = Kit::asym(y * dr, c * 0.8) / dr; break;
        case 3: { const double qv = y; if (qv > 0 && pz <= 0) { const double p = sr / std::max(1.0, zc); if (p > 90 && p < 4000) f += (p - f) * 0.02; zc = 0; } zc++; pz = qv; sv.run(qv); y = Lib::tanh((sv.bp * sv.k * (0.5 + c) + qv * (1 - c * 0.7)) * dr) / dr * 1.08; break; }
        case 4: { static const double ST[10] = {-12, -7, -5, -2, -1, 1, 2, 5, 7, 12}; const double st = ST[std::min(9, i32(c * 10))], W0 = 0.06 * sr, r = 1 - L.exp2(st / 12); x += r; if (x >= W0) x -= W0; if (x < 0) x += W0; const double g = 1 - fa(x / W0 * 2 - 1); y = rt ? y : d.get(D + x) * std::sqrt(g) + d.get(D + std::fmod(x + W0 / 2, W0)) * std::sqrt(1 - g); y = Lib::tanh(y * dr) / dr * 1.02; break; }
        case 5: { for (auto& qa : ap) { const double v = qa.b[qa.i], w = y + v * c * 0.7; qa.b[qa.i] = (float)w; if (++qa.i >= (int)qa.b.size()) qa.i = 0; y = v - w * c * 0.7; if (c < 0.02) break; } break; }
        case 6: { const double n = L.exp2(9 - c * 6); qn += 1 - c * 0.8; if (qn >= 1) { qn -= 1; q = jround(Lib::tanh(y * dr) / dr * n) / n; } y = q; break; }
        default: y = Lib::tanh(y * dr) / dr;
      }
      if (hold < 0.99 || T != 5) { const double ff = T == 5 ? 1 - hold : 1; const double l0 = l + (y - l) * hip; l = l0; h += (l0 - h) * lop; y = Kit::mix(y, l0 - h, ff); }
      const double g = Kit::mix(am, T == 5 ? 1 : 0.995, hold), pk = fa(y * g); lim = pk * lim > ceil ? std::max(0.05, lim * 0.996) : lim + (1 - lim) * 0.00006;
      const double lp = y * g * (hold > 0.99 && T == 5 ? 1 : lim) * (1 - k); d.put(Lib::clamp(dry * gi * (1 - hold) + lp, -1.5, 1.5)); e += (fa(y) - e) * 0.0008;
      C.O[SEND][i] = (float)(Lib::clamp(dry * gi * (1 - hold) + lp, -1.2, 1.2) * 0.5); C.O[OUT][i] = (float)(Lib::clamp(dry * (1 - V[mix] * 0.6) + Lib::tanh(y) * V[mix], -1.2, 1.2) * V[level] * 1.5); C.O[ENV][i] = (float)std::min(1.0, e * 2);
    }
  }
};
Reg rFeedback("Feedback", Def{{"IN", "RETURN", "AMT", "TIME", "HOLD", "KILL", "IN GATE"}, {{"HOLD", 4}, {"KILL", 5}, {"IN GATE", 6}}, {{"OUT", false}, {"SEND", false}, {"ENV", true}},
                               {"amt", "time", "lo", "hi", "chr", "drive", "limit", "mix", "level"}, {},
                               [](Kit& L, SMap& S, int, int side) -> Core* { return new Feedback(L, S, side); }});

}  // namespace
}  // namespace parts
}  // namespace wa

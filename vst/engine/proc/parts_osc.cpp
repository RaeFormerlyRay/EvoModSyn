// The workshop's oscillators (src/partosc.js): VCO, Wavetable, Additive and Operator.
#include <mutex>
#include "parts.h"

namespace wa {
namespace parts {
namespace {

// ======================= VCO =======================
struct VCO : Core {
  enum { VOCT, FM, EXP, SYNC, PWM, REV, HOLD };
  enum { OUT, SAW, PULSE, SINE, SUB };
  enum { wave, color, pw, fm, xfm, sub, tune, fine, age, glide, level };
  Kit& L; int v; double sr, ph, m = 48, t = 48, dir = 1, sq = 1, so = 1, pv = 0; int half = 0; Wander dr; double b, x[5] = {0, 0, 0, 0, 0}, sw[7], lp = 0, hp = 0, sag = 0, spark = 0, s2 = 0;
  double any = 0, sl = NAN, rev = NAN, hold = NAN, lf = 0, hz = NAN; int kType, kOct, kSync;
  VCO(Kit& l, SMap& S, int v_) : L(l), v(v_), sr(l.sr), ph(Kit::hash(v_ + 1)), dr(&l, 0.35, Kit::hash(v_)), b(Kit::hash(v_ + 7)) {
    for (int i = 0; i < 7; i++) sw[i] = Kit::hash(v * 7 + i + 3); kType = S.id("type"); kOct = S.id("oct"); kSync = S.id("sync");
  }
  void ev(const std::string& p, const Ev& e, SMap&) override {
    if (p == "NOTE") { if (truthy(e.on)) { t = e.midi; if (!truthy(any)) { m = e.midi; any = 1; } sl = e.slide; } }
    else if (p == "REV") rev = e.on; else if (p == "HOLD") hold = e.on;
  }
  bool msg(Obj& o) override { o.num("hz", hz).num("rev", dir * (truthy(rev) ? -1 : 1) < 0 ? 1 : 0).num("hold", truthy(hold) ? 1 : 0); return true; }
  double saw(double p, int T, double c) const {
    switch (T) {
      case 0: return 1.92 * (1 - std::exp(-(0.4 + c) * p)) / (1 - std::exp(-(0.4 + c))) - 0.96;
      case 1: return 2 * p * (0.82 + 0.18 * p) - 1;
      case 4: return 2 * p - 1;
      case 6: return 2 * std::pow(p, 0.9) - 1;
      case 8: { const double k = 0.5 + 0.498 * c; return p < k ? 2 * p / k - 1 : 1 - 2 * (p - k) / (1 - k); }
      default: return 2 * p - 1;
    }
  }
  void run(Ctx& X, int a, int bb) override {
    SMap& S = *X.S; const double* V = X.V; const int T = i32(S[kType]);
    const double c = T > 0 && T < 4 ? std::max(0.0, V[color] - 0.25) / 0.75 : V[color];
    const PArr& pwA = X.P[pw]; const int pm = pwA.len > 1 ? 127 : 0; const PArr& wv = X.P[wave]; const int wm = wv.len > 1 ? 127 : 0; const PArr& fd = X.P[fm]; const int fk = fd.len > 1 ? 127 : 0;
    const double gl = V[glide] > 0.005 || truthy(sl) ? L.co(0.004 + V[glide] * V[glide] * 0.5) : 1;
    const float *vo = X.I[VOCT], *fmI = X.I[FM], *ex = X.I[EXP], *sy = X.I[SYNC], *pi = X.I[PWM];
    const double xf = V[xfm] * std::fabs(V[xfm]) * 60, steady = T == 5 ? 0.1 : T == 11 ? 3 : 1;
    const double drv = dr.next(bb - a) * V[age] * V[age] * 0.6 * steady + (Kit::hash(v + 20) - 0.5) * V[age] * 0.16 * steady;
    const double off = (truthy(S[kOct]) ? S[kOct] : 0) + V[tune] + V[fine] / 100 + drv, rv = truthy(rev) ? -1 : 1, lv = V[level] * 0.5, sb = V[sub];
    if (T == 7) lf = jmod(lf + 5.4 * (bb - a) / sr, 1); if (T == 5) lf = jmod(lf + 0.7 * (bb - a) / sr, 1);
    const double vib = T == 7 ? L.sin(lf) * c * c * 0.9 : 0, apw = T == 5 ? L.sin(lf) * c * 0.42 : 0; double w = 0;
    if (T == 11 && L.rnd() < c * c * 0.01) spark = 1;
    if (T == 11) { double tgt = 0; if (L.rnd() < 0.02 * c) tgt = -L.rnd() * 9 * c; sag += (tgt - sag) * 0.03; }
    const double syncS = S[kSync];
    for (int i = a; i < bb; i++) {
      m += (t - m) * gl; double mm = m + off + vib + sag; if (vo) mm += vo[i] * 36; if (ex) mm += ex[i] * xf;
      const double base = L.note(mm) / sr; double d = base, tri2 = 0;
      if (T == 2 || T == 3) { const double e = std::min(0.45, base * (T == 2 ? 1.4983 : 2.003)); b += e; if (b >= 1) b -= 1; tri2 = Lib::tri(jmod(b + 0.25, 1)); d *= 1 + (T == 2 ? c * c * 3.4 * tri2 : 0); if (T == 3) d *= L.exp2(c * c * 2.6 * tri2); }
      if (fmI) { const double k = fd[i & fk]; d += base * fmI[i] * k * k * 24; } if (truthy(hold)) d = 0; d *= dir * rv; if (d > 0.45) d = 0.45; else if (d < -0.45) d = -0.45;
      const double ad = std::fabs(d) + 1e-9; w = pwA[i & pm] + (pi ? pi[i] * 0.5 : 0) + apw + (T == 3 ? tri2 * c * 0.3 : 0); w = w < 0.03 ? 0.03 : w > 0.97 ? 0.97 : w;
      double y1 = x[0], y2 = x[1], y3 = x[2], n1 = 0, n2 = 0, n3 = 0, p = ph + d, tt = -1, before = 0;
      if (T == 11 && spark > 0.3) { p += L.rnd() * 0.4; spark *= 0.6; if (p >= 1) p -= 1; }
      if (p >= 1) { p -= 1; tt = std::min(1.0, p / ad); before = saw(1, T, c); half ^= 1; } else if (p < 0) { p += 1; tt = std::min(1.0, (1 - p) / ad); before = saw(0, T, c); half ^= 1; }
      if (sy) { const double s = sy[i]; if (s > 0 && pv <= 0) { const double u = std::min(1.0, s / (s - pv + 1e-9)); if (syncS == 2) dir = -dir; else if (!truthy(syncS) || p > 0.62) { before = saw(p, T, c); p = u * ad; tt = u; } } pv = s; }
      ph = p; double sw_ = saw(p, T, c); if (tt >= 0) { const double j = sw_ - before; y1 += j * Kit::now(tt); n1 += j * Kit::next(tt); }
      const double stv = p < w ? 1 : -1; if (stv != sq) { const double u = tt >= 0 && stv > 0 ? tt : std::min(1.0, std::fabs(p - (stv > 0 && d < 0 ? w : stv < 0 ? w : 0)) / ad), j = stv - sq; y2 += j * Kit::now(u); n2 += j * Kit::next(u); sq = stv; }
      const double ss = half ? 1 : -1; if (ss != so) { const double u = tt >= 0 ? tt : 0.5, j = ss - so; y3 += j * Kit::now(u); n3 += j * Kit::next(u); so = ss; }
      y1 += x[3]; y2 += x[4]; x[0] = n1; x[1] = n2; x[2] = n3; x[3] = sw_; x[4] = stv; const double osub = y3 + s2; s2 = ss;
      double tri = 1 - 4 * std::fabs(p - 0.5), sin = L.sin(p - 0.25); sw_ = y1; double pul = y2;
      switch (T) {
        case 0: tri = tri * (1 - c * 0.5) + sw_ * c * 0.5; hp += (pul - hp) * 0.0016; pul -= hp * 0.8; break;
        case 1: { const double r = pul * (half ? 1 : -1); sw_ = Kit::mix(sw_, r * 0.8 + sw_ * tri * 0.6, c); sin = tri; break; }
        case 4: { const double k = 1 - c * 0.93; lp += (sw_ - lp) * k; sw_ = lp; hp += (pul - hp) * k; pul = hp; sin = Lib::tanh(tri * 1.5) * 0.95; break; }
        case 6: { pul = Lib::tanh((sw_ + 1 - 2 * w) * (2 + (1 - c) * 26)); hp += (pul - hp) * (0.002 + c * 0.01); pul -= hp; sin = tri; break; }
        case 8: sin = L.sin(p < 0.5 + 0.45 * (c - 0.5) ? p * 0.5 / (0.5 + 0.45 * (c - 0.5)) - 0.25 : 0.25 + (p - 0.5 - 0.45 * (c - 0.5)) * 0.5 / (0.5 - 0.45 * (c - 0.5))); break;
        case 9: { const double z = Kit::timbre(sin * (0.4 + c * c * 5.6)) * 0.21; lp += (z - lp) * 0.35; sin = lp * 1.15; tri = Kit::mix(tri, sin, 0.7); break; }
        case 10: {
          double s = sw_ * (1 - c * 0.45); const double D = c * c * 0.11 + c * 0.006; static const double K[6] = {-1, -0.57, -0.18, 0.18, 0.565, 0.98};
          for (int k = 0; k < 6; k++) { const double e = std::min(0.45, base * (1 + K[k] * D)); double q = sw[k] + e; if (q >= 1) q -= 1; sw[k] = q; s += Lib::saw(q, e) * (0.25 + c * 0.55); }
          hp += (s - hp) * std::min(0.3, base * 2.2); sw_ = (s - hp) * 0.42; break;
        }
        case 11: { if (c > 0.05) { const double as = Kit::asym(sw_ * (1 + c * 3), c * 0.9); sw_ = as + spark * L.noise(); pul *= 1 - c * 0.4 * L.rnd(); } break; }
      }
      const double qv = wv[i & wm] * 3; const int k = i32(qv); const double f = qv - k, A = k == 0 ? sin : k == 1 ? tri : k == 2 ? sw_ : pul, B = k == 0 ? tri : k == 1 ? sw_ : pul, y = k > 2 ? pul : A + (B - A) * f;
      X.O[OUT][i] = (float)((y + osub * sb * 0.8) * lv); X.O[SAW][i] = (float)(sw_ * lv); X.O[PULSE][i] = (float)(pul * lv); X.O[SINE][i] = (float)(sin * lv); X.O[SUB][i] = (float)(osub * lv); hz = d * sr;
    }
  }
};
Reg rVCO("VCO", Def{{"VOCT", "FM", "EXP", "SYNC", "PWM", "REV", "HOLD"}, {{"REV", 5}, {"HOLD", 6}}, {{"OUT", false}, {"SAW", false}, {"PULSE", false}, {"SINE", false}, {"SUB", false}},
                     {"wave", "color", "pw", "fm", "xfm", "sub", "tune", "fine", "age", "glide", "level"}, {"pw", "fm", "wave"},
                     [](Kit& L, SMap& S, int v, int) -> Core* { return new VCO(L, S, v); }});


// ======================= WAVETABLE =======================
// twenty-four tables of eight frames, written as harmonics; a frame at an octave is drawn the first time it is read.
// One bank for each context's kit, as on the page (one for the whole audio thread)
struct WTBank {
  static constexpr int N = 1024; std::vector<std::vector<float>> bank = std::vector<std::vector<float>>(24 * 9 * 8); double loud[24 * 8] = {0}; const Kit* L;
  explicit WTBank(const Kit* l) : L(l) {}
  static double bump(double h, double c, double w) { const double q = (h - c) / w; return std::exp(-(q * q)); }
  double spec(int k, double t, int hi) const {
    const double h = hi; const int odd = hi & 1;
    switch (k) {
      case 0: return (odd ? 1 : 1 - t) / h;
      case 1: return hi == 1 ? 1 : std::pow(t, 0.6 + 3 / h) / h * (h < 2 + t * 90 ? 1 : 0);
      case 2: return std::sin(PI * h * (0.5 - t * 0.45)) / h * 1.4;
      case 3: { const double r = 1 + t * 5; double rr = jround(h / r); if (!truthy(rr)) rr = 1; double den = h - r * rr; if (!truthy(den)) den = 0.7; return std::sin(PI * h / r) / den / 3 / std::sqrt(h) + 0.3 / h; }
      case 4: return bump(h, 2 + t * 16, 2) + 0.35 / h;
      case 5: { static const double F1[8] = {7, 5, 3, 4, 3, 2, 3, 5}, F2[8] = {10, 12, 21, 8, 17, 6, 19, 11}; const int i = (int)jround(t * 7); return bump(h, F1[i], 1.5) + 0.7 * bump(h, F2[i], 2) + 0.35 * bump(h, 26, 3) + 0.4 / h; }
      case 6: return std::fabs(std::sin(h * (0.7 + t * 1.9))) / std::pow(h, 0.75);
      case 7: { switch (hi) { case 1: return 1; case 2: return 0.8 * t + 0.2; case 3: return 0.7 - 0.4 * t; case 4: return 0.5 * t; case 6: return 0.55 * t; case 8: return 0.6 * t * t; case 10: return 0.3 * t; case 12: return 0.3 * t; default: return 0; } }
      case 8: return odd / std::pow(h, 2 - t * 1.2);
      case 9: return bump(h, 3 + t * 5, 1.3) + bump(h, 24 - t * 12, 2.4) + 0.3 / h;
      case 10: return (1 + 0.5 * std::sin(h * 2.4 + t * 9)) / std::pow(h, 1.15);
      case 11: return 0.5 / h + bump(h, 4 + 3 * std::sin(t * 6.28), 1.4) + 0.5 * bump(h, 13 + 6 * std::cos(t * 6.28), 2);
      case 12: return (hi & (hi - 1)) == 0 ? 1 / std::pow(h, 0.9 - t * 0.7) : t * 0.12 / h;
      case 13: return (hi % 3 == 0 ? 0.9 * t + 0.1 : hi % 2 == 0 ? 1 - t * 0.5 : hi == 1 ? 1 : 0.1) / std::pow(h, 0.9);
      case 14: return (0.5 + 0.5 * std::cos(h * PI * 2 / (2 + t * 9))) / std::pow(h, 0.8);
      case 15: return (std::fmod(h * (3 + jround(t * 7) * 2), 8) < 4 ? 1 : 0.12) / std::pow(h, 0.8);
      case 16: return h < 2 + t * 26 ? 1 / std::pow(h, 0.75 - t * 0.2) : 0.15 / h / h;
      case 17: return (odd ? 1 : 0.15 + t * 0.6) * (bump(h, 5 + t * 6, 4) + 0.4 / h);
      case 18: return Kit::hash(h * 13 + jround(t * 7) * 57) / std::pow(h, 0.55);
      case 19: return bump(h, 3 + 9 * t, 1.2) + 0.8 * bump(h, 15 - 7 * t, 1.6) + 0.5 / h;
      case 20: return (hi == 1 ? 1 : 0) + t * bump(h, 3 + 4 * t, 2) * 0.8;
      case 21: return (h > 1 + t * 14 ? 1 : 0.25) / std::pow(h, 0.5) * (h < 60 ? 1 : 0);
      case 22: return (hi == 1 ? 1 : 0) + (hi == 4 ? 0.6 - t * 0.3 : 0) + (hi == 10 ? 0.25 + t * 0.2 : 0) + (hi == 7 || hi == 17 ? 0.35 * t : 0);
      default: { static const int L9[9] = {1, 2, 3, 4, 6, 8, 12, 16, 24}; for (int x : L9) if (x == hi) return 1 / std::pow(h, 0.7 - 0.5 * t); return 0.02; }
    }
  }
  static double phase(int k, int h) { return k == 2 ? 0.25 : k == 18 || k == 6 ? Kit::hash(h * 3) : 0; }
  std::vector<float> draw(int k, int f, int top) const {
    std::vector<float> y(N + 2, 0.0f);
    for (int h = 1; h <= top; h++) {
      const double A = spec(k, f / 7.0, h); if (!(std::fabs(A) > 1e-4)) continue; const double w = 2 * PI * h / N, c = 2 * std::cos(w), p = phase(k, h) * 2 * PI; double u = std::sin(p - w), v = std::sin(p);
      for (int i = 0; i < N; i++) { y[i] = (float)(y[i] + A * v); const double nn = c * v - u; u = v; v = nn; }
    }
    return y;
  }
  const float* frame(int k, int o, int f) {
    const int id = (k * 9 + o) * 8 + f; std::vector<float>& y = bank[id]; if (!y.empty()) return y.data();
    double g = loud[k * 8 + f]; std::vector<float> d = draw(k, f, 256 >> o);
    if (!truthy(g)) { std::vector<float> z = o < 3 ? d : draw(k, f, 64); double m = 1e-3; for (int i = 0; i < N; i++) m = std::max(m, (double)std::fabs(z[i])); g = loud[k * 8 + f] = 1 / m; }
    for (int i = 0; i < N; i++) d[i] = (float)(d[i] * g); d[N] = d[0]; d[N + 1] = d[1]; y = std::move(d); return y.data();
  }
};
WTBank& bankFor(const Kit* L) { static std::mutex mu; static std::map<const Kit*, std::unique_ptr<WTBank>> m; std::lock_guard<std::mutex> g(mu); auto& p = m[L]; if (!p) p.reset(new WTBank(L)); return *p; }

struct Wavetable : Core {
  enum { VOCT, PM, RM, POS, AMT, RESET };
  enum { OUT, MOD };
  enum { pos, amt, pm, rm, pomod, det, width, scan, modp, tune, fine, level };
  Kit& L; WTBank& B; int side; double sr, m = 48, t = 48, ph[7], mp = 0, y1[7] = {0}, dc = 0, any = 0, at = NAN, am = NAN, G[7] = {0}, R[7] = {0}, X[7] = {0}; int kType, kTable, kUni, kOct;
  Wavetable(Kit& l, SMap& S, int v, int side_) : L(l), B(bankFor(&l)), side(side_), sr(l.sr) {
    for (int i = 0; i < 7; i++) ph[i] = i ? Kit::hash(v * 9 + i) : 0; kType = S.id("type"); kTable = S.id("table"); kUni = S.id("uni"); kOct = S.id("oct");
  }
  void ev(const std::string& p, const Ev& e, SMap&) override {
    if (!truthy(e.on)) return; if (p == "NOTE") { t = e.midi; if (!truthy(any)) any = 1; } else { for (int i = 0; i < 7; i++) ph[i] = i ? Kit::hash(i) * 0.02 : 0; mp = 0; }
  }
  bool msg(Obj& o) override { o.num("pos", at).num("amt", am); return true; }
  void run(Ctx& C, int a, int b) override {
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]), K = i32(S[kTable]); const int n = truthy(S[kUni]) ? (int)S[kUni] : 1;
    const PArr& ps = C.P[pos]; const int pk = ps.len > 1 ? 127 : 0; const PArr& amA = C.P[amt]; const int ak = amA.len > 1 ? 127 : 0;
    const float *vo = C.I[VOCT], *pmI = C.I[PM], *rmI = C.I[RM], *po = C.I[POS], *ai = C.I[AMT];
    const double off = (truthy(S[kOct]) ? S[kOct] : 0) + V[tune] + V[fine] / 100, lv = V[level] * 0.5 / std::sqrt(1 + (n - 1) * 0.55), mr = L.exp2(V[modp] / 12), D = V[det] * V[det] * 0.5;
    for (int u = 0; u < n; u++) { const double z = n > 1 ? (double)u / (n - 1) * 2 - 1 : 0; R[u] = L.exp2(z * D / 12 * (1 + 0.13 * Kit::hash(u))); G[u] = side && n > 1 ? std::sqrt(0.5 * (1 + side * z * V[width])) * 1.414 : 1; X[u] = z * V[scan] * 0.5; }
    const int N = WTBank::N;
    for (int i = a; i < b; i++) {
      m = t; double mm = m + off; if (vo) mm += vo[i] * 36; const double f = std::min(0.4, L.note(mm) / sr); mp += std::min(0.45, f * mr); if (mp >= 1) mp -= 1; const double mo = L.sin(mp); C.O[MOD][i] = (float)(mo * 0.5);
      const double z = ps[i & pk] + (po ? po[i] : 0) + mo * V[pomod] * 0.5; double q = amA[i & ak] + (ai ? ai[i] : 0); q = q < 0 ? 0 : q > 1 ? 1 : q; const double dp = (pmI ? pmI[i] * 1.6 : 0) + mo * V[pm] * V[pm] * 1.5; double y = 0; at = z; am = q;
      for (int u = 0; u < n; u++) {
        const double d = f * R[u]; double p = ph[u] + d; if (p >= 1) p -= 1; ph[u] = p; double g = 1, r = p, w = d; p += dp; p -= std::floor(p); r = p;
        switch (T) {
          case 0: w = d / std::max(0.004, q * q * q); break;
          case 1: { const double k = L.exp2((q * 2 - 1) * 2.5); const double h = p < 0.5 ? 0.5 * std::pow(2 * p, k) : 1 - 0.5 * std::pow(2 - 2 * p, k); r = h; w = d * std::max(k, 1 / k); break; }
          case 2: { const double k = 1 + q * 5; r = std::pow(p, k); w = d * k * 0.6; break; }
          case 3: { const double k = 1 + q * 5; r = 1 - std::pow(1 - p, k); w = d * k * 0.6; break; }
          case 4: { const double k = 1 + q * 6; r = p * k; if (r > 1) { r = 1; g = 0; } else { const double e = std::min(std::min(1.0, (1 - r) * 8), r * 8 + (q < 0.01 ? 1 : 0)); g = e * std::sqrt(k); } w = d * k; break; }
          case 5: { const double k = 1 + q * 7; r = p * k; r -= std::floor(r); g = std::min(1.0, (1 - p) * 10); w = d * k; break; }
          case 6: { const double h = p < 0.5 ? p * 2 : 2 - p * 2; r = Kit::mix(p, h, q); w = d * (1 + q); break; }
          case 7: { const double k = 2 + std::pow(1 - q, 2) * 126; r = q < 0.01 ? p : (std::floor(p * k) + 0.5) / k; if (r > 1) r = 1; break; }
          case 8: r = p + y1[u] * q * q * 0.45; w = d * (1 + q * 5); r -= std::floor(r); break;
          case 9: { const double k = p * 2 - 1, s = k < 0 ? -1 : 1; r = 0.5 + 0.5 * s * std::pow(std::fabs(k), 1 + q * 4); w = d * (1 + q * 2); break; }
          case 11: r = p + 0.12 * q * (L.sin(p * 3) + 0.5 * L.sin(p * 7 + 0.3)); r -= std::floor(r); w = d * (1 + q * 4); break;
        }
        double l = 9 + std::log2(w); l = l < 0 ? 0 : l > 7.99 ? 7.99 : l; const int o = (int)l; const double lf = T ? 0 : l - o; double s = z + X[u]; s = s < 0 ? 0 : s > 1 ? 1 : s; s *= 6.999;
        const int e = (int)s; const double sf = s - e, x = r * N; const int j = (int)x; const double jf = x - j; const int up = T ? std::min(8, o + (l > o ? 1 : 0)) : o;
        auto rd = [](const float* tb, int jj, double ff) { return tb[jj] + ((double)tb[jj + 1] - tb[jj]) * ff; };
        const float* A0 = B.frame(K, up, e); const float* A1 = B.frame(K, up, e + 1); double vv = rd(A0, j, jf); vv += (rd(A1, j, jf) - vv) * sf;
        if (truthy(lf)) { const float* C0 = B.frame(K, up + 1, e); const float* C1 = B.frame(K, up + 1, e + 1); double v2 = rd(C0, j, jf); v2 += (rd(C1, j, jf) - v2) * sf; vv += (v2 - vv) * lf; }
        if (T == 10) { const int h = (j + 512) & 1023; const double w2 = rd(A0, h, jf), v2 = w2 + (rd(A1, h, jf) - w2) * sf; const double k = q * 2 - 1; vv = k < 0 ? vv + v2 * k : vv - v2 * k * -1; vv *= 0.8; }
        if (T == 8) y1[u] = y1[u] * 0.5 + vv * 0.5; y += vv * g * G[u];
      }
      dc += (y - dc) * 0.0008; y -= dc; if (rmI || V[rm] > 0.001) { const double k = V[rm]; y *= rmI ? Kit::mix(1, rmI[i] * 2, k > 0.001 ? k : 1) : Kit::mix(1, mo, k); } C.O[OUT][i] = (float)(y * lv);
    }
  }
};
Reg rWavetable("Wavetable", Def{{"VOCT", "PM", "RM", "POS", "AMT", "RESET"}, {{"RESET", 5}}, {{"OUT", false}, {"MOD", false}},
                                 {"pos", "amt", "pm", "rm", "pomod", "det", "width", "scan", "modp", "tune", "fine", "level"}, {"pos", "amt"},
                                 [](Kit& L, SMap& S, int v, int side) -> Core* { return new Wavetable(L, S, v, side); }});

// ======================= ADDITIVE =======================
struct Additive : Core {
  enum { VOCT, CENTER, TILT, STRETCH, STRUM, FREEZE };
  enum { OUT, ODD, EVEN };
  enum { center, spread, tilt, stretch, comb, drift, strum, rate, width, tune, fine, level };
  Kit& L; int side; double sr, t = 48, p[32], g[32] = {0}, to[32] = {0}, d[32] = {0}, lf[32], gate = 9, sh = 0, tk = 0, sum = 0, fz = NAN; int kType, kOct;
  Additive(Kit& l, SMap& S, int v, int side_) : L(l), side(side_), sr(l.sr) { for (int i = 0; i < 32; i++) { p[i] = Kit::hash(i * 3 + v); lf[i] = Kit::hash(i + 40); } kType = S.id("type"); kOct = S.id("oct"); }
  void ev(const std::string& pt, const Ev& e, SMap&) override { tk = 0; if (pt == "NOTE") { if (truthy(e.on)) t = e.midi; } else if (pt == "STRUM") { if (truthy(e.on)) gate = 0; } else fz = e.on; }
  bool msg(Obj& o) override { std::string s = "["; char b[32]; for (int k = 0; k < 32; k++) { snprintf(b, 32, "%s%.9g", k ? "," : "", jround(to[k] * 100) / 100); s += b; } o.raw("bars", s + "]"); return true; }
  void run(Ctx& C, int a, int b) override {
    static const double PR[16] = {1, 2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47}, BAR[9] = {0.5, 1.5, 1, 2, 3, 4, 5, 6, 8}, OC[10] = {1, 2, 3, 4, 6, 8, 12, 16, 24, 32}, R9[8] = {1, 1.5, 2, 3, 4, 5, 6, 8};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const int n = b - a; const bool due = tk <= 0; if (due) tk = 64; tk -= n;
    const float *vo = C.I[VOCT], *ceI = C.I[CENTER], *tiI = C.I[TILT], *stI = C.I[STRETCH];
    const double f0 = L.note(t + (truthy(S[kOct]) ? S[kOct] : 0) + V[tune] + V[fine] / 100 + (vo ? vo[a] * 36 : 0)), ce = Lib::clamp(V[center] + (ceI ? ceI[a] : 0)), ti = V[tilt] + (tiI ? tiI[a] : 0), str = V[stretch] + (stI ? stI[a] : 0);
    const double wd = 0.6 + V[spread] * V[spread] * 26, dt = due ? 64 / sr : 0; gate += dt; double sm = due ? 0 : sum; if (T == 8 && due) sh = jmod(sh + dt * str * 0.35 + 1, 1);
    if (due) for (int k = 0; k < 32; k++) {
      if (!truthy(fz)) lf[k] = jmod(lf[k] + dt * V[rate] * (0.6 + Kit::hash(k) * 0.8), 1); const double w = L.sin(lf[k]), h = k + 1; double r = h, gg = 1;
      switch (T) {
        case 1: if (k > 8 && (V[comb] < 0.01 || k > 20)) gg = 0; r = k < 9 ? BAR[k] : BAR[(k - 9) % 9] * 1.0595; if (k > 8) gg = V[comb] * 0.09; break;
        case 2: r = 2 * k + 1; break;
        case 3: r = OC[k % 10] * (k > 9 ? 1 + 0.003 * (k - 9) : 1); gg = k > 19 ? 0 : k > 9 ? 0.4 : 1; break;
        case 4: r = k < 16 ? PR[k] : PR[k - 16] * 1.002; gg = k < 16 ? 1 : 0.3; break;
        case 6: r = 1 + k * (1 + jround(ce * 5)); break;
        case 8: r = std::pow(2.0, (k * 0.5 + sh * 0.5 - 2)); gg = k < 18 ? 1 : 0; break;
        case 9: r = R9[k >> 2] * (1 + ((k & 3) - 1.5) * 0.012 * (0.2 + str * str * 6)); break;
      }
      if (T == 7) r = h * std::sqrt(1 + std::max(0.0, str) * std::fabs(str) * 0.02 * h * h) / std::sqrt(1 + std::max(0.0, str) * std::fabs(str) * 0.02); else if (T < 7) r = std::pow(r, 1 + str * 0.25);
      const double at = T == 6 ? 0 : ce * 31, dd = (k - at) / wd; double A;
      if (T == 5) {
        static const double F1[6] = {730, 530, 300, 500, 320, 320}, F2[6] = {1090, 1840, 2300, 900, 800, 800};
        const double Fq = f0 * r, v = ce * 4.99; const int j = (int)v; const double m = v - j, q = 0.05 + V[spread] * 0.4; auto y = [&](double F, double s) { return std::exp(-std::pow(std::log(Fq / F) / (q * s), 2)); };
        A = y(Kit::mix(F1[j], F1[j + 1], m), 1.6) + 0.6 * y(Kit::mix(F2[j], F2[j + 1], m), 1) + 0.25 * y(2700, 0.7) + 0.05 / h;
      } else if (T == 1) A = gg * std::exp(-std::pow((k % 9 - ce * 8) / (0.8 + V[spread] * 9), 2));
      else if (T == 8) A = gg * std::exp(-std::pow((k + sh - 5 - ce * 8) / (1.5 + V[spread] * 4), 2));
      else A = gg * (dd < 0 ? std::exp(-dd * dd * 0.5) * 0.5 + 0.5 * std::exp(-ce * 3) : std::exp(-dd * dd)) / std::pow(h, 0.55);
      A *= std::pow(h, ti * 0.9); if (T != 1 && V[comb] > 0.01) A *= 1 - V[comb] * (0.5 - 0.5 * std::cos(k * PI * (1 + V[comb] * 0.4))); A *= 1 - V[drift] * 0.5 * (1 + w);
      const double st = gate - k * V[strum] / 16; A *= gate > 5 ? 1 : st < 0 ? 0 : std::min(1.0, st * 60); const double f = f0 * r * (1 + w * V[drift] * 0.0025); if (f > sr * 0.42 || f > 15000) A = 0; to[k] = A; sm += A * A; d[k] = f / sr;
    }
    sum = sm; const double nm = 0.5 * V[level] / std::sqrt(sm + 0.05) * 0.95; float *O = C.O[OUT], *Od = C.O[ODD], *Ev_ = C.O[EVEN];
    std::fill(O + a, O + b, 0.0f); std::fill(Od + a, Od + b, 0.0f); std::fill(Ev_ + a, Ev_ + b, 0.0f);
    for (int k = 0; k < 32; k++) {
      const double pan = side ? 1 + side * V[width] * (k & 1 ? 0.8 : -0.8) * (k ? 1 : 0) : 1, tv = to[k] * nm * pan; double gk = g[k];
      if (gk < 1e-5 && tv < 1e-5) { p[k] = jmod(p[k] + d[k] * n, 1); continue; }
      const double dg = (tv - gk) / n, dk = d[k]; double pp = p[k]; float* Y = k & 1 ? Ev_ : Od; const double c = L.sin(dk + 0.25), z = L.sin(dk); double u = L.sin(pp), v = L.sin(pp + 0.25);
      for (int i = a; i < b; i++) { const double w = u * c + v * z; v = v * c - u * z; u = w; gk += dg; const double y = u * gk; O[i] = (float)(O[i] + y); Y[i] = (float)(Y[i] + y); }
      pp += dk * n; p[k] = pp - std::floor(pp); g[k] = tv;
    }
  }
};
Reg rAdditive("Additive", Def{{"VOCT", "CENTER", "TILT", "STRETCH", "STRUM", "FREEZE"}, {{"STRUM", 4}, {"FREEZE", 5}}, {{"OUT", false}, {"ODD", false}, {"EVEN", false}},
                               {"center", "spread", "tilt", "stretch", "comb", "drift", "strum", "rate", "width", "tune", "fine", "level"}, {},
                               [](Kit& L, SMap& S, int v, int side) -> Core* { return new Additive(L, S, v, side); }});

// ======================= OPERATOR (FM and phase distortion) =======================
struct Operator : Core {
  enum { VOCT, PM, INDEX, WARP, RATIO, RESET };
  enum { OUT, OP2 };
  enum { ratio, idx, fb, warp, ratio3, idx3, xpm, glide, tune, fine, level };
  Kit& L; double sr, m = 48, t = 48, p[4] = {0}, y[4] = {0}, nx = 0, dc = 0, any = 0, ix = NAN; int kType, kOct, kLock;
  Operator(Kit& l, SMap& S) : L(l), sr(l.sr) { kType = S.id("type"); kOct = S.id("oct"); kLock = S.id("lock"); }
  void ev(const std::string& pt, const Ev& e, SMap&) override { if (!truthy(e.on)) return; if (pt == "NOTE") { t = e.midi; if (!truthy(any)) { any = 1; m = e.midi; } } else std::fill(p, p + 4, 0.0); }
  bool msg(Obj& o) override { o.num("idx", ix).num("f", t); return true; }
  void run(Ctx& C, int a, int b) override {
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const PArr& id = C.P[idx]; const int ik = id.len > 1 ? 127 : 0; const double gl = V[glide] > 0.005 ? L.co(0.004 + V[glide] * V[glide] * 0.5) : 1;
    const double off = (truthy(S[kOct]) ? S[kOct] : 0) + V[tune] + V[fine] / 100; const bool lock = truthy(S[kLock]); auto snap = [lock](double r) { return lock ? (r < 0.75 ? 0.5 : std::max(1.0, jround(r))) : r; };
    const float *vo = C.I[VOCT], *pmI = C.I[PM], *inI = C.I[INDEX], *wa = C.I[WARP], *ra = C.I[RATIO];
    const double r2 = snap(V[ratio] + (ra ? ra[a] * 6 : 0)), r3 = snap(V[ratio3]), w = Lib::clamp(V[warp] + (wa ? wa[a] : 0)), fbk = V[fb] * V[fb], x3 = V[idx3] * V[idx3] * 2.2, lv = V[level] * 0.5, px = V[xpm] * V[xpm] * 3; double o = 0, q = 0;
    for (int i = a; i < b; i++) {
      m += (t - m) * gl; const double f = std::min(0.3, L.note(m + off + (vo ? vo[i] * 36 : 0)) / sr); double n = id[i & ik] + (inI ? inI[i] : 0); n = n < 0 ? 0 : n > 1.5 ? 1.5 : n;
      const double ext = pmI ? pmI[i] * px : 0, damp = std::min(1.0, 0.09 / (f + 0.004)), x = n * n * 2 * damp; ix = n;
      const double was = p[0]; p[0] += f; if (p[0] >= 1) p[0] -= 1; p[1] += f * r2; if (p[1] >= 1) p[1] -= std::floor(p[1]); p[2] += f * r3; if (p[2] >= 1) p[2] -= std::floor(p[2]); const double u = p[0] + ext, h = u - std::floor(u);
      switch (T) {
        case 0: q = L.sin(p[1] + (y[1] + y[2]) * fbk * 0.35); y[2] = y[1]; y[1] = q; o = L.sin(u + q * x + w * 0.25 * L.sin(p[0] * 2)); break;
        case 1: { const double z = L.sin(p[2] + (y[1] + y[2]) * fbk * 0.35); y[2] = y[1]; y[1] = z; q = L.sin(p[1] + z * x3 * damp); o = L.sin(u + q * x + w * 0.25 * L.sin(p[0] * 2)); break; }
        case 2: { const double A = L.sin(u + y[2] * x * (0.4 + w)), B = L.sin(p[1] + y[0] * x3 * damp * 0.8), Cc = L.sin(p[2] + y[1] * (fbk + w * 0.3) * damp); y[0] = (y[0] + A) * 0.5; y[1] = (y[1] + B) * 0.5; y[2] = (y[2] + Cc) * 0.5; o = A * 0.8 + Cc * 0.25; q = B; break; }
        case 3: { const double z = (y[0] + y[1]) * 0.5; o = L.sin(u + z * (n * 0.62) * damp + L.sin(p[1]) * fbk * 0.6); y[1] = y[0]; y[0] = o; q = L.sin(p[1]); o = Kit::mix(o, o * o * o * 1.6, w); break; }
        case 4: { const double d = 0.5 - std::min(0.49, n * 0.49 * damp), z = h < d ? h * 0.5 / d : 0.5 + (h - d) * 0.5 / (1 - d); o = -L.sin(z + 0.25); q = z * 2 - 1; o = Kit::mix(o, o * std::fabs(o) * 1.3, w); y[0] = y[0] * fbk + o * (1 - fbk); o = y[0] / (1 - fbk * 0.6); break; }
        case 5: { const double d = std::min(0.96, n * 0.96 * damp), g = 1 - d, rr = jmod(h * 2, 1), z = (rr < g ? rr / g * 0.5 : 0.5) + (h >= 0.5 ? 0.5 : 0); o = -L.sin(z + 0.25); q = z * 2 - 1; break; }
        case 6: { const double k = 1 + n * 15 * damp, wn = w < 0.5 ? Kit::mix(1 - h, h < 0.5 ? 1 : 2 - 2 * h, w * 2) : Kit::mix(h < 0.5 ? 1 : 2 - 2 * h, 1 - std::fabs(h * 2 - 1), w * 2 - 1); o = (0.5 - 0.5 * L.sin(h * k + 0.25)) * wn * 2 - 0.9 * wn; q = wn * 2 - 1; o += y[0] * fbk * 0.4; y[0] = o; break; }
        case 7: { const double d = 0.05 + 0.9 * w, v = 0.5 + n * 5 * damp, z = h < d ? v * h / d : (1 - v) * (h - d) / (1 - d) + v; o = -L.sin(z + 0.25 + fbk * 0.3 * y[0]); y[0] = o; q = z / v * 2 - 1; break; }
        case 8: { const double f1 = std::min(0.24, 220 * L.exp2(n * 3.6) / sr), f2 = std::min(0.24, 220 * L.exp2(w * 3.9) / sr); if (p[0] < was) { const double tt = p[0] / f; p[1] = tt * f1; p[3] = tt * f2; } else { p[1] += f1 - f * r2; p[3] += f2; } const double rs = 0.75 - 0.25 * V[fb], ra_ = L.sin(rs), c = L.sin(p[0] * 0.5 + 0.25) + 1; o = c * (L.sin(p[1] + rs) - ra_ + L.sin(p[3] + rs) - ra_) * 0.25 + ra_; q = c - 1; break; }
        case 9: { const double ff = std::min(0.24, 180 * L.exp2(n * 4) / sr); double nw = nx, nn = 0; if (p[0] < was) { const double tt = std::min(1.0, p[0] / f), j = L.sin(w) - L.sin(p[3] + (1 - tt) * ff + w); nw += j * Kit::now(tt); nn += j * Kit::next(tt); p[3] = tt * ff; } else p[3] += ff; if (p[3] >= 1) p[3] -= 1; nn += L.sin(p[3] + w); nx = nn; o = nw * Kit::mix(1, 1 - p[0], V[fb]); q = L.sin(p[0]); break; }
      }
      dc += (o - dc) * 0.0007; C.O[OUT][i] = (float)((o - dc) * lv * 0.95); C.O[OP2][i] = (float)(q * lv);
    }
  }
};
Reg rOperator("Operator", Def{{"VOCT", "PM", "INDEX", "WARP", "RATIO", "RESET"}, {{"RESET", 5}}, {{"OUT", false}, {"OP2", false}},
                               {"ratio", "idx", "fb", "warp", "ratio3", "idx3", "xpm", "glide", "tune", "fine", "level"}, {"idx"},
                               [](Kit& L, SMap& S, int, int) -> Core* { return new Operator(L, S); }});

}  // namespace
}  // namespace parts
}  // namespace wa

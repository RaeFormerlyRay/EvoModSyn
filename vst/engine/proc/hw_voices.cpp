// Undertow (src/undertow.js) six-oscillator bass, Murmur (src/murmur.js) eight-voice drone organ with tape delay,
// Oddling (src/oddling.js) a twelve-model voice with a modulation matrix.
#include "hw.h"

namespace wa {
namespace hw {
namespace {

struct Undertow : Core {
  Lib& L; const double sr;
  double wave = 0, v1 = 0.7, a1 = 0.5, b1 = 0.4, v2 = 0.6, a2 = 0.4, b2 = 0.3, cut = 900, res = 0.25, feg = 0.4, fatk = 0.005, fdec = 0.5, aatk = 0.005, adec = 0.6, level = 0.6, rev = 0.2, del = 0.1, bpm = 120, gl = 0;
  Fields S{F_(wave), F_(v1), F_(a1), F_(b1), F_(v2), F_(a2), F_(b2), F_(cut), F_(res), F_(feg), F_(fatk), F_(fdec), F_(aatk), F_(adec), F_(level), F_(rev), F_(del), F_(bpm), F_(gl)};
  double P[6] = {0}, f[6], t[6]; Ladder lad; Space sp; double ae = 0, as = 0, fe = 0, fs = 0, av = 1, dc = 0, held = 0; int k = 0;
  explicit Undertow(Lib& l) : L(l), sr(l.sr), lad(&l), sp(&l) { for (int i = 0; i < 6; i++) f[i] = t[i] = 55 / sr; }
  void set(const J& o) override { S.assign(o); sp.set(45 / bpm, 0.45, 0.6, NAN, NAN); }
  bool msg(std::string& s) override { Obj(s).num("env", ae).done(); return true; }
  void on(const J& e) override {
    if (e["f"].t == J::Arr) for (int i = 0; i < 6; i++) t[i] = std::min(0.2, e["f"][i].num(NAN) / sr);
    const double vel = e["vel"].num(NAN); if (truthy(vel)) { as = 1; fs = 1; av = 0.5 + 0.5 * vel; const double h = e["hold"].num(NAN); held = (truthy(h) ? h : 0) * sr; }
  }
  void render(float* oL, float* oR, int a, int b, const float*, const float*, const float*, std::vector<float*>*) override {
    const double aA = 1 / std::max(1.0, aatk * sr), aD = std::exp(-3 / (adec * sr)), fA = 1 / std::max(1.0, fatk * sr), fD = std::exp(-3 / (fdec * sr)), lv = level * level * 1.8, gl_ = gl > 0.01 ? 1 - std::exp(-1 / (gl * gl * 0.4 * sr)) : 1;
    const double g[6] = {v1 * v1, a1 * a1, b1 * b1, v2 * v2, a2 * a2, b2 * b2};
    for (int i = a; i < b; i++) {
      if (truthy(as)) { ae += aA; if (ae >= 1) { ae = 1; if (--held <= 0) as = 0; } } else ae *= aD;
      if (truthy(fs)) { fe += fA; if (fe >= 1) { fe = 1; fs = 0; } } else fe *= fD;
      double x = 0, y = 0;
      if (ae > 1e-5) {
        for (int n = 0; n < 6; n++) {
          f[n] += (t[n] - f[n]) * gl_; P[n] += f[n]; if (P[n] >= 1) P[n] -= 1; if (g[n] < 0.001) continue;
          const bool sq = wave == 1 || (wave == 2 && n % 3 == 0); const double w = wave == 2 && n % 3 == 0 ? 0.5 + 0.35 * Lib::tri(P[n + 1]) * (n ? a2 : a1) : 0.5;
          x += (sq ? Lib::sqr(P[n], f[n], w) * 0.8 : -Lib::saw(P[n], f[n])) * g[n];
        }
        if ((k = (k + 1) & 7) == 0) lad.set(jmin(9000.0, cut * std::pow(2.0, feg * fe * 5)), res);
        y = lad.run(x * 0.55) * ae * av; dc += (y - dc) * 0.0006; y -= dc;
      }
      sp.run(0, y * del * 0.7, y * rev * 0.7); oL[i] = (float)(Lib::tanh(y + sp.oL) * lv); oR[i] = (float)(Lib::tanh(y + sp.oR) * lv);
    }
  }
};
Define<Lib, Undertow> regUndertow("undertow");

struct Murmur : Core {
  Lib& L; const double sr;
  double h1 = 0.4, h2 = 0.2, sh1 = 0.1, sh2 = 0.1, sh3 = 0.1, sh4 = 0.1, m1 = 0.1, m2 = 0.1, m3 = 0.1, m4 = 0.1, s1_ = 0, s2_ = 0, s3_ = 0, s4_ = 0, e1 = 1, e2 = 1, e3 = 1, e4 = 1, fa = 0.3, fb = 0.5, andor = 1, link = 0, vib = 0, tfb = 0, ring = 0,
         dt1 = 0.35, dt2 = 0.5, dfb = 0.4, dm1 = 0.1, dm2 = 0.1, dsrc = 0, dmix = 0.35, drive = 0.2, dist = 0.3, tone = 3000, rev = 0.25, level = 0.6;
  Fields S{F_(h1), F_(h2), F_(sh1), F_(sh2), F_(sh3), F_(sh4), F_(m1), F_(m2), F_(m3), F_(m4), {"s1", &s1_}, {"s2", &s2_}, {"s3", &s3_}, {"s4", &s4_}, F_(e1), F_(e2), F_(e3), F_(e4), F_(fa), F_(fb), F_(andor), F_(link), F_(vib), F_(tfb), F_(ring),
           F_(dt1), F_(dt2), F_(dfb), F_(dm1), F_(dm2), F_(dsrc), F_(dmix), F_(drive), F_(dist), F_(tone), F_(rev), F_(level)};
  double p[8] = {0}, f[8], tf[8], v[8] = {0}, y[8] = {0}, pr[4] = {0}, hp[4] = {0}, hold[8] = {0}; uint8_t g[8] = {0}; Delay d1, d2; Space sp;
  double pa = 0, pb = 0, vp = 0, last = 0, s1 = 0, s2 = 0, lpL = 0, lpR = 0, dc = 0, lfo = 0, ls = 0, t1, t2, A_ = NAN, B_ = NAN;
  explicit Murmur(Lib& l) : L(l), sr(l.sr), d1(&l, 2.1), d2(&l, 2.1), sp(&l) { for (int i = 0; i < 8; i++) f[i] = tf[i] = 110 / sr; t1 = 0.35 * sr; t2 = 0.5 * sr; sp.set(NAN, NAN, 0.75, 0.5, NAN); }
  void set(const J& o) override { if (o["f"].t == J::Arr) for (size_t i = 0; i < o["f"].a.size() && i < 8; i++) tf[i] = o["f"].a[i].num(NAN) / sr; S.assign(o); }
  bool msg(std::string& s) override { Obj(s).arr("v", v, 8).num("lfo", lfo).done(); return true; }
  void on(const J& e) override { const int i = (int)e["i"].num(-1); if (i < 0 || i > 7) return; if (truthy(e["off"].num(NAN))) g[i] = 0; else { g[i] = 1; const double d = e["dur"].num(NAN); if (truthy(d)) hold[i] = d * sr; } }
  void render(float* oL, float* oR, int a, int b, const float*, const float*, const float*, std::vector<float*>*) override {
    const double SH[4] = {sh1, sh2, sh3, sh4}, src4[4] = {s1_, s2_, s3_, s4_}, md4[4] = {m1, m2, m3, m4}, en4[4] = {e1, e2, e3, e4}; double sg[4]; for (int q = 0; q < 4; q++) sg[q] = (1 - SH[q] * 0.35) / std::tanh(1 + SH[q] * SH[q] * 14);
    const double lv = level * level * 1.6, lt = L.lp1(tone), dr = 1 + drive * drive * 14;
    for (int i = a; i < b; i++) {
      pa += fa * (truthy(link) && pb < 0.5 ? 2 : 1) / sr; if (pa >= 1) pa -= 1; pb += fb / sr; if (pb >= 1) pb -= 1; const int A = pa < 0.5 ? 1 : 0, B = pb < 0.5 ? 1 : 0; lfo = truthy(andor) ? (A + B) - 1 : (A & B) * 2 - 1; ls += (lfo - ls) * 0.002; vp += 5.2 / sr; if (vp >= 1) vp -= 1; const double vb = truthy(vib) ? L.sin(vp) * 0.004 : 0;
      double x = 0;
      for (int k = 0; k < 8; k++) {
        const int q = k >> 1; const double src = src4[q], from = src == 0 ? pr[(q + 2) & 3] : src == 1 ? ls : src == 2 ? last * tfb * 1.5 : 0, md = md4[q]; if (hold[k] > 0 && --hold[k] <= 0) g[k] = 0; f[k] += (tf[k] - f[k]) * 0.0004;
        const bool fast = !truthy(en4[q]); const double base = k < 4 ? h1 : h2, T = std::max((double)g[k], base); v[k] += (T - v[k]) * (T > v[k] ? (fast ? 0.002 : 0.00005) : (fast ? 0.0004 : 0.000012)); if (v[k] < 0.0005) { y[k] = 0; continue; }
        const double df = f[k] * (1 + vb); p[k] += df; if (p[k] >= 1) p[k] -= 1; const double ph = p[k] + from * md * md * (src == 0 ? 0.55 : src == 1 ? 0.12 : 0.4); double w = L.sin(ph); const double pf = ph - std::floor(ph), sh = SH[q]; w = Lib::tri(pf) * -0.4 + w * 0.6;
        if (sh > 0.01) { const double s = 1 + sh * sh * 14; w = Lib::tanh(w * s) * sg[q]; } y[k] = w * v[k]; x += y[k] * (k < 4 ? 1 : 0.8);
      }
      for (int q = 0; q < 4; q++) { const double s = (y[q * 2] + y[q * 2 + 1]) * 0.5; hp[q] += (s - hp[q]) * 0.0008; pr[q] = s - hp[q]; }
      x *= 0.28; t1 += (dt1 * sr * (1 + dm1 * dm1 * (truthy(dsrc) ? ls : s1) * 0.12) - t1) * 0.0008; t2 += (dt2 * sr * (1 + dm2 * dm2 * (truthy(dsrc) ? -ls : s2) * 0.12) - t2) * 0.0008;
      s1 = d1.get(std::max(8.0, t1)); s2 = d2.get(std::max(8.0, t2)); lpL += (s1 - lpL) * 0.35; lpR += (s2 - lpR) * 0.35; d1.put(Lib::tanh(x + lpR * dfb)); d2.put(Lib::tanh(x * 0.8 + lpL * dfb)); double l = x + lpL * dmix * 1.1, r = x + lpR * dmix * 1.1;
      l = l * (1 - dist) + Lib::tanh(l * dr * 2) * 0.5 * dist; r = r * (1 - dist) + Lib::tanh(r * dr * 2) * 0.5 * dist;
      const double a0 = truthy(A_) ? A_ : 0; A_ = a0 + (l - a0) * lt; const double b0 = truthy(B_) ? B_ : 0; B_ = b0 + (r - b0) * lt;
      dc += ((A_ + B_) / 2 - dc) * 0.0005; last = Lib::tanh((A_ + B_) * 0.7 - dc); sp.run(0, 0, (A_ + B_) * 0.5 * rev * 0.8); oL[i] = (float)(Lib::tanh((A_ - dc) * 1.5 + sp.oL) * lv); oR[i] = (float)(Lib::tanh((B_ - dc) * 1.5 + sp.oR) * lv);
    }
  }
};
Define<Lib, Murmur> regMurmur("murmur");

struct Oddling : Core {
  Lib& L; const double sr;
  double type = 0, wave = 0.3, timb = 0.3, shap = 0.2, gl = 0, cut = 1200, res = 0.2, ftype = 0, atk = 0.005, dec = 0.5, sus = 0.6, famt = 0.3, rise = 0.05, fall = 0.3, hold = 0, camt = 0.5, cmode = 0, lrate = 1, lwave = 0, cho = 0.2, rev = 0.1, del = 0, level = 0.6, bpm = 120;
  double mx[35] = {0};
  Fields S{F_(type), F_(wave), F_(timb), F_(shap), F_(gl), F_(cut), F_(res), F_(ftype), F_(atk), F_(dec), F_(sus), F_(famt), F_(rise), F_(fall), F_(hold), F_(camt), F_(cmode), F_(lrate), F_(lwave), F_(cho), F_(rev), F_(del), F_(level), F_(bpm)};
  struct Voice { bool on = false; double age = 0; Env am; double p[8] = {0}; double f = 110, t = 110; Delay d; bool hasD = false; double w = 0, lp = 0, fb = 0, x[6] = {0}; SVF f1, f2, f3; double s = 0, h = 0, vel = 0; };
  std::vector<Voice> V; SVF flt, fl2; Space sp; Env en; double age = 0; int tick = 0; double cy = 0, cs = 0, lp = 0, lr = 0, kv = 0.8, kn = 0, mod[7] = {0}, W = 0.3, T = 0.3, H = 0.2, dc = 0, lo = 0, lastF = NAN, hc = NAN;
  static constexpr int CH[8][4] = {{0, 7, 12, 19}, {0, 3, 7, 12}, {0, 4, 7, 12}, {0, 3, 7, 10}, {0, 4, 7, 11}, {0, 5, 7, 12}, {0, 3, 10, 14}, {0, 4, 9, 14}};
  static constexpr double VOW[6][3] = {{730, 1090, 2440}, {530, 1840, 2480}, {270, 2290, 3010}, {570, 840, 2410}, {300, 870, 2240}, {730, 1090, 2440}};
  explicit Oddling(Lib& l) : L(l), sr(l.sr), V(4), flt(&l), fl2(&l), sp(&l), en(&l) { for (auto& v : V) { v.am = Env(&L); v.f1 = SVF(&L); v.f2 = SVF(&L); v.f3 = SVF(&L); v.d = Delay(&L, 0.06); } }
  double TB(int i, double p) const {
    switch (i) {
      case 0: return L.sin(p); case 1: return Lib::tri(std::fmod(p + 0.25, 1)); case 2: return L.sin(p + 0.18 * L.sin(p)); case 3: return L.sin(p) * 0.6 + L.sin(3 * p) * 0.35 + L.sin(5 * p) * 0.15;
      case 4: return L.sin(p) * 0.4 + L.sin(2 * p) * 0.35 + L.sin(4 * p) * 0.25 + L.sin(8 * p) * 0.1; case 5: return L.sin(p + 0.35 * L.sin(2 * p)); case 6: return Lib::tanh(3 * L.sin(p) + L.sin(2 * p));
      default: return L.sin(p) * 0.5 + L.sin(6 * p) * 0.3 * (0.5 + 0.5 * L.sin(p)) + L.sin(7 * p) * 0.2;
    }
  }
  double osc(Voice& v, double d) {
    double* p = v.p; p[0] += d; if (p[0] >= 1) p[0] -= 1; const double q = p[0];
    switch ((int)type) {
      case 0: { p[1] += d / 2; if (p[1] >= 1) p[1] -= 1; const double w = 0.5 + T * 0.42, a = Lib::sqr(q, d, w) * 0.8, b = -Lib::saw(q, d), s = L.sin(q + T * 0.12 * L.sin(q)); return (W < 0.5 ? a + (b - a) * W * 2 : b + (s - b) * (W - 0.5) * 2) * 0.7 + L.sin(p[1]) * H * 0.7; }
      case 1: { static constexpr double D[7] = {0, -1, 1, -2.7, 2.6, -4.3, 4.5}; double y = -Lib::saw(q, d) * 0.6; for (int i = 1; i < 7; i++) { const double e = d * (1 + D[i] * W * W * 0.008); p[i] += e; if (p[i] >= 1) p[i] -= 1; y -= Lib::saw(p[i], e) * T * 0.42; } p[7] += d / 2; if (p[7] >= 1) p[7] -= 1; return y * 0.6 + L.sin(p[7]) * H * 0.7; }
      case 2: { const double a = W * 6.99; const int i = (int)a, o = std::min(7, i + 1); const double f = T; auto g = [&](double qq) { const double r = qq + f * 0.3 * L.sin(qq * 2); return TB(i, r) * (1 - (a - i)) + TB(o, r) * (a - i); }; double y = g(q); if (H > 0.02) { p[1] += d * (1 + H * 0.008); if (p[1] >= 1) p[1] -= 1; y = (y + g(p[1])) * 0.62; } return y * 0.8; }
      case 3: { double y = 0, s = 0; const double c = 1 + W * 11, wd = 0.6 + (1 - T) * 5; for (int i = 1; i <= 12; i++) { if (i * d > 0.4) break; const double a = std::exp(-((i - c * 0.6) * (i - c * 0.6)) / (wd * wd)) * (i == 1 ? 1.2 : 1) + (i == 1 ? 0.5 : 0); y += a * L.sin(q * i + (H > 0.02 ? H * 0.03 * L.sin(lo + i * 0.1) : 0)); s += a; } return y / s * 1.1; }
      case 4: {
        if (!v.hasD) { v.hasD = true; std::fill(v.d.b.begin(), v.d.b.end(), 0.0f); v.d.w = 0; }
        const double len = 1 / d; double ex = 0; if (v.x[0] > 0) { v.x[0] *= 0.9985; ex = L.noise() * v.x[0]; } const double bow = W * W * v.am.v * L.noise() * 0.12;
        const double s = v.d.get(std::max(2.0, len - 1.2)); v.lp += (s - v.lp) * (0.25 + 0.6 * T); const double x = ex + bow;
        if (H < 0.98) { const double g = std::pow(0.001, d * sr > 0 ? 1 / (d * sr * (0.15 + H * H * 5)) : 0); v.d.put(x + v.lp * std::min(0.9995, g)); } return v.lp * 3;
      }
      case 5: { const double r = std::pow(2.0, W * W * W * W); p[1] += d * r; if (p[1] >= 1) p[1] -= 1; const double d2 = d * r, w = 0.5 + T * 0.4; return ((H < 0.5 ? -Lib::saw(q, d) : Lib::sqr(q, d, w) * 0.8) + (H < 0.25 || H > 0.75 ? -Lib::saw(p[1], d2) : Lib::sqr(p[1], d2, w) * 0.8)) * 0.42; }
      case 6: { const double b = W < 0.5 ? L.sin(q) * (1 - 2 * W) + Lib::tri(std::fmod(q + 0.25, 1)) * 2 * W : Lib::tri(std::fmod(q + 0.25, 1)) * (2 - 2 * W) - Lib::saw(q, d) * (2 * W - 1) * 0.7, a = 0.25 + T * 1.3; return L.sin(b * a + H * 0.22) - L.sin(H * 0.22); }
      case 7: { static constexpr double R[6] = {0.5, 1, 1, 2, 3, 4}; const double r = R[std::min(5, (int)(W * 6))]; p[1] += d * r; if (p[1] >= 1) p[1] -= 1; const double m = L.sin(p[1] + v.fb * H * 0.35); v.fb = (v.fb + m) * 0.5; return L.sin(q + m * T * T * 0.9 / std::max(1.0, r * 0.6)); }
      case 8: { const double fr = 200 * std::pow(12.0, T), k = fr / sr / d, y = std::exp(-q * (2 + (1 - H) * 9)); return (L.sin(q * k) * y + 0.6 * L.sin(q * k * (1 + W * 1.5)) * y) * std::min(1.0, q * 14) * 0.95; }
      case 9: { const int* c = CH[std::min(7, (int)(W * 8))]; double y = 0; for (int i = 0; i < 4; i++) { const double e = d * std::pow(2.0, (c[i] + (T > 0.5 && i % 2 ? 12 : 0)) / 12.0); p[i + 1] += e; if (p[i + 1] >= 1) p[i + 1] -= 1; y += (H < 0.5 ? L.sin(p[i + 1]) * (1 - H * 2) - Lib::saw(p[i + 1], e) * H * 2 * 0.7 : -Lib::saw(p[i + 1], e) * (2 - 2 * H) * 0.7 + Lib::sqr(p[i + 1], e) * (2 * H - 1) * 0.6) * 0.32; } return y; }
      case 10: { const double s = -Lib::saw(q, d) + L.noise() * 0.06; v.f1.run(s); const double a1 = v.f1.bp * v.f1.k; v.f2.run(s); const double a2 = v.f2.bp * v.f2.k; v.f3.run(s); const double a3 = v.f3.bp * v.f3.k; return (a1 + a2 * 0.6 + a3 * 0.3) * 1.5; }
      default: { v.h += 0.02 + (1 - W) * (1 - W) * 0.98; if (v.h >= 1) { v.h -= 1; v.s = L.noise(); } return v.s * T * 0.6 + Lib::sqr(q, d, 0.5 + H * 0.4) * (1 - T) * 0.7; }
    }
  }
  void set(const J& o) override { if (o["mx"].t == J::Arr) for (size_t i = 0; i < o["mx"].a.size() && i < 35; i++) mx[i] = o["mx"].a[i].num(NAN); S.assign(o); sp.set(45 / bpm, 0.4, 0.5, NAN, NAN); }
  bool msg(std::string& s) override { int n = 0; for (auto& v : V) if (v.on) n++; Obj(s).num("cy", cy).arr("m", mod, 7).num("v", n).done(); return true; }
  void on(const J& e) override {
    if (!truthy(e["poly"].num(NAN))) for (auto& o : V) if (o.on && !truthy(e["chord"].num(NAN))) o.am.off();
    Voice& v = pick(V); bool any = false; for (auto& x : V) if (x.on) any = true;
    const double midi = e["midi"].num(NAN), dur = e["dur"].num(NAN), vel = e["vel"].num(NAN);
    v.t = Lib::mtof(midi); v.f = gl > 0.01 && truthy(lastF) ? lastF : v.t; lastF = v.t; v.am.on(atk, dec, sus, dec, dur, false); if (!v.on) { for (double& x : v.p) x = 0; v.lp = 0; }
    v.on = true; v.age = ++age; v.vel = vel; v.x[0] = 0.9; if (v.hasD) std::fill(v.d.b.begin(), v.d.b.end(), 0.0f); en.on(atk, dec, sus, dec, dur, false); kv = vel; kn = Lib::clamp((midi - 60) / 36, -1, 1);
    if (cmode < 2) { if (cmode == 0) cs = 1; else if (!any) { cs = 1; cy = 0; } }
  }
  void render(float* oL, float* oR, int a, int b, const float*, const float*, const float*, std::vector<float*>*) override {
    const double lv = level * level * 1.5, glc = 1 - std::exp(-1 / ((0.003 + gl * gl * 0.5) * sr)), cr = sr / 16;
    auto cl = [](double x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
    for (int i = a; i < b; i++) {
      if ((tick = (tick + 1) & 15) == 0) {
        const double rt = std::pow(2.0, mod[6] * 3), up = rt / std::max(1.0, rise * cr), dn = 1 - std::exp(-3 * rt / std::max(1.0, fall * cr));
        if (cs == 0 && cmode > 0) cs = 1;
        if (cs == 1) { cy += up; if (cy >= 1) { cy = 1; cs = 2; hc = hold * cr; } } else if (cs == 2) { if (--hc <= 0) cs = 3; } else if (cs == 3) { cy -= cy * dn; if (cy < 0.01) { cy = 0; cs = 0; } }
        lp += lrate / cr; if (lp >= 1) { lp -= 1; lr = L.noise(); } lo += 0.7 / cr;
        const double lf = lwave == 0 ? L.sin(lp) : lwave == 1 ? Lib::tri(std::fmod(lp + 0.25, 1)) : lwave == 2 ? 1 - 2 * lp : lwave == 3 ? (lp < 0.5 ? 1 : -1) : lr, s[5] = {cy * camt * 2, en.v, lf, kv, kn};
        for (int d = 0; d < 7; d++) { double x = 0; for (int k = 0; k < 5; k++) x += s[k] * mx[k * 7 + d]; mod[d] = x; }
        W = cl(wave + mod[1]); T = cl(timb + mod[2]); H = cl(shap + mod[4]); const double fc = jmin(12000.0, cut * std::pow(2.0, famt * en.v * 5 + mod[3] * 4)); flt.set(fc, 0.6 + std::pow(cl(res + mod[5]), 2) * 8);
        if (type == 10) { const double aa = W * 4.99; const int j = (int)aa; const double m = aa - j, z = 0.7 + T * 0.8, w = L.sin(lo * (0.2 + H * 4)) * H * 0.3;
          for (auto& v : V) { v.f1.set((VOW[j][0] * (1 - m) + VOW[j + 1][0] * m) * z * (1 + w), 9); v.f2.set((VOW[j][1] * (1 - m) + VOW[j + 1][1] * m) * z * (1 - w), 11); v.f3.set((VOW[j][2] * (1 - m) + VOW[j + 1][2] * m) * z, 12); } }
      }
      double y = 0; const double pm = std::pow(2.0, mod[0]);
      for (auto& v : V) { if (!v.on) continue; const double am = v.am.next(); if (!v.am.st) { v.on = false; continue; } v.f += (v.t - v.f) * glc; y += osc(v, std::min(0.24, v.f * pm / sr)) * am * (0.4 + 0.6 * v.vel); }
      en.next(); y *= 0.7; const double l = flt.run(y); y = ftype == 0 ? l : ftype == 1 ? flt.bp * flt.k * 1.3 : flt.hp; dc += (y - dc) * 0.0008; y = Lib::tanh((y - dc) * 1.3);
      sp.run(y * cho * 0.7, y * del * 0.6, y * rev * 0.7); oL[i] = (float)(Lib::tanh(y * 0.9 + sp.oL) * lv); oR[i] = (float)(Lib::tanh(y * 0.9 + sp.oR) * lv);
    }
  }
};
Define<Lib, Oddling> regOddling("oddling");

}  // namespace
}  // namespace hw
}  // namespace wa

// Totentanz (src/totentanz.js): kick, riff, scrap and throat through a PA, a cabinet and a concrete room.
#include "hw.h"

namespace wa {
namespace hw {
namespace {

struct Totentanz : Core {
  Lib& L; const double sr;
  double kt = 48, kd = 0.35, rum = 0.4, st = 700, sd = 0.14, gain = 0.6, palm = 0.5, chord = 1, vow = 0.3, grl = 0.5, size = 0.5, pa = 0.4, cab = 3600, conc = 0.25, duck = 0.6, riot = 0.2, short_ = 0, level = 0.6, bpm = 120;
  Fields S{F_(kt), F_(kd), F_(rum), F_(st), F_(sd), F_(gain), F_(palm), F_(chord), F_(vow), F_(grl), F_(size), F_(pa), F_(cab), F_(conc), F_(duck), F_(riot), {"short", &short_}, F_(level), F_(bpm)};
  Space sp; Delay roll; SVF rl, nf, mf, gh, gl, gb, cl, cr, F1, F2, F3;
  static constexpr double VOW[5][3] = {{620, 1000, 2300}, {430, 780, 2250}, {330, 640, 2100}, {520, 1500, 2350}, {300, 1850, 2500}};
  int N; std::vector<float> bl, br;
  struct { double on = 0, p = 0, a = 0, b = 0, t = 0, v = 1; } K;
  struct { double a = 0, p[3] = {0, 0.3, 0.6}, v = 1, j = 0; } X;
  struct { Env env; double f = 41, pf = 0, p[6] = {0}, pm = 0, v = 1; } R;
  struct { Env env; double f = 55, p = 0, q = 0, v = 1, age = 0, j = 0, w = 0; } T;
  int w = 0, k = 0; double dcl = 0, dcr = 0, sh = 0, pos = 0, len = 1, start = 0, rate = 1, duckv = 0, il = 0, lev[4] = {0, 0, 0, 0};
  static constexpr double SPREAD[2] = {0.997, 1.0035};
  explicit Totentanz(Lib& l) : L(l), sr(l.sr), sp(&l), roll(&l, 1.2), rl(&l), nf(&l), mf(&l), gh(&l), gl(&l), gb(&l), cl(&l), cr(&l), F1(&l), F2(&l), F3(&l) {
    N = 1 << (int)std::ceil(std::log2(sr * 3)); bl.assign(N, 0.0f); br.assign(N, 0.0f); R.env = Env(&L); T.env = Env(&L);
  }
  void set(const J& o) override { S.assign(o); sp.set(0.2, 0, 0.38, 0.6, NAN); nf.set(st * 1.7, 1.1); mf.set(st, 1.3); cl.set(cab, 0.8); cr.set(cab, 0.8); gh.set(85, 0.7); gb.set(120, 1.1); rl.set(95, 0.8); }
  bool msg(std::string& s) override { double v[4]; for (int i = 0; i < 4; i++) v[i] = jround(lev[i] * 1000) / 1000; Obj(s).arr("lev", v, 4).num("sh", sh).done(); return true; }
  void on(const J& e) override {
    const double v = e["vel"].num(NAN), ek = e["k"].num(NAN); const bool mute = truthy(jval(e["mute"]));
    if (ek == 0) { K.on = 1; K.a = 1; K.b = 1; K.t = 0; K.p = 0; K.v = v; }
    else if (ek == 1) { R.f = Lib::mtof(e["midi"].num(NAN)); R.pm = mute ? 1 : 0; R.v = v; R.pf = 1; R.env.on(0.002, mute ? 0.09 + (1 - palm) * 0.12 : 1.4, mute ? 0.12 : 0.75, 0.05, e["dur"].num(NAN), false); }
    else if (ek == 2) { X.a = 1; X.v = v; }
    else { T.f = Lib::mtof(e["midi"].num(NAN)); T.v = v; T.age = 0; T.w = L.rnd() * 0.25 * riot; T.env.on(0.012, 0.3, 0.8, 0.09, e["dur"].num(NAN), false); }
  }
  void render(float* oL, float* oR, int a, int b, const float* iL, const float* iR, const float*, std::vector<float*>*) override {
    static const std::vector<std::vector<int>> CH = {{0}, {0, 7}, {0, 7, 12}, {0, 5}};
    const double kb = std::exp(-1 / (0.022 * sr)), ka = std::exp(-1 / (kd * sr / 2.6)), xa = std::exp(-1 / (sd * sr / 3)); const std::vector<int>& ch = CH[std::max(0, std::min(3, (int)chord))];
    const double six = std::min(1.1, 15 / bpm) * sr, pa_ = 1 + (pa + riot * 0.25) * (pa + riot * 0.25) * 9, mk = 1 / std::pow(pa_, 0.62), lv = level * level * 1.5, gd = 2 + gain * gain * 45, gm = 0.55 / std::pow(gd, 0.12);
    static constexpr double XR[3] = {0.41, 0.67, 1.13};
    for (int i = a; i < b; i++) {
      const bool ctl = (k = (k + 1) & 15) == 0;
      double kick = 0;
      if (truthy(K.on)) {
        K.a *= ka; K.b *= kb; K.t++; K.p += kt * (1 + 5.5 * K.b) / sr; if (K.p >= 1) K.p -= 1;
        const double nz = K.t < 90 ? L.noise() * 0.5 * (1 - K.t / 90) : 0;
        kick = Lib::tanh(L.sin(K.p) * (2.2 + 2.4 * K.v) * K.a + nz) * std::min(1.0, K.t / 24) * std::min(1.0, K.a * 4) * (0.55 + 0.45 * K.v); if (K.a < 0.0006) K.on = 0;
      }
      duckv += ((truthy(K.on) ? K.a : 0) - duckv) * 0.01; const double under = 1 - duck * std::min(1.0, duckv * 1.5);
      const double tail = rl.run(roll.get(six)); roll.put(Lib::tanh(kick * 0.8 + tail * 0.78)); const double rumv = Lib::tanh(tail * 2.6) * rum * (1 - 0.85 * std::min(1.0, duckv * 1.4));
      double scrap = 0;
      if (X.a > 0.0004) {
        X.a *= xa; const double n = L.noise(); X.j += (n - X.j) * 0.25; double y = 0;
        for (int j = 0; j < 3; j++) { X.p[j] += st * XR[j] * (1 + X.j * 0.9 + X.a * 0.35) / sr; if (X.p[j] >= 1) X.p[j] -= 1; y += X.p[j] < 0.5 ? 1 : -1; }
        mf.run(y * 0.4 + n * 0.5); nf.run(n * X.a); scrap = Lib::tanh((mf.bp * 1.5 + nf.bp * 0.8) * X.a * X.a * 2.6) * (0.4 + 0.5 * X.v);
      }
      double riff = 0; const double re = R.env.next();
      if (re > 0) {
        R.pf *= 0.9992; double y = 0;
        for (size_t c = 0; c < ch.size(); c++) { const double f = R.f * std::pow(2.0, ch[c] / 12.0) * (1 + R.pf * 0.012) / sr; for (int u = 0; u < 2; u++) { const int z = (int)c * 2 + u; const double d = f * SPREAD[u]; R.p[z] += d; if (R.p[z] >= 1) R.p[z] -= 1; y += Lib::saw(R.p[z], d); } }
        if (ctl) gl.set(truthy(R.pm) ? 650 + (1 - palm) * 2200 + R.pf * 2400 : 2900 + gain * 1800, 0.9);
        gh.run(y / (ch.size() * 1.6)); const double g = Lib::tanh(Lib::tanh(gh.hp * gd * (0.3 + 0.7 * re)) * 1.5 + 0.12) - 0.119; gb.run(g); riff = (gl.run(g) + gb.bp * 0.45) * re * gm * (0.55 + 0.45 * R.v);
      }
      double thr = 0; const double te = T.env.next();
      if (te > 0) {
        T.age += 1 / sr;
        if (ctl) { T.j += (L.noise() - T.j) * 0.12; const double q = Lib::clamp(vow + T.w + 0.28 * L.sin(T.age * 1.7) * grl) * 3.999; const int n = (int)q; const double m = q - n, sz = 1.25 - size * 0.55;
          auto z = [&](int h) { return (VOW[n][h] + (VOW[n + 1][h] - VOW[n][h]) * m) * sz; }; F1.set(z(0), 5); F2.set(z(1), 6); F3.set(z(2), 6); }
        const double d = T.f * (1 + T.j * 0.12 * grl + 0.06 * (1 - te)) / sr; T.p += d; if (T.p >= 1) T.p -= 1; T.q += d / 2; if (T.q >= 1) T.q -= 1;
        const double y0 = (Lib::saw(T.p, d) + Lib::sqr(T.q, d / 2, 0.3) * grl) * (1 - grl * 0.55 * (0.5 + 0.5 * L.sin(T.q))); const double y = y0 + L.noise() * (0.12 + 0.3 * grl); F1.run(y); F2.run(y); F3.run(y);
        thr = Lib::tanh((F1.bp * 0.42 + F2.bp * 0.34 + F3.bp * 0.13) * (1.4 + grl * 2.6)) * te * 0.62 * (0.55 + 0.45 * T.v);
      }
      const double mid = kick * 0.95 + rumv * 0.8 + (scrap * 0.62 + riff * 0.6 + thr * 0.72) * under, wide = (riff * 0.16 - scrap * 0.12) * under;
      double l = cl.run(Lib::tanh((mid + wide + iL[i] * under) * pa_) * mk), r = cr.run(Lib::tanh((mid - wide + iR[i] * under) * pa_) * mk);
      sp.run(0, 0, ((l + r) * 0.5 - rumv * 0.4) * conc * 0.9); l += sp.oL; r += sp.oR;
      bl[w] = (float)l; br[w] = (float)r; w = (w + 1) & (N - 1);
      if (truthy(short_) && !truthy(start)) { start = 1; len = std::max(400.0, std::min((double)(N / 2), jround(30 / bpm * sr))); pos = 0; rate = 1; il = w - len + N; }
      if (!truthy(short_) && truthy(start) && sh < 0.002) start = 0;
      sh += ((truthy(short_) ? 1 : 0) - sh) * 0.003;
      if (truthy(start)) {
        const double u = il + pos, z = std::floor(u), f = u - z, e = std::min(std::min(1.0, pos / 90), (len - pos) / 90); const int c = i32(z) & (N - 1), n = (i32(z) + 1) & (N - 1); const double sag = 0.6 + 0.4 * rate;
        const double g1 = (bl[c] + ((double)bl[n] - bl[c]) * f) * e * sag, g2 = (br[c] + ((double)br[n] - br[c]) * f) * e * sag; l += (g1 - l) * sh; r += (g2 - r) * sh; rate += (0.45 - rate) * 0.000012; pos += rate; if (pos >= len) pos -= len;
      }
      dcl += (l - dcl) * 0.0015; dcr += (r - dcr) * 0.0015; oL[i] = (float)(Lib::tanh((l - dcl) * 1.1) * lv); oR[i] = (float)(Lib::tanh((r - dcr) * 1.1) * lv);
      if (ctl) { lev[0] = std::max(truthy(K.on) ? K.a : 0, lev[0] * 0.99); lev[1] = std::max(re, lev[1] * 0.99); lev[2] = std::max(X.a, lev[2] * 0.99); lev[3] = std::max(te, lev[3] * 0.99); }
    }
  }
};
Define<Lib, Totentanz> reg("totentanz");

}  // namespace
}  // namespace hw
}  // namespace wa

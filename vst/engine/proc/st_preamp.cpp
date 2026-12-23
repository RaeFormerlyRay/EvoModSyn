// Preamp (src/preamp.js): seven valve and transistor preamps drawn as transfer curves, with starve, bias, iron and hum.
#include <map>
#include "studio.h"

namespace wa {
namespace hw {
namespace {

double sgn(double x) { return x > 0 ? 1 : x < 0 ? -1 : x; }
double fn(int t, double x, double s) {
  switch (t) {
    case 2: { const double r = 1.35 - s * 0.9; return x > 0 ? r * std::tanh(x / r) : r * 1.35 * std::tanh(x / (r * 1.35)); }
    case 3: { const double r = 1.5 - s * 1.1, a = std::fabs(x) / r; return sgn(x) * r * (a < 0.8 ? a : 0.8 + 0.2 * std::tanh((a - 0.8) / 0.2)); }
    case 5: { const double g = 0.05 + s * 0.22, d = std::fabs(x) < g ? x * std::fabs(x) / g : x; return d > 0 ? 0.8 * (1 - std::exp(-d / 0.8)) : -1.3 * (1 - std::exp(d / 1.3)); }
    default: { const double r = 0.7 - s * 0.45, q = std::max(-r, std::min(r * 0.8, x)); return q + 0.12 * std::sin(q * 9) * s; }
  }
}

struct Preamp : Core {
  StudioLib& L; const double sr;
  static constexpr double V[7][4] = {{1.5, 0.7, 15000, 0.5}, {1.3, 0.55, 13500, 1}, {0.9, 1, 16500, 1.5}, {0.9, 0.6, 20000, 0.5}, {1.4, 0.65, 9500, 2}, {0.8, 0.4, 8000, 0}, {0.8, 0.2, 5200, -6}};
  SP_DECL(type, 0) SP_DECL(gain_, 18) SP_DECL(bias, 0) SP_DECL(starve, 0) SP_DECL(iron, 0.4) SP_DECL(low, 0) SP_DECL(air, 0) SP_DECL(load, 0) SP_DECL(auto_, 1) SP_DECL(out_, 0) SP_DECL(mix, 1) SP_DECL(keyed, 0) SP_DECL(hum, 0)
  Fields S{F_(type), {"gain", &gain_}, F_(bias), F_(starve), F_(iron), F_(low), F_(air), F_(load), {"auto", &auto_}, {"out", &out_}, F_(mix), F_(keyed), F_(hum)};
  Glide G; Awake aw; Twice tw[2], t2[2]; Iron ir[2]; Biquad hs[2], ls[2], lp[2], h1, h2;
  std::map<int, Curve> tables; const Curve* T = nullptr;
  long n = 0; double gain = 1, out = 1, off = 0, zero = 0, sagE = 0, eI = 1e-4, eO = 1e-4, m = 1, pk = 0, ph = 0, irn = 0; int ty = 0;
  explicit Preamp(StudioLib& l) : L(l), sr(l.sr), aw(&l, 1), ir{Iron(&l), Iron(&l)}, hs{Biquad(&l), Biquad(&l)}, ls{Biquad(&l), Biquad(&l)}, lp{Biquad(&l), Biquad(&l)}, h1(&l), h2(&l) {
    h1.set(BQ_HP, 9); h2.set(BQ_HP, 9); T = &table(0, 0);
    G.init(&L, {{&type, &P_type, true}, {&gain_, &P_gain_, false}, {&bias, &P_bias, false}, {&starve, &P_starve, false}, {&iron, &P_iron, false}, {&low, &P_low, false}, {&air, &P_air, false}, {&load, &P_load, false},
                {&auto_, &P_auto_, true}, {&out_, &P_out_, false}, {&mix, &P_mix, false}, {&keyed, &P_keyed, true}, {&hum, &P_hum, false}});
  }
  const Curve& table(int t, int s) {
    const int k = t * 100 + s; auto it = tables.find(k); if (it != tables.end()) return it->second; const double u = s / 10.0; Curve c;
    if (t == 0 || t == 1 || t == 4) {
      StudioLib::StageOpt o; const char* nm = "ef";
      if (t == 0) { o.Bp = 300; o.Rp = 150e3; o.bias = -1.8; o.swing = 6; } else if (t == 1) { o.Bp = 250; o.Rp = 220e3; o.bias = -1.2; o.swing = 5; } else { nm = "ax7"; o.Bp = 280; o.Rp = 100e3; o.bias = -1.3; o.swing = 5; }
      o.Bp = o.Bp * (1 - 0.72 * u); c = StudioLib::stage(nm, o, 193);
    } else { c.t.resize(385); c.swing = 5; for (int i = 0; i < 385; i++) c.t[i] = (float)fn(t, (i / 384.0 * 2 - 1) * 5, u); }
    return tables[k] = std::move(c);
  }
  double curve(double x) const { return StudioLib::look(*T, x + off) - zero; }
  void tick() {
    G.step(); ty = (int)P_type; const double* v = V[ty]; const double st = std::min(1.0, P_starve + sagE * 0.25), i = st * 10; T = &table(ty, (int)std::min(10.0, jround(i))); gain = StudioLib::amp(P_gain_) * v[0]; off = P_bias * T->swing * 0.42; zero = StudioLib::look(*T, off); irn = P_iron * v[1]; out = StudioLib::amp(P_out_);
    for (int c = 0; c < 2; c++) { ls[c].set(BQ_LS, 120, 0.6, P_low * 12 + v[3]); hs[c].set(BQ_HS, 9000, 0.5, P_air * 12); lp[c].set(BQ_LP, std::max(900.0, v[2] * std::pow(0.12, P_load)), 0.62); }
    const double want = truthy(P_auto_) ? std::min(4.0, std::max(0.02, std::sqrt(eI / (eO + 1e-9)))) : 1 / std::pow(gain, 0.35); m += (want - m) * 0.02;
  }
  void set(const J& o) override { S.assign(o); }
  bool msg(std::string& s) override { Obj(s).num("pk", pk).num("sag", sagE).num("off", off).done(); pk *= 0.3; return true; }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float* kL, std::vector<float*>* cv) override {
    float* c0 = cvAt(cv, 0);
    if (!aw.on(from, to, {iL, iR})) { for (int i = from; i < to; i++) oL[i] = oR[i] = c0[i] = 0; return; }
    auto cf = [this](double x) { return curve(x); };
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); const double x = iL[i], y = iR[i], a0 = std::max(std::fabs(x), std::fabs(y)) * gain; if (a0 > pk) pk = a0; sagE += (std::min(1.5, a0 * 0.35) - sagE) * (a0 * 0.35 > sagE ? 0.0009 : 0.00012);
      if (truthy(P_keyed)) { off = P_bias * T->swing * 0.42 + kL[i] * T->swing * 0.5; zero = truthy(P_bias) ? zero : 0; }
      double hm = 0; if (P_hum > 0.001) { ph += 50 / sr; if (ph >= 1) ph -= 1; const double a = L.sin(ph) * 0.6, b = L.sin(ph * 3) * 0.3; hm = (a + b + L.noise() * 0.5) * P_hum * P_hum * 0.02; }
      for (int c = 0; c < 2; c++) {
        const double s = c ? y : x; double v = ls[c].run(s) * gain + hm; v = tw[c].run(v, cf); if (ty == 1 || ty == 5) v = t2[c].run(v * 0.8, cf); v = c ? h2.run(v) : h1.run(v); if (irn > 0.01) v = ir[c].run(v, irn); v = hs[c].run(lp[c].run(v));
        if (!c) { eI += (s * s - eI) * 0.00012; eO += (v * v - eO) * 0.00012; } v = v * m * out * P_mix + s * (1 - P_mix); if (v > 0.95 || v < -0.95) v = Lib::tanh(v); if (c) oR[i] = (float)v; else oL[i] = (float)v;
      }
      c0[i] = (float)std::min(1.0, sagE);
    }
  }
};
Define<StudioLib, Preamp> reg("preamp");

}  // namespace
}  // namespace hw
}  // namespace wa

// Transient (src/transient.js): transient designer, gates, expander, de-esser and upward expander.
#include "studio.h"

namespace wa {
namespace hw {
namespace {

struct Transient : Core {
  StudioLib& L; const double sr;
  SP_DECL(type, 0) SP_DECL(pa, 0.3) SP_DECL(ps, 0) SP_DECL(thr, -30) SP_DECL(range, 0.8) SP_DECL(hold, 0.05) SP_DECL(rel, 0.15) SP_DECL(lo, 60) SP_DECL(hi, 9000) SP_DECL(speed, 0.5) SP_DECL(out_, 0) SP_DECL(mix, 1) SP_DECL(keyed, 0) SP_DECL(listen, 0)
  Fields S{F_(type), F_(pa), F_(ps), F_(thr), F_(range), F_(hold), F_(rel), F_(lo), F_(hi), F_(speed), {"out", &out_}, F_(mix), F_(keyed), F_(listen)};
  Glide G; Awake aw; Biquad hp, lp, eh[2];
  long n = 0; double fa = 0, sa = 0, fs = 0, ss = 0, g = 0, h = 0, open = 0, ga = 0.1, gr = 0.001, floor_ = 0, out = 1, env = 0, hg = 0, pkI = 0, pkG = 0, ta = 0.0004;
  explicit Transient(StudioLib& l) : L(l), sr(l.sr), aw(&l, 0.6), hp(&l), lp(&l), eh{Biquad(&l), Biquad(&l)} {
    G.init(&L, {{&type, &P_type, true}, {&pa, &P_pa, false}, {&ps, &P_ps, false}, {&thr, &P_thr, false}, {&range, &P_range, false}, {&hold, &P_hold, false}, {&rel, &P_rel, false}, {&lo, &P_lo, false}, {&hi, &P_hi, false},
                {&speed, &P_speed, false}, {&out_, &P_out_, false}, {&mix, &P_mix, false}, {&keyed, &P_keyed, true}, {&listen, &P_listen, true}});
  }
  void tick() {
    G.step(); hp.set(BQ_HP, P_lo, 0.7); lp.set(BQ_LP, P_hi, 0.7); const double c0 = std::sqrt(P_lo * P_hi); for (int c = 0; c < 2; c++) eh[c].set(BQ_BP, c0, std::max(0.3, c0 / std::max(200.0, P_hi - P_lo)));
    ga = L.co(0.0002 + 0.02 * P_speed * P_speed); gr = L.co(P_rel / 3); floor_ = StudioLib::amp(-80 * P_range); out = StudioLib::amp(P_out_); ta = L.co(truthy(P_type) ? 0.012 + P_speed * 0.06 : 0.006 + P_hold * 0.9);
  }
  void set(const J& o) override { S.assign(o); }
  void on(const J& e) override { if (truthy(e["hit"].num(NAN))) h = P_hold * sr; }
  bool msg(std::string& s) override { Obj(s).num("p", pkI).num("g", pkG).num("open", open).done(); pkI = 0; return true; }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float* kL, std::vector<float*>* cv) override {
    float* c0 = cvAt(cv, 0); float* c1 = cvAt(cv, 1);
    if (!aw.on(from, to, {iL, iR})) { for (int i = from; i < to; i++) oL[i] = oR[i] = c0[i] = c1[i] = 0; g = 0; open = 0; return; }
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); double l = iL[i], r = iR[i]; const double x0 = l, y0 = r, mono = (l + r) * 0.5, a = std::max(std::fabs(l), std::fabs(r)), t = P_type, det = std::fabs(lp.run(hp.run(truthy(P_keyed) ? kL[i] : mono)));
      env += (det - env) * (det > env ? 0.02 : 0.0006); const double d = 20 * std::log10(env + 1e-6); double Gn = 1;
      if (t == 1 || t == 5) { if (d > P_thr || (truthy(open) && d > P_thr - 5)) { if (d > P_thr) h = P_hold * sr; open = 1; } else if (--h <= 0) open = 0; if (h > 0) open = 1; g += ((truthy(open) ? 1 : 0) - g) * (truthy(open) ? ga : gr); Gn = floor_ + (1 - floor_) * g; }
      else if (t == 2) { const double o = d - P_thr, k = o < 0 ? std::max(-60.0, o * P_range * 3) : 0; g += (k - g) * (k > g ? ga : gr); Gn = std::exp(g * 0.115129); open = o > 0 ? 1 : 0; }
      else if (t == 4) { const double o = P_thr + 8 - d, k = o > 0 && d > -72 ? std::min(24.0, o * 0.7) * P_range : 0; g += (k - g) * (k < g ? ga : gr * 0.6); Gn = std::exp(g * 0.115129); open = k > 0 ? 1 : 0; }
      if (t == 3) { const double o = d - P_thr, k = o > 0 ? std::min(24.0, o * 0.85) * P_range : 0; g += (k - g) * (k > g ? 0.01 : gr); Gn = std::exp(-g * 0.115129); l += eh[0].run(l) * (Gn - 1); r += eh[1].run(r) * (Gn - 1); open = k > 0 ? 1 : 0; pkG = Gn; Gn = 1; }
      fa += (a - fa) * (a > fa ? 0.02 : 0.0007); sa += (a - sa) * (a > sa ? ta : 0.0007); fs += (a - fs) * (a > fs ? 0.01 : 0.0006); ss += (a - ss) * (a > ss ? 0.01 : 0.00006);
      const double at = fa > 1e-5 ? std::min(1.0, std::max(0.0, (fa - sa) / fa)) : 0, su = ss > 1e-5 ? std::min(1.0, std::max(0.0, (ss - fs) / ss)) : 0;
      const double k = Gn * std::exp((P_pa * at * 20 + P_ps * su * 22) * 0.115129 * (truthy(t) ? 1 : P_range * 1.25 * std::min(1.0, std::max(0.0, (d - P_thr + 30) / 12)))); if (t != 3) pkG = k; hg += (k - hg) * 0.04;
      if (truthy(P_listen)) { const double z = lp.run(0) * 0; l = r = z + (truthy(P_keyed) ? kL[i] : mono); } else { l *= hg; r *= hg; }
      if (a > pkI) pkI = a; l = l * out * P_mix + x0 * (1 - P_mix); r = r * out * P_mix + y0 * (1 - P_mix); if (l > 0.95 || l < -0.95) l = Lib::tanh(l); if (r > 0.95 || r < -0.95) r = Lib::tanh(r);
      oL[i] = (float)l; oR[i] = (float)r; c0[i] = (float)(truthy(t) ? open : at > 0.3 ? 1 : 0); c1[i] = (float)std::min(1.0, fa * 1.5);
    }
  }
};
Define<StudioLib, Transient> reg("transient");

}  // namespace
}  // namespace hw
}  // namespace wa

// Exciter (src/exciter.js): six exciters and enhancers, from harmonic generators to a sub-octave maker.
#include "studio.h"

namespace wa {
namespace hw {
namespace {

struct Exciter : Core {
  StudioLib& L; const double sr;
  SP_DECL(type, 0) SP_DECL(amt, 0.4) SP_DECL(tune, 3200) SP_DECL(harm, 0.5) SP_DECL(touch, 0.2) SP_DECL(low, 0.25) SP_DECL(lowf, 90) SP_DECL(solo, 0) SP_DECL(wide, 0) SP_DECL(out_, 0) SP_DECL(mix, 1) SP_DECL(keyed, 0)
  Fields S{F_(type), F_(amt), F_(tune), F_(harm), F_(touch), F_(low), F_(lowf), F_(solo), F_(wide), {"out", &out_}, F_(mix), F_(keyed)};
  struct Ch { Biquad h, h2, l, l2, a, b, p; Twice t; Delay d; double e = 0, f = 0, s = 1, pol = 0, sub = 0, dc = 0;
    explicit Ch(StudioLib& L) : h(&L), h2(&L), l(&L), l2(&L), a(&L), b(&L), p(&L), d(&L, 0.01) {} };
  Glide G; Awake aw; Ch C[2]; double wd = 0;
  long n = 0; double out = 1, am = 0, k2 = 0, k3 = 0, eh = 0, el = 0, ks = 0;
  explicit Exciter(StudioLib& l) : L(l), sr(l.sr), aw(&l, 0.6), C{Ch(l), Ch(l)} {
    G.init(&L, {{&type, &P_type, true}, {&amt, &P_amt, false}, {&tune, &P_tune, false}, {&harm, &P_harm, false}, {&touch, &P_touch, false}, {&low, &P_low, false}, {&lowf, &P_lowf, false}, {&solo, &P_solo, true}, {&wide, &P_wide, false},
                {&out_, &P_out_, false}, {&mix, &P_mix, false}, {&keyed, &P_keyed, true}});
  }
  double shape(double x) const { const double y = x * (1 + am * 3); return k2 * y * y + k3 * (Lib::tanh(y * 2.2) - y * 0.6); }
  void tick() {
    G.step(); out = StudioLib::amp(P_out_); am = P_amt; k2 = 1.6 * (1 - P_harm); k3 = 0.9 * P_harm; const double t = P_type;
    for (auto& c : C) {
      c.h.set(BQ_HP, P_tune, 0.75); c.h2.set(t == 4 ? BQ_HS : BQ_HP, t == 4 ? std::max(9000.0, P_tune * 3) : P_tune, t == 4 ? 0.4 : 0.6, 16); c.l.set(BQ_LP, P_lowf * (t == 1 ? 1.7 : 1.15), 0.7); c.l2.set(BQ_LP, P_lowf * 1.2, 0.8);
      c.a.set(BQ_HS, P_tune, 0.6, 12); c.b.set(BQ_LS, P_lowf, 0.8, t == 2 ? 11 : 8); c.p.set(BQ_PK, 750, 0.45, -8 * P_harm);
    }
  }
  void set(const J& o) override { S.assign(o); }
  bool msg(std::string& s) override { Obj(s).num("h", eh).num("l", el).done(); return true; }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float* kL, std::vector<float*>* cv) override {
    float* c0 = cvAt(cv, 0); float* c1 = cvAt(cv, 1);
    if (!aw.on(from, to, {iL, iR})) { for (int i = from; i < to; i++) oL[i] = oR[i] = c0[i] = 0; return; }
    auto sh = [this](double x) { return shape(x); };
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); if (truthy(P_keyed)) ks += (std::min(1.0, std::fabs(kL[i]) * 1.4) - ks) * 0.004; double l = 0, r = 0, add = 0, sub = 0; const double t = P_type;
      for (int k = 0; k < 2; k++) {
        Ch& c = C[k]; const double x = k ? iR[i] : iL[i], hi = c.h.run(x), ah = std::fabs(hi); c.e += (ah - c.e) * (ah > c.e ? 0.02 : 0.0012); c.f += (ah - c.f) * 0.0004;
        const double tr = c.e > 1e-5 ? std::min(1.0, std::max(0.0, (c.e - c.f) / c.e)) : 0, a = am * (1 - P_touch + P_touch * tr * 2) * (truthy(P_keyed) ? ks : 1); double hx = 0, lx = 0;
        if (t == 0) { hx = c.h2.run(c.t.run(hi * 1.5, sh)) * a * 1.5 + hi * a * 0.35; lx = c.l.run(x); lx = (Lib::tanh(lx * 2.4) / 2.4 * 1.6 - lx * 0.4) * P_low * 1.1; }
        else if (t == 1) { const double q = P_harm; c.l.run(x); c.d.put(x); const double dl = c.l2.run(c.d.get(0.0025 * q * sr + 1)), dm = c.d.get(0.0005 * q * sr + 1); hx = hi * a * 1.8 * (0.5 + std::min(1.0, c.e * 6)) + (dm - x) * 0.25 * q; lx = dl * P_low * 1.3; }
        else if (t == 2) { hx = (c.a.run(x) - x) * a * 0.75; hx += c.p.run(x) - x; lx = (c.b.run(x) - x) * P_low * 1.1; const double z = c.h2.run(c.t.run(hi, sh)); hx += z * a * 0.6; }
        else if (t == 3) { const double lv = 20 * std::log10(c.e + 1e-6), up = std::max(0.0, std::min(1.0, (-22 - lv) / (30 + 25 * P_harm))) * std::min(1.0, std::max(0.0, (lv + 86) / 14)); c.s += (up - c.s) * 0.002; hx = hi * c.s * a * 5; const double b = c.l.run(x); lx = b * P_low * 0.7; }
        else if (t == 4) { hx = (c.h2.run(x) - x) * a * 0.62; hx += c.t.run(hi * 1.2, sh) * a * P_harm * 0.5; lx = (c.b.run(x) - x) * P_low * 0.6; }
        else {
          const double b = c.l2.run(c.l.run(x)), ab = std::fabs(b); if (b > 0.0015 && c.pol < 1) { c.pol = 1; c.s = truthy(-c.s) ? -c.s : 1; } else if (b < -0.0015 && c.pol > -1) c.pol = -1;
          c.sub += (c.s * ab - c.sub) * 0.05; lx = c.b.run(c.sub) * P_low * 1.1; lx += Lib::tanh(lx * 5) * P_harm * 0.12; hx = hi * a * 0.7;
        }
        c.dc += (hx - c.dc) * 0.002; hx -= c.dc; add += std::fabs(hx); sub += std::fabs(lx); if (P_wide > 0.01) hx *= k ? 1 + P_wide * 0.35 : 1; const double y = truthy(P_solo) ? hx + lx : x + (hx + lx) * P_mix; if (k) r = y; else l = y;
      }
      if (P_wide > 0.01 && !truthy(P_solo)) { const double m = (l + r) * 0.5, q = (l - r) * 0.5; wd = wd + (q - wd) * 0.03; const double s = q + (q - wd) * P_wide * 1.3; l = m + s; r = m - s; }
      eh += (add - eh) * 0.0008; el += (sub - el) * 0.0008; c0[i] = (float)std::min(1.0, eh * 6); c1[i] = (float)std::min(1.0, el * 3); l *= out; r *= out; if (l > 0.95 || l < -0.95) l = Lib::tanh(l); if (r > 0.95 || r < -0.95) r = Lib::tanh(r); oL[i] = (float)l; oR[i] = (float)r;
    }
  }
};
Define<StudioLib, Exciter> reg("exciter");

}  // namespace
}  // namespace hw
}  // namespace wa

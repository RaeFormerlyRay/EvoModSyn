// Leveler (src/leveler.js): seven compressors and levelers with a side-chain, linked or mid/side.
#include "studio.h"

namespace wa {
namespace hw {
namespace {

struct Leveler : Core {
  StudioLib& L; const double sr;
  static constexpr double T[7][11] = {{14, 4, 60, 0.05, 0.4, 0.55, 14, 0.16, 0.04, 0.9, 1}, {4, 0.02, 0.8, 0.05, 1.1, 0.25, 4, 0.05, 0.12, 1, 0}, {18, 0.2, 12, 0.3, 5, 0.45, 5, 0.2, 0.05, 0.92, 0}, {8, 2, 20, 0.05, 1.5, 0.35, 4, 0.03, 0.2, 0.85, 0},
                                      {6, 0.1, 30, 0.1, 1.2, 0.3, 6, 0.02, 0.05, 0.95, 0}, {8, 1, 40, 0.04, 0.8, 0, 1, 0.01, 0.08, 1, 1}, {3, 0.1, 1.2, 0.04, 0.5, 0.15, 3, 0.18, 0.35, 1.12, 0}};
#define SK(X) X(type, 0) X(input, 0) X(thr, -20) X(ratio, 0.55) X(atk, 0.4) X(rel, 0.4) X(hp, 60) X(make, 0) X(auto_, 1) X(mix, 1) X(warm, 0.4) X(link, 0) X(keyed, 0)
  SK(SP_DECL)
  Fields S{{"type", &type}, {"input", &input}, {"thr", &thr}, {"ratio", &ratio}, {"atk", &atk}, {"rel", &rel}, {"hp", &hp}, {"make", &make}, {"auto", &auto_}, {"mix", &mix}, {"warm", &warm}, {"link", &link}, {"keyed", &keyed}};
  Glide G; Biquad sc[2], kf; Awake aw; Twice t1, t2; Vu vi, vo;
  struct Ch { double f = 0, s = 0, r = 0, g = 0, dc = 0; } ch[2];
  long n = 0; double hit = 0, avg = 0, a = 1, rf = 1, rs = 1, slope = 0.7, K = 8, w = 0, mk = 1, inp = 1, mem = 0, dr = 0, grMax = 0; const double* W = T[0];
  explicit Leveler(StudioLib& l) : L(l), sr(l.sr), sc{Biquad(&l), Biquad(&l)}, kf(&l), aw(&l, 1), vi(&l), vo(&l) {
    G.init(&L, {{&type, &P_type, true}, {&input, &P_input, false}, {&thr, &P_thr, false}, {&ratio, &P_ratio, false}, {&atk, &P_atk, false}, {&rel, &P_rel, false}, {&hp, &P_hp, false}, {&make, &P_make, false},
                {&auto_, &P_auto_, true}, {&mix, &P_mix, false}, {&warm, &P_warm, false}, {&link, &P_link, true}, {&keyed, &P_keyed, true}});
  }
#undef SK
  void tick() {
    G.step(); const int ty = (int)P_type; W = ty >= 0 && ty < 7 && ty == P_type ? T[ty] : T[0]; K = W[0]; a = L.co(W[1] * std::pow(W[2] / W[1], P_atk) / 1000); const double r = W[3] * std::pow(W[4] / W[3], P_rel); rf = L.co(r); rs = L.co(r * W[6] * (P_type == 0 ? 0.3 + mem * 1.4 : 1)); w = W[5];
    slope = (P_ratio < 0.85 ? P_ratio / 0.85 : 1 + (P_ratio - 0.85) / 0.15 * 0.5) * W[9]; inp = StudioLib::amp(P_input); mk = StudioLib::amp(P_make + (truthy(P_auto_) ? std::min(18.0, avg * 0.75) : 0)); dr = P_warm;
    sc[0].set(BQ_HP, P_hp, 0.6); sc[1].set(BQ_HP, P_hp, 0.6); kf.set(BQ_HP, P_hp, 0.6); hit *= 1 - rf * 16 > 0 ? 1 - std::min(0.9, rf * 16) : 0.5;
  }
  double shape(double x) const { const double z = x * (1 + dr * 1.5), y = z + W[7] * dr * 1.6 * z * z - W[8] * dr * 1.6 * z * z * z; return Lib::tanh(y * 0.8) * 1.25 / (1 + dr * 1.2); }
  double gain(Ch& c, double lv) {
    if (truthy(W[10])) { c.r += (lv * lv - c.r) * 0.0016; lv = std::sqrt(c.r) * 1.35; }
    const double o = 20 * std::log10(lv + 1e-7) - P_thr; double g = o <= -K / 2 ? 0 : o < K / 2 ? slope * (o + K / 2) * (o + K / 2) / (2 * K) : slope * o; if (P_type == 2) g *= 0.55 + std::min(0.6, std::max(0.0, o) * 0.03); g = std::min(40.0, g) + hit;
    c.f += (g - c.f) * (g > c.f ? a : rf); c.s += (g - c.s) * (g > c.s ? a * 0.5 : rs); return c.f * (1 - w) + c.s * w;
  }
  void set(const J& o) override { S.assign(o); }
  void on(const J& e) override { const double h = e["hit"].num(NAN); if (truthy(h)) hit = std::max(hit, 18 * h); }
  bool msg(std::string& s) override { Obj(s).num("gr", grMax).num("a", vi.v).num("b", vo.v).num("p", vo.p).done(); grMax *= 0.4; return true; }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float* kL, std::vector<float*>* cv) override {
    float* c0 = cvAt(cv, 0); float* c1 = cvAt(cv, 1);
    if (!aw.on(from, to, {iL, iR})) { for (int i = from; i < to; i++) { oL[i] = oR[i] = 0; c0[i] = c1[i] = 0; } ch[0].f = ch[0].s = ch[1].f = ch[1].s = 0; return; }
    auto sh = [this](double x) { return shape(x); };
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); double l = iL[i] * inp, r = iR[i] * inp; const double x0 = l, y0 = r; if (P_link == 2) { const double m = (l + r) * 0.5; r = (l - r) * 0.5; l = m; }
      double d1 = std::fabs(sc[0].run(l)), d2 = std::fabs(sc[1].run(r)), g1, g2; if (truthy(P_keyed)) d1 = d2 = std::fabs(kf.run(kL[i]));
      if (P_link == 0) { g1 = g2 = gain(ch[0], d1 > d2 ? d1 : d2); } else { g1 = gain(ch[0], d1); g2 = gain(ch[1], P_link == 2 ? d2 * 1.6 : d2); }
      const double Gn = (g1 + g2) * 0.5; avg += (Gn - avg) * 0.00001; mem += (std::min(1.0, Gn / 12) - mem) * 0.000006; if (Gn > grMax) grMax = Gn;
      l *= std::exp(-g1 * 0.115129); r *= std::exp(-g2 * 0.115129); if (P_link == 2) { const double m = l; l = m + r; r = m - r; }
      if (dr > 0.01) { l = t1.run(l, sh); r = t2.run(r, sh); ch[0].dc += (l - ch[0].dc) * 0.0006; ch[1].dc += (r - ch[1].dc) * 0.0006; l -= ch[0].dc; r -= ch[1].dc; }
      l = l * mk * P_mix + x0 * (1 - P_mix); r = r * mk * P_mix + y0 * (1 - P_mix); if (l > 0.95 || l < -0.95) l = Lib::tanh(l); if (r > 0.95 || r < -0.95) r = Lib::tanh(r);
      oL[i] = (float)l; oR[i] = (float)r; vi.run(x0); vo.run(l); c0[i] = (float)std::min(1.2, Gn / 20); c1[i] = (float)std::min(1.0, d1 * 1.5);
    }
  }
};
Define<StudioLib, Leveler> reg("leveler");

}  // namespace
}  // namespace hw
}  // namespace wa

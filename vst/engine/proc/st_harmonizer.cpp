// Harmonizer (src/harmonizer.js): pitch shifters and harmonizers with two voices sliding through a memory.
#include "studio.h"

namespace wa {
namespace hw {
namespace {

struct Harmonizer : Core {
  StudioLib& L; const double sr;
  static constexpr double V[6][4] = {{34, 0.4, 0.09, 10}, {42, 1, 0.3, 14}, {58, 1, 0.5, 16}, {260, 0, 0.5, 16}, {70, 0, 0.5, 16}, {48, 1, 0.35, 12}};
  SP_DECL(type, 0) SP_DECL(semi, 7) SP_DECL(semi2, 0) SP_DECL(fine, 0) SP_DECL(dly, 0.02) SP_DECL(dly2, 0.1) SP_DECL(fb_, 0) SP_DECL(grain, 0.5) SP_DECL(rough, 0.2) SP_DECL(tone, 0.7) SP_DECL(two, 0.5) SP_DECL(width, 0.6) SP_DECL(glide, 0.05)
  SP_DECL(out_, 0) SP_DECL(mix, 0.5) SP_DECL(keyed, 0)
  Fields S{F_(type), F_(semi), F_(semi2), F_(fine), F_(dly), F_(dly2), {"fb", &fb_}, F_(grain), F_(rough), F_(tone), F_(two), F_(width), F_(glide), {"out", &out_}, F_(mix), F_(keyed)};
  struct Vo { double r = 1, a = 0, b = 0, x = 1, dx = 0, left = 0, t = NAN, R = NAN; bool hasR = false; };
  Glide Gl; Awake aw; Delay D; Biquad lp[2], fbl; int M; Vo vo[2];
  long n = 0; double note = 0, played = 0, out = 1, bend = 0, fb = 0, e = 0, G = 1000, cut = 0, y0 = 0, y1 = 0, wd = 0; const double* W = V[0];
  explicit Harmonizer(StudioLib& l) : L(l), sr(l.sr), aw(&l, 5), D(&l, 3), lp{Biquad(&l), Biquad(&l)}, fbl(&l), M(D.n - 1) {
    Gl.init(&L, {{&type, &P_type, true}, {&semi, &P_semi, true}, {&semi2, &P_semi2, true}, {&fine, &P_fine, false}, {&dly, &P_dly, false}, {&dly2, &P_dly2, false}, {&fb_, &P_fb_, false}, {&grain, &P_grain, false}, {&rough, &P_rough, false},
                 {&tone, &P_tone, false}, {&two, &P_two, false}, {&width, &P_width, false}, {&glide, &P_glide, false}, {&out_, &P_out_, false}, {&mix, &P_mix, false}, {&keyed, &P_keyed, true}});
  }
  double at(double idx) const { return D.b[i32(idx) & M]; }
  void jump(Vo& v, double base) {
    double to = base;
    if (truthy(W[1])) {
      double best = -1e9; const double c = v.a; const double R = jround(G * 0.45 * W[1]);
      for (int o = 0; o < R; o += 7) { double s = 0, q = 1e-9; for (int k = 0; k < 96; k += 4) { const double u = at(D.w - 1 - std::floor(c) - k + D.n * 2.0), w = at(D.w - 1 - std::floor(base + o) - k + D.n * 2.0); s += u * w; q += w * w; } s /= std::sqrt(q); if (s > best) { best = s; to = base + o; } }
    } else if (P_rough > 0.01) to += L.rnd() * P_rough * G * (P_type == 3 ? 3 : 0.5);
    v.b = v.a; v.a = std::max(2.0, to); v.x = 0; v.dx = 1 / std::max(24.0, W[2] * G * 0.9); cut = 1;
  }
  double voice(Vo& v, double base) {
    const bool rv = P_type == 3; const double q = v.r - 1; v.a += rv ? 1 + v.r : -q; if (v.x < 1) { v.b += rv ? 1 + v.r : -q; v.x += v.dx; } if (!v.hasR) { v.a = base; v.R = G * 0.3; v.hasR = true; }
    if (rv ? --v.left <= 0 : v.a < base - 40 || v.a > base + v.R + (truthy(W[1]) ? G * 0.5 : P_rough * G) + 60) {
      v.left = G * 0.6 * (1 + (L.rnd() - 0.5) * P_rough); v.R = G * std::max(std::fabs(q), 0.3) * (1 + (L.rnd() - 0.5) * P_rough * 0.5); jump(v, !rv && q > 0 ? base + v.R * 0.98 : base);
    }
    const double x = v.x < 1 ? v.x : 1; double y = D.get(v.a) * (rv ? std::sqrt(x) : x); if (x < 1) y += D.get(v.b) * (rv ? std::sqrt(1 - x) : 1 - x); return y;
  }
  void tick() {
    Gl.step(); const int ty = (int)P_type; W = V[ty]; G = W[0] * (0.35 + P_grain * 1.4) * 0.001 * sr; out = StudioLib::amp(P_out_); const bool mc = ty == 4;
    double a = mc ? P_semi * 0.02 : P_semi + (truthy(played) ? note : 0), b = mc ? -std::fabs(truthy(P_semi2) ? P_semi2 : P_semi) * 0.02 : P_semi2 + (truthy(played) ? note : 0); if (ty == 5) { a = jround(a / 12) * 12; b = jround(b / 12) * 12; }
    wd += (L.noise() - wd) * 0.01; const double dr = ty == 1 || ty == 2 || ty == 4 ? wd * P_rough * 1.5 : 0; const double c = 1 - std::exp(-16 / (sr * (0.002 + P_glide * P_glide * 1.5)));
    vo[0].t = std::pow(2.0, (a + P_fine / 100 + dr + bend * 12) / 12); vo[1].t = std::pow(2.0, (b - P_fine / 100 - dr + bend * 12) / 12); for (auto& v : vo) v.r += (v.t - v.r) * c;
    const double f = 1200 * std::pow(14.0, P_tone); lp[0].set(BQ_LP, f, 0.65); lp[1].set(BQ_LP, f, 0.65); fbl.set(BQ_HP, 90, 0.6); fb = P_fb_ * 1.02;
  }
  void set(const J& o) override { S.assign(o); }
  void on(const J& ev) override {
    const J& nn = ev["n"]; if (nn.isNum()) { note = nn.num(0) - 60; while (note > 24) note -= 12; while (note < -24) note += 12; played = 1; }
    if (truthy(ev["home"].num(0))) played = 0;
  }
  bool msg(std::string& s) override { Obj(s).num("r1", vo[0].r).num("r2", vo[1].r).num("a", vo[0].a).num("b", vo[1].a).num("g", G).num("cut", cut).num("e", e).done(); cut *= 0.5; return true; }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float* kL, std::vector<float*>* cv) override {
    float* c0 = cvAt(cv, 0); float* c1 = cvAt(cv, 1); float* c2 = cvAt(cv, 2);
    if (!aw.on(from, to, {iL, iR}) && e < 1e-4) { for (int i = from; i < to; i++) oL[i] = oR[i] = c0[i] = c1[i] = c2[i] = 0; return; }
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); const double xl = iL[i], xr = iR[i], x = (xl + xr) * 0.5; if (truthy(P_keyed)) bend += (kL[i] - bend) * 0.02; else bend = 0;
      D.put(x + Lib::tanh(fbl.run((y0 + y1 * P_two) * fb * 0.8))); y0 = lp[0].run(voice(vo[0], P_dly * sr + 8)); y1 = lp[1].run(voice(vo[1], P_dly2 * sr + 8));
      if (W[3] < 15) { const double q = (double)(1 << ((int)W[3] - 1)); y0 = jround(y0 * q) / q; y1 = jround(y1 * q) / q; }
      if (P_type == 5 && P_rough > 0.01) { const double d = 1 + P_rough * 6; y0 = Lib::tanh(y0 * d) / std::sqrt(d); y1 = Lib::tanh(y1 * d) / std::sqrt(d); }
      const double w = P_width, b2 = y1 * P_two * 1.4, l = y0 + b2 * (1 - w), r = y0 * (1 - w) + b2; e += (std::fabs(y0) - e) * 0.0008; c0[i] = (float)(y0 * out); c1[i] = (float)(y1 * out); c2[i] = (float)cut;
      const double d = std::min(1.0, 2 - 2 * P_mix), g = P_mix * 1.7 * out; double p = xl * d + l * g, q = xr * d + r * g; if (p > 0.95 || p < -0.95) p = Lib::tanh(p); if (q > 0.95 || q < -0.95) q = Lib::tanh(q); oL[i] = (float)p; oR[i] = (float)q;
    }
  }
};
Define<StudioLib, Harmonizer> reg("harmonizer");

}  // namespace
}  // namespace hw
}  // namespace wa

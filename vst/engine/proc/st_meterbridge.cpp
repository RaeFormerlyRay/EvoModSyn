// Meter Bridge (src/meterbridge.js): VU, peak, loudness (momentary, short-term, integrated), correlation and a gain rider.
#include "studio.h"

namespace wa {
namespace hw {
namespace {

struct MeterBridge : Core {
  StudioLib& L; const double sr;
  SP_DECL(type, 0) SP_DECL(trim, 0) SP_DECL(ref, -18) SP_DECL(ride, 0) SP_DECL(goal, -20) SP_DECL(speed, 0.4) SP_DECL(thr, -6) SP_DECL(hold, 0.2) SP_DECL(mono, 0) SP_DECL(out_, 0)
  Fields S{F_(type), F_(trim), F_(ref), F_(ride), F_(goal), F_(speed), F_(thr), F_(hold), F_(mono), {"out", &out_}};
  Glide G; Awake aw; Biquad k1[2], k2[2], lo[2], hi; Vu vu[2]; float ring[30] = {0}; double pp[2] = {0, 0};
  long n = 0; double acc = 0, cnt = 0; int ri = 0; double M = -70, ST = -70, I = -70, bl = 0, bn = 0, tr = 1, g = 1, corr = 0, xy = 0, xx = 1e-9, yy = 1e-9, eb = 0, et = 0, over = 0, tp = 0;
  explicit MeterBridge(StudioLib& l) : L(l), sr(l.sr), aw(&l, 2), k1{Biquad(&l), Biquad(&l)}, k2{Biquad(&l), Biquad(&l)}, lo{Biquad(&l), Biquad(&l)}, hi(&l), vu{Vu(&l), Vu(&l)} {
    G.init(&L, {{&type, &P_type, true}, {&trim, &P_trim, false}, {&ref, &P_ref, false}, {&ride, &P_ride, false}, {&goal, &P_goal, false}, {&speed, &P_speed, false}, {&thr, &P_thr, false}, {&hold, &P_hold, false}, {&mono, &P_mono, true}, {&out_, &P_out_, false}});
    for (int c = 0; c < 2; c++) { k1[c].set(BQ_HS, 1500, 0.71, 4); k2[c].set(BQ_HP, 38, 0.5); }
  }
  double mean(int k) const { double s = 0; for (int j = 0; j < k; j++) s += ring[(ri - j + 30) % 30]; return -0.691 + 10 * std::log10(s / k + 1e-10); }
  void block() {
    const double z = acc / cnt; acc = 0; cnt = 0; ri = (ri + 1) % 30; ring[ri] = (float)z; M = std::max(-70.0, mean(4)); ST = std::max(-70.0, mean(30));
    if (M > -70 && M > I - 10) { bl += std::pow(10.0, (M + 0.691) / 10); bn++; I = -0.691 + 10 * std::log10(bl / bn); }
  }
  void tick() {
    G.step(); lo[0].set(BQ_LP, 160, 0.7); hi.set(BQ_HP, 5000, 0.7); const double want = P_ride > 0.01 && M > -50 ? StudioLib::amp(Lib::clamp((P_goal - M) * P_ride, -18, 18)) : P_ride > 0.01 ? g : 1;
    g += (want - g) * (0.00006 + P_speed * P_speed * 0.004); tr = StudioLib::amp(P_trim) * g; corr = xy / std::sqrt(xx * yy);
  }
  void set(const J& o) override { S.assign(o); }
  void on(const J& e) override { if (truthy(e["reset"].num(0))) { bl = bn = 0; I = -70; tp = 0; } }
  bool msg(std::string& s) override {
    Obj(s).num("l", vu[0].v).num("r", vu[1].v).num("pl", pp[0]).num("pr", pp[1]).num("M", M).num("ST", ST).num("I", I).num("corr", corr).num("tp", tp).num("g", 20 * std::log10(g)).num("over", over > 0 ? 1 : 0).done(); return true;
  }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float*, std::vector<float*>* cv) override {
    float* C[4] = {cvAt(cv, 0), cvAt(cv, 1), cvAt(cv, 2), cvAt(cv, 3)}; const bool al = aw.on(from, to, {iL, iR});
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); if (!al) { oL[i] = oR[i] = 0; for (auto* c : C) c[i] = 0; continue; }
      double l = iL[i] * tr, r = iR[i] * tr; const double a = std::fabs(l), b = std::fabs(r), m = (l + r) * 0.5; vu[0].run(l); vu[1].run(r);
      pp[0] += a > pp[0] ? (a - pp[0]) * 0.012 : -pp[0] * 0.000017; pp[1] += b > pp[1] ? (b - pp[1]) * 0.012 : -pp[1] * 0.000017; const double pk = a > b ? a : b; if (pk > tp) tp = pk;
      const double u = k2[0].run(k1[0].run(l)), v = k2[1].run(k1[1].run(r)); acc += u * u + v * v; if (++cnt >= sr * 0.1) block();
      xy += (l * r - xy) * 0.0002; xx += (l * l + 1e-9 - xx) * 0.0002; yy += (r * r + 1e-9 - yy) * 0.0002; const double q = std::fabs(lo[0].run(m)), z = std::fabs(hi.run(m));
      eb += (q - eb) * (q > eb ? 0.006 : 0.0005); et += (z - et) * (z > et ? 0.02 : 0.0012); if (pk > StudioLib::amp(P_thr)) over = P_hold * sr; else over--;
      C[0][i] = (float)std::min(1.0, (vu[0].v + vu[1].v) * 2.2); C[1][i] = (float)std::min(1.0, eb * 3); C[2][i] = (float)std::min(1.0, et * 8); C[3][i] = over > 0 ? 1.0f : 0.0f;
      if (truthy(P_mono)) l = r = m; if (l > 0.98 || l < -0.98) l = Lib::tanh(l); if (r > 0.98 || r < -0.98) r = Lib::tanh(r); oL[i] = (float)l; oR[i] = (float)r;
    }
  }
};
Define<StudioLib, MeterBridge> reg("meterbridge");

}  // namespace
}  // namespace hw
}  // namespace wa

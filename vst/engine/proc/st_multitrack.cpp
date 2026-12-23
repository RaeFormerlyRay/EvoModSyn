// Multitrack (src/multitrack.js): tape machines with hysteresis, head bump, wow, flutter, print-through and a stop button.
#include "studio.h"

namespace wa {
namespace hw {
namespace {

struct Multitrack : Core {
  StudioLib& L; const double sr;
  static constexpr double V[6][8] = {{48, 1.6, 21000, 0.35, 0.30, 0.25, 0.5, 14}, {62, 2.6, 13500, 0.6, 0.5, 0.7, 1.1, 24}, {38, 1.2, 22000, 0.3, 0.26, 0.15, 0.35, 12}, {70, 3.4, 15000, 0.55, 0.42, 0.4, 0.8, 18}, {85, 2.2, 10500, 0.7, 0.55, 1.6, 2.4, 35}, {160, 1.5, 5200, 0.85, 0.75, 2.2, 3, 130}};
  SP_DECL(type, 0) SP_DECL(drive, 0.4) SP_DECL(bias, 0.5) SP_DECL(speed, 2) SP_DECL(wow, 0.12) SP_DECL(flut, 0.12) SP_DECL(hiss_, 0.1) SP_DECL(bump, 0.5) SP_DECL(print, 0) SP_DECL(thumb_, 0) SP_DECL(stop, 0) SP_DECL(slow, 0.45) SP_DECL(out_, 0) SP_DECL(mix, 1) SP_DECL(keyed, 0)
  Fields S{F_(type), F_(drive), F_(bias), F_(speed), F_(wow), F_(flut), {"hiss", &hiss_}, F_(bump), F_(print), {"thumb", &thumb_}, F_(stop), F_(slow), {"out", &out_}, F_(mix), F_(keyed)};
  Glide G; Awake aw; Hyst H[2]; Twice tw[2]; Delay D[2]; Biquad bp[2], lp[2], lc[2], pl[2], hs[2]; Transport Tr; Vu vu; Hyst cal;
  long n = 0; double gI = 1, gO = 1, base = 200, thumb = 0, out = 1, v = 1, drift = 0, xf = 0, old = 0, hiss = 0, wob = 0, wa = 0, fa = 0, rs = 1, pg = 0, hz = 0, bend = 0; int state = 0; long key = -1;
#define B2(x) {Biquad(&l), Biquad(&l)}
  explicit Multitrack(StudioLib& l) : L(l), sr(l.sr), aw(&l, 2.6), H{Hyst(&l), Hyst(&l)}, D{Delay(&l, 3), Delay(&l, 3)}, bp B2(), lp B2(), lc B2(), pl B2(), hs B2(), Tr(&l), vu(&l), cal(&l) {
    G.init(&L, {{&type, &P_type, true}, {&drive, &P_drive, false}, {&bias, &P_bias, false}, {&speed, &P_speed, true}, {&wow, &P_wow, false}, {&flut, &P_flut, false}, {&hiss_, &P_hiss_, false}, {&bump, &P_bump, false},
                {&print, &P_print, false}, {&thumb_, &P_thumb_, false}, {&stop, &P_stop, true}, {&slow, &P_slow, false}, {&out_, &P_out_, false}, {&mix, &P_mix, false}, {&keyed, &P_keyed, true}});
  }
#undef B2
  void tick() {
    G.step(); const double* T = V[(int)P_type]; const double ip = std::pow(2.0, P_speed - 2), d = Lib::clamp(T[4] * 0.35 + P_drive * 0.75, 0.02, 1), sat = Lib::clamp(T[3] * 0.6 + P_drive * 0.35), bi = Lib::clamp(P_bias, 0.03, 1);
    const long k = ((long)jround(d * 100) * 1000 + (long)jround(sat * 100)) * 1000 + (long)jround(bi * 60); gI = 0.6 + P_drive * 1.6;
    if (k != key) {
      key = k; H[0].set(d, sat, bi); H[1].set(d, sat, bi); cal.set(d, sat, bi); cal.M = cal.H = 0; double a = 0, b = 0;
      for (int i = 0; i < 192; i++) { const double x = 0.22 * L.sin(i / 96.0), y = cal.run(x * gI); if (i >= 96) { a += x * x; b += y * y; } } gO = std::sqrt(a / (b + 1e-9));
    }
    const double over = (P_bias - 0.5) * 2, top = T[2] * std::pow(ip, 0.55) * (1 - std::max(0.0, over) * 0.5);
    for (int c = 0; c < 2; c++) { bp[c].set(BQ_PK, T[0] * std::sqrt(ip) * 1.25, 0.9, T[1] * P_bump * 2); lp[c].set(BQ_LP, std::min(top, sr * 0.45), 0.6); lc[c].set(BQ_HP, T[7], 0.6); hs[c].set(BQ_HS, 6500, 0.5, std::max(0.0, -over) * 4); pl[c].set(BQ_LP, 1500, 0.6); }
    wa = P_wow * P_wow * T[6] * 0.0042; fa = P_flut * P_flut * T[6] * 0.00011; base += ((0.0015 + P_wow * P_wow * T[6] * 0.009 + std::fabs(P_thumb_) * 0.009 + P_flut * 0.0006) * sr - base) * 0.004; thumb = P_thumb_ * 0.009 * sr; out = StudioLib::amp(P_out_);
    hiss = P_hiss_ * P_hiss_ * T[5] * 0.012 / std::sqrt(ip); rs = 16 / (sr * (0.06 + P_slow * P_slow * 3)); pg = P_print * P_print * 0.16; hz = T[7] > 100 ? 1 : 0;
    if (truthy(P_stop) && state != 1) state = 1; if (!truthy(P_stop) && state == 1) { state = 2; drift = 0; }
    if (state == 1) v = std::max(0.0, v - rs); else if (state == 2) { v = std::min(1.0, v + rs * 1.6); if (v >= 1) { state = 3; old = drift; drift = 0; xf = 1; } } else if (state == 3) { xf -= 0.02; if (xf <= 0) { xf = 0; state = 0; } }
  }
  void set(const J& o) override { S.assign(o); }
  bool msg(std::string& s) override { Obj(s).num("v", vu.v).num("p", vu.p).num("run", v).num("wob", wob).done(); return true; }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float* kL, std::vector<float*>* cv) override {
    float* c0 = cvAt(cv, 0); float* c1 = cvAt(cv, 1);
    if (!aw.on(from, to, {iL, iR}) && hiss < 1e-5) { for (int i = from; i < to; i++) oL[i] = oR[i] = c0[i] = c1[i] = 0; return; }
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); Tr.run(); bend += ((truthy(P_keyed) ? kL[i] : 0) - bend) * 0.004; wob = Tr.wow * wa + Tr.flut * fa; const double w = (wob + bend * 0.0035) * sr; if (v < 1) drift += 1 - v; if (drift > sr * 2.7) drift = sr * 2.7;
      const double at = std::max(1.0, base + w + bend * bend * 0.004 * sr), hv = state == 1 || state == 2 ? std::min(1.0, v * 3) : 1;
      for (int c = 0; c < 2; c++) {
        const double x = c ? iR[i] : iL[i]; Hyst& h = H[c]; double y = tw[c].run(x * gI, [&h](double z) { return h.run(z); }) * gO; if (hiss > 1e-6) y += L.noise() * hiss * (1 + std::fabs(y) * 3); D[c].put(y);
        y = D[c].get(at + drift); if (xf > 0) y = y * (1 - xf) + D[c].get(at + old) * xf; if (thumb > 1 || thumb < -1) y = (y + D[c].get(std::max(1.0, at + thumb + drift))) * 0.62; y *= hv;
        if (pg > 1e-5) y += pl[c].run(D[c].get(sr * 0.62) + D[c].get(sr * 1.24) * 0.5) * pg;
        y = hs[c].run(lp[c].run(bp[c].run(lc[c].run(y)))) * out; if (P_mix < 0.999) y = y * P_mix + x * (1 - P_mix); if (y > 0.95 || y < -0.95) y = Lib::tanh(y); if (c) oR[i] = (float)y; else oL[i] = (float)y;
      }
      if (P_type == 1 || truthy(hz)) { const double m = ((double)oL[i] + oR[i]) * 0.5, q = truthy(hz) ? 1 : 0.35; oL[i] = (float)(oL[i] + (m - oL[i]) * q); oR[i] = (float)(oR[i] + (m - oR[i]) * q); }
      vu.run(oL[i]); c0[i] = (float)Lib::clamp(wob * 160 + bend, -1, 1); c1[i] = (float)v;
    }
  }
};
Define<StudioLib, Multitrack> reg("multitrack");

}  // namespace
}  // namespace hw
}  // namespace wa

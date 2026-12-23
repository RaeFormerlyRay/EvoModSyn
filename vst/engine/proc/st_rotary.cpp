// Rotary (src/rotary.js): rotating speakers, a vibe bulb, a spinning drum and a slow-turning baffle.
#include "studio.h"

namespace wa {
namespace hw {
namespace {

struct Rotary : Core {
  StudioLib& L; const double sr;
  static constexpr double V[6][9] = {{0.8, 6.9, 0.7, 6.0, 0.9, 1.4, 4.5, 0.55, 0.4}, {0.65, 6.4, 0.55, 5.4, 1.8, 2.6, 3.5, 0.62, 0.8}, {0.7, 6.2, 0.7, 6.2, 1.5, 2, 1, 0.75, 0.2}, {0.9, 6.5, 0.9, 6.5, 0.6, 0.6, 1, 0, 0.3}, {0.62, 6.1, 0.85, 7.3, 1, 1.6, 1.2, 0.6, 0.3}, {0.13, 0.9, 0.3, 2.4, 3, 4, 1.5, 3.2, 0.15}};
  SP_DECL(type, 0) SP_DECL(fast, 0) SP_DECL(brake, 0) SP_DECL(slow, 0.5) SP_DECL(quick, 0.5) SP_DECL(accel, 0.4) SP_DECL(bal, 0.5) SP_DECL(dist, 0.4) SP_DECL(wide, 0.7) SP_DECL(drive, 0.3) SP_DECL(out_, 0) SP_DECL(mix, 1) SP_DECL(keyed, 0)
  Fields S{F_(type), F_(fast), F_(brake), F_(slow), F_(quick), F_(accel), F_(bal), F_(dist), F_(wide), F_(drive), {"out", &out_}, F_(mix), F_(keyed)};
  Glide G; Awake aw; Biquad X[4]; Delay D[2]; Twice tw; Curve T; double ap[2][8] = {{0}}; Biquad cab[2], body[2]; double bulb[2] = {0, 0}, FH[2] = {0, 0}, FD[2] = {0, 0};
  long n = 0; double a = 0, b = 0, va = 0.8, vb = 0.7, ta = 0, tb = 0; const double* W = V[0]; double dr = 1, out = 1, up = 0, dn = 0, wh = 0; int ty = 0;
  explicit Rotary(StudioLib& l) : L(l), sr(l.sr), aw(&l, 1), X{Biquad(&l), Biquad(&l), Biquad(&l), Biquad(&l)}, D{Delay(&l, 0.1), Delay(&l, 0.1)}, cab{Biquad(&l), Biquad(&l)}, body{Biquad(&l), Biquad(&l)} {
    StudioLib::StageOpt so; so.Bp = 300; so.Rp = 82e3; so.bias = -1.6; so.swing = 5; T = StudioLib::stage("at7", so);
    G.init(&L, {{&type, &P_type, true}, {&fast, &P_fast, true}, {&brake, &P_brake, true}, {&slow, &P_slow, false}, {&quick, &P_quick, false}, {&accel, &P_accel, false}, {&bal, &P_bal, false}, {&dist, &P_dist, false}, {&wide, &P_wide, false},
                {&drive, &P_drive, false}, {&out_, &P_out_, false}, {&mix, &P_mix, false}, {&keyed, &P_keyed, true}});
  }
  void tick() {
    G.step(); ty = (int)P_type; W = V[ty]; const double s = std::pow(4.0, P_slow * 2 - 1), q = 0.55 + P_quick * 0.9; ta = truthy(P_brake) ? 0 : truthy(P_fast) ? W[1] * q : W[0] * s; tb = truthy(P_brake) ? 0 : truthy(P_fast) ? W[3] * q : W[2] * s; if (ty == 4) tb *= 0.6 + P_bal * 0.9;
    const double k = 0.25 + P_accel * 2.2; up = 16 / (sr * W[4] * k); dn = 16 / (sr * W[5] * k); va += (ta - va) * (ta > va ? up : dn) * 2.2; vb += (tb - vb) * (tb > vb ? up : dn) * 2.2 / W[6];
    X[0].set(BQ_HP, 800, 0.7071); X[1].set(BQ_HP, 800, 0.7071); X[2].set(BQ_LP, 800, 0.7071); X[3].set(BQ_LP, 800, 0.7071); dr = 1 + P_drive * 9 * (0.5 + W[8]); out = StudioLib::amp(P_out_);
    for (int c = 0; c < 2; c++) { cab[c].set(BQ_LP, ty == 5 ? 3200 : ty == 2 ? 4200 : 6800, 0.8); body[c].set(BQ_PK, 220, 1, 3); }
  }
  double mic(int d, double* f, int k, double ang, double g, double r, double near) {
    const double c = L.sin(ang + g + 0.25), y = D[d].get((1.2 + r * (1 - c)) * 0.001 * sr + 2), bright = 0.12 + 0.88 * std::pow(0.5 + 0.5 * c, 1.4); f[k] += (y - f[k]) * bright; return f[k] * (1 - near * (0.5 - 0.5 * c));
  }
  void set(const J& o) override { S.assign(o); }
  void on(const J& e) override { const double p = e["push"].num(NAN); if (truthy(p)) { va += p * 5; vb += p * 3; } }
  bool msg(std::string& s) override { Obj(s).num("a", a).num("b", b).num("va", va).num("vb", vb).done(); return true; }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float* kL, std::vector<float*>* cv) override {
    float* c0 = cvAt(cv, 0); float* c1 = cvAt(cv, 1); const bool alive = aw.on(from, to, {iL, iR});
    static const double BF[4] = {90, 420, 1500, 3400};
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); a += va / sr; if (a >= 1) a -= 1; b -= vb / sr; if (b < 0) b += 1; if (truthy(P_keyed)) { wh += (kL[i] - wh) * 0.01; } else wh = 0; const double A = a + wh, B = b - wh;
      c0[i] = (float)L.sin(A); c1[i] = (float)L.sin(B); if (!alive) { oL[i] = oR[i] = 0; continue; }
      const double xl = iL[i], xr = iR[i]; double x = (xl + xr) * 0.5; if (P_drive > 0.01) x = tw.run(x * dr, [this](double v) { return StudioLib::look(T, v); }) / std::pow(dr, 0.72);
      double l, r; const double g = 0.25 * P_wide, near = 0.85 * (1 - P_dist * 0.75), R = W[7];
      if (ty == 3) {
        l = r = 0;
        for (int c = 0; c < 2; c++) {
          const double s = 0.5 + 0.5 * L.sin(A + (c ? g : 0)), q = std::pow(s, 1.6 - P_bal); bulb[c] += (q - bulb[c]) * (q > bulb[c] ? 0.0012 : 0.0006); double* z = ap[c]; double v = c ? xr : xl;
          if (P_drive > 0.01) v = StudioLib::look(T, v * (1 + P_drive * 3)) / (1 + P_drive * 1.6); const double d = v;
          for (int k = 0; k < 4; k++) { const double f = BF[k] * (0.35 + bulb[c] * 3.2 * (0.3 + P_dist)), w = std::min(0.9, 3.14159 * f / sr), h = (w - 1) / (w + 1), y = h * v + z[k * 2] - h * z[k * 2 + 1]; z[k * 2] = v; z[k * 2 + 1] = y; v = y; }
          if (c) r = (d + v) * 0.6; else l = (d + v) * 0.6;
        }
      } else if (ty == 2 || ty == 5) {
        D[0].put(ty == 5 ? x : body[0].run(x)); l = mic(0, FH, 0, A, -g, R, near); r = mic(0, FH, 1, A, g, R, near);
        if (ty == 5) { const double y = D[0].get((9 + 4 * L.sin(B)) * 0.001 * sr); l += y * 0.35 * P_bal; r -= y * 0.35 * P_bal; }
      } else if (ty == 4) {
        D[0].put(xl == xr ? x : xl); D[1].put(xl == xr ? x : xr); l = mic(0, FH, 0, A, -g, R, near); l += mic(1, FD, 0, B, g, R, near) * 0.45; r = mic(1, FH, 1, B, g, R, near); r += mic(0, FD, 1, A, -g, R, near) * 0.45;
      } else {
        D[0].put(X[1].run(X[0].run(x))); const double lo = X[3].run(X[2].run(x)); D[1].put(lo); const double h = 0.4 + P_bal * 1.2, q = 1.6 - P_bal * 1.2;
        l = mic(0, FH, 0, A, -g, R, near) * h * 1.25; l += mic(1, FD, 0, B, -g, 0.25, near * 0.7) * q; r = mic(0, FH, 1, A, g, R, near) * h * 1.25; r += mic(1, FD, 1, B, g, 0.25, near * 0.7) * q;
      }
      if (ty != 3) { l = cab[0].run(l); r = cab[1].run(r); } l = l * out * P_mix + xl * (1 - P_mix); r = r * out * P_mix + xr * (1 - P_mix); if (l > 0.95 || l < -0.95) l = Lib::tanh(l); if (r > 0.95 || r < -0.95) r = Lib::tanh(r); oL[i] = (float)l; oR[i] = (float)r;
    }
  }
};
Define<StudioLib, Rotary> reg("rotary");

}  // namespace
}  // namespace hw
}  // namespace wa

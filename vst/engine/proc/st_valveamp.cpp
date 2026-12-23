// Valve Amp (src/valveamp.js): seven guitar amps with a real tone-stack network, sag, tremolo, speaker and mic.
#include <cstdio>
#include "studio.h"

namespace wa {
namespace hw {
namespace {

const double STACK[7][7] = {{250, 1000, 25, 56, 250, 20, 20}, {250, 250, 10, 100, 120, 100, 47}, {220, 1000, 25, 33, 500, 22, 22}, {1000, 1000, 10, 100, 50, 22, 22}, {220, 1000, 50, 47, 330, 47, 47}, {250, 250, 25, 47, 330, 100, 47}, {500, 500, 10, 100, 250, 10, 10}};
struct VRow { double v[9]; const char* tube; };
const VRow V[7] = {{{1.1, 0.9, 0.5, 85, 4, 2300, 5, 4800, 0.5}, "ax7"}, {{0.7, 0.55, 0.8, 75, 3, 2700, 4, 5600, 0.6}, "ax7"}, {{1.7, 1, 0.6, 95, 5, 2500, 6, 4600, 0}, "ax7"}, {{1.2, 1, 0, 90, 2, 3200, 6, 5400, 0.5}, "ax7"},
                   {{0.9, 0.7, 0.8, 48, 4, 1700, 3, 3600, 0}, "au7"}, {{0.7, 0.3, 1, 70, 2, 3000, 4, 6200, 0.4}, nullptr}, {{1.6, 1.1, 0, 230, 5, 1900, 7, 3300, 0.8}, "ax7"}};
const double ER[5][2] = {{0.0031, 0.5}, {0.0079, -0.35}, {0.0134, 0.3}, {0.0227, 0.22}, {0.0349, -0.16}};

struct ValveAmp : Core {
  StudioLib& L; const double sr;
  SP_DECL(type, 0) SP_DECL(gain, 0.45) SP_DECL(bass, 0.5) SP_DECL(mids, 0.5) SP_DECL(treb, 0.5) SP_DECL(pres, 0.4) SP_DECL(master, 0.5) SP_DECL(sag, 0.4) SP_DECL(trem, 0) SP_DECL(rate, 5) SP_DECL(mic, 0.35) SP_DECL(room, 0.2) SP_DECL(howl, 0) SP_DECL(note, 55)
  SP_DECL(out_, 0) SP_DECL(mix, 1) SP_DECL(keyed, 0)
  Fields S{F_(type), F_(gain), F_(bass), F_(mids), F_(treb), F_(pres), F_(master), F_(sag), F_(trem), F_(rate), F_(mic), F_(room), F_(howl), F_(note), {"out", &out_}, F_(mix), F_(keyed)};
  Glide G; Awake aw; Twice tw[3]; double z[3] = {0, 0, 0}, B[4] = {0, 0, 0, 0}, A[4] = {0, 0, 0, 0};
  Biquad hp, h2, q1, q2, q3, q4, q5, pr, hb; Delay D, C; Iron ir; Vu vu; Curve TX[2]; bool have[2] = {false, false};
  long n = 0; const VRow* W = &V[0]; const Curve* T = nullptr; double g = 1, sg = 0, ph = 0, trm = 1, out = 1, hf = 110, hw = 0, hd = 200, m = 1, eI = 1e-4, eO = 1e-4, zero = 0, soft = 0.5, up = 1, chl = 0; std::string ck;
  explicit ValveAmp(StudioLib& l) : L(l), sr(l.sr), aw(&l, 3), hp(&l), h2(&l), q1(&l), q2(&l), q3(&l), q4(&l), q5(&l), pr(&l), hb(&l), D(&l, 0.2), C(&l, 0.05), ir(&l), vu(&l) {
    G.init(&L, {{&type, &P_type, true}, {&gain, &P_gain, false}, {&bass, &P_bass, false}, {&mids, &P_mids, false}, {&treb, &P_treb, false}, {&pres, &P_pres, false}, {&master, &P_master, false}, {&sag, &P_sag, false}, {&trem, &P_trem, false},
                {&rate, &P_rate, false}, {&mic, &P_mic, false}, {&room, &P_room, false}, {&howl, &P_howl, false}, {&note, &P_note, true}, {&out_, &P_out_, false}, {&mix, &P_mix, false}, {&keyed, &P_keyed, true}});
  }
  const Curve* tab(const char* nm) { const int k = nm[1] == 'x' ? 0 : 1; if (!have[k]) { StudioLib::StageOpt o; o.Bp = 300; o.Rp = 100e3; o.bias = -1.5; o.swing = 6; TX[k] = StudioLib::stage(nm, o); have[k] = true; } return &TX[k]; }
  void stack(double t, double md, double b) {
    const double* s = STACK[(int)P_type]; const double R1 = s[0] * 1e3, R2 = s[1] * 1e3, R3 = s[2] * 1e3, R4 = s[3] * 1e3, C1 = s[4] * 1e-12, C2 = s[5] * 1e-9, C3 = s[6] * 1e-9, l = std::exp((b - 1) * 3.4), m2 = md * md, K = C1 * C2 * C3;
    const double b1 = t * C1 * R1 + md * C3 * R3 + l * (C1 * R2 + C2 * R2) + (C1 * R3 + C2 * R3);
    const double b2 = t * (C1 * C2 * R1 * R4 + C1 * C3 * R1 * R4) - m2 * (C1 * C3 * R3 * R3 + C2 * C3 * R3 * R3) + md * (C1 * C3 * R1 * R3 + C1 * C3 * R3 * R3 + C2 * C3 * R3 * R3) + l * (C1 * C2 * R1 * R2 + C1 * C2 * R2 * R4 + C1 * C3 * R2 * R4) + l * md * (C1 * C3 * R2 * R3 + C2 * C3 * R2 * R3) + (C1 * C2 * R1 * R3 + C1 * C2 * R3 * R4 + C1 * C3 * R3 * R4);
    const double b3 = l * md * K * (R1 * R2 * R3 + R2 * R3 * R4) - m2 * K * (R1 * R3 * R3 + R3 * R3 * R4) + md * K * (R1 * R3 * R3 + R3 * R3 * R4) + t * K * R1 * R3 * R4 - t * md * K * R1 * R3 * R4 + t * l * K * R1 * R2 * R4;
    const double a1 = (C1 * R1 + C1 * R3 + C2 * R3 + C2 * R4 + C3 * R4) + md * C3 * R3 + l * (C1 * R2 + C2 * R2);
    const double a2 = md * (C1 * C3 * R1 * R3 - C2 * C3 * R3 * R4 + C1 * C3 * R3 * R3 + C2 * C3 * R3 * R3) + l * md * (C1 * C3 * R2 * R3 + C2 * C3 * R2 * R3) - m2 * (C1 * C3 * R3 * R3 + C2 * C3 * R3 * R3) + l * (C1 * C2 * R2 * R4 + C1 * C2 * R1 * R2 + C1 * C3 * R2 * R4 + C2 * C3 * R2 * R4) + (C1 * C2 * R1 * R4 + C1 * C3 * R1 * R4 + C1 * C2 * R3 * R4 + C1 * C2 * R1 * R3 + C1 * C3 * R3 * R4 + C2 * C3 * R3 * R4);
    const double a3 = l * md * K * (R1 * R2 * R3 + R2 * R3 * R4) - m2 * K * (R1 * R3 * R3 + R3 * R3 * R4) + md * K * (R3 * R3 * R4 + R1 * R3 * R3 - R1 * R3 * R4) + l * K * R1 * R2 * R4 + K * R1 * R3 * R4;
    const double c = 2 * sr, x = c * c, y = x * c, a0 = -1 - a1 * c - a2 * x - a3 * y;
    B[0] = (-b1 * c - b2 * x - b3 * y) / a0; B[1] = (-b1 * c + b2 * x + 3 * b3 * y) / a0; B[2] = (b1 * c + b2 * x - 3 * b3 * y) / a0; B[3] = (b1 * c - b2 * x + b3 * y) / a0;
    A[1] = (-3 - a1 * c + a2 * x + 3 * a3 * y) / a0; A[2] = (-3 + a1 * c + a2 * x - 3 * a3 * y) / a0; A[3] = (-1 + a1 * c - a2 * x + a3 * y) / a0;
  }
  static double solid(double x) { const double a = std::fabs(x); return a < 0.6 ? x : (x > 0 ? 1 : -1) * (0.6 + 0.35 * Lib::tanh((a - 0.6) / 0.35)); }
  void tick() {
    G.step(); const int ty = (int)P_type; W = &V[ty]; const double* w = W->v; T = W->tube ? tab(W->tube) : nullptr; zero = T ? StudioLib::look(*T, -0.25) : 0; g = std::pow(60.0, P_gain) * 0.55 * w[0];
    char kb[96]; std::snprintf(kb, sizeof kb, "%d,%.3f,%.3f,%.3f", ty, P_treb, P_mids, P_bass); if (ck != kb) { ck = kb; stack(P_treb, P_mids, P_bass); }
    hp.set(BQ_HP, ty == 4 ? 28 : 65, 0.6); h2.set(BQ_HP, 22, 0.6); pr.set(BQ_HS, 2600, 0.6, P_pres * 9 - 1); up = 0.35 + P_master * P_master * 4.4 * w[1]; soft = 1 - w[2] * 0.7; const double x = 1 - P_mic;
    q1.set(BQ_HP, w[3], 1.1); q2.set(BQ_PK, w[3] * 1.35, 1.2, w[4]); q3.set(BQ_PK, w[5], 1.3, w[6] * (0.3 + 0.9 * x) - 1.5 * P_mic); q4.set(BQ_LP, w[7] * (0.55 + 0.6 * x), 0.9); q5.set(BQ_LP, w[7] * (0.7 + 0.6 * x), 0.7); hb.set(BQ_BP, hf, 28);
    out = StudioLib::amp(P_out_); hw = P_howl * P_howl * 9; hd = sr * std::max(1.0, jround((0.004 + 0.012 * P_room) * hf)) / hf;
    const double want = Lib::clamp(std::sqrt((eI + 1e-8) / (eO + 1e-8)), 0.02, 6); m += (want - m) * 0.01; hf += (440 * std::pow(2.0, (P_note - 69) / 12) - hf) * 0.05; chl = ty == 5 ? P_trem : 0;
  }
  void set(const J& o) override { S.assign(o); }
  void on(const J& e) override { const J& nn = e["n"]; if (nn.isNum()) { double k = nn.num(0); while (k > 76) k -= 12; note = k; } }
  bool msg(std::string& s) override { Obj(s).num("sag", sg).num("v", vu.v).num("p", vu.p).num("trm", trm).done(); return true; }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float* kL, std::vector<float*>* cv) override {
    float* c0 = cvAt(cv, 0); float* c1 = cvAt(cv, 1);
    if (!aw.on(from, to, {iL, iR})) { for (int i = from; i < to; i++) oL[i] = oR[i] = c0[i] = c1[i] = 0; return; }
    auto first = [this](double x) { return T ? StudioLib::look(*T, x) : solid(x); };
    auto second = [this](double x) { return T ? StudioLib::look(*T, x * 1.1 - 0.25) - zero : solid(x); };
    auto power = [this](double x) { const double u = x * up; return soft * Lib::tanh(u) + (1 - soft) * (u > 1 ? 1 : u < -1 ? -1 : 1.5 * u - 0.5 * u * u * u); };
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); const double xl = iL[i], xr = iR[i], x = (xl + xr) * 0.5; ph += P_rate / sr; if (ph > 1) ph -= 1; const double s = 0.5 + 0.5 * L.sin(ph); trm = truthy(chl) ? 1 : 1 - P_trem * s * 0.92; if (truthy(P_keyed)) trm *= Lib::clamp(1 + kL[i], 0, 1.5);
      double v = hp.run(x); if (hw > 0.001) v += Lib::tanh(hb.run(D.get(hd)) * hw) * 0.5; const double e = 1 - sg * P_sag * 0.72; v = tw[0].run(v * g, first); v = Lib::clamp(v, -6, 6);
      const double y = B[0] * v + z[0]; z[0] = B[1] * v - A[1] * y + z[1]; z[1] = B[2] * v - A[2] * y + z[2]; z[2] = B[3] * v - A[3] * y;
      v = tw[1].run(y * 2.4, second); v = pr.run(h2.run(v)) * trm; const double a = std::fabs(v) * up; sg += (std::min(1.0, a * 0.42) - sg) * (a * 0.42 > sg ? 0.0012 : 0.00016); v = tw[2].run(v * e, power) * (0.55 + 0.45 * e); if (T) v = ir.run(v, 0.5);
      v = q5.run(q4.run(q3.run(q2.run(q1.run(v))))); if (truthy(W->v[8])) v -= C.get(0.0023 * sr) * W->v[8] * 0.25; C.put(v); D.put(v); eI += (x * x - eI) * 0.0001; eO += (v * v - eO) * 0.0001; v *= m; double l = v, r = v;
      if (truthy(chl)) { const double q = C.get((0.006 + 0.0028 * L.sin(ph)) * sr) * m; r = v * (1 - chl * 0.6) + q * chl; }
      if (P_room > 0.01) for (int k = 0; k < 5; k++) { const double yy = D.get(ER[k][0] * (0.5 + P_room * 1.6) * sr) * ER[k][1] * P_room * m; if (k & 1) l += yy; else r += yy; }
      l = l * out * P_mix + xl * (1 - P_mix); r = r * out * P_mix + xr * (1 - P_mix); if (l > 0.95 || l < -0.95) l = Lib::tanh(l); if (r > 0.95 || r < -0.95) r = Lib::tanh(r); oL[i] = (float)l; oR[i] = (float)r; vu.run(l); c0[i] = (float)Lib::clamp(sg); c1[i] = (float)(1 - 2 * s);
    }
  }
};
Define<StudioLib, ValveAmp> reg("valveamp");

}  // namespace
}  // namespace hw
}  // namespace wa

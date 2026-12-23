// ProgramEQ (src/programeq.js): seven program equalisers with stepped frequencies, a valve or solid-state stage after them.
#include "studio.h"

namespace wa {
namespace hw {
namespace {

using DL = std::vector<double>;
const std::vector<std::vector<DL>> STEPS = {
  {{20, 30, 60, 100}, {200, 300, 500, 700, 1000, 1500, 2000, 3000, 4000, 5000, 7000}, {3000, 4000, 5000, 8000, 10000, 12000, 16000}},
  {{200, 300, 500, 700, 1000}, {200, 300, 500, 700, 1000, 1500, 2000, 3000, 4000, 5000, 7000}, {1500, 2000, 3000, 4000, 5000}},
  {{35, 60, 110, 220}, {360, 700, 1600, 3200, 4800, 7200}, {10000, 12000, 16000}},
  {{50, 100, 200, 300, 400}, {400, 800, 1500, 3000, 5000}, {5000, 7000, 10000, 12500, 15000}},
  {{30, 60, 100, 200, 330, 450}, {200, 400, 800, 1500, 2500, 5000, 7000}, {1500, 3000, 6000, 8000, 12000, 16000}},
  {{60, 100, 200, 300}, {700, 1000, 1400, 2000, 2800, 3500, 4500, 6000}, {8000, 10000, 14000}},
  {{74, 84, 98, 116, 131, 166, 230, 361}, {250, 500, 1000, 2000, 4000}, {1600, 1800, 2100, 2500, 3400, 4800, 7100, 18000}}};

struct ProgramEQ : Core {
  StudioLib& L; const double sr;
  SP_DECL(type, 0) SP_DECL(lf, 0.66) SP_DECL(lb, 0) SP_DECL(lc, 0) SP_DECL(mf, 0.5) SP_DECL(mg, 0) SP_DECL(mq, 0.4) SP_DECL(hf, 0.66) SP_DECL(hb, 0) SP_DECL(hc, 0) SP_DECL(hp, 10) SP_DECL(shift, 0) SP_DECL(touch, 0) SP_DECL(drive, 0.25) SP_DECL(out_, 0) SP_DECL(mix, 1)
  Fields S{F_(type), F_(lf), F_(lb), F_(lc), F_(mf), F_(mg), F_(mq), F_(hf), F_(hb), F_(hc), F_(hp), F_(shift), F_(touch), F_(drive), {"out", &out_}, F_(mix)};
  Glide G; Biquad Q[6][2]; Awake aw; Twice tw[2]; Iron ir[2]; Curve T; Vu vo; long n = 0; double env = 0, out = 1, dr = 0, ty = 0, dc[2] = {0, 0}; bool on_[6] = {false, false, false, false, false, false};
  struct Sec { int t; double f, q, g; };
  explicit ProgramEQ(StudioLib& l) : L(l), sr(l.sr), aw(&l, 0.5), ir{Iron(&l), Iron(&l)}, vo(&l) {
    for (auto& q : Q) { q[0] = Biquad(&l); q[1] = Biquad(&l); }
    StudioLib::StageOpt so; so.Bp = 260; so.Rp = 47e3; so.bias = -4; so.swing = 8; T = StudioLib::stage("au7", so);
    G.init(&L, {{&type, &P_type, true}, {&lf, &P_lf, false}, {&lb, &P_lb, false}, {&lc, &P_lc, false}, {&mf, &P_mf, false}, {&mg, &P_mg, false}, {&mq, &P_mq, false}, {&hf, &P_hf, false}, {&hb, &P_hb, false}, {&hc, &P_hc, false},
                {&hp, &P_hp, false}, {&shift, &P_shift, false}, {&touch, &P_touch, false}, {&drive, &P_drive, false}, {&out_, &P_out_, false}, {&mix, &P_mix, false}});
  }
  static double at(int t, int b, double u) { const DL& a = STEPS[t][b]; const double x = u * (a.size() - 1); const int i = (int)jround(x); return i >= 0 && i < (int)a.size() ? a[i] : NAN; }
  void sections(double e, Sec* O) {
    const int t = std::max(0, std::min(6, (int)P_type)); const double k = std::pow(2.0, P_shift), lf_ = at(t, 0, P_lf) * k, mf_ = at(t, 1, P_mf) * k, hf_ = at(t, 2, P_hf) * k, up = 1 + P_touch * e * 1.6;
    const double lb_ = std::max(0.0, P_lb * up), lc_ = P_lc, mg_ = P_mg * up, hb_ = std::max(0.0, P_hb * up), hc_ = P_hc, w = P_mq;
    O[0] = {BQ_HP, P_hp, 0.7, 0};
    if (t == 0) { O[1] = {BQ_LS, lf_ * 1.9, 0.5, 13.5 * lb_}; O[2] = {BQ_LS, lf_ * 5.2, 0.52, -17.5 * lc_ * (1 - 0.55 * lb_)}; O[3] = {BQ_PK, mf_, 0.7, 10 * mg_}; O[4] = {BQ_PK, hf_, 0.35 + (1 - w) * 1.5, 18 * hb_}; O[5] = {BQ_HS, 9000 * k, 0.5, -16 * hc_}; }
    else if (t == 1) { O[1] = {BQ_PK, lf_, 0.8, 10 * lb_}; O[2] = {BQ_PK, lf_ * 0.7, 0.8, -10 * lc_}; O[3] = {BQ_PK, mf_, 0.5 + (1 - w), 12 * mg_}; O[4] = {BQ_PK, hf_, 0.8, 8 * hb_}; O[5] = {BQ_PK, hf_ * 1.3, 0.8, -8 * hc_}; }
    else if (t == 2) { O[1] = {BQ_LS, lf_ * 1.3, 0.75, 16 * lb_}; O[2] = {BQ_LS, lf_ * 1.5, 0.6, -16 * lc_}; O[3] = {BQ_PK, mf_, 0.6 + (1 - w) * 1.4, 18 * mg_}; O[4] = {BQ_HS, hf_ * 0.75, 0.6, 16 * hb_}; O[5] = {BQ_HS, hf_ * 0.6, 0.55, -16 * hc_}; }
    else if (t == 3) { auto q = [&](double g) { return 0.45 + std::fabs(g) * 1.9 * (1.3 - w); }; O[1] = {BQ_PK, lf_, q(lb_), 12 * lb_}; O[2] = {BQ_PK, lf_, q(lc_), -12 * lc_}; O[3] = {BQ_PK, mf_, q(mg_), 12 * mg_}; O[4] = {BQ_PK, hf_, q(hb_), 12 * hb_}; O[5] = {BQ_PK, hf_, q(hc_), -12 * hc_}; }
    else if (t == 4) { O[1] = {BQ_LS, lf_, 0.9, 15 * lb_}; O[2] = {BQ_LS, lf_, 0.9, -15 * lc_}; O[3] = {BQ_PK, mf_, 0.5 + (1 - w) * 2.6, 15 * mg_}; O[4] = {BQ_HS, hf_, 0.9, 15 * hb_}; O[5] = {BQ_HS, hf_, 0.9, -15 * hc_}; }
    else if (t == 5) { O[1] = {BQ_LS, lf_, 1.15, 15 * lb_}; O[2] = {BQ_LS, 50 * k, 0.7, -15 * lc_}; O[3] = {BQ_PK, mf_, 0.7 + (1 - w) * 1.1, 14 * mg_}; O[4] = {BQ_HS, hf_ * 0.8, 0.5, 16 * hb_}; O[5] = {BQ_HS, hf_ * 0.8, 0.5, -10 * hc_}; }
    else { O[1] = {BQ_LS, lf_, 0.42, 5 * lb_}; O[2] = {BQ_LS, lf_, 0.42, -5 * lc_}; O[3] = {BQ_PK, mf_, 0.35 + (1 - w) * 0.5, 4 * mg_}; O[4] = {BQ_HS, hf_, 0.42, 5 * hb_}; O[5] = {BQ_HS, hf_, 0.42, -5 * hc_}; }
  }
  void tick() {
    G.step(); ty = P_type; dr = P_drive; out = StudioLib::amp(P_out_); Sec O[6]; sections(std::min(1.0, env * 2.4), O);
    for (int i = 0; i < 6; i++) { const Sec& s = O[i]; Q[i][0].set(s.t, s.f, s.q, s.g); Q[i][1].set(s.t, s.f, s.q, s.g); on_[i] = s.t == BQ_HP ? s.f > 11 : s.g > 0.02 || s.g < -0.02; if (!on_[i]) { Q[i][0].clear(); Q[i][1].clear(); } }
  }
  void set(const J& o) override { S.assign(o); }
  bool msg(std::string& s) override { Obj(s).num("env", env).num("v", vo.v).done(); return true; }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float*, std::vector<float*>*) override {
    if (!aw.on(from, to, {iL, iR})) { std::fill(oL + from, oL + to, 0.0f); std::fill(oR + from, oR + to, 0.0f); return; }
    auto valve = [this](double x) { return StudioLib::look(T, x * (2 + dr * 7)) / (2 + dr * 7) * (1 + dr * 0.35); };
    auto solid = [this](double x) { return Lib::tanh(x * (1 + dr * 1.8) + (ty == 5 ? dr * 0.3 * x * x : 0)) / (1 + dr * 1.35); };
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); const double x = iL[i], y = iR[i], a = std::fabs(x) + std::fabs(y); env += (a * 0.5 - env) * (a * 0.5 > env ? 0.004 : 0.0003);
      for (int c = 0; c < 2; c++) {
        const double s = c ? y : x; double v = s; for (int k = 0; k < 6; k++) if (on_[k]) v = Q[k][c].run(v);
        if (dr > 0.01) { if (ty > 1) v = ir[c].run(v, dr * 0.7); v = ty < 2 ? tw[c].run(v, valve) : tw[c].run(v, solid); dc[c] += (v - dc[c]) * 0.0006; v -= dc[c]; }
        v = v * out * P_mix + s * (1 - P_mix); if (v > 0.95 || v < -0.95) v = Lib::tanh(v); if (c) oR[i] = (float)v; else oL[i] = (float)v;
      }
      vo.run(oL[i]);
    }
  }
};
Define<StudioLib, ProgramEQ> reg("programeq");

}  // namespace
}  // namespace hw
}  // namespace wa

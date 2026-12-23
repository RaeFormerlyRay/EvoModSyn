// Echo Machine (src/echomachine.js): tape, drum, oil-can and bucket-brigade echoes with several playback heads.
#include "studio.h"

namespace wa {
namespace hw {
namespace {

struct Heads { std::vector<double> h; double lo, hi; };
const Heads HEADS[6] = {{{0.365, 0.693, 1}, 489, 177}, {{0.25, 0.5, 0.75, 1}, 420, 180}, {{1}, 800, 60}, {{0.42, 0.7, 1}, 380, 90}, {{0.62, 1}, 420, 110}, {{1}, 600, 30}};

struct EchoMachine : Core {
  StudioLib& L; const double sr;
  static constexpr double V[6][6] = {{5200, 140, 0.5, 0.3, 1.1, 1}, {6800, 90, 0.35, 0.15, 0.7, 0.6}, {4300, 120, 0.7, 0.35, 0.9, 1.1}, {3700, 190, 0.85, 0.6, 1.7, 1.6}, {2500, 160, 0.4, 0.2, 2.6, 3.2}, {3300, 70, 0.55, 0.3, 0.55, 0.7}};
  SP_DECL(type, 0) SP_DECL(time, 0.5) SP_DECL(sync, 0) SP_DECL(reps, 0.4) SP_DECL(h1, 1) SP_DECL(h2, 0) SP_DECL(h3, 0) SP_DECL(h4, 0) SP_DECL(bass, 0) SP_DECL(treb, 0) SP_DECL(wow, 0.25) SP_DECL(age, 0.3) SP_DECL(drive, 0.3) SP_DECL(spread, 0.5)
  SP_DECL(duck, 0) SP_DECL(out_, 0) SP_DECL(mix, 0.35) SP_DECL(hold, 0) SP_DECL(keyed, 0) SP_DECL(bpm, 120) SP_DECL(beats, 0)
  Fields S{F_(type), F_(time), F_(sync), F_(reps), F_(h1), F_(h2), F_(h3), F_(h4), F_(bass), F_(treb), F_(wow), F_(age), F_(drive), F_(spread), F_(duck), {"out", &out_}, F_(mix), F_(hold), F_(keyed), F_(bpm), F_(beats)};
  Glide G; Awake aw; Delay D; Biquad lp, hp, ls, hs, pf; Twice tw; double h[4] = {0, 0, 0, 0};
  long n = 0; double t, T, fb = 0, ph, p2; const double* W = V[0]; const Heads* H = &HEADS[0]; double dr = 1, out = 1, e = 0, ie = 0, bend = 0, sp = 0, drift = 0, dt = 0, held = 0, drop = 1, dgo = 1, mv = 0, dc = 0;
  explicit EchoMachine(StudioLib& l) : L(l), sr(l.sr), aw(&l, 6), D(&l, 2.4), lp(&l), hp(&l), ls(&l), hs(&l), pf(&l) {
    G.init(&L, {{&type, &P_type, true}, {&time, &P_time, true}, {&sync, &P_sync, true}, {&reps, &P_reps, false}, {&h1, &P_h1, true}, {&h2, &P_h2, true}, {&h3, &P_h3, true}, {&h4, &P_h4, true}, {&bass, &P_bass, false}, {&treb, &P_treb, false},
                {&wow, &P_wow, false}, {&age, &P_age, false}, {&drive, &P_drive, false}, {&spread, &P_spread, false}, {&duck, &P_duck, false}, {&out_, &P_out_, false}, {&mix, &P_mix, false}, {&hold, &P_hold, true}, {&keyed, &P_keyed, true},
                {&bpm, &P_bpm, true}, {&beats, &P_beats, true}});
    t = T = 0.4 * sr; ph = L.rnd(); p2 = L.rnd();
  }
  void tick() {
    G.step(); const int ty = (int)P_type; W = V[ty]; H = &HEADS[ty]; const double m = P_beats > 0 && truthy(P_sync) ? P_beats * 60 / P_bpm : H->lo / 1000 * std::pow(H->hi / H->lo, P_time); T = Lib::clamp(m, 0.012, 2.2) * sr;
    const double top = W[0] * (1 - P_age * 0.55) * (ty == 5 ? Lib::clamp(0.42 / (T / sr), 0.35, 2) : 1);
    lp.set(BQ_LP, top, 0.75); hp.set(BQ_HP, W[1], 0.6); pf.set(BQ_LP, top * 1.4, 0.7); ls.set(BQ_LS, 220, 0.6, P_bass * 12); hs.set(BQ_HS, 2400, 0.6, P_treb * 12); dr = 1 + P_drive * 5 * W[2]; out = StudioLib::amp(P_out_); held += (P_hold - held) * 0.1; fb = P_reps * 1.18 * (1 - held) + 1 * held;
    const int N = (int)H->h.size(); const double any = P_h1 + (N > 1 ? P_h2 : 0) + (N > 2 ? P_h3 : 0) + (N > 3 ? P_h4 : 0); sp = any; const double hv[4] = {P_h1, P_h2, P_h3, P_h4};
    for (int k = 0; k < 4; k++) h[k] += (((k < N && truthy(hv[k])) || (N == 1 && k == 0) ? 1 : 0) - h[k]) * 0.15;
    if (L.rnd() < P_age * P_age * 0.004) dgo = 0.35 + L.rnd() * 0.4; if (L.rnd() < 0.05) dgo = 1; drop += (dgo - drop) * 0.06; dt = L.noise();
  }
  void set(const J& o) override { S.assign(o); }
  bool msg(std::string& s) override { Obj(s).num("e", e).num("t", t / sr).num("wob", mv).done(); return true; }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float* kL, std::vector<float*>* cv) override {
    float* C[4] = {cvAt(cv, 0), cvAt(cv, 1), cvAt(cv, 2), cvAt(cv, 3)};
    if (!aw.on(from, to, {iL, iR}) && e < 1e-4) { for (int i = from; i < to; i++) { oL[i] = oR[i] = 0; for (auto* c : C) c[i] = 0; } return; }
    auto sat = [](double x) { return Lib::tanh(x + 0.12 * x * x) - 0.0; };
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); const int ty = (int)P_type; const double xl = iL[i], xr = iR[i], x = (xl + xr) * 0.5; t += (T - t) * (ty == 2 ? 0.0002 : 0.00007); bend += ((truthy(P_keyed) ? kL[i] : 0) - bend) * 0.01; drift += (dt - drift) * 0.00006;
      ph += W[4] / sr; if (ph > 1) ph -= 1; p2 += 7.3 / sr; if (p2 > 1) p2 -= 1; mv = (L.sin(ph) * 0.8 + drift * 2.5 + L.sin(p2) * 0.07) * P_wow * P_wow * W[5]; const double at = t * (1 - bend * 0.4) + mv * 0.0032 * sr + P_wow * W[5] * 0.004 * sr + 4;
      double s = 0, l = 0, r = 0; const int N = (int)H->h.size();
      for (int k = 0; k < N; k++) { if (h[k] < 0.003) { C[k][i] = 0; continue; } const double y = D.get(at * H->h[k]) * h[k]; C[k][i] = (float)y; s += y; const double p = N == 1 ? 0 : ((double)k / (N - 1) * 2 - 1) * P_spread; l += y * (1 - std::max(0.0, p)); r += y * (1 + std::min(0.0, p)); }
      for (int k = N; k < 4; k++) C[k][i] = 0;
      const double q = sp > 1 ? 1 / std::sqrt(sp) : 1; s = hs.run(ls.run(hp.run(lp.run(s)))) * (sp > 1 ? 1 / sp : 1); double w = pf.run(x) * (1 - held) + s * fb;
      if (ty == 5) w += L.noise() * P_age * P_age * 0.004 * std::fabs(w); else w += L.noise() * P_age * W[3] * 0.0012; w = tw.run(w * dr, sat) / (dr * 0.8 + 0.2) * drop; dc += (w - dc) * 0.0005; D.put(w - dc);
      const double a = std::fabs(l) + std::fabs(r), b = std::fabs(x); e += (a - e) * 0.0008; ie += (b - ie) * (b > ie ? 0.01 : 0.0002); const double g = P_mix * 1.5 * out * q * (1 - P_duck * std::min(1.0, ie * 4)), d = std::min(1.0, 2 - 2 * P_mix);
      l = xl * d + l * g; r = xr * d + r * g; if (l > 0.95 || l < -0.95) l = Lib::tanh(l); if (r > 0.95 || r < -0.95) r = Lib::tanh(r); oL[i] = (float)l; oR[i] = (float)r;
    }
  }
};
Define<StudioLib, EchoMachine> reg("echomachine");

}  // namespace
}  // namespace hw
}  // namespace wa

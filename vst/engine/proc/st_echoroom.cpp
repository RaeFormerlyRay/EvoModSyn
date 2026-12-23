// Echo Room (src/echoroom.js): plates, springs, rooms, halls and a lo-fi digital reverb.
#include <memory>
#include "studio.h"

namespace wa {
namespace hw {
namespace {

struct EchoRoom : Core {
  StudioLib& L; const double sr;
  static constexpr double V[6][6] = {{1, 9500, 90, 1, 0.12, 0}, {0, 4600, 120, 0, 0, 0}, {0, 3900, 160, 0, 0, 0}, {0.62, 7000, 60, 1, 0.1, 0}, {1.25, 6800, 70, 0, 0.05, 1}, {1.12, 9000, 50, 0, 1, 0}};
  static constexpr int N[8] = {1433, 1601, 1867, 2053, 2251, 2399, 2617, 2797};
  static constexpr double ear[6][2] = {{0.0113, 0.7}, {0.0191, 0.62}, {0.0277, 0.5}, {0.0361, 0.42}, {0.0487, 0.34}, {0.0613, 0.26}};
  SP_DECL(type, 0) SP_DECL(decay, 0.45) SP_DECL(pre_, 0.01) SP_DECL(damp, 0.4) SP_DECL(tension, 0.5) SP_DECL(drip, 0.4) SP_DECL(drive, 0.25) SP_DECL(lowcut, 90) SP_DECL(width, 1) SP_DECL(freeze, 0) SP_DECL(out_, 0) SP_DECL(mix, 0.35) SP_DECL(keyed, 0)
  Fields S{F_(type), F_(decay), {"pre", &pre_}, F_(damp), F_(tension), F_(drip), F_(drive), F_(lowcut), F_(width), F_(freeze), {"out", &out_}, F_(mix), F_(keyed)};

  struct Spring {
    StudioLib& L; int n, k; std::vector<float> z; int i = 0; Delay d, h; float hz[40] = {0}; double sec; Biquad lp, lp2, hp; double dc = 0, m, fb = 0, t = 0, dr = 0, a = 0;
    Spring(StudioLib& l, double s, int n_, double k_) : L(l), n(n_), k(std::max(1, (int)jround(k_))), z(n_ * std::max(1, (int)jround(k_)), 0.0f), d(&l, 0.2), h(&l, 0.1), sec(s), lp(&l), lp2(&l), hp(&l) { hp.set(BQ_HP, 1800, 0.6); m = L.rnd(); }
    void set(double fc, double fb_, double ten, double drip, double a_) { lp.set(BQ_LP, fc, 0.9); lp2.set(BQ_LP, fc, 0.7); fb = fb_; t = sec * (0.6 + ten * 0.9) * L.sr; dr = drip; a = a_; }
    double run(double x, double bend) {
      m += 0.7 / L.sr; if (m > 1) m -= 1; const double y = d.get(t * (1 + bend) + L.sin(m) * 3); dc += (y - dc) * 0.004; double v = x - (y - dc) * fb; int p = i;
      for (int j = 0; j < n; j++, p += k) { const double s = z[p], q = a * v + s; z[p] = (float)(v - a * q); v = q; } if (++i >= k) i = 0; v = lp.run(v); d.put(v);
      double q = hp.run(x) - h.get(t * 0.44) * fb * 0.9; for (int j = 0; j < 40; j++) { const double s = hz[j], w = -0.6 * q + s; hz[j] = (float)(q + 0.6 * w); q = w; } h.put(q); return lp2.run(y) + q * dr * 0.5;
    }
    void clear() { std::fill(z.begin(), z.end(), 0.0f); std::fill(d.b.begin(), d.b.end(), 0.0f); std::fill(h.b.begin(), h.b.end(), 0.0f); std::fill(hz, hz + 40, 0.0f); }
  };
  struct Line { Delay d; double y = 0, h = 0; };

  Glide G; Awake aw; Delay pre; Biquad lc, lp[2]; Curve T; std::vector<Line> ln; std::vector<AllPass> dif, disp; double o[8] = {0};
  std::vector<std::unique_ptr<Spring>> sp;
  long n = 0; double g = 0.8, out = 1, ph = 0, fl = 0.4, lo = 0, bend = 0, kick = 0, hit = 0, e = 0, sz = 1, md = 0, fz = 0; long kt = 0; double ty = 0;
  explicit EchoRoom(StudioLib& l) : L(l), sr(l.sr), aw(&l, 9), pre(&l, 0.3), lc(&l), lp{Biquad(&l), Biquad(&l)} {
    G.init(&L, {{&type, &P_type, true}, {&decay, &P_decay, false}, {&pre_, &P_pre_, false}, {&damp, &P_damp, false}, {&tension, &P_tension, false}, {&drip, &P_drip, false}, {&drive, &P_drive, false}, {&lowcut, &P_lowcut, false},
                {&width, &P_width, false}, {&freeze, &P_freeze, true}, {&out_, &P_out_, false}, {&mix, &P_mix, false}, {&keyed, &P_keyed, true}}, 0.05);
    StudioLib::StageOpt so; so.Bp = 270; so.Rp = 47e3; so.bias = -1.5; so.swing = 5; T = StudioLib::stage("at7", so);
    for (int k = 0; k < 8; k++) ln.push_back({Delay(&l, 0.14)});
    for (int k : {142, 107, 379, 277, 53, 31}) dif.emplace_back((int)jround(k * sr / 44100), 0.6);
    for (int i = 0; i < 24; i++) disp.emplace_back(1 + i % 2, -0.55);
  }
  void tick() {
    G.step();
    if (P_type != ty) { ty = P_type; for (auto& l : ln) { std::fill(l.d.b.begin(), l.d.b.end(), 0.0f); l.y = l.h = 0; } for (auto& s : sp) s->clear(); }
    const int t = (int)ty; const double* W = V[t]; const double rt = 0.25 * std::pow(t == 5 || t == 4 ? 40.0 : 24.0, P_decay); fz += (P_freeze - fz) * 0.03;
    sz = t == 1 || t == 2 ? 1 : W[0] * (t == 4 || t == 5 ? 0.45 + P_tension * 1.1 : 1); g = std::pow(10.0, -3 * 0.047 * sz / rt); if (t == 0 || t == 3) g = std::pow(10.0, -3 * 0.047 * sz / (rt * (0.15 + P_tension * 1.7)));
    fl = L.lp1(W[1] * std::pow(0.12, P_damp) * (1 - fz) + 16000 * fz); lo = L.lp1(140); lc.set(BQ_HP, std::max(P_lowcut, 20.0), 0.7); lp[0].set(BQ_LP, W[1] * 1.3, 0.6); lp[1].set(BQ_LP, W[1] * 1.3, 0.6); out = StudioLib::amp(P_out_); md = W[4] * (1 + (t == 5 ? P_drip * 3 : 0));
    if (t == 1 || t == 2) {
      const double k = sr / (2 * (t == 1 ? 4700 : 4100));
      if (sp.empty()) { sp.emplace_back(new Spring(L, 0.041, 100, k)); sp.emplace_back(new Spring(L, 0.0473, 100, k)); sp.emplace_back(new Spring(L, 0.0368, 84, k * 1.12)); }
      const double fb = std::min(0.97, std::pow(10.0, -3 * 0.055 / rt) * (1 - fz) + 0.985 * fz);
      for (int i = 0; i < 3; i++) sp[i]->set(W[1] * (1 - P_damp * 0.7) * (1 - i * 0.05), fb, P_tension, P_drip * (t == 2 ? 1.6 : 0.8), 0.45 + 0.27 * P_drip);
    }
  }
  void set(const J& o_) override { S.assign(o_); }
  void on(const J& ev) override { const double h = ev["hit"].num(NAN); if (truthy(h)) { kick = h; kt = 0; hit = 1; aw.n = 0; } }
  bool msg(std::string& s) override { Obj(s).num("e", e).num("hit", hit).done(); hit *= 0.82; return true; }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float* kL, std::vector<float*>* cv) override {
    float* c0 = cvAt(cv, 0); float* c1 = cvAt(cv, 1); float* c2 = cvAt(cv, 2);
    if (!aw.on(from, to, {iL, iR}) && e < 1e-4 && !truthy(P_freeze)) { for (int i = from; i < to; i++) oL[i] = oR[i] = c0[i] = 0; return; }
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); const int t = (int)ty; const double xl = iL[i], xr = iR[i]; pre.put((xl + xr) * 0.5); bend += ((truthy(P_keyed) ? kL[i] : 0) - bend) * 0.006; double x = pre.get(1 + P_pre_ * sr) * (1 - fz);
      if (kick > 0) { const double tt = kt++ / sr, nz = L.noise(); x += kick * (nz * std::exp(-tt * 160) * 0.8 + std::sin(tt * 6.28 * (70 + 180 * std::exp(-tt * 60))) * std::exp(-tt * 26) * 0.9); if (tt > 0.25) kick = 0; }
      x = lc.run(x); if (P_drive > 0.01 && (t == 1 || t == 2 || t == 4)) { const double d = 1 + P_drive * (t == 2 ? 14 : 5); x = StudioLib::look(T, x * d) / std::sqrt(d); }
      double l, r;
      if (t == 1 || t == 2) { const double b = bend * 0.12; l = sp[0]->run(x * 0.6, b); r = sp[1]->run(x * 0.6, b); if (t == 2) { const double m = sp[2]->run(x * 0.6, b); l += m * 0.7; r -= m * 0.7; } l *= 1.1; r *= 1.1; }
      else {
        if (truthy(V[t][3])) for (auto& a : disp) x = a.run(x); for (auto& a : dif) x = a.run(x); ph += 0.43 / sr; if (ph > 1) ph -= 1; double s = 0; const double B = 1 + bend * 0.06;
        for (int k = 0; k < 8; k++) { Line& q = ln[k]; const double y = q.d.get(N[k] * sr / 44100 * sz * B + L.sin(ph + k * 0.137) * md * 14 + 16); q.y += (y - q.y) * fl; q.h += (q.y - q.h) * lo; const double v = q.y - q.h * 0.12 * (1 - fz); o[k] = v; s += v; }
        s *= 0.25; const double Gn = g * (1 - fz) + 0.9994 * fz;
        for (int k = 0; k < 8; k++) { double v = x * 0.4 * (k & 1 ? -1 : 1) + (o[k] - s) * Gn; if (v > 1.5 || v < -1.5) v = 1.5 * Lib::tanh(v / 1.5); ln[k].d.put(v); }
        l = (o[0] - o[2] + o[4] - o[6]) * 0.75; r = (o[1] - o[3] + o[5] - o[7]) * -0.75;
        if (truthy(V[t][5])) for (int k = 0; k < 6; k++) { const double y = pre.get(1 + (P_pre_ + ear[k][0] * (0.5 + P_tension)) * sr) * ear[k][1] * P_drip; if (k & 1) l += y; else r += y; }
        if (t == 5) { l = jround(l * 2048) / 2048; r = jround(r * 2048) / 2048; }
        if (t == 0 && P_drip > 0.01) { const double y = x * P_drip * 0.35; l += y; r -= y; } l = lp[0].run(l); r = lp[1].run(r);
      }
      const double m = (l + r) * 0.5, d = (l - r) * 0.5 * P_width; l = m + d; r = m - d; const double a = std::fabs(l) + std::fabs(r); e += (a - e) * (a > e ? 0.004 : 0.0003);
      c0[i] = (float)std::min(1.0, e * 2); c1[i] = (float)Lib::tanh(l * 2 * out); c2[i] = (float)Lib::tanh(r * 2 * out); const double w = P_mix;
      l = l * w * out * 1.3 + xl * std::min(1.0, 2 - 2 * w); r = r * w * out * 1.3 + xr * std::min(1.0, 2 - 2 * w); if (l > 0.95 || l < -0.95) l = Lib::tanh(l); if (r > 0.95 || r < -0.95) r = Lib::tanh(r); oL[i] = (float)l; oR[i] = (float)r;
    }
  }
};
Define<StudioLib, EchoRoom> reg("echoroom");

}  // namespace
}  // namespace hw
}  // namespace wa

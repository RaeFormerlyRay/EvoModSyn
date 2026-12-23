// Dusk (src/dusk.js): reverb, delay or SLIP plus a micro-looper, on one slow clock.
#include "hw.h"

namespace wa {
namespace hw {
namespace {

struct Dusk : Core {
  Lib& L; const double sr;
  double wmode = 0, wtime = 0.5, wmod = 0.4, won = 1, lmode = 0, llen = 0.4, lmod = 0.7, lon = 0, clk = 0.5, src = 0, wlev = 0.8, llev = 0.7, tone = 5000, mix = 0.5, level = 1;
  static constexpr int N = 1 << 19, A = N - 1; std::vector<float> b = std::vector<float>(N, 0.0f), sl = std::vector<float>(1 << 17, 0.0f); Delay d, e2; Space sp;
  double ph = 0, il = 0, ir = 0, pl = 0, pr = 0, cl = 0, cr = 0, ck = 0.5, w = 0, lp = 0, st = 0, len = 20000, was = 0, env = 0, fbL = 0, fbR = 0, dt = 0.4, sw = 0, spd = 1, sr2 = 0, sn = 12000, z1 = 0, z2 = 0, aL = 0, aR = 0, gr[2] = {0, 0.5}, go[2] = {0, 0}, fade = 0, look = 0, vis = 0;
  static constexpr double SP[9] = {-2, -1, -0.5, 0.25, 0.5, 0.75, 1, 1.5, 2};
  explicit Dusk(Lib& l) : L(l), sr(l.sr), d(&l, 3), e2(&l, 3), sp(&l) {}
  void set(const J& o) override {
    auto g = [&](const char* k, double& v) { if (o.has(k)) v = o[k].num(v); };
    g("wmode", wmode); g("wtime", wtime); g("wmod", wmod); g("won", won); g("lmode", lmode); g("llen", llen); g("lmod", lmod); g("lon", lon); g("clk", clk); g("src", src); g("wlev", wlev); g("llev", llev); g("tone", tone); g("mix", mix); g("level", level);
    sp.set(0.4, 0, wmode == 0 ? wtime : 0.5, 0.25 + 0.3 * (1 - wmod), 6000);
  }
  bool msg(std::string& s) override { Obj(s).num("p", lp / std::max(1.0, len)).num("look", look).num("env", env).num("vis", vis).done(); return true; }
  double rd(double p, double n) const {
    p = jmod(jmod(p, n) + n, n); const double q = st + len - n + p, j = std::floor(q), f = q - j; const int J0 = i32(j);
    const double y = b[J0 & A] + ((double)b[(J0 + 1) & A] - b[J0 & A]) * f; const double e = std::min(std::min(1.0, p / 300), (n - p) / 300); return y * e;
  }
  void render(float* oL, float* oR, int a, int c, const float* iL, const float* iR, const float*, std::vector<float*>*) override {
    const double dl = std::cos(mix * PI / 2), wl = std::sin(mix * PI / 2) * 1.2, al = 1 - std::exp(-2 * PI * std::min(0.45, clk * 0.42)), tn = L.lp1(tone);
    for (int i = a; i < c; i++) {
      il += (iL[i] - il) * al; ir += (iR[i] - ir) * al; ck += (clk - ck) * 0.0005; ph += ck;
      if (ph >= 1) {
        ph -= 1; pl = cl; pr = cr; const double x = (il + ir) * 0.5, m = std::fabs(x); env += (m - env) * (m > env ? 0.01 : 0.0002);
        if (lon != 0 && was == 0) { len = jround((0.06 + llen * llen * 4.5) * sr * 0.5); st = w - len; lp = 0; fade = 0; go[0] = go[1] = 0; gr[0] = 0; gr[1] = 0.5; }
        was = lon; if (lon == 0) { b[i32(w) & A] = (float)x; w++; }
        double lo = 0; if (lon != 0) {
          fade = std::min(1.0, fade + 0.002); const double n = std::max(400.0, std::min(len, jround((0.06 + llen * llen * 4.5) * sr * 0.5))); look = n / (sr * 0.5);
          if (lmode == 0) { lp += 1; const double o = lmod; lo = rd(lp, n) * (o < 0.5 ? 1 - (1 - o * 2) * (0.5 - 0.5 * std::cos(2 * PI * lp / n)) : 1 - (o - 0.5) * 2 * Lib::clamp(env * 6)); }
          else if (lmode == 1) { spd += (SP[(int)jround(lmod * 8)] - spd) * 0.0004; lp += spd; lo = rd(lp, n); }
          else { lp += 0.02 + (1 - lmod) * 0.98; const double gl = std::min(n * 0.5, 2600.0); for (int g = 0; g < 2; g++) { gr[g] += 1 / gl; if (gr[g] >= 1) { gr[g] -= 1; go[g] = lp + L.rnd() * gl * 0.4; } const double e = std::sin(PI * gr[g]); lo += rd(go[g] + gr[g] * gl, n) * e * e; } }
          lp = jmod(jmod(lp, n) + n, n); len = std::max(len, n); lo *= llev * fade * 1.1;
        }
        const double inn = src == 0 ? x : src == 1 ? x + lo : lo; double wL = 0, wR = 0;
        if (won != 0) {
          if (wmode == 0) { sp.run(0, 0, inn * 0.95 + sw * wmod * 0.1); wL = sp.oL; wR = sp.oR; sr2 += 3 * (wmod - 0.3) / sr; if (wmod > 0.5) { const double t = L.sin(sr2 * 4); wL = wL * (1 - (wmod - 0.5) * 0.7 * (0.5 + 0.5 * t)); wR = wR * (1 - (wmod - 0.5) * 0.7 * (0.5 - 0.5 * t)); } sw = (wL + wR) * 0.5; }
          else if (wmode == 1) { dt += ((0.03 + wtime * wtime * 1.3) * sr * 0.5 - dt) * 0.0006; const double p = d.get(std::max(4.0, dt)), q = e2.get(std::max(4.0, dt * 0.997)); z1 += (p - z1) * 0.4; z2 += (q - z2) * 0.4; d.put(Lib::tanh(inn + z2 * wmod * 0.95)); e2.put(Lib::tanh(z1 * (0.5 + wmod * 0.45))); wL = p; wR = q; }
          else {
            sn = jround((0.05 + wtime * 0.9) * sr * 0.5); const int M = (int)sl.size() - 1; sl[i32(sw) & M] = (float)inn; sw++; if (jmod(sw, sn) < 1) { fbL = sw - sn; fbR = 0; }
            const double s = SP[(int)jround(wmod * 8)]; fbR += s; const double q = jmod(jmod(fbR, sn) + sn, sn); const int j = i32(std::floor(fbL + q)); const double f = jmod(q, 1), e = std::min(std::min(1.0, q / 200), (sn - q) / 200);
            const double y = (sl[j & M] + ((double)sl[(j + 1) & M] - sl[j & M]) * f) * e; z1 += (y - z1) * 0.6; wL = z1; d.put(z1); wR = d.get(700);
          }
        }
        if (!finite(wL + wR)) wL = wR = 0;
        cl = wL * wlev + lo; cr = wR * wlev + lo; vis += (std::fabs(cl) - vis) * 0.002;
      }
      const double l = pl + (cl - pl) * ph, r = pr + (cr - pr) * ph; aL += (l - aL) * tn; aR += (r - aR) * tn;
      oL[i] = (float)(Lib::tanh(iL[i] * dl + aL * wl) * level); oR[i] = (float)(Lib::tanh(iR[i] * dl + aR * wl) * level);
    }
  }
};
Define<Lib, Dusk> reg("dusk");

}  // namespace
}  // namespace hw
}  // namespace wa

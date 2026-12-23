// Petri (src/petri.js): eleven granular rhythm algorithms on a ten-second record of the input.
// Smudge (src/smudge.js): two effect slots of sixteen kinds, and eight pads that loop what just went by.
#include "hw.h"

namespace wa {
namespace hw {
namespace {

using DL = std::vector<double>;
const std::vector<std::vector<DL>> PR = {
  {{1, 2}, {0.5, 1}, {1, 2, 0.5}, {2, 0.5}}, {{1}, {1, 0.5}, {1, 2}, {-1, 1}}, {{1, 1.5}, {1, 0.5}, {0.5, 2}, {2, 1}}, {{1, 1}, {1, 0.5}, {0.5, 0.5}, {1, 2, 0.5}}, {{1}, {0.5}, {2, 1}, {-1}}, {{1}, {1, 0.5}, {1, 2}, {-1, 1}},
  {{1}, {1, 0.5}, {2, 1}, {-1, 1}}, {{2, 1}, {0.5, 1}, {2, 0.5}, {-1, 2}}, {{1, 1.5, 2}, {1, 0.75, 0.5}, {1, 1.25, 1.5, 2}, {0.5, 1, 1.5}}, {{1}}, {{1, 2}, {1, 0.5}, {0.5, 2}, {-1, 0.5}}};
const double PAT[4][4] = {{1, 2, 3, 4}, {1.5, 3, 4, 6}, {1, 1.5, 2.5, 4}, {0.5, 1, 3, 3.5}};
const double BT[6] = {0.25, 0.5, 0.75, 1, 2, 4};

struct Petri : Core {
  Lib& L; const double sr;
  double algo = 0, vari = 0, act = 0.5, rep = 0.4, shape = 0.5, time = 1, cut = 6000, res = 0.1, mdep = 0.1, mrate = 0.3, space = 0.3, room = 1, mix = 0.45, hold = 0, bpm = 120, level = 1;
  Fields S{F_(algo), F_(vari), F_(act), F_(rep), F_(shape), F_(time), F_(cut), F_(res), F_(mdep), F_(mrate), F_(space), F_(room), F_(mix), F_(hold), F_(bpm), F_(level)};
  struct Grain { bool on = false; double n = 0, i = 0, p = 0, r = 0, dr = 0, a = 0, pan = 0, l = 0, q = 0, d = 0; };
  struct Opt { double delay, glide, start; };
  struct Pend { double at, m, a; };
  int N, A; std::vector<float> bl, br; Grain G[36]; SVF fl, fr; Space sp;
  double w = 0, cnt = 0, beat = 0, env = 0, slow = 0, lastOn = 0, marks[4] = {0, 0, 0, 0}, lp = 0, held = 0, tun = 0, tunT = 0, seq[8] = {0, 1, 2, 3, 1, 0, 3, 2}, duck = 1, dT = 1, k = 0; std::vector<Pend> pend;
  explicit Petri(Lib& l) : L(l), sr(l.sr), fl(&l), fr(&l), sp(&l) { N = 1 << (int)std::ceil(std::log2(sr * 10)); A = N - 1; bl.assign(N, 0.0f); br.assign(N, 0.0f); pend.reserve(64); }
  const DL& rsOf(int al) const { const auto& R = PR[al]; const int v = (int)vari; return v >= 0 && v < (int)R.size() ? R[v] : R[0]; }
  void grain(double back, double len, double rate, double amp, double pan) { grain(back, len, rate, amp, pan, Opt{0, 0, 0}); }
  void grain(double back, double len, double rate, double amp, double pan, Opt o) {
    Grain* g = nullptr; for (auto& x : G) if (!x.on) { g = &x; break; } if (!g) return;
    g->on = true; g->n = std::max(64, i32(len)); g->i = 0; const double need = std::max(0.0, (std::fabs(rate) > 1 || rate < 0 ? (rate > 0 ? (rate - 1) * g->n : 0) : 0));
    g->p = w - std::max(back, need + 8) + N * 4.0; if (rate < 0) g->p = w - std::min(back, 8.0) + N * 4.0 - (truthy(o.start) ? o.start : 0);
    g->r = rate; g->dr = truthy(o.glide) ? o.glide : 0; g->a = amp; g->pan = pan; g->l = std::cos((pan + 1) * PI / 4) * 1.3; g->q = std::sin((pan + 1) * PI / 4) * 1.3; g->d = i32(o.delay);
  }
  double pick(const DL& a) { return a[std::min((int)a.size() - 1, i32(L.rnd() * a.size()))]; }
  double pn(double x) { return (L.rnd() * 2 - 1) * x; }
  void tick(double T) {
    const double a = act, rp = rep; const int al = std::max(0, std::min(10, (int)algo)); const DL& rs = rsOf(al); const double n = cnt++; duck = 1;
    switch (al) {
      case 0: if (std::fmod(n, 4) == 0) { const double c = 1 + jround(a * 3); for (int i = 0; i < c; i++) { const double r = rs[i % rs.size()], len = T * (i % 2 ? 1 : 2); for (int q = 0; q <= jround(rp * 3); q++) { const double pp = pn(0.8); grain(T * (1 + i), len, r, 0.75 / std::sqrt(c) * std::pow(0.7, q), pp, {q * T + i * T * 0.5, 0, 0}); } } } break;
      case 1: if (std::fmod(n, 2) == 0 && L.rnd() < 0.35 + a * 0.65) { const int si = i32(std::fmod(n / 2, 8)); const double q = seq[si]; if (L.rnd() > rp) seq[si] = i32(L.rnd() * 8); const double r = pick(rs); grain(T * 0.5 * (q + 1), T * 0.5, r, 0.85, (std::fmod(n, 4) != 0 ? 0.5 : -0.5)); } break;
      case 2: if (std::fmod(n, 4) == 0 || (a > 0.6 && std::fmod(n, 4) == 2)) { const double r1 = rs.size() > 1 ? rs[1] : NAN; for (int q = 0; q <= rp * 3; q++) { const double pp = pn(0.7); grain(T, T * (1 + a), rs[0], 0.7 * std::pow(0.65, q), pp, {q * T, (r1 - rs[0]) / (T * (1 + a)), 0}); } } break;
      case 4: if (std::fmod(n, 4) == 0 && (env > 0.02) && --tunT <= 0) { tun = w; tunT = 1 + jround(rp * 14); } break;
      case 6: if (std::fmod(n, 4) == 0 && L.rnd() < 0.25 + a * 0.75) { const double q = 2 + i32(L.rnd() * (2 + rp * 5)), len = T / std::pow(2.0, 1 + i32(L.rnd() * 2)); const double r = pick(rs); for (int i = 0; i < q; i++) grain(len * 1.05, len, r, 0.85 * std::pow(0.88, i), i % 2 ? 0.6 : -0.6, {i * len, 0, 0}); } break;
      case 7: if (L.rnd() < a * 0.55) { const double q = 1 + i32(L.rnd() * (1 + rp * 5)), len = T * 0.25 / (1 + i32(L.rnd() * 2)); for (int i = 0; i < q; i++) { const double back = T * (0.25 + L.rnd() * 0.5); const double r = pick(rs); const double pp = pn(0.9); grain(back, len, r, 0.95, pp, {i * len, 0, 0}); } duck = 1 - a * 0.7; } break;
      case 8: { const double st = a > 0.66 ? 1 : a > 0.33 ? 2 : 4; if (std::fmod(n, st) == 0) { const double r = rs[i32(std::fmod(n / st, (double)rs.size()))]; for (int q = 0; q <= rp * 2; q++) grain(T * 0.6, T * st * 0.25 * 1.05, r, 0.8 * std::pow(0.5, q), (std::fmod(n / st, 2) != 0 ? 0.5 : -0.5), {q * T, 0, 0}); } break; }
      default: break;
    }
  }
  void set(const J& o) override { S.assign(o); const int r = std::max(0, std::min(3, (int)room)); const double SZ[4] = {0.25, 0.5, 0.75, 0.97}, DM[4] = {0.3, 0.35, 0.45, 0.55}; sp.set(0.3, 0, SZ[r], DM[r], NAN); }
  bool msg(std::string& s) override {
    std::string g = "["; int c = 0; char b[160];
    for (auto& x : G) if (x.on && x.d <= 0) { if (c == 24) break; snprintf(b, 160, "%s[%.6g,%.6g,%.6g,%.6g]", c ? "," : "", x.i / x.n, x.pan, x.r, x.a); g += b; c++; }
    Obj(s).raw("g", g + "]").num("env", env).done(); return true;
  }
  void on(const J&) override { beat = 0; }
  void render(float* oL, float* oR, int a, int b, const float* iL, const float* iR, const float*, std::vector<float*>*) override {
    const double T = BT[std::max(0, std::min(5, (int)time))] * 60 / bpm * sr, q = T / 4, mxd = std::cos(mix * PI / 2), mxw = std::sin(mix * PI / 2) * 1.25, at = std::max(0.01, shape < 0.5 ? shape * 0.96 + 0.02 : 0.5),
                 rl = std::max(0.03, shape < 0.5 ? 1 - at : (1 - shape * 0.98 + 0.01 > 0.5 ? 0.5 : 1 - shape + 0.02));
    const int vi = std::max(0, std::min(3, (int)vari)); const double* tp = PAT[vi]; const DL& rs10 = PR[10][vi];
    for (int i = a; i < b; i++) {
      const double x = iL[i], y = iR[i], m = std::fabs(x) + std::fabs(y); env += (m - env) * (m > env ? 0.01 : 0.0003); slow += (m - slow) * 0.0006;
      if (env > slow * 1.9 + 0.02 && w - lastOn > sr * 0.09) {
        lastOn = w; for (int j = 3; j > 0; j--) marks[j] = marks[j - 1]; marks[0] = w;
        if (algo == 5) { const double c = 1 + jround(rep * 6), g = q * (act > 0.5 ? 1 : 2); for (int n = 1; n <= c; n++) pend.push_back({w + n * g, std::fmod(n, 1 + jround(act * 3)), std::pow(0.78, n)}); }
      }
      double l = 0, r = 0; if (!truthy(hold)) { bl[i32(w) & A] = (float)Lib::tanh(x); br[i32(w) & A] = (float)Lib::tanh(y); w++; held = 0; } else held++;
      if (--beat <= 0) { beat += q; if (beat <= 0) beat = q; tick(T); }
      if (!pend.empty() && pend[0].at <= w) {
        const Pend p = pend.front(); pend.erase(pend.begin()); const double mk0 = marks[(int)p.m], mk = truthy(mk0) ? mk0 : marks[0]; const DL& rr = PR[5][vi]; const double pp = pn(0.8);
        grain(w - mk + sr * 0.01, q * 2, rr[(int)std::fmod(p.m, (double)rr.size())], 0.85 * p.a, pp); if (pend.size() > 24) pend.resize(24);
      }
      if (algo == 3 && --dT <= 0) { dT = sr * (0.09 - act * 0.075) * (0.6 + L.rnd() * 0.8); const DL& rr = PR[3][vi]; const double len = sr * (0.08 + rep * 0.45) * (0.7 + L.rnd() * 0.6); const double back = len + L.rnd() * sr * (0.15 + rep * 1.4); const double r_ = pick(rr); const double pp = pn(0.95); grain(back, len, r_, 0.42, pp); }
      if (algo == 4 && truthy(tun) && --dT <= 0) { const double len = sr * (0.05 + (1 - act) * 0.25); dT = len * 0.5; const DL& rr = PR[4][vi]; const double r_ = rr[(int)std::fmod(k++, (double)rr.size())]; grain(w - tun + len, len, r_, 0.6, std::sin(k * 0.7) * 0.7, {0, 0, w - tun}); }
      for (auto& g : G) {
        if (!g.on) continue; if (g.d > 0) { g.d--; continue; }
        const double u = g.i / g.n, e = u < at ? u / at : u > 1 - rl ? (1 - u) / rl : 1, j = std::floor(g.p), f = g.p - j; const int J0 = i32(j), c = J0 & A, d = (J0 + 1) & A; const double h = e * e * (3 - 2 * e) * g.a;
        const double vl = bl[c] + ((double)bl[d] - bl[c]) * f, vr = br[c] + ((double)br[d] - br[c]) * f; l += (vl * 0.7 + vr * 0.3) * h * g.l; r += (vr * 0.7 + vl * 0.3) * h * g.q; g.r += g.dr; g.p += g.r; if (++g.i >= g.n) g.on = false;
      }
      if (algo >= 9) {
        const double n = 1 + jround(act * 3); const bool W = algo == 10; const int Ti = i32(T); const double hp = std::fmod(held, Ti), o = truthy(hold) ? hp - Ti : 0, he = truthy(hold) ? std::min(std::min(1.0, hp / 400), (T - hp) / 400) : 1;
        for (int t = 0; t < n; t++) {
          const double D = tp[t] * T * 0.5, ph = W ? std::fmod(std::fmod((w + held) * (1 - rs10[t % rs10.size()] * 0.9) / (sr * 0.12), 1) + 1, 1) : 0, D1 = D + ph * sr * 0.12; const int c = i32(w - 1 + o - i32(D1)) & A; double v = (bl[c] + (double)br[c]) * 0.5;
          if (W) { const double D2 = D + std::fmod(ph + 0.5, 1) * sr * 0.12; const int c2 = i32(w - 1 + o - i32(D2)) & A; const double wn = std::sin(PI * ph); v = v * wn * wn + (bl[c2] + (double)br[c2]) * 0.5 * (1 - wn * wn); }
          const double p = t % 2 ? 0.75 : 0.25, g = 0.8 * std::pow(0.82, t) * he; l += v * g * (1 - p) * 1.4; r += v * g * p * 1.4;
        }
        if (!truthy(hold) && rep > 0.02) { const double z = Lib::tanh((l + r) * 0.5) * rep * 0.8; const int c = i32(w - 1) & A; bl[c] = (float)(bl[c] + z); br[c] = (float)(br[c] + z); }
      }
      if ((i & 15) == 0) { lp += 16 * mrate / sr; if (lp >= 1) lp -= 1; const double c = jmin(12000.0, cut * std::pow(2.0, L.sin(lp) * mdep * 2.5)), Q = 0.65 + res * res * 7; fl.set(c, Q); fr.set(c, Q); }
      l = fl.run(Lib::tanh(l)); r = fr.run(Lib::tanh(r)); sp.run(0, 0, (l + r) * 0.5 * space); l += sp.oL * 1.1; r += sp.oR * 1.1;
      oL[i] = (float)(Lib::tanh(x * mxd * duck + l * mxw) * level); oR[i] = (float)(Lib::tanh(y * mxd * duck + r * mxw) * level);
    }
  }
};
Define<Lib, Petri> regPetri("petri");

struct Smudge : Core {
  Lib& L; const double sr;
  double a = 3, a1 = 0.5, a2 = 0.2, a3 = 0.3, b = 1, b1 = 0.8, b2 = 0.2, b3 = 0.2, bus = 0, gate = 1, pads = 0.8, inl = 1, mix = 1, level = 1, bpm = 120, root = 0;
  Fields S{F_(a), F_(a1), F_(a2), F_(a3), F_(b), F_(b1), F_(b2), F_(b3), F_(bus), F_(gate), F_(pads), F_(inl), F_(mix), F_(level), F_(bpm), F_(root)};
  struct Pad { double n = 0, on = 0, p = 0, r = 1, g = 0, arm = 0, bars = NAN; std::vector<float> l, q; };
  struct Slot {
    Smudge* M; SVF f[2], h[2]; Delay dl[2]; Space sp; double ph = 0, q2 = 0, env = 0, hold = 0, hl = 0, hr = 0, cr = 0, pos = 0, lw = 0, dt, on = 0, sc = 0, so = 0, dph = 0, z[4] = {0, 0, 0, 0}; int tick = 0; double o[2] = {0, 0};
    explicit Slot(Smudge* m) : M(m), f{SVF(&m->L), SVF(&m->L)}, h{SVF(&m->L), SVF(&m->L)}, dl{Delay(&m->L, 3), Delay(&m->L, 3)}, sp(&m->L) { dt = 0.3 * m->sr; }
    const double* run(double t, double x, double y, double a, double b, double c) {
      Lib& L = M->L; const double sr = M->sr, bpm = M->bpm; tick = (tick + 1) & 31; const bool k = tick == 0;
      switch ((int)t) {
        case 1: { if (k) { const double fc = 60 * std::pow(200.0, a), q = 0.7 + b * b * 7; f[0].set(fc, q); f[1].set(fc, q); } const double d = 1 + c * 7, g = 1 / std::sqrt(d); x = f[0].run(Lib::tanh(x * d) * g); y = f[1].run(Lib::tanh(y * d) * g); break; }
        case 2: { if (k) { f[0].set(250, 0.6); f[1].set(250, 0.6); h[0].set(2800, 0.6); h[1].set(2800, 0.6); } const double l1 = f[0].run(x), l2 = f[1].run(y); h[0].run(x - l1); h[1].run(y - l2); const double m1 = x - l1 - h[0].hp, m2 = y - l2 - h[1].hp, A = a * a * 2.4, B = b * b * 2.4, C = c * c * 2.4; x = l1 * A + m1 * B + h[0].hp * C; y = l2 * A + m2 * B + h[1].hp * C; break; }
        case 3: {
          if (k) { f[0].set(6500 - a * 3000, 0.7); f[1].set(6500 - a * 3000, 0.7); h[0].set(90 + a * 90, 0.7); h[1].set(90 + a * 90, 0.7); }
          const double m = (std::fabs(x) + std::fabs(y)) * 0.5; env += (m - env) * (m > env ? 0.003 : 0.0002); const double g = 1 / (1 + a * 5 * env) * (1 + a * 0.9); ph += 0.55 / sr; if (ph >= 1) ph -= 1;
          const double wd = (0.004 + 0.0035 * c * c * (L.sin(ph) + 0.3 * L.sin(ph * 7))) * sr; dl[0].put(x * g); dl[1].put(y * g); x = dl[0].get(wd); y = dl[1].get(wd);
          if (L.rnd() < b * b * 0.0009) { const double r1 = L.rnd(); const double r2 = L.rnd(); cr = (0.2 + r1 * 0.5) * (r2 > 0.5 ? 1 : -1); } cr *= 0.72; const double ns = (cr * 0.35 + L.noise() * 0.006) * b;
          x = f[0].run(x + ns); y = f[1].run(y + ns * 0.8); h[0].run(x); h[1].run(y); x = Lib::tanh(h[0].hp * 1.2); y = Lib::tanh(h[1].hp * 1.2); break;
        }
        case 4: { hold -= 1; if (hold <= 0) { hold += 1 + b * b * 18; const double s = std::pow(2.0, 14 - a * 10.5); hl = jround(x * s) / s; hr = jround(y * s) / s; } if (k) { const double fc = 11000 - c * 8500; f[0].set(fc, 0.7); f[1].set(fc, 0.7); } x = f[0].run(Lib::tanh(hl * (1 + c * 1.5))); y = f[1].run(Lib::tanh(hr * (1 + c * 1.5))); break; }
        case 5: { ph += 0.7 / sr; if (ph >= 1) ph -= 1; q2 += 6.3 / sr; if (q2 >= 1) q2 -= 1; const double wd = (0.006 + b * (0.0035 * L.sin(ph) + 0.0004 * L.sin(q2))) * sr; dl[0].put(x); dl[1].put(y); x = dl[0].get(wd); y = dl[1].get(wd * 1.003);
          if (k) { const double fc = 12000 - a * 9000; f[0].set(fc, 0.75); f[1].set(fc, 0.75); } const double d = 1 + c * 5; const double ns = L.noise() * a * 0.004; x = f[0].run(Lib::tanh(x * d) / std::sqrt(d) + ns); y = f[1].run(Lib::tanh(y * d) / std::sqrt(d) + ns); break; }
        case 6: {
          if (c > 0.5) { static constexpr double DV[5] = {0.125, 0.25, 0.5, 1, 2}; const double n = std::max(500.0, jround(60 / bpm * sr * DV[std::min(4, i32(a * 5))]));
            if (!truthy(on)) { on = 1; lw = 0; pos = 0; }
            if (lw < n) { dl[0].put(x); dl[1].put(y); lw++; }
            else { static constexpr double SP[7] = {-1, -0.5, 0.5, 1, 1, 1.5, 2}; const double s = SP[std::max(0, std::min(6, (int)jround(b * 6)))], bk = n - 1 - pos; const double e = std::min(std::min(1.0, pos / 60), (n - pos) / 60); x = dl[0].get(std::max(0.0, bk)) * e; y = dl[1].get(std::max(0.0, bk)) * e; pos += s; if (pos >= n) pos -= n; if (pos < 0) pos += n; }
          } else on = 0;
          break;
        }
        case 7: { const double n = jround(60 / bpm * sr / 4 / (c > 0.6 ? 2 : 1)); dl[0].put(x); dl[1].put(y); if (--sc <= 0) { sc = n; if (L.rnd() < a) so = (1 + i32(L.rnd() * (1 + b * 6))) * n; else so = 0; } if (truthy(so)) { const double e = std::min(std::min(1.0, (n - sc) / 80), sc / 80); x = dl[0].get(so) * e; y = dl[1].get(so) * e; } break; }
        case 8: { static constexpr double DV[4] = {4, 2, 1, 0.5}; ph += bpm / 60 / DV[std::min(3, i32(b * 4))] / sr; if (ph >= 1) { ph -= 1; dph = 0; } dph += a * ph * 0.9; dl[0].put(x); dl[1].put(y); const double lim = sr * 2.5; const double e = std::min(std::min(1.0, ph * 60), (1 - ph) * 60);
          x = dl[0].get(std::min(lim, dph)) * e; y = dl[1].get(std::min(lim, dph)) * e; if (k) { const double fc = 9000 * std::pow(0.08, ph * c); f[0].set(fc, 0.8); f[1].set(fc, 0.8); } x = f[0].run(x); y = f[1].run(y); break; }
        case 9: case 10: {
          static constexpr double DV[6] = {0.25, 0.375, 0.5, 0.75, 1, 1.5}; const bool nine = (int)t == 9; const double T = nine ? (0.05 + a * a * 0.9) * sr : 60 / bpm * DV[std::min(5, i32(a * 6))] * sr; dt += (T - dt) * (nine ? 0.0002 : 0.001); if (nine) { ph += 0.4 / sr; if (ph >= 1) ph -= 1; }
          const double D = dt * (1 + (nine ? 0.0025 * L.sin(ph) : 0)), d1 = dl[0].get(D), d2 = dl[1].get(D); const double lpf = nine ? 0.22 : 0.6; z[0] += (d1 - z[0]) * lpf; z[1] += (d2 - z[1]) * lpf; z[2] += (z[0] - z[2]) * 0.02; z[3] += (z[1] - z[3]) * 0.02;
          dl[0].put(Lib::tanh(x + (z[1] - z[3]) * b * 0.95)); dl[1].put(Lib::tanh(y * 0.6 + (z[0] - z[2]) * b * 0.95)); x += (z[0] - z[2]) * c * 1.2; y += (z[1] - z[3]) * c * 1.2; break;
        }
        case 11: { static constexpr int PT[5] = {0b1010101010101010, 0b1110111011101110, 0b1011010110110101, 0b1001001000100100, 0b1101101011011010}; const int pt = PT[std::min(4, i32(a * 5))], s = i32(std::floor(M->stT * (c > 0.6 ? 2 : c < 0.3 ? 0.5 : 1))) & 15; const double g = ((pt >> (15 - s)) & 1) ? 1 : 1 - b; env += (g - env) * 0.006; x *= env; y *= env; break; }
        case 12: { ph += (0.1 + b * b * 4) / sr; if (ph >= 1) ph -= 1; const double m = (x + y) * 0.5; dl[0].put(m); const double d1 = dl[0].get((0.008 + 0.005 * a * L.sin(ph)) * sr), d2 = dl[0].get((0.011 + 0.005 * a * L.sin(ph + 0.3)) * sr); x = x * (1 - c * 0.4) + d1 * c; y = y * (1 - c * 0.4) + d2 * c; break; }
        case 13: { if (k) sp.set(0.3, 0, a, 0.7 - b * 0.55, NAN); sp.run(0, 0, (x + y) * 0.5); x = x * (1 - c * 0.5) + sp.oL * c * 1.2; y = y * (1 - c * 0.5) + sp.oR * c * 1.2; break; }
        case 14: { static constexpr double IV[5] = {0, 7, 12, 19, 24}; const double mi = 36 + M->root + IV[std::min(4, i32(a * 5))], n = sr / Lib::mtof(mi); const double d1 = dl[0].get(n - 1), g = 0.8 + b * 0.185; z[0] += (d1 - z[0]) * 0.4; const double m = (x + y) * 0.5; dl[0].put(Lib::tanh(m * 0.35 + z[0] * g)); x = x * (1 - c * 0.6) + z[0] * c; y = y * (1 - c * 0.6) + z[0] * c; break; }
        case 15: { const double m = std::max(std::fabs(x), std::fabs(y)); env += (m - env) * (m > env ? 0.02 * (1 - b * 0.95) + 0.0005 : 0.0002); const double th = 0.4 - a * 0.34, g = (env > th ? std::pow(th / env, 0.75) : 1) * (1 + a * 2) * (0.4 + c * 0.9); x = Lib::tanh(x * g); y = Lib::tanh(y * g); break; }
        default: break;
      }
      o[0] = x; o[1] = y; return o;
    }
  };
  int max_, N, A; std::vector<float> rl, rr; Pad P[8]; double w = 0, bar = 0, step = 0, stT = 0, mute = 1; Slot A1, B1;
  explicit Smudge(Lib& l) : L(l), sr(l.sr), A1(this), B1(this) { max_ = (int)std::floor(sr * 9); N = 1 << (int)std::ceil(std::log2(sr * 9)); A = N - 1; rl.assign(N, 0.0f); rr.assign(N, 0.0f); }
  void set(const J& o) override { S.assign(o); }
  bool msg(std::string& s) override { double v[8]; for (int i = 0; i < 8; i++) { const Pad& p = P[i]; v[i] = truthy(p.n) ? (truthy(p.on) ? 1 + p.p / p.n : 0.5) : 0; } Obj(s).arr("pads", v, 8).done(); return true; }
  void on(const J& e) override {
    if (e.has("st") && e["st"].t != J::Null) {
      const double st = e["st"].num(NAN); stT = st; bar = std::fmod(st, 16);
      if (std::fmod(st, 16) == 0) for (auto& p : P) { if (truthy(p.arm)) { p.on = p.arm > 0 ? 1 : 0; p.arm = 0; p.p = p.r < 0 ? p.n - 1 : 0; } else if (truthy(p.on) && truthy(p.n) && std::fmod(st / 16, p.bars) == 0 && std::fabs(p.r) == 1) p.p = p.r < 0 ? p.n - 1 : 0; }
      return;
    }
    const int pi = (int)e["pad"].num(-1); if (!e["pad"].isNum() || pi < 0 || pi > 7) return; Pad& p = P[pi];
    const double grab = e["grab"].num(NAN);
    if (truthy(grab)) { const int n = (int)std::min((double)max_, jround(grab * sr)); if (p.l.empty()) p.l.assign(max_, 0.0f); if (p.q.empty()) p.q.assign(max_, 0.0f);
      for (int i = 0; i < n; i++) { const int j = i32(w - n + i) & A; const double f = std::min(std::min(1.0, i / 100.0), (n - i) / 100.0); p.l[i] = (float)(rl[j] * f); p.q[i] = (float)(rr[j] * f); }
      p.n = n; const double bs = e["bars"].num(NAN); p.bars = truthy(bs) ? bs : 1; p.r = 1; p.p = 0; }
    if (e.has("on") && e["on"].t != J::Null && truthy(p.n)) { const double on = jval(e["on"]); if (truthy(e["now"].num(NAN))) { p.on = on; p.p = 0; } else p.arm = truthy(on) ? 1 : -1; }
    if (e.has("rate") && e["rate"].t != J::Null) p.r = jval(e["rate"]);
    if (truthy(e["clear"].num(NAN))) { p.n = 0; p.on = 0; }
  }
  void render(float* oL, float* oR, int a_, int b_, const float* iL, const float* iR, const float*, std::vector<float*>*) override {
    const double gs = bpm / 60 * 4 / sr;
    for (int i = a_; i < b_; i++) {
      stT += gs; const double x = iL[i], y = iR[i]; rl[i32(w) & A] = (float)x; rr[i32(w) & A] = (float)y; w++; mute += (inl - mute) * 0.002; double l = x * mute, r = y * mute;
      for (auto& p : P) {
        p.g += ((truthy(p.on) ? 1 : 0) - p.g) * 0.003; if (p.g < 0.0005 || !truthy(p.n)) continue; const double jd = std::floor(p.p), f = p.p - jd; const int j = (int)jd, k = (int)std::min(p.n - 1, jd + 1);
        l += (p.l[j] + ((double)p.l[k] - p.l[j]) * f) * p.g * pads; r += (p.q[j] + ((double)p.q[k] - p.q[j]) * f) * p.g * pads; p.p += p.r; if (p.p >= p.n) p.p -= p.n; else if (p.p < 0) p.p += p.n;
      }
      double o1 = l, o2 = r; if (truthy(gate)) { const double* z = A1.run(a, l, r, a1, a2, a3); z = B1.run(b, z[0], z[1], b1, b2, b3); o1 = z[0]; o2 = z[1]; }
      oL[i] = (float)(Lib::tanh(l * (1 - mix) + o1 * mix) * level); oR[i] = (float)(Lib::tanh(r * (1 - mix) + o2 * mix) * level);
    }
  }
};
Define<Lib, Smudge> regSmudge("smudge");

}  // namespace
}  // namespace hw
}  // namespace wa

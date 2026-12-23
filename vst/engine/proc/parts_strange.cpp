// The workshop's stranger sources (src/partstrange.js): StrangeOsc, Noise, Undertone and Resonator.
#include <cstdio>
#include "parts.h"

namespace wa {
namespace parts {
namespace {

std::string arr(const double* x, int n, bool round2 = false) {
  std::string s = "["; char b[40]; for (int i = 0; i < n; i++) { const double v = round2 ? jround(x[i] * 100) / 100 : x[i]; if (std::isfinite(v)) snprintf(b, 40, "%s%.9g", i ? "," : "", v); else snprintf(b, 40, "%snull", i ? "," : ""); s += b; } return s + "]";
}
// JavaScript's shifts and bit operations on numbers
inline int32_t shr(double a, double b) { return i32(a) >> (((uint32_t)i32(b)) & 31); }

// ======================= STRANGE OSC =======================
struct StrangeOsc : Core {
  enum { VOCT, PUSH, ORDER, BEND, KICK, FREEZE };
  enum { OUT, Y, SLOW };
  enum { order, bend, speed, push, lock, tone, tune, level };
  Kit& L; int v; double sr, t = 48, p = 0, x[12] = {0}, s[33] = {0}, u[33] = {0}, hit = 1, gy[16] = {0}, gd[16], gt = 0; int gi = 0; uint8_t cellA[65] = {0}, cellB[65] = {0}; uint8_t *cell = cellA, *nx = cellB;
  double tt = 0, lp = 0, l2 = 0, dc = 0, d2 = 0; Delay d; double sl = 0, k = 0, f0 = 0, per = 1, cnt = 0, sp = 1, pz = 0, tc = 0, kk = NAN, fz = NAN; int kType, kOct;
  StrangeOsc(Kit& l, SMap& S, int v_) : L(l), v(v_), sr(l.sr), d(&l, 0.1) {
    seed(); for (auto& g : gd) g = 1; cell[32] = 1; cell[7 + (v * 5) % 20] = 1; kType = S.id("type"); kOct = S.id("oct");
  }
  void seed() { auto r = [this]() { return L.noise() * 0.1; }; x[0] = 1 + r(); x[1] = 0.6 + r(); x[2] = 20 + r(); x[3] = 0.1; x[4] = -0.5; x[5] = r(); x[6] = 0.3; x[7] = 0.4; x[8] = 0; }
  void ev(const std::string& pt, const Ev& e, SMap&) override {
    if (pt == "NOTE") { if (truthy(e.on)) { t = e.midi; hit = truthy(hit) ? hit : 0.5; } } else if (pt == "KICK") { if (truthy(e.on)) { hit = 1; kk = 1; } } else fz = e.on;
  }
  bool msg(Obj& o) override { std::string c; for (int i = 0; i < 65; i++) c += (char)('0' + cell[i]); o.raw("x", arr(x, 9)).raw("s", arr(s, 33)).raw("g", arr(gy, 16)).raw("c", "\"" + c + "\""); return true; }
  void steer(double y, double dd, double lk) {
    cnt++; if (y > 0 && pz <= 0) { per += (cnt - per) * 0.3; cnt = 0; const double want = 1 / dd, e = per / want; sp *= std::pow(Lib::clamp(e, 0.5, 2), 0.12 * lk); sp = Lib::clamp(sp, 0.05, 20); }
    if (cnt > 20000) { cnt = 0; seed(); } pz = y;
  }
  static double bb(int k, double t, double n) {
    switch (k) {
      case 0: return i32(t * (n + 1)) & shr(t, 5);
      case 1: return t * ((shr(t, 9) | shr(t, 13)) & i32(n * 3 + 7));
      case 2: return (double)(shr(t, 6) | i32(t) | shr(t, shr(t, 16))) * (n + 3) + (shr(t, 11) & 7);
      case 3: return t * (shr(t, 11) & shr(t, 8) & i32(63 + n * 8) & shr(t, 3));
      case 4: return (i32(t * (n + 2)) & shr(t, 4)) | (i32(t * 3) & shr(t, 7));
      case 5: return (i32(t) & shr(t, 4 + (i32(n) & 3))) ^ i32(t * (n + 1));
      case 6: return (i32(t * 9) & shr(t, 4)) | (i32(t * (n + 3)) & shr(t, 7)) | (i32(t * 3) & shr(t, 10));
      default: return t * (std::fmod((double)shr(t, 12), n + 3) + 1);
    }
  }
  void run(Ctx& C, int a, int b) override {
    static const int RULES[12] = {90, 30, 110, 150, 54, 73, 105, 45, 60, 22, 126, 182};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const float *vo = C.I[VOCT], *pu_ = C.I[PUSH], *orI = C.I[ORDER], *beI = C.I[BEND];
    const double od = Lib::clamp(V[order] + (orI ? orI[a] : 0)), bd = Lib::clamp(V[bend] + (beI ? beI[a] : 0)), dd = std::min(0.2, L.note(t + (truthy(S[kOct]) ? S[kOct] : 0) + V[tune] + (vo ? vo[a] * 36 : 0)) / sr);
    const double pu = V[push], evr = truthy(fz) ? 0 : V[speed] / sr, tn = L.lp1(V[tone] * 1.2); const int n = b - a;
    if (T == 0) {
      if (truthy(hit)) { const double c = 2 + bd * 28; for (int i = 1; i < 32; i++) s[i] += hit * std::exp(-std::pow((i - c) / 3, 2)) * 1.3; hit = 0; }
      const double dt = std::min(0.25, evr * n * 14), kq = 0.4 + od * 1.5, F1 = pu_ ? pu_[a] * pu * 0.3 : 0;
      for (int i = 1; i < 32; i++) { u[i] += dt * (kq * (s[i - 1] + s[i + 1] - 2 * s[i]) - s[i] * 0.03 - u[i] * 0.004 + (i == 9 ? F1 : 0)); if (truthy(evr)) u[i] += L.noise() * 0.0006; else u[i] += 0; }
      for (int i = 1; i < 32; i++) s[i] = Lib::clamp(s[i] + dt * u[i], -2, 2);
    }
    if (T == 8 && truthy(evr)) {
      k += V[speed] * n / sr * 6;
      while (k >= 1) { k -= 1; uint8_t *c = cell, *z = nx; const int R = RULES[std::min(11, i32(od * 12))]; int live = 0; for (int i = 0; i < 64; i++) { const int q = c[(i + 63) & 63] << 2 | c[i] << 1 | c[(i + 1) & 63]; z[i] = (R >> q) & 1; live += z[i]; } if (live < 2 || live > 62) z[i32(bd * 63)] ^= 1; cell = z; nx = c; }
      if (truthy(kk)) { kk = 0; for (int i = 0; i < 64; i++) cell[i] = L.rnd() < 0.2 + bd * 0.5 ? 1 : 0; }
    }
    for (int i = a; i < b; i++) {
      const double F0 = pu_ ? pu_[i] * pu * 2 : 0; double y = 0, z = 0; p += dd; const bool wrap = p >= 1; if (wrap) p -= 1;
      switch (T) {
        case 0: { const double q = p * 64, m = q < 32 ? q : 64 - q; const int j = (int)m; const double f = m - j; y = (s[j] + ((j + 1 <= 32 ? s[j + 1] : 0) - s[j]) * f) * (q < 32 ? 1 : -1) * 0.9; const double r = jmod(p + 0.33, 1) * 32; const int kk2 = (int)r; z = s[kk2] + (s[kk2 + 1] - s[kk2]) * (r - kk2); break; }
        case 1: {
          if (truthy(hit)) { x[9] = L.rnd(); hit = 0; } const double g = od * od * 1.6; double A = x[9], B = x[10], Cc = x[11]; const double sA = L.sin(B - A + 0.0), sB = L.sin(Cc - B), sC = L.sin(A - Cc), rb = 1 + jround(bd * 4) * 0.5, rc = 2 + jround(bd * 5);
          A += dd * (1 + g * sA + F0); B += dd * (rb + g * sB * 1.7); Cc += dd * (rc + g * sC * 2.3); x[9] = A - std::floor(A); x[10] = B - std::floor(B); x[11] = Cc - std::floor(Cc);
          y = (L.sin(x[9]) + L.sin(x[10]) * 0.55 * L.sin(x[11] * 1) + L.sin(x[11]) * 0.3) * 0.75; z = L.sin(x[9] + 0.25) * 0.8 + L.sin(x[10] + 0.25) * 0.3; break;
        }
        case 2: {
          if (truthy(hit)) { x[0] += hit * L.noise() * 5; hit = 0; } const double h = std::min(0.012, dd * 0.75 * sp * (1 - V[lock]) + dd * 0.75 * sp * V[lock]), rho = 26 + od * 50, be = 1.6 + bd * 1.8;
          for (int j = 0; j < 2; j++) { const double X = x[0], Yv = x[1], Z = x[2]; x[0] += 10 * (Yv - X) * h + F0 * 0.4; x[1] += (X * (rho - Z) - Yv) * h; x[2] += (X * Yv - be * Z) * h; }
          if (!(std::fabs(x[0]) < 300 && std::fabs(x[1]) < 300)) seed(); y = x[0] / 24; z = x[1] / 30; steer(y, dd, V[lock]); break;
        }
        case 3: {
          if (truthy(hit)) { x[3] += hit * L.noise() * 3; hit = 0; } const double h = std::min(0.09, dd * 3.1 * sp), c = 3 + od * 9, A = 0.1 + bd * 0.22;
          for (int j = 0; j < 2; j++) { const double X = x[3], Yv = x[4], Z = x[5]; x[3] += (-Yv - Z) * h + F0 * 0.15; x[4] += (X + A * Yv) * h; x[5] += (0.2 + Z * (X - c)) * h; }
          const double m = 1 / (c * 1.7); if (!(std::fabs(x[3]) < 60)) seed(); y = x[3] * m; z = x[4] * m; steer(y, dd, V[lock]); break;
        }
        case 4: {
          if (truthy(hit)) { x[6] += hit * L.noise() * 0.4; hit = 0; } const double h = std::min(0.07, dd * 1.5 * sp), al = 8.6 + od * 1.5, be = 14.87 - bd * 0.9;
          for (int j = 0; j < 2; j++) { const double X = x[6], Yv = x[7], Z = x[8], f = -0.714 * X + 0.5 * (-1.143 + 0.714) * (std::fabs(X + 1) - std::fabs(X - 1)); x[6] += al * (Yv - X - f) * h + F0 * 0.05; x[7] += (X - Yv + Z) * h; x[8] += -be * Yv * h; }
          if (!(std::fabs(x[6]) < 6)) { x[6] = 0.3; x[7] = 0; x[8] = 0; } y = x[6] / 2.7; z = x[7] * 1.8; steer(z, dd, V[lock]); break;
        }
        case 5: {
          if (truthy(kk)) { tt = 0; kk = 0; } tt += dd * 256; if (tt > 4e8) tt = 0; const double tq = i32(std::floor(tt + F0 * 200)), q = od * 7.99; const int kq = (int)q; const double m = jround(bd * 9);
          y = ((i32(bb(kq, tq, m)) & 255) - 128) / 140.0; z = ((i32(bb((kq + 1) & 7, tq, m)) & 255) - 128) / 140.0; break;
        }
        case 6: {
          const double r = 1.6 + bd * 1.4; double g = 1, q = p + F0 * 0.2, sm = 0, w = 0, G = 0; tc += evr * 0.2;
          for (int j = 0; j < 6 && dd * std::pow(r, j) < 0.4; j++) { const double vv = 1 - 4 * std::fabs(jmod(jmod(q + tc * j * 0.13 * (j & 1 ? 1 : -1), 1) + 1, 1) - 0.5); sm += vv * g; w += L.sin(q + 0.1 * j) * g; G += g; g *= 0.25 + od * 0.62; q *= jround(r * 2) / 2; }
          y = sm / G * 1.1; z = w / G; break;
        }
        case 7: {
          const int N = 3 + (int)jround(bd * 12); gt += dd * N * 1 / (truthy(gd[gi]) ? gd[gi] : 1);
          if (gt >= 1) {
            gt -= std::min(gt, 1.0); gi = (gi + 1) % N;
            if (!truthy(fz)) { const int kq = gi; const double st = od * od * 0.7 * std::min(1.0, V[speed] / 6); double vv = gy[kq] + L.noise() * st; if (truthy(hit)) vv += L.noise(); else vv += 0; if (vv > 1) vv = 2 - vv; if (vv < -1) vv = -2 - vv; gy[kq] = Lib::clamp(vv, -1, 1); gd[kq] = Lib::clamp(gd[kq] + L.noise() * st * (1 - V[lock]) * 0.6, 0.3, 2.2); if (gi == N - 1) hit = 0; }
          }
          const int kq = gi, m = (kq + 1) % N; y = gy[kq] + (gy[m] - gy[kq]) * gt + F0 * 0.4; z = gy[kq]; break;
        }
        case 8: { const double q = p * 64; const int j = (int)q; const uint8_t* c = cell; const double w = 0.15 + 0.5 * std::min(1.0, dd * 60), f = q - j, vv = c[j] ? 1 : -1, uu = c[(j + 63) & 63] ? 1 : -1; y = (f < w ? uu + (vv - uu) * f / w : vv) * 0.7 + F0 * 0.3; z = (c[(j * 3) & 63] ? 1 : -1) * 0.6; break; }
        case 9: {
          if (truthy(hit)) { x[0] = hit * 0.5; hit = 0; } const double D = 0.5 / dd, A = d.get(std::min(4000.0, D)), B = d.get(std::min(4000.0, D * (0.25 + bd * 0.7))), mu = 1.1 + od * od * 2.6;
          double vv = -L.sin(Lib::clamp(A + (B - A) * bd * 0.5, -4, 4) * mu * 0.25 + 0.02 * od) * 0.97 + F0 * 0.3 + x[0]; x[0] *= 0.98; l2 += (vv - l2) * (0.35 + od * 0.6); d.put(l2); y = l2 * 0.8; z = B * 0.8; break;
        }
      }
      dc += (y - dc) * 0.0009; d2 += (z - d2) * 0.0009; lp += (y - dc - lp) * tn; sl += (z - d2 - sl) * 0.0008;
      C.O[OUT][i] = (float)(Lib::tanh(lp * 1.1) * 0.55 * V[level]); C.O[Y][i] = (float)(Lib::tanh(z - d2) * 0.45 * V[level]); C.O[SLOW][i] = (float)Lib::clamp(sl * 6, -1, 1);
    }
  }
};
Reg rStrange("StrangeOsc", Def{{"VOCT", "PUSH", "ORDER", "BEND", "KICK", "FREEZE"}, {{"KICK", 4}, {"FREEZE", 5}}, {{"OUT", false}, {"Y", false}, {"SLOW", true}},
                                {"order", "bend", "speed", "push", "lock", "tone", "tune", "level"}, {},
                                [](Kit& L, SMap& S, int v, int) -> Core* { return new StrangeOsc(L, S, v); }});

// ======================= NOISE =======================
struct Noise : Core {
  enum { GATE, COLOR, DENS, VOCT, AM };
  enum { OUT, HI, LO, RND, DUST };
  enum { color, dens, move, rate, decay, width, drive, level };
  struct Pop { double e = 0, p = 0, d = 0.01, k = 0.99; };
  Kit& L; int side; double sr; Pink pk; double b = 0, x = 0.3, y0 = 0.1, y1 = 0.2; int reg = 1; double ph = 0, r = 0, lo = 0, hi = 0, t = 0, e = 0, rt = 0, rv = 0, du = 0; Wander w0, w1; SVF f1, f2; Pop pp[6]; double hp = 0, cl = 0, bu = 0, gt = NAN, on = NAN, rn = NAN; int kType;
  Noise(Kit& l, SMap& S, int side_) : L(l), side(side_), sr(l.sr), pk(&l), w0(&l, 0.23, Kit::hash(side_ + 3)), w1(&l, 0.9, 0.2), f1(&l), f2(&l) {
    for (int i = 0; i < 9 + (side > 0 ? 7 : 0); i++) L.rnd(); kType = S.id("type");
  }
  void ev(const std::string&, const Ev& ev, SMap&) override { gt = 1; if (truthy(ev.on)) e = 0.4 + 0.6 * ev.vel; on = ev.on; }
  bool msg(Obj& o) override { o.num("e", truthy(gt) ? e : 1).num("rv", rv); return true; }
  void run(Ctx& C, int a, int bb) override {
    static const double MUL[12] = {1, 1.1, 1, 2, 4, 1, 4, 1.2, 2.6, 1.3, 2.2, 1.8};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const float *coI = C.I[COLOR], *dnI = C.I[DENS], *voI = C.I[VOCT], *amI = C.I[AM];
    const double w = V[width], co = Lib::clamp(V[color] + (coI ? coI[a] : 0), -1, 1), dn = Lib::clamp(V[dens] + (dnI ? dnI[a] : 0)), mv = V[move], dc = std::exp(-3 / (V[decay] * sr)), vo = voI ? L.exp2(voI[a] * 3) : 1;
    const double g1 = w0.next(bb - a), g2 = w1.next(bb - a), lk = L.lp1(co < 0 ? 200 * L.exp2((1 + co) * 6.6) : 18000), hk = L.lp1(co > 0 ? 20 * L.exp2(co * 8) : 5), dr = 1 + V[drive] * V[drive] * 20, lv = V[level];
    if (T == 7) { f1.set(Lib::clamp((220 + dn * 900) * vo * L.exp2(g1 * 1.6 * (0.3 + mv) + side * 0.1 * w), 40, 9000), 3 + dn * 9); f2.set(Lib::clamp((600 + dn * 1700) * vo * L.exp2(g2 * mv * 1.3), 60, 12000), 5); }
    else if (T == 11) { static const double A[5] = {320, 500, 700, 450, 350}, B[5] = {2200, 1800, 1150, 850, 700}; const double f = mv * 3.99; const int j = (int)f; f1.set(Kit::mix(A[j], A[j + 1], f - j) * (1 + g2 * 0.05), 4); f2.set(Kit::mix(B[j], B[j + 1], f - j), 6); }
    for (int i = a; i < bb; i++) {
      double y = 0; const double n = L.noise();
      switch (T) {
        case 0: y = n * (0.35 + 0.3 * dn); break;
        case 1: y = pk.next() * (0.7 + dn * 0.6); break;
        case 2: b += (n - b * 0.02) * 0.09; y = b * (0.55 + dn * 0.4); break;
        case 3: { const double rr = 40 * L.exp2(dn * 8) / sr; if (L.rnd() < rr) { y = (n > 0 ? 1 : -1) * (0.35 + 0.65 * L.rnd()); } else y = 0; break; }
        case 4: { const double q = 1.05 + dn * 0.93; t += 0.15 + (co + 1) * 0.35; if (t >= 1) { t -= 1; const double z = std::fabs(y1 * q - y0 - 0.05); y0 = y1; y1 = z > 5 || z != z ? 0.2 : z; } y = y1 * 0.7; hp += (y - hp) * 0.003; y -= hp; break; }
        case 5: { ph += (60 * L.exp2(dn * 8)) * vo / sr; while (ph >= 1) { ph -= 1; const int lp = mv > 0.66 ? 6 : mv > 0.33 ? 9 : 1, bit = (reg ^ reg >> lp) & 1; reg = reg >> 1 | bit << 14; if (!reg) reg = 1; } y = reg & 1 ? 0.5 : -0.5; break; }
        case 6: {
          if (L.rnd() < (0.6 + dn * dn * 60) / sr) { const double r1 = L.rnd(); const double r2 = L.rnd(); cl = (0.2 + 0.8 * r1 * r2) * (n > 0 ? 1 : -1); }
          cl *= 0.72; b += (n - b * 0.03) * 0.03; ph = jmod(ph + 50 / sr, 1); const double pkv = pk.next(); y = cl * 0.9 + pkv * 0.05 * (0.4 + dn) + b * 0.04 + (L.sin(ph) + 0.4 * L.sin(ph * 3)) * mv * mv * 0.05; break;
        }
        case 7: { const double q = pk.next() * (0.7 + 0.6 * g1 * mv); f1.run(q); f2.run(q); y = (f1.bp * 0.55 + f2.bp * 0.22 * (0.6 + g2 * mv)) * 1.7; break; }
        case 8: {
          if (L.rnd() < 12 * L.exp2(dn * 6) / sr) { Pop& q = pp[(int)(L.rnd() * 6)]; const double s = L.rnd(); q.e = 0.15 + 0.5 * s * s; q.p = 0; q.d = (600 + 3200 * L.rnd() * (1.3 - mv)) / sr; q.k = std::exp(-1 / ((0.0015 + 0.008 * mv * L.rnd()) * sr)); }
          y = pk.next() * 0.06 * (0.3 + dn); for (auto& q : pp) if (q.e > 0.001) { q.p += q.d; q.e *= q.k; y += L.sin(q.p) * q.e; } break;
        }
        case 9: { const double f = 500 + 900 * g1 + 260 * g2; ph += Lib::clamp(std::fabs(f), 60, 2400) / sr; if (ph >= 1) ph -= 1; b += (n - b) * (0.15 + 0.3 * dn); y = b * (0.8 + 0.5 * g2) + L.sin(ph) * mv * mv * 0.18 * std::max(0.0, g1 + 0.4); y += L.rnd() < 9 / sr * dn ? n : 0; break; }
        case 10: { if (L.rnd() < (3 + dn * 40) / sr) bu = 0.3 + L.rnd() * 0.7; bu *= 1 - (0.0004 + (1 - mv) * 0.004); y = L.rnd() < 0.02 + bu * 0.5 ? n * (0.25 + bu) : 0; break; }
        case 11: { const double q = n * 0.5; f1.run(q); f2.run(q); y = f1.bp * 0.5 + f2.bp * 0.4 + q * 0.12 * dn; y *= 0.8 + 0.5 * g1; break; }
      }
      y *= MUL[T]; if (co < 0) { lo += (y - lo) * lk; y = lo * (1 - co * 1.3); } else if (co > 0.01) { lo += (y - lo) * hk; y = (y - lo) * (1 + co * 0.6); }
      if (amI) y *= 0.5 + amI[i]; if (truthy(gt)) { if (!truthy(on) || T != 7) e *= dc; y *= e; } y = Lib::tanh(y * dr) / std::pow(dr, 0.7) * lv; hi += (y - hi) * 0.25;
      C.O[OUT][i] = (float)y; C.O[HI][i] = (float)(y - hi); C.O[LO][i] = (float)hi;
      rt += V[rate] / sr; if (rt >= 1) { rt -= 1; rn = L.noise(); if (L.rnd() < 0.3 + dn * 0.6) du = 0.006 * sr; }
      rv += ((truthy(rn) ? rn : 0) - rv) * (mv > 0.02 ? L.co(mv * 0.3 / V[rate]) : 1); C.O[RND][i] = (float)rv; if (du > 0) du--; C.O[DUST][i] = du > 0 ? 1.0f : 0.0f;
    }
  }
};
Reg rNoise("Noise", Def{{"GATE", "COLOR", "DENS", "VOCT", "AM"}, {{"GATE", 0}}, {{"OUT", false}, {"HI", false}, {"LO", false}, {"RND", true}, {"DUST", true}},
                         {"color", "dens", "move", "rate", "decay", "width", "drive", "level"}, {},
                         [](Kit& L, SMap& S, int, int side) -> Core* { return new Noise(L, S, side); }});

// ======================= UNDERTONE =======================
struct Undertone : Core {
  enum { VOCT, IN, FM, CHORD, TILT };
  enum { OUT, S1, S2, S3, S4 };
  enum { tilt, shape, tone, fm, drift, glide, tune, level };
  Kit& L; double sr, m = 48, t = 48, p[4] = {0}; int n = 0; Wander w; double lp[2] = {0, 0}, z = 0, per = 200, cnt = 0, hz = 100, r = 0, e = 0, g[4] = {0.5, 0.5, 0.5, 0.5}, lo = 0, any = 0, up = NAN, f = NAN, D[4] = {NAN, NAN, NAN, NAN}; bool haveD = false;
  int kType, kOct, kd[4];
  Undertone(Kit& l, SMap& S, int v) : L(l), sr(l.sr), w(&l, 0.4, Kit::hash(v)) { kType = S.id("type"); kOct = S.id("oct"); kd[0] = S.id("d1"); kd[1] = S.id("d2"); kd[2] = S.id("d3"); kd[3] = S.id("d4"); }
  void ev(const std::string& pt, const Ev& e_, SMap&) override { if (!truthy(e_.on)) return; if (pt == "NOTE") { t = e_.midi; if (!truthy(any)) { any = 1; m = e_.midi; } } else n = (n + 1) % 8; }
  bool msg(Obj& o) override { o.raw("d", haveD ? arr(D, 4) : "null").raw("p", arr(p, 4, true)).raw("g", arr(g, 4)).num("hz", f); return true; }
  void run(Ctx& C, int a, int b) override {
    static const double SETS[8][4] = {{0, 0, 0, 0}, {1, 2, 3, 4}, {2, 3, 4, 6}, {1, 2, 4, 8}, {2, 3, 5, 8}, {4, 5, 6, 8}, {3, 4, 5, 7}, {1, 3, 5, 9}};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const float *x = C.I[IN], *tiI = C.I[TILT], *vo = C.I[VOCT], *fmI = C.I[FM];
    const double sh = V[shape], tn = L.lp1(V[tone]), gl = V[glide] > 0.005 ? L.co(0.004 + V[glide] * V[glide] * 0.5) : 1, dr = w.next(b - a) * V[drift] * 0.4, ti = V[tilt] + (tiI ? tiI[a] : 0);
    for (int k = 0; k < 4; k++) D[k] = n ? SETS[n][k] : S[kd[k]]; haveD = true; const double lv = V[level];
    if (T == 5) { r += (0.5 + sh * 14) * (b - a) / sr; if (r >= 4) r -= 4; }
    for (int k = 0; k < 4; k++) { double gg = L.exp2(ti * (1.5 - k) * -1.4); if (gg > 1.6) gg = 1.6; if (T == 5) gg *= i32(r) == k ? 1.7 : 0.12; g[k] += (gg - g[k]) * 0.05; }
    const double N4 = g[0] + g[1] + g[2] + g[3], mix = 0.85 / std::sqrt(N4 + 0.2);
    for (int i = a; i < b; i++) {
      m += (t - m) * gl; double fr = L.note(m + (truthy(S[kOct]) ? S[kOct] : 0) + V[tune] + dr + (vo ? vo[i] * 36 : 0));
      if (x) {
        const double u = x[i]; lo += (u - lo) * 0.08; cnt++;
        if (lo > 0.01 && !truthy(up)) { up = 1; if (cnt > 20) { const double q = cnt; if (std::fabs(q - per) < per * 0.3) per += (q - per) * 0.4; else per = q; } cnt = 0; } else if (lo < -0.01) up = 0;
        e += (std::fabs(u) * 2.4 - e) * (std::fabs(u) * 2.4 > e ? 0.01 : 0.0004); fr = sr / per;
      }
      f = fr; if (fmI) fr *= 1 + fmI[i] * V[fm] * V[fm] * 4; double sum = 0; const double am = x ? std::min(1.0, e) : 1;
      for (int k = 0; k < 4; k++) {
        double d = std::fabs(fr) / (truthy(D[k]) ? D[k] : 1) / sr; if (T == 6 && (k & 1)) d *= 1.5; if (d > 0.4) d = 0.4; double pp = p[k] + d; if (pp >= 1) pp -= 1; p[k] = pp; double y;
        switch (T) {
          case 1: y = Lib::sqr(pp, d, 0.5 - sh * 0.44) * (0.8 + sh * 0.5); break;
          case 2: case 5: y = Lib::sqr(pp, d, T == 5 ? 0.5 : 0.5 - sh * 0.4); break;
          case 3: y = L.sin(pp + L.sin(pp) * sh * sh * 0.5); break;
          default: y = Kit::mix(L.sin(pp) * 0.9, -Lib::saw(pp, d), 0.25 + sh * 0.75);
        }
        y *= am; C.O[S1 + k][i] = (float)(y * 0.4 * lv); sum += y * g[k];
      }
      lp[0] += (sum - lp[0]) * tn; lp[1] += (lp[0] - lp[1]) * tn; C.O[OUT][i] = (float)(Lib::tanh(lp[1] * mix) * 0.55 * lv);
    }
  }
};
Reg rUndertone("Undertone", Def{{"VOCT", "IN", "FM", "CHORD", "TILT"}, {{"CHORD", 3}}, {{"OUT", false}, {"S1", false}, {"S2", false}, {"S3", false}, {"S4", false}},
                                 {"tilt", "shape", "tone", "fm", "drift", "glide", "tune", "level"}, {},
                                 [](Kit& L, SMap& S, int v, int) -> Core* { return new Undertone(L, S, v); }});

// ======================= RESONATOR =======================
struct Resonator : Core {
  enum { VOCT, IN, STRIKE, DAMP, STRUCT, POS, MUTE };
  enum { OUT, HIT, ODD, EVEN };
  enum { struct_, decay, damp, pos, mallet, noise, in, width, tune, level };
  static constexpr int M = 16;
  Kit& L; int side; double sr, t = 48; Delay d[4]; double lp[8] = {0}, ap[8] = {0}, D[4] = {0}, A_[M] = {0}, B_[M] = {0}, G[M] = {0}, K[M] = {0}, H[M] = {0}, A[M] = {0};
  double n = 0, st = 0, m1 = 0, m2 = 0, age = 9, dc = 0, mu = 0, bow = 0, lx = 0, vel = 0, k = 0, e = 0, mt = NAN, held = NAN; int kType, kOct, kAuto;
  Resonator(Kit& l, SMap& S, int side_) : L(l), side(side_), sr(l.sr), d{Delay(&l, 0.06), Delay(&l, 0.06), Delay(&l, 0.06), Delay(&l, 0.06)} { kType = S.id("type"); kOct = S.id("oct"); kAuto = S.id("auto"); }
  void ev(const std::string& pt, const Ev& ev, SMap& S) override {
    if (pt == "MUTE") { mt = ev.on; return; }
    if (pt == "NOTE") { held = ev.on; if (truthy(ev.on)) { t = ev.midi; if (truthy(S[kAuto])) return; } }
    if (!truthy(ev.on)) return; st = 1; vel = 0.3 + 0.7 * ev.vel; age = 0; k = 0;
  }
  bool msg(Obj& o) override { o.num("e", e).raw("a", arr(A, 12)).num("age", age); return true; }
  void run(Ctx& C, int a, int b) override {
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const float *x = C.I[IN], *stI = C.I[STRUCT], *dmI = C.I[DAMP], *poI = C.I[POS], *vo = C.I[VOCT]; const int nn = b - a;
    const double str = Lib::clamp(V[struct_] + (stI ? stI[a] : 0)), dm = Lib::clamp(V[damp] + (dmI ? dmI[a] : 0)), po = Lib::clamp(V[pos] + (poI ? poI[a] : 0), 0.02, 0.98), dec = truthy(mt) ? 0.03 : V[decay];
    const bool modal = T > 3; const double inG = V[in] * V[in] * 1.5, ns = V[noise] * V[noise], soft = L.lp1(300 * L.exp2(V[mallet] * 5.6)); age += nn / sr;
    double m = t + (truthy(S[kOct]) ? S[kOct] : 0) + V[tune] + (vo ? vo[a] * 36 : 0); if (T == 4) m += str * 14 * std::exp(-age * 26); const double f0 = Lib::clamp(L.note(m), 18, 5000);
    if (modal && k <= 0) {
      k = 32; double R[16]; bool haveR = true;
      if (T == 4) { const double r[16] = {1, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501, 3.6, 3.652, 4.06, 4.154, 4.61, 4.83, 5.13, 5.55}; std::copy(r, r + 16, R); }
      else if (T == 5) { const double r[16] = {1, 3.99 - str * 1.23, 10.65 - str * 5.2, 18.5 - str * 9, 28, 38, 2.01, 5.1, 7.2, 13, 15.6, 22, 24, 31, 33, 41}; std::copy(r, r + 16, R); }
      else if (T == 6) { const double r[16] = {1, 1.31, 1.73, 2.13, 2.61, 2.77, 3.34, 3.79, 4.27, 4.6, 5.19, 5.71, 6.37, 6.92, 7.61, 8.5}; std::copy(r, r + 16, R); }
      else if (T == 7) { const double r[16] = {1, 1.42, 1.77, 2.31, 2.57, 3.24, 3.89, 4.11, 4.93, 5.4, 6.11, 6.93, 7.2, 8.1, 9.3, 10.1}; std::copy(r, r + 16, R); }
      else haveR = false;
      for (int q = 0; q < M; q++) {
        const double h = q + 1, r = haveR ? (T == 6 ? 1 + (R[q] - 1) * (0.6 + str) : T == 7 ? 1 + (R[q] - 1) * (0.8 + 0.5 * str) : R[q]) : std::pow(h, 0.55 + str * 1.1), f = f0 * r;
        const bool live = f < sr * 0.4 && f < 11000 && !(T == 5 && q > 5); const double g = L.tan(std::min(f, sr * 0.42));
        const double t60 = dec * (T == 5 ? 0.35 : T == 6 ? 0.22 : T == 7 ? 0.1 : T == 4 ? 0.35 : 0.6) / (1 + (r - 1) * (0.15 + dm * 2.2)), qq = std::max(0.6, PI * f * t60 / 6.9);
        G[q] = g; K[q] = 1 / qq; H[q] = 1 / (1 + g * (g + K[q])); A[q] = live ? std::fabs(L.sin(po * h * 0.5)) * std::pow(r, -0.35 - dm * 0.6) * (0.3 + 0.7 * V[mallet] + 0.7 * (1 - V[mallet]) / h) : 0;
      }
    }
    k -= nn; const double pan = side * V[width];
    for (int i = a; i < b; i++) {
      double h = 0;
      if (st > 0) { const double len = (0.0006 + (1 - V[mallet]) * 0.006) * sr; n++; if (n < len) { h = (0.5 - 0.5 * std::cos(6.283 * n / len)) * vel * 1.5; h += L.noise() * vel * V[mallet] * 0.7; } else { st = 0; n = 0; } }
      const double r = ns > 0.0001 && (truthy(held) || truthy(S[kAuto])) ? L.noise() * ns * (0.25 + 0.75 * vel) : 0; bow += (r - bow) * soft; m1 += (h - m1) * soft;
      const double ex = m1 + bow * 0.7 + (x ? x[i] * inG * (modal ? 0.22 : 1) : 0); C.O[HIT][i] = (float)(Lib::clamp(m1, -1, 1) * 0.4 * V[level]); double y = 0, od = 0, evn = 0;
      if (!modal) {
        const int N = T == 2 ? 4 : 1;
        for (int s = 0; s < N; s++) {
          static const double MULT[4] = {0, 1.5, 2, 3};
          const double ff = f0 * (s == 0 ? 1 : MULT[s] * (1 + (str - 0.3) * 0.03 * s) / (s == 3 ? 2 : 1)), lc = 1 - (0.05 + dm * dm * 0.88) * (T == 1 ? 1.08 : 1) * 0.92, P0 = sr / ff * (T == 3 ? 0.5 : 1);
          const double lag = (1 - lc) / lc + 1 + (T == 1 ? 2 * (1 + 0.55 * str) / (1 - 0.55 * str) : 0), Dd = std::max(2.0, P0 - lag); if (!truthy(D[s])) D[s] = Dd; D[s] += (Dd - D[s]) * 0.003; double z = d[s].get(D[s]);
          if (T == 1) for (int q = 0; q < 2; q++) { const double c = -0.55 * str, o = c * z + ap[q]; ap[q] = z - c * o; z = o; }
          lp[s] += (z - lp[s]) * lc; z = lp[s]; if (T == 0 && str > 0.02 && z > 0.12) z -= (z - 0.12) * str * 0.35; const double g = std::exp(-6.9 * (T == 3 ? 0.5 : 1) / (dec * ff));
          double u = s == 0 ? ex : ex * 0.12 + lx * 0.012 * (0.4 + str); if (T == 3) { u -= z * g * (1 - str * 0.2); d[s].put(Lib::tanh(u)); z = u; } else { d[s].put(Lib::tanh(u + z * g)); }
          const double ww = T == 3 ? z : z - d[s].get(D[s] * po) * 0.7; if (s & 1) evn += ww; else od += ww; y += ww * (s ? 0.6 * (1 + pan * (s & 1 ? 1 : -1)) : 1); if (s == 0) lx = z;
        }
        if (N == 1) { lp[6] += (y - lp[6]) * 0.12; od = lp[6]; evn = y - od; y += pan * (evn - od) * 0.3; } y *= 1.1;
      } else {
        for (int q = 0; q < M; q++) { if (!truthy(A[q])) continue; const double g = G[q], hp = (ex - (g + K[q]) * A_[q] - B_[q]) * H[q], bp = g * hp + A_[q], lpv = g * bp + B_[q]; A_[q] = g * hp + bp; B_[q] = g * bp + lpv; const double ww = bp * A[q]; if (q & 1) evn += ww; else od += ww; }
        y = (od * (1 - pan) + evn * (1 + pan)) * (T == 7 ? 5 : T == 6 ? 3.6 : T == 5 ? 5 : 3.4); od *= 3.4; evn *= 3.4; if (T == 4 && ns > 0.001) y += bow * std::min(1.0, std::fabs(A_[0]) * 4) * 2;
      }
      dc += (y - dc) * 0.001; y = Lib::tanh((y - dc) * 0.9) * 0.6 * V[level]; e += (std::fabs(y) - e) * 0.002; C.O[OUT][i] = (float)y; C.O[ODD][i] = (float)(Lib::tanh(od) * 0.55 * V[level]); C.O[EVEN][i] = (float)(Lib::tanh(evn) * 0.55 * V[level]);
    }
  }
};
Reg rResonator("Resonator", Def{{"VOCT", "IN", "STRIKE", "DAMP", "STRUCT", "POS", "MUTE"}, {{"STRIKE", 2}, {"MUTE", 6}}, {{"OUT", false}, {"HIT", false}, {"ODD", false}, {"EVEN", false}},
                                 {"struct", "decay", "damp", "pos", "mallet", "noise", "in", "width", "tune", "level"}, {},
                                 [](Kit& L, SMap& S, int, int side) -> Core* { return new Resonator(L, S, side); }});

}  // namespace
}  // namespace parts
}  // namespace wa

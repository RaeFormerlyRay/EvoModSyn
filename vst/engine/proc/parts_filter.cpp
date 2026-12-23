// The workshop's filters (src/partfilter.js): LowPass, HighPass, MultiFilter, Comb and FilterBank.
#include <cstdio>
#include "parts.h"

namespace wa {
namespace parts {
namespace {

std::string arr(const double* x, int n, bool round2 = false) {
  std::string s = "["; char b[40]; for (int i = 0; i < n; i++) { const double v = round2 ? jround(x[i] * 100) / 100 : x[i]; if (std::isfinite(v)) snprintf(b, 40, "%s%.9g", i ? "," : "", v); else snprintf(b, 40, "%snull", i ? "," : ""); s += b; } return s + "]";
}
inline double sgn(double x) { return x > 0 ? 1 : x < 0 ? -1 : x; }

// ======================= LOW PASS =======================
struct LowPass : Core {
  enum { IN, CUT, FM, RES, RETURN, PING };
  enum { OUT, BAND, SEND };
  enum { cut, res, env, drive, chr, slope, fm, key, ret, mix, level };
  Kit& L; double sr, t = 60, x1 = 0; Lad lad; K35 k35; Acid ac; Sv sv, s2; double lp = 0, y = 0, vc = 0, pg = 0, f = 1000, dc = 0, r = NAN, br = NAN, sw = NAN; int kType;
  LowPass(Kit& l, SMap& S) : L(l), sr(l.sr), lad(&l), k35(&l, false), ac(&l), sv(&l), s2(&l) { kType = S.id("type"); }
  void ev(const std::string& p, const Ev& e, SMap&) override { if (!truthy(e.on)) return; if (p == "NOTE") t = e.midi; else pg = 1; }
  bool msg(Obj& o) override { o.num("f", f).num("r", r); return true; }
  void run(Ctx& C, int a, int b) override {
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const double c = V[chr]; const float *x = C.I[IN], *cv = C.I[CUT], *fmI = C.I[FM], *rt = C.I[RETURN], *reI = C.I[RES];
    const double fk = V[fm] * V[fm] * 5, g = 0.8 + V[drive] * V[drive] * 14, amt = V[env] * std::fabs(V[env]), sl = V[slope] * 3; const int si = (int)sl; const double sf = sl - si, lv = V[level] * 1.3, mk = 1 / std::pow(g, 0.62);
    float *out = C.O[OUT], *band = C.O[BAND], *send = C.O[SEND];
    double rr = V[res] + (reI ? reI[a] : 0); rr = rr < 0 ? 0 : rr > 1.05 ? 1.05 : rr; r = rr; const bool fix = !cv && !fmI && T != 12 && T != 11; double fc = 0;
    lad.ota = T == 3 ? 1 + c * 1.6 : T == 4 ? 0.8 : T == 7 ? 1.4 + c * 2 : 0; lad.bias = T == 4 ? c * 0.55 : T == 7 ? 0.1 + c * 0.5 : 0; k35.clip = T == 2 ? 0.7 + c * 1.6 : 0.9; sv.soft = T == 9 ? 0.05 : T == 10 ? 0.5 : 0.25;
    auto tune = [&](double fr) {
      fc = fr; if (fr > 19000) fc = 19000;
      switch (T) {
        case 0: lad.set(fc, rr * 4.7); break; case 1: ac.set(fc, rr * 1.02); break; case 2: k35.set(fc, rr * 2.15); break; case 3: lad.set(fc, rr * 4.7); break; case 4: lad.set(fc, rr * 4.8); break;
        case 5: sv.set(fc, 0.55 + rr * rr * 30); break; case 6: lad.set(std::min(fc, 12000 - c * 5000), rr * 4.6); break; case 7: lad.set(fc, rr * 4.4); break; case 8: k35.set(fc, rr * 1.9); break;
        case 9: case 10: sv.set(fc, 0.6 + rr * rr * 40); break; case 11: sv.set(fc, 0.55 + rr * 2.4); break; case 12: lad.set(fc, rr * 4.5); break;
      }
    };
    const double kf = L.exp2((t - 60) / 12 * V[key]) * V[cut]; if (fix) tune(kf);
    for (int i = a; i < b; i++) {
      double q = x ? x[i] : 0; const double dry = q; q = q * 2 * g + (rt ? Lib::tanh(rt[i] * 2 * V[ret] * 2.4) : 0); q += L.rnd() * 1e-5; if (pg > 0.001) { q += pg * 2.5; pg *= 0.9; }
      if (!fix) {
        double m = (cv ? cv[i] * amt * 7 : 0) + (fmI ? fmI[i] * fk : 0);
        if (T == 11) { vc += (m - vc) * (m > vc ? 0.004 : 0.00006 + 0.004 * (1 - c) * (1 - c)); m = vc; }
        if (T == 12) { const double a1 = y * c * c * 5; lp += (y * y - lp) * 0.002; m += a1 + lp * c * 3; }
        tune(kf * L.exp2(m));
      }
      const double mid = (q + x1) * 0.5; double yy = 0, z = 0; x1 = q;
      for (int n = 0; n < 2; n++) {
        const double u = n ? q : mid; double o, w;
        switch (T) {
          case 1: o = ac.run(Lib::tanh(u * 0.5) * (1 + c * rr * 0.8)) * (rr < 1 ? 1.95 - 1.1 * rr : 0.85); o = Lib::tanh(o * (1.7 + c)); w = ac.b * 2; break;
          case 2: { o = k35.run(u * 0.5); if (sl < 2.5) { o = Kit::mix(k35.bp + o, o, sl / 2.5); } o *= 1.7; w = k35.bp; break; }
          case 5: { const double l = sv.run(u * 0.55), m = c * 2; o = m < 1 ? l + sv.hp * m : l * (2 - m) + sv.hp; o *= 1.5; w = sv.bp * 1.2; if (sl > 1.5 && c < 0.5) { s2.g = sv.g; s2.k = 1.2; o = Kit::mix(o, s2.run(o), (sl - 1.5) / 1.5); } break; }
          case 8: { const double arg = u * 0.5 + br * c * 2.2; o = k35.run(Lib::tanh(truthy(arg) ? arg : 0)); br = o; o *= 1.6; w = k35.bp; break; }
          case 9: { const double l = sv.run(Lib::tanh(u * 0.55)), s = 0.02 + (1 - c) * (1 - c) * 0.7; sv.a = Lib::tanh(sv.a * 0.8) / 0.8; double d = l - (truthy(sw) ? sw : 0); d = d > s ? s : d < -s ? -s : d; sw = (truthy(sw) ? sw : 0) + d; o = sw * 1.6; w = sv.bp; break; }
          case 10: { const double l = sv.run(Kit::asym(u * 0.6, 0.2)); sv.b = Lib::tanh(sv.b * (0.7 + c)) / (0.7 + c); o = Kit::mix(l, l > 0 ? std::sqrt(l) : -std::sqrt(-l), c * 0.5) * 1.4; o += L.noise() * c * 0.004 * rr; w = sv.bp; break; }
          case 11: o = sv.run(Lib::tanh(u * 0.55)); o *= 1.7; w = sv.bp; break;
          default: {
            lad.run(T == 0 ? u * (0.62 + rr * c * 1.5) : u * 0.62); const double A = si == 0 ? lad.p1 : si == 1 ? lad.p2 : si == 2 ? lad.p3 : lad.p4, B = si == 0 ? lad.p2 : si == 1 ? lad.p3 : lad.p4;
            o = (A + (B - A) * sf) * (1.5 + (T == 0 ? 0 : rr * 0.7)); w = (lad.p2 - lad.p3) * 2.6; if (T == 6) o = Lib::tanh(o * (1 + c * 0.7));
          }
        }
        yy += o; z += w;
      }
      yy *= 0.5; z *= 0.5; y = yy > 1.5 ? 1.5 : yy < -1.5 ? -1.5 : yy; dc += (yy - dc) * 0.0008; yy = Lib::tanh((yy - dc) * 0.62) * mk * (0.8 + 0.2 * g); if (yy > 1.4) yy = 1.4; else if (yy < -1.4) yy = -1.4;
      const double m = V[mix]; out[i] = (float)((yy * m + dry * 1.4 * (1 - m)) * lv); band[i] = (float)(Lib::tanh(z * 0.7) * mk * lv * 1.2); send[i] = (float)(Lib::tanh(yy) * 0.5);
    }
    f = fc;
  }
};
Reg rLowPass("LowPass", Def{{"IN", "CUT", "FM", "RES", "RETURN", "PING"}, {{"PING", 5}}, {{"OUT", false}, {"BAND", false}, {"SEND", false}},
                             {"cut", "res", "env", "drive", "chr", "slope", "fm", "key", "ret", "mix", "level"}, {},
                             [](Kit& L, SMap& S, int, int) -> Core* { return new LowPass(L, S); }});

// ======================= HIGH PASS =======================
struct HighPass : Core {
  enum { IN, CUT, FM, RES, DUCK, CUTGATE };
  enum { OUT, LOW, ENV };
  enum { cut, res, env, drive, chr, duck, fm, throw_, rel, key, mix, level };
  Kit& L; double sr, t = 60, x1 = 0; K35 k35; Lad lad; Sv sv[4]; double e = 0, th = 0, l = 0, l2 = 0, br = 0, f = 100, gt = NAN, o1 = NAN, jp = NAN; int kType;
  HighPass(Kit& lk, SMap& S) : L(lk), sr(lk.sr), k35(&lk, true), lad(&lk), sv{Sv(&lk), Sv(&lk), Sv(&lk), Sv(&lk)} { kType = S.id("type"); }
  void ev(const std::string& p, const Ev& ev, SMap&) override { if (p == "NOTE") { if (truthy(ev.on)) t = ev.midi; } else gt = ev.on; }
  bool msg(Obj& o) override { o.num("f", f).num("e", e); return true; }
  void run(Ctx& C, int a, int b) override {
    static const double STEP[10] = {70, 100, 150, 250, 500, 1000, 2000, 3000, 5000, 7500};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const double c = V[chr]; const float *x = C.I[IN], *cv = C.I[CUT], *fmI = C.I[FM], *dk = C.I[DUCK], *reI = C.I[RES];
    Sv &s1 = sv[0], &s2 = sv[1], &s3 = sv[2], &s4 = sv[3]; const double g = 0.8 + V[drive] * V[drive] * 12, mk = 1 / std::pow(g, 0.7), fk = V[fm] * V[fm] * 5, amt = V[env] * std::fabs(V[env]), rl = L.co(V[rel]), at = L.co(0.002), lv = V[level] * 1.35;
    const double r = Lib::clamp(V[res] + (reI ? reI[a] : 0)); double fc = 0;
    const bool fix = !cv && !fmI && !dk && !truthy(gt) && e < 0.001 && th < 0.001; k35.clip = 0.6 + c * 1.4;
    auto tune = [&](double fr) {
      fc = fr < 20 ? 20 : fr > 16000 ? 16000 : fr;
      switch (T) {
        case 0: k35.set(fc, r * 2.1); break; case 1: lad.set(fc, r * 2.2); break; case 3: s1.set(fc, 0.6 + r * r * 18); break; case 4: s1.set(fc, 0.55 + r * r * 12); break; case 5: k35.set(fc, r * 1.9); break;
        case 6: { int z = 0; while (z < 9 && fc > STEP[z] * 1.2) z++; fc = STEP[z]; s1.set(fc, 1 + c * 1.6); o1 = Kit::tan(fc, 2 * sr); break; }
        case 7: { static const double JP[4] = {70, 20, 225, 700}; const int p = V[cut] < 60 && fc < 70 ? 0 : fc < 150 ? 1 : fc < 450 ? 2 : 3; jp = p; fc = JP[p]; o1 = Kit::tan(fc, 2 * sr); break; }
        case 8: s1.set(fc, 0.51 + r * 3); s2.set(fc, 0.6); s3.set(fc, 0.9); s4.set(fc, 2.56 + c * 4); break;
        case 9: s1.set(fc, 0.6 + r * 6); s2.set(L.note(t > 52 ? t - 12 * std::ceil((t - 52) / 12) : t), 6); break;
        default: o1 = Kit::tan(fc, 2 * sr);
      }
    };
    const double kf = V[cut] * L.exp2((t - 60) / 12 * V[key]); if (fix) tune(kf);
    for (int i = a; i < b; i++) {
      const double dry = x ? x[i] : 0; double q = dry * 2 * g; q += L.rnd() * 1e-5;
      if (dk) { const double ee = std::min(1.0, std::fabs((double)dk[i]) * 2); e += (ee - e) * (ee > e ? at : rl); } else e *= 0.999; th += ((truthy(gt) ? 1 : 0) - th) * 0.004; C.O[ENV][i] = (float)e;
      if (!fix) tune(kf * L.exp2((cv ? cv[i] * amt * 7 : 0) + (fmI ? fmI[i] * fk : 0) + e * V[duck] * 5 + th * V[throw_] * 7));
      const double mid = (q + x1) * 0.5; x1 = q; double y = 0;
      for (int n = 0; n < 2; n++) {
        const double u = n ? q : mid; double o;
        switch (T) {
          case 0: o = k35.run(u * 0.55) * 1.7; break;
          case 1: { lad.run(u * 0.6); const double A = lad.p0 - 2 * lad.p1 + lad.p2, B = lad.p0 - 4 * lad.p1 + 6 * lad.p2 - 4 * lad.p3 + lad.p4; o = Kit::mix(A, B, c) * (1.7 + r); break; }
          case 3: { s1.run(Lib::tanh(u * 0.5)); o = (s1.hp + s1.bp * c * 0.8) * 1.9; break; }
          case 4: { const double lo = s1.run(Lib::tanh(u * 0.5)); o = (s1.hp + lo * c) * 1.9; break; }
          case 5: { o = k35.run(Lib::tanh(u * 0.5 + br * c * 1.8)); br = o; o *= 1.7; break; }
          case 6: { const double h = 1 / (1 + o1), v = (u - l) * o1 * h, lo = v + l; l = lo + v; const double z = u - lo; s1.run(z * 0.5); const double s = Lib::tanh(s1.lp * (1 + c * 3)); o = (s1.hp + s * c * 0.12) * 2; break; }
          case 7: { const double h = 1 / (1 + o1), v = (u - l) * o1 * h, lo = v + l; l = lo + v; o = jp == 0 ? u + lo * (0.4 + c * 1.6) : jp == 1 ? u : u - lo; break; }
          case 8: s1.run(u * 0.5); s2.run(s1.hp); s3.run(s2.hp); s4.run(s3.hp); o = s4.hp * 2; break;
          case 9: s1.run(u * 0.5); s2.run(u * 0.5); o = s1.hp * 2 + s2.bp * s2.k * c * 3; break;
          default: { const double h = 1 / (1 + o1), v = (u - l) * o1 * h, lo = v + l; l = lo + v; o = u - lo; l2 += (o - l2) * 0.35; o += (o - l2) * c * 1.6; }
        }
        y += o;
      }
      y = Lib::tanh(y * 0.5 * 0.55) / 0.55 * mk * 0.5; const double m = V[mix]; C.O[OUT][i] = (float)((y * m + dry * (1 - m)) * lv * 1.15); C.O[LOW][i] = (float)(Lib::clamp(dry - y * (T == 0 || T == 5 ? 0.9 : 1), -1, 1) * lv);
    }
    f = fc;
  }
};
Reg rHighPass("HighPass", Def{{"IN", "CUT", "FM", "RES", "DUCK", "CUTGATE"}, {{"CUTGATE", 5}}, {{"OUT", false}, {"LOW", false}, {"ENV", true}},
                               {"cut", "res", "env", "drive", "chr", "duck", "fm", "throw", "rel", "key", "mix", "level"}, {},
                               [](Kit& L, SMap& S, int, int) -> Core* { return new HighPass(L, S); }});

// ======================= MULTI FILTER =======================
struct MultiFilter : Core {
  enum { IN, CUT, FM, RES, WIDTH };
  enum { OUT, REST };
  enum { cut, res, wid, env, drive, split, fm, key, mix, level };
  Kit& L; int side; double sr, t = 60, x1 = 0; Lad lad; Acid ac; K35 k35; Sv s[3]; double ap[8] = {0}, y = 0, f = 1000, st = 0, w = NAN, mo = NAN, ac2[8] = {0}; int n = 0; int kType, kMode;
  MultiFilter(Kit& l, SMap& S, int side_) : L(l), side(side_), sr(l.sr), lad(&l), ac(&l), k35(&l, false), s{Sv(&l), Sv(&l), Sv(&l)} { kType = S.id("type"); kMode = S.id("mode"); }
  void ev(const std::string& p, const Ev& e, SMap&) override { if (!truthy(e.on)) return; if (p == "NOTE") t = e.midi; else st++; }
  bool msg(Obj& o) override { o.num("f", f).num("w", w).num("mode", mo); return true; }
  void run(Ctx& C, int a, int b) override {
    static const double MX[15][5] = {{0, 0, 0, 0, 1}, {0, 0, 0, 1, 0}, {0, 0, 1, 0, 0}, {0, 1, 0, 0, 0}, {1, -3, 3, -1, 0}, {1, -2, 1, 0, 0}, {1, -1, 0, 0, 0}, {0, 0, 2, -4, 2}, {0, 1.6, -1.6, 0, 0}, {1, -2, 2, 0, 0}, {1, -6, 12, -8, 0}, {0, 1.4, -2.8, 1.4, 0}, {0, 1.8, -5.4, 5.4, -1.8}, {0, 1, -2, 2, 0}, {0, 1, -6, 12, -8}};
    static const double VW[5][3] = {{730, 1090, 2440}, {530, 1840, 2480}, {300, 2300, 3000}, {570, 840, 2410}, {320, 800, 2240}};
    static const double ZERO[5] = {0, 0, 0, 0, 0};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const float *x = C.I[IN], *cv = C.I[CUT], *fmI = C.I[FM], *reI = C.I[RES], *wiI = C.I[WIDTH]; Sv &s1 = s[0], &s2 = s[1], &s3 = s[2];
    const double g = 0.8 + V[drive] * V[drive] * 12, mk = 1 / std::pow(g, 0.68), fk = V[fm] * V[fm] * (T == 9 ? 9 : 5), amt = V[env] * std::fabs(V[env]), r = Lib::clamp(V[res] + (reI ? reI[a] : 0)), ww = Lib::clamp(V[wid] + (wiI ? wiI[a] : 0));
    mo = jmod(S[kMode] + st, 15); const int moi = (int)mo; const double* M = mo == mo && moi >= 0 && moi < 15 ? MX[moi] : ZERO; w = ww; double fc = 0;
    lad.ota = 0; const double Q = 0.55 + r * r * 16;
    auto tune = [&](double fr) {
      fc = fr < 20 ? 20 : fr > 18000 ? 18000 : fr;
      switch (T) {
        case 0: case 2: case 8: lad.set(fc, r * (T == 2 ? 2.4 : 4.6)); break;
        case 1: case 3: s1.set(fc, Q); break;
        case 4: s1.set(fc * L.exp2(-ww * 2.5), 0.6 + r * 5); s2.set(fc * L.exp2(ww * 2.5), 0.6 + r * 5); break;
        case 5: s1.set(fc * L.exp2(-0.15 - ww * 2), 0.6 + r * 4); s2.set(fc * L.exp2(0.15 + ww * 2), 0.6 + r * 4); break;
        case 6: s1.set(fc * L.exp2(-0.4 - ww * 1.8), 0.4 + r * 3); s2.set(fc * L.exp2(0.4 + ww * 1.8), 0.4 + r * 3); break;
        case 9: s1.set(fc, 0.7 + r * r * 30); break;
        case 10: ac.set(fc, r * 1.02); break;
        case 11: lad.set(fc, r * 4.3); break;
        case 12: s1.set(fc * L.exp2(-ww * 1.6), 1 + r * r * 24); s2.set(fc * L.exp2(ww * 1.6), 1 + r * r * 24); break;
        case 13: { const double z = ww * 3.999; const int j = (int)z; const double h = z - j, sh = fc / 1000; const double *A = VW[j], *B = VW[j + 1]; const double q = 4 + r * 14; s1.set(Kit::mix(A[0], B[0], h) * sh, q); s2.set(Kit::mix(A[1], B[1], h) * sh, q * 1.3); s3.set(Kit::mix(A[2], B[2], h) * sh, q * 1.5); break; }
        case 15: s1.set(fc, Q); break;
        case 7: case 14: { const int nn = T == 7 ? 2 + (int)jround(ww * 6) : 8; n = nn; for (int k = 0; k < nn; k++) { const double tt = L.tan(std::min(sr * 0.45, T == 7 ? fc : fc * L.exp2((k - 3.5) * ww * 0.8))); ac2[k] = (tt - 1) / (tt + 1); } break; }
      }
    };
    const double kf = V[cut] * L.exp2((t - 60) / 12 * V[key] + (side * V[split]) * 1.5); const bool fix = !cv && !fmI && T != 9; if (fix) tune(kf);
    for (int i = a; i < b; i++) {
      const double dry = x ? x[i] : 0; double q = dry * 2 * g; q += L.rnd() * 1e-5; if (!fix) tune(kf * L.exp2((cv ? cv[i] * amt * 7 : 0) + (fmI ? fmI[i] * fk : 0) + (T == 9 ? y * ww * ww * 3 : 0))); double yy = 0;
      if (T == 7 || T == 14) {
        double u = Lib::tanh((q * 0.5 + y * r * (T == 7 ? 0.7 : 0.88)) * 0.9); for (int k = 0; k < n; k++) { const double o = ac2[k] * u + ap[k]; ap[k] = u - ac2[k] * o; u = o; } y = u; yy = T == 7 ? u * 2 : (u + q * 0.5);
      } else {
        const double mid = (q + x1) * 0.5;
        for (int nn = 0; nn < 2; nn++) {
          const double u = nn ? q : mid; double o = 0;
          switch (T) {
            case 0: o = lad.run(u * 0.6 * (1 + r * 0.7)) * 1.75; break;
            case 1: o = s1.run(Lib::tanh(u * 0.5)) * 2; break;
            case 2: lad.run(u * 0.6); o = (lad.p0 - 4 * lad.p1 + 6 * lad.p2 - 4 * lad.p3 + lad.p4) * 1.8; break;
            case 3: s1.run(Lib::tanh(u * 0.5)); o = s1.hp * 2; break;
            case 4: s1.run(Lib::tanh(u * 0.5)); o = s2.run(s1.hp) * 2; break;
            case 5: { const double l = s1.run(Lib::tanh(u * 0.5)); s2.run(Lib::tanh(u * 0.5)); o = (l + s2.hp) * 1.9; break; }
            case 6: { const double z = Lib::tanh(u * 0.5); s1.run(z); const double n1 = s1.lp + s1.hp; s2.run(n1); o = (s2.lp + s2.hp) * 2; break; }
            case 8: { const double z = lad.run(u * 0.6 - Lib::tanh(y * (1 + ww * 14)) * ww * 0.9); y = z; o = Lib::tanh(z * (1 + ww * 2.5)) * 1.7; break; }
            case 9: { s1.soft = 0.02; const double l = s1.run(Lib::tanh(u * 0.5)); y = Lib::tanh(s1.bp); o = l * 2; break; }
            case 10: o = Lib::tanh(ac.run(Lib::tanh(u * 0.5) * (1 + ww * r)) * (r < 1 ? 2.2 - 1.2 * r : 1) * (1.4 + ww)) * 1.5; break;
            case 11: lad.run(u * 0.6); o = (M[0] * lad.p0 + M[1] * lad.p1 + M[2] * lad.p2 + M[3] * lad.p3 + M[4] * lad.p4) * (1.6 + r * 0.6); o = Kit::mix(o, Lib::tanh(o * 1.6), ww); break;
            case 12: { const double z = Lib::tanh(u * 0.5); s1.run(z); s2.run(z); o = (s1.bp * (0.35 + s1.k) + s2.bp * (0.35 + s2.k)) * 1.7; break; }
            case 13: { const double z = Lib::tanh(u * 0.5); s1.run(z); s2.run(z); s3.run(z); o = (s1.bp * s1.k + s2.bp * s2.k * 0.7 + s3.bp * s3.k * 0.4) * 4.6; break; }
            case 15: { const double l = s1.run(Lib::tanh(u * 0.5)), m = ww * 3; o = m < 1 ? Kit::mix(l, s1.bp * s1.k * 1.4, m) : m < 2 ? Kit::mix(s1.bp * s1.k * 1.4, s1.hp, m - 1) : Kit::mix(s1.hp, l + s1.hp, m - 2); o *= 2; break; }
          }
          yy += o;
        }
        yy *= 0.5;
      }
      x1 = q; yy = Lib::tanh(yy * 0.5) * mk; const double m = V[mix]; C.O[OUT][i] = (float)((yy * m + dry * (1 - m)) * V[level] * 1.45); C.O[REST][i] = (float)(Lib::clamp(dry - yy, -1, 1) * V[level]);
    }
    f = fc;
  }
};
Reg rMulti("MultiFilter", Def{{"IN", "CUT", "FM", "RES", "WIDTH"}, {}, {{"OUT", false}, {"REST", false}},
                               {"cut", "res", "wid", "env", "drive", "split", "fm", "key", "mix", "level"}, {},
                               [](Kit& L, SMap& S, int, int side) -> Core* { return new MultiFilter(L, S, side); }});

// ======================= COMB =======================
struct Comb : Core {
  enum { IN, VOCT, FM, FEED, PLUCK, RETURN };
  enum { OUT, WET, SEND };
  enum { tune, fb, damp, rate, depth, chr, fm, width, drive, mix, level };
  struct DL { std::vector<float> b = std::vector<float>(2048, 0.0f); int i = 0, n = 0; };
  Kit& L; int side; double sr, t = 48; Delay d, e; double ph, pk = 0, lp = 0, l2 = 0, y = 0, y2 = 0, dc = 0, D = 0, ap[12] = {0}; DL dl[4]; Hilbert h; double bp = 0, hz = NAN, Cc = NAN, l3 = NAN;
  Comb(Kit& l, SMap& S, int side_) : L(l), side(side_), sr(l.sr), d(&l, 0.12), e(&l, 0.12), ph(side_ > 0 ? 0.25 : 0) {
    const int N[4] = {113, 191, 307, 431}; for (int k = 0; k < 4; k++) dl[k].n = (int)jround(N[k] * sr / 44100); kType = S.id("type");
  }
  int kType;
  void ev(const std::string& p, const Ev& ev, SMap&) override { if (!truthy(ev.on)) return; if (p == "NOTE") t = ev.midi; else pk = 1; }
  bool msg(Obj& o) override { o.num("hz", hz).num("ph", ph); return true; }
  void run(Ctx& C, int a, int b) override {
    static const double N[8] = {0, 3, 4, 5, 7, 12, 16, 19};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const float *x = C.I[IN], *rt = C.I[RETURN], *vo = C.I[VOCT], *fmI = C.I[FM], *feI = C.I[FEED];
    const double sp = V[width], c = V[chr], dr = 1 + V[drive] * 3, dmp = 1 - V[damp] * V[damp] * 0.96; double f = V[fb] + (feI ? feI[a] : 0); f = Lib::clamp(f, -1, 1); f = sgn(f) * (1 - std::pow(1 - std::fabs(f), 1.6)) * 0.995;
    const double m = t + V[tune] + (vo ? vo[a] * 36 : 0) + side * sp * 0.12, hzv = Lib::clamp(L.note(m), 9, 6000), lag = 1.2 + (1 / dmp - 1) * 0.6; hz = hzv; double tgt = std::min(0.1 * sr, sr / hzv); if (T == 1 || T == 3) tgt *= 0.5; if (T != 4) tgt = std::max(2.0, tgt - lag); if (!truthy(D)) D = tgt;
    const double w0 = V[rate] / sr, iv = L.exp2(-N[(int)jround(c * 7)] / 12);
    for (int i = a; i < b; i++) {
      D += (tgt - D) * 0.004; ph += w0; if (ph >= 1) ph -= 1; const double lf = L.sin(ph + side * sp * 0.12), dry = x ? x[i] : 0; double u = dry * 1.6;
      if (pk > 0.002) { const double n = L.noise(); l2 += (n - l2) * (0.08 + c * 0.9); u += l2 * pk * 1.6; pk *= 1 - 1.2 * hzv / sr; } if (rt) u += rt[i] * 1.4;
      double Dd = D * (1 + lf * V[depth] * 0.03 + (fmI ? fmI[i] * V[fm] * V[fm] * 1.4 : 0)); Dd = Dd < 1 ? 1 : Dd > 5000 ? 5000 : Dd; double yy = 0;
      switch (T) {
        case 0: case 1: case 2: { const double z = d.get(Dd); lp += (z - lp) * dmp; const double ff = T == 1 ? -std::fabs(f) : T == 2 ? std::max(0.9, std::fabs(f)) * (0.9 + 0.1 * std::fabs(f)) : f; yy = lp; d.put(Lib::tanh((u * (1 - std::fabs(ff) * 0.55) + yy * ff) * dr) / dr); yy = u * (1 - std::fabs(ff) * 0.55) + yy + (T < 2 && c > 0.01 ? d.get(Dd * 0.5 + 1) * c * 0.7 : 0); break; }
        case 3: { const double z = d.get(Dd); lp += (z - lp) * dmp; const double br = c * (0.35 + 0.3 * L.noise()) * std::min(1.0, std::fabs(u) * 3 + pk), v = u * 0.5 + br - lp * std::fabs(f) * 1.35; d.put(Lib::tanh(v * dr * 1.2) / 1.2 / std::sqrt(dr)); yy = lp * 1.7; break; }
        case 4: { const double top = 0.0002 * sr + (1 - std::min(1.0, hzv / 3000)) * 0.004 * sr, q = top * (1 + lf * V[depth] * 0.98) + 1, z = e.get(q); lp += (z - lp) * dmp; d.put(u); e.put(Lib::tanh((u + lp * f * 0.9) * dr) / dr); const double o = c > 0.02 ? d.get(top * c + 1) : u; yy = o + lp * (f < 0 ? -1 : 1); break; }
        case 5: { const int n = 4 + 2 * (int)jround(c * 4); const double fr = Lib::clamp(hzv * 3 * L.exp2(lf * V[depth] * 3), 30, sr * 0.4); if (!(i & 7) || i == a) { const double tt = L.tan(fr); Cc = (tt - 1) / (tt + 1); } double v = Lib::tanh((u + y * f * 0.85) * dr) / dr; for (int k = 0; k < n; k++) { const double o = Cc * v + ap[k]; ap[k] = v - Cc * o; v = o; } y = v; yy = u + v; break; }
        case 6: { const double z = d.get(Dd * 1.5); lp += (z - lp) * dmp; h.run(lp); bp += (c * 2 - 1) * (V[rate] * 0.4 + 0.05) / sr; bp -= std::floor(bp); const double s = h.re * L.sin(bp + 0.25) + h.im * L.sin(bp) * (side < 0 ? -1 : 1); d.put(Lib::tanh((u + s * f * 0.93) * dr) / dr); yy = u + s * 1.1; break; }
        case 7: { double v = u; const double G = 0.45 + std::fabs(f) * 0.4; for (auto& q : dl) { const int n = i32(std::max(3.0, q.n * (0.2 + c * 2.4) * (1 + 0.02 * V[depth] * lf))), j = (q.i - n) & 2047; const double z = q.b[j], ww = v + z * G; q.b[q.i] = (float)ww; q.i = (q.i + 1) & 2047; v = z - (double)q.b[(q.i - 1) & 2047] * 0 - ww * G; } lp += (v - lp) * dmp; yy = lp * 1.5; break; }
        case 8: { double v = 0; for (int k = 0; k < 8; k++) v += d.get(Dd * (0.25 + k * 0.42 * (1 + c * (Kit::hash(k + (side > 0 ? 20 : 0)) - 0.5) * 1.6)) + 1) * (k & 1 ? -1 : 1) * (1 - k * 0.08); v *= 0.42; lp += (v - lp) * dmp; d.put(Lib::tanh((u + lp * f * 0.85) * dr) / dr); yy = lp * 1.6; break; }
        case 9: { const double A = d.get(Dd), B = e.get(Dd * iv + 1), ff = std::fabs(f); lp += (A - lp) * dmp; l3 = (truthy(l3) ? l3 : 0) + (B - (truthy(l3) ? l3 : 0)) * dmp; const double v = u * (1 - ff * 0.6); d.put(Lib::tanh((v + lp * f) * dr) / dr); e.put(Lib::tanh((v + l3 * f) * dr) / dr); yy = (lp + l3) * 0.9 + v * 0.4; break; }
      }
      dc += (yy - dc) * 0.001; yy = Lib::tanh((yy - dc) * 0.62) * 0.85; C.O[SEND][i] = (float)(yy * 0.5); const double g = V[level] * 1.2; C.O[WET][i] = (float)(yy * g); C.O[OUT][i] = (float)((dry * (1 - V[mix]) * 1.2 + yy * V[mix]) * g);
    }
  }
};
Reg rComb("Comb", Def{{"IN", "VOCT", "FM", "FEED", "PLUCK", "RETURN"}, {{"PLUCK", 4}}, {{"OUT", false}, {"WET", false}, {"SEND", false}},
                       {"tune", "fb", "damp", "rate", "depth", "chr", "fm", "width", "drive", "mix", "level"}, {},
                       [](Kit& L, SMap& S, int, int side) -> Core* { return new Comb(L, S, side); }});

// ======================= FILTER BANK =======================
struct FilterBank : Core {
  enum { IN, SCAN, SHIFT, TILT, NEXT, PING };
  enum { OUT, ODD, EVEN, FOLLOW };
  enum { b0, shift = 12, spr, q, scan, focus, tilt, motion, rate, width, drive, mix, level };
  Kit& L; int side; double sr, t = 48, A_[12] = {0}, B_[12] = {0}, G[12] = {0}, K[12] = {0}, H[12] = {0}, A[12] = {0}, e[12] = {0}, ph = 0, pg = 0; int n = 0; double sc = NAN, sh = NAN; int kType;
  FilterBank(Kit& l, SMap& S, int side_) : L(l), side(side_), sr(l.sr) { kType = S.id("type"); }
  void ev(const std::string& p, const Ev& ev, SMap&) override { if (!truthy(ev.on)) return; if (p == "NOTE") t = ev.midi; else if (p == "PING") pg = 1; else n = (n + 1) % 12; }
  bool msg(Obj& o) override { o.raw("e", arr(e, 12, true)).num("sc", sc).num("sh", sh); return true; }
  void run(Ctx& C, int a, int b) override {
    static const double FQ[8][12] = {{88, 125, 175, 250, 350, 500, 700, 1000, 1400, 2000, 2800, 5600}, {100, 200, 350, 500, 700, 1000, 1300, 1600, 2000, 3000, 5200, 9000}, {29, 61, 115, 218, 411, 777, 1500, 2800, 5200, 11000, 61 * 1.5, 1100},
                                     {50, 150, 250, 400, 570, 840, 1170, 1600, 2320, 3400, 5300, 9500}, {120, 160, 240, 420, 500, 650, 900, 1300, 1700, 2600, 3300, 4800}, {270, 400, 530, 730, 1090, 1350, 1840, 2300, 2700, 3000, 3600, 4800},
                                     {0}, {73, 131, 187, 306, 440, 623, 911, 1480, 2210, 3170, 4900, 7600}};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const float *x = C.I[IN], *shI = C.I[SHIFT], *tiI = C.I[TILT], *scI = C.I[SCAN]; const int nn = b - a;
    const double shv = V[shift] + (shI ? shI[a] * 24 : 0), ti = V[tilt] + (tiI ? tiI[a] : 0); sc = jmod((V[scan] + (scI ? scI[a] : 0)) * 11 + n + 24, 12);
    const double q0 = 1.2 + V[q] * V[q] * 26; sh = shv; ph = jmod(ph + V[rate] * nn / sr, 1); const double mul = L.exp2(shv / 12), dr = 1 + V[drive] * 5;
    for (int k = 0; k < 12; k++) {
      double f = T == 6 ? L.note(t) * (k + 1) : 1000 * std::pow(FQ[T][k] / 1000, V[spr]); f *= mul; const double g = L.tan(Lib::clamp(f, 18, sr * 0.42)); G[k] = g; const double qq = q0 * (T == 4 ? 1.6 : T == 6 ? 2.5 : 1); K[k] = 1 / qq; H[k] = 1 / (1 + g * (g + K[k]));
      double v = V[b0 + k]; v = v * v * 1.6;
      if (V[focus] > 0.005) { double d = std::fabs(k - sc); d = std::min(d, 12 - d); v *= Kit::mix(1, 2 * std::exp(-d * d * (0.3 + V[focus] * 2.5)), V[focus]); }
      if (V[motion] > 0.005) v *= 1 - V[motion] * (0.5 + 0.5 * L.sin(ph + k * 5 / 12.0)); v *= L.exp2(ti * (k - 5.5) * 0.55); if (f > 15000) v = 0; A[k] += (v * (0.7 + 0.12 * q0 / 3) - A[k]) * std::min(1.0, nn * 0.012);
    }
    const double lv = V[level] * 1.7; double fo = 0; for (int k = 0; k < 12; k++) { double d = std::fabs(k - sc); d = std::min(d, 12 - d); if (d < 1) fo += e[k] * (1 - d); }
    for (int i = a; i < b; i++) {
      const double dry = x ? x[i] : 0; double u = Lib::tanh(dry * dr) / std::pow(dr, 0.6); if (pg > 0.001) { u += pg * 1.5; pg *= 0.8; } double od = 0, ev = 0;
      for (int k = 0; k < 12; k++) { const double g = G[k], hp = (u - (g + K[k]) * A_[k] - B_[k]) * H[k], bp = g * hp + A_[k], lp = g * bp + B_[k]; A_[k] = g * hp + bp; B_[k] = g * bp + lp; const double y = bp * K[k] * A[k]; if (k & 1) ev += y; else od += y; const double m = std::fabs(bp * K[k]); e[k] += (m * 2.5 - e[k]) * 0.0015; }
      const double w = side * V[width], y = od * (1 - w) + ev * (1 + w); C.O[OUT][i] = (float)(Lib::tanh((y * V[mix] + dry * (1 - V[mix])) * 1.1) * lv); C.O[ODD][i] = (float)(Lib::tanh(od * 1.4) * lv); C.O[EVEN][i] = (float)(Lib::tanh(ev * 1.4) * lv); C.O[FOLLOW][i] = (float)std::min(1.0, fo);
    }
  }
};
Reg rBank("FilterBank", Def{{"IN", "SCAN", "SHIFT", "TILT", "NEXT", "PING"}, {{"NEXT", 4}, {"PING", 5}}, {{"OUT", false}, {"ODD", false}, {"EVEN", false}, {"FOLLOW", true}},
                             {"b0", "b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8", "b9", "b10", "b11", "shift", "spr", "q", "scan", "focus", "tilt", "motion", "rate", "width", "drive", "mix", "level"}, {},
                             [](Kit& L, SMap& S, int, int side) -> Core* { return new FilterBank(L, S, side); }});

}  // namespace
}  // namespace parts
}  // namespace wa

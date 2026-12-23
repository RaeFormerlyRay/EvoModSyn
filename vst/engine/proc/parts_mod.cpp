// The workshop's movers (src/partmod.js): Envelope, LFO, StepMod, SampleHold, PitchCV and Vector.
#include "parts.h"

namespace wa {
namespace parts {
namespace {

inline double fa(double x) { return std::fabs(x); }
inline double or0(double x) { return truthy(x) ? x : 0; }
inline double smo(double x) { return x * x * (3 - 2 * x); }

// ======================= ENVELOPE =======================
struct Envelope : Core {
  enum { GATE, TIME, LEVEL, SUS, HOLD, CYCLE };
  enum { ENV, INV, END, PEAK };
  enum { pa, pd, ps, pr, shape, chr, amt, vel_, track };
  Kit& L; double sr; int st = 0; double t = 0, v = 0, from = 0, on = 0, vel = 1, m = 60, end = 0, pk = 0; Wander w; double n = 0, lv = 0, hd = NAN, cy = NAN; int kType, kLoop;
  Envelope(Kit& lk, SMap& S, int vi) : L(lk), sr(lk.sr), w(&lk, 17, Kit::hash(vi)) { kType = S.id("type"); kLoop = S.id("loop"); }
  void go(int s) { st = s; t = 0; from = v; }
  void stop(bool loop) { end = 0.01 * sr; if (loop) { go(1); n = 0; } else { v = 0; st = 0; } }
  void ev(const std::string& p, const Ev& e, SMap&) override {
    if (p == "NOTE" || p == "GATE") { if (truthy(e.on)) { if (e.midi == e.midi) m = e.midi; vel = truthy(e.acc) ? 1 : e.vel; on = 1; if (!(truthy(e.slide) && st)) { go(1); n = 0; } } else on = 0; }
    else if (p == "HOLD") hd = e.on; else cy = e.on;
  }
  bool msg(Obj& o) override { o.num("v", v).num("st", st).num("t", t); return true; }
  static double bend(double x, double q) { q *= 1.8; return fa(q) < 0.02 ? x : (1 - std::exp(-q * x)) / (1 - std::exp(-q)); }
  void run(Ctx& C, int a, int b) override {
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const double c = V[chr]; const bool loop = truthy(S[kLoop]) || truthy(cy);
    const float *tI = C.I[TIME], *sI = C.I[SUS], *lI = C.I[LEVEL];
    const double k = L.exp2((tI ? tI[a] * 4 : 0) - (m - 60) / 12 * V[track]), A = V[pa] * k, D = V[pd] * k, R = V[pr] * k, su = Lib::clamp(V[ps] + (sI ? sI[a] : 0)), top = V[amt] * (1 - V[vel_] + V[vel_] * vel), lvv = Lib::clamp(top + (lI ? lI[a] : 0), -1, 1), sh = V[shape] * 2.2 + (T == 0 ? 0.6 : 0), dt = 1 / sr;
    const bool hold = truthy(hd);
    if (loop && !st && !hold) go(1); const double wn = T == 10 ? w.next(b - a) : 0;
    for (int i = a; i < b; i++) {
      if (!hold) {
        t += dt; const double tt = t;
        switch (st) {
          case 1: {
            double at = A;
            if (T == 2) { const double dl = c * c * 0.8 * k; if (tt < dl) { v = from * (1 - std::min(1.0, tt * 200)); break; } const double x = std::min(1.0, (tt - dl) / A); v = bend(x, sh * 0.6); if (x >= 1) { go(2); pk = 0.01 * sr; } break; }
            if (T == 6 || T == 8 || T == 11) at = std::min(A, 0.05) * (T == 6 ? 0.1 : 1);
            const double x = std::min(1.0, tt / at), g = T == 7 ? smo(std::pow(x, 1 + c * 3)) : bend(x, T == 3 ? sh : fa(sh) * 0.5 + 0.2); v = from + (1 - from) * g; if (x >= 1) { go(T == 3 && c > 0.02 ? 5 : 2); pk = 0.01 * sr; } break;
          }
          case 5: if (tt > c * c * 3 * k) go(2); break;
          case 2: {
            double x = std::min(1.0, tt / D); const double s = su;
            if (T == 3) { v = 1 - bend(x, sh); if (x >= 1) { end = 0.01 * sr; if (loop) go(1); else { v = 0; st = 0; } } break; }
            if (T == 6) { v = std::exp(-7 * std::pow(x, 1 - c * 0.6)); if (x >= 1) stop(loop); break; }
            if (T == 8) { const double q = 0.35 + c * 0.55, z = D * 0.5 * std::pow(q, n), y = tt / z; v = std::pow(q, n * 1.4) * (truthy(n) ? 4 * y * (1 - y) : 1 - y * y); if (y >= 1) { n++; t = 0; pk = 0.004 * sr; if (v < 0) v = 0; if (n > 12) stop(loop); } break; }
            if (T == 11) { const double z = std::max(0.03, D * 0.35), y = tt / z; v = std::pow(0.45 + c * 0.5, n) * std::exp(-4 * y); if (y >= 1) { n++; t = 0; pk = 0.01 * sr; if (n > 1 + c * 14) stop(loop); } break; }
            if (T == 4) { const double mm = c; if (x < 0.4) { v = 1 + (mm - 1) * bend(x / 0.4, sh); break; } v = mm + (s - mm) * bend((x - 0.4) / 0.6, sh); }
            else if (T == 0) { const double pu = c * 0.03; if (tt < pu) { v = 1; break; } x = std::min(1.0, (tt - pu) / D); v = 1 + (s - 1) * bend(x, sh); }
            else if (T == 1) v = 1 + (s - 1) * bend(x, sh) - c * 0.35 * L.sin(std::min(1.0, x * 1.2) * 0.5) * (1 - x) * (1 - s);
            else if (T == 7) v = 1 + (s - 1) * smo(x);
            else v = 1 + (s - 1) * bend(x, sh);
            if (x >= 1) { if (loop) go(1); else st = 3; t = 0; }
            if (!truthy(on) && !loop) go(4);
            break;
          }
          case 3: { const double s = su; if (T == 5) { const double f = 0.2 * L.exp2(c * 6), y = L.sin(tt * f - 0.25) * 0.5 + 0.5; v = s + (1 - s) * 0.8 * y; } else v += (s - v) * 0.005; if (loop) go(1); else if (!truthy(on)) go(4); break; }
          case 4: { const double x = std::min(1.0, tt / R); v = from * (1 - (T == 7 ? smo(x) : bend(x, sh))); if (x >= 1) stop(loop); break; }
        }
        if (st == 1 && !truthy(on) && !loop && T != 3 && T != 6 && T != 8 && T != 11 && tt > 0.003 && T != 2) go(4);
      }
      double y = v; if (T == 9) { const double nn = 2 + jround((1 - c) * 14); y = jround(y * nn) / nn; } else if (T == 10) y = Lib::clamp(y * (1 + wn * c * 1.2));
      lv += (y * lvv - lv) * 0.2; y = lv; if (end > 0) end--; if (pk > 0) pk--;
      C.O[ENV][i] = (float)y; C.O[INV][i] = (float)(lvv < 0 ? -1 - y : 1 - y); C.O[END][i] = end > 0 ? 1.f : 0.f; C.O[PEAK][i] = pk > 0 ? 1.f : 0.f;
    }
  }
};
Reg rEnv("Envelope", Def{{"GATE", "TIME", "LEVEL", "SUS", "HOLD", "CYCLE"}, {{"GATE", 0}, {"HOLD", 4}, {"CYCLE", 5}}, {{"ENV", true}, {"INV", true}, {"END", true}, {"PEAK", true}},
                          {"a", "d", "s", "r", "shape", "chr", "amt", "vel", "track"}, {},
                          [](Kit& L, SMap& S, int v, int) -> Core* { return new Envelope(L, S, v); }});

// ======================= LFO =======================
struct LFO : Core {
  enum { RATE, DEPTH, RESET, HOLD, PHASE };
  enum { OUT, INV, QUAD, SQR };
  enum { rate, shape, chr, depth, off, phase, fade, smooth };
  Kit& L; int vi; double sr, ph = 0, a_, b_, age = 9, y = 0, z = 0, q[3], pd[4] = {2, 2.2, 0, 0}, n = 0; bool k = false; double hd = NAN, p2 = 0, p3 = 0, y0 = 0, z0 = 0;
  std::unique_ptr<Wander> w0, w1; int kType, kSync, kBpm, kOn, kNow, kZero, kUni;
  LFO(Kit& lk, SMap& S, int v) : L(lk), vi(v), sr(lk.sr) {
    a_ = L.noise(); b_ = L.noise(); q[0] = 0.1 + v * 0.01; q[1] = 0; q[2] = 20;
    kType = S.id("type"); kSync = S.id("sync"); kBpm = S.id("bpm"); kOn = S.id("on"); kNow = S.id("now"); kZero = S.id("zero"); kUni = S.id("uni");
  }
  void ev(const std::string& p, const Ev& e, SMap&) override { if (p == "HOLD") hd = e.on; else if (truthy(e.on)) { ph = 0; age = 0; n = 0; } }
  bool msg(Obj& o) override { double qq[3]; for (int i = 0; i < 3; i++) qq[i] = jround(q[i] * 10) / 10; o.num("ph", ph).num("y", y).num("z", z).arr("q", qq, 3).arr("pd", pd, 4); return true; }
  double wave(int T, double p, double c, double sh) const {
    p -= std::floor(p); const double tri = 1 - 4 * fa(std::fmod(p + 0.25, 1.0) - 0.5);
    switch (T) {
      case 0: { const double w = 0.05 + 0.9 * c, qq = sh * 3; const int kk = (int)qq; const double W[4] = {L.sin(p), tri, 2 * p - 1, p < w ? 1.0 : -1.0}; return kk > 2 ? W[3] : Kit::mix(W[kk], W[kk + 1], qq - kk); }
      case 1: { const double s = 0.001 + 0.998 * sh, t = p < s ? 2 * p / s - 1 : 1 - 2 * (p - s) / (1 - s); return Kit::mix(L.sin(t * 0.25), t, c); }
      case 2: {
        static const int PR[5][2] = {{0, 2}, {0, 3}, {1, 4}, {2, 3}, {4, 5}}; const int* pr = PR[std::min(4, i32(c * 5))];
        auto W = [&](int kk) { return kk == 0 ? L.sin(p) : kk == 1 ? tri : kk == 2 ? 2 * p - 1 : kk == 3 ? (p < 0.5 ? 1.0 : -1.0) : kk == 4 ? L.sin(p * 2) * L.sin(p * 0.5) * 1.3 : std::floor(p * 4) / 1.5 - 1; };
        return Kit::mix(W(pr[0]), W(pr[1]), sh);
      }
      case 7: { auto g = [&](double x, double w) { return std::exp(-std::pow((p - x) / w, 2)); }; return (g(0.12, 0.022) * 1.2 - g(0.16, 0.02) * 0.45 + g(0.3, 0.05) * sh * 0.8) * (k ? 0.15 : 1); }
      case 8: { const double nn = 1 + jround(c * 7); return L.sin(sh > 0.02 ? std::pow(p, 1 + sh * 3) * nn : p * nn); }
      case 10: { const double i = 0.3, h = sh * 0.3, o = 0.15 + c * 0.3; auto s = [](double x) { return 0.5 - 0.5 * std::cos(PI * Lib::clamp(x)); }; return (p < i ? s(p / i) : p < i + h ? 1 : p < i + h + o ? 1 - s((p - i - h) / o) : 0) * 2 - 1; }
      default: return L.sin(p);
    }
  }
  void run(Ctx& C, int a, int b) override {
    static const double BEATS[11] = {0, 32, 16, 8, 4, 2, 1, 0.5, 1 / 3.0, 0.25, 0.125};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const int nb = b - a; const double sh = V[shape], c = V[chr]; const int si = i32(S[kSync]); const double BE = si >= 0 && si < 11 ? BEATS[si] : NAN;
    const double bpm = truthy(S[kBpm]) ? S[kBpm] : 120; double hz = truthy(BE) ? bpm / 60 / BE : V[rate]; if (C.I[RATE]) hz *= L.exp2(C.I[RATE][a] * 5);
    const bool held = truthy(hd); const double d = held ? 0 : hz / sr; const double po = V[phase] + (C.I[PHASE] ? C.I[PHASE][a] : 0); double yy, zz;
    age += nb / sr; ph += d * nb;
    if (truthy(BE) && truthy(S[kOn]) && !held) { const double u = (S[kNow] + b / sr - S[kZero]) * bpm / 60 / BE, w = u - std::floor(u); if (w < ph - 0.5) ph = 1 + w; else ph = w; }
    if (ph >= 1) { ph -= std::floor(ph); a_ = b_; b_ = L.noise(); n++; k = T == 7 && L.rnd() < c * c * 0.5; }
    const double p = ph + po;
    if (T == 3) {
      const double qq = p - std::floor(p), s = smo(qq); if (!w0) { w0.reset(new Wander(&L, 1, Kit::hash(vi))); w1.reset(new Wander(&L, 1, 0.5)); }
      w0->d = hz * 3.1 / sr; w1->d = hz * 9.7 / sr; const double x = held ? 0 : nb, e = w0->next(x) * sh * 0.5 + w1->next(x) * sh * sh * 0.3; yy = Kit::mix(a_, b_, s) + e; yy = Lib::tanh(yy + (c - 0.4) * 0.8); zz = -Kit::mix(b_, a_, s) + e;
    } else if (T == 4) {
      const double N = 2 + jround(c * 14), qq = p - std::floor(p), g = sh > 0.01 ? Lib::clamp(qq / sh) : 1; auto r = [&](double v) { return jround((v * 0.5 + 0.5) * N) / N * 2 - 1; };
      yy = Kit::mix(r(a_), r(b_), g * g * (3 - 2 * g)); zz = r(L.sin(b_ * 3 + a_));
    } else if (T == 5) {
      const double h = std::min(0.012, d * nb * 0.6), rho = 24 + c * 26; const double kk = std::max(1.0, std::ceil(d * nb * 0.6 / 0.012));
      for (int j = 0; j < std::min(8.0, kk); j++) { const double X = q[0], Y = q[1], Z = q[2]; q[0] += 10 * (Y - X) * h; q[1] += (X * (rho - Z) - Y) * h; q[2] += (X * Y - 8.0 / 3 * Z) * h; }
      const double A = q[0] / 20, B = q[1] / 27, Cc = (q[2] - 25) / 22; yy = sh < 0.5 ? Kit::mix(A, B, sh * 2) : Kit::mix(B, Cc, sh * 2 - 1); zz = Cc;
    } else if (T == 6) {
      const int kk = (int)std::min(64.0, std::max(1.0, std::ceil(d * nb * 40))); const double h = d * nb * 6 / kk;
      for (int j = 0; j < kk; j++) {
        const double x = pd[0], u = pd[1], vx = pd[2], vu = pd[3], G = 1, Dd = x - u, den = 3 - std::cos(2 * Dd);
        const double ax = (-3 * G * std::sin(x) - G * std::sin(x - 2 * u) - 2 * std::sin(Dd) * (vu * vu + vx * vx * std::cos(Dd))) / den, au = (2 * std::sin(Dd) * (2 * vx * vx + 2 * G * std::cos(x) + vu * vu * std::cos(Dd))) / den;
        pd[2] += ax * h; pd[3] += au * h; pd[0] += pd[2] * h; pd[1] += pd[3] * h; const double e = pd[2] * pd[2] + pd[3] * pd[3], f = 1 - (e > 2 + c * 7 ? 0.02 : e < 0.4 + c ? -0.02 : 0) * h; pd[2] *= f; pd[3] *= f;
      }
      yy = Kit::mix(std::sin(pd[0]), std::sin(pd[1]), sh); zz = std::cos(pd[1]);
    } else if (T == 9) {
      p2 = std::fmod(p2 + d * nb * 1.6180339, 1.0); p3 = std::fmod(p3 + d * nb * 0.4142136, 1.0);
      yy = (L.sin(p) + L.sin(p2) * sh + L.sin(p3) * c) / (1 + sh * 0.7 + c * 0.7); zz = (L.sin(p + 0.25) + L.sin(p2 + 0.25) * sh + L.sin(p3 + 0.25) * c) / (1 + sh * 0.7 + c * 0.7);
    } else if (T == 11) {
      static const int M[12] = {1, 2, 3, 1, 4, 2, 6, 3, 1, 8, 2, 4}; const int mi = (int)std::fmod(n + std::floor(sh * 11), 12.0); const double kk = mi >= 0 ? M[mi] : NAN;
      const double qq = std::fmod(p * kk, 1.0), t = 1 - 4 * fa(std::fmod(qq + 0.75, 1.0) - 0.5); yy = Lib::tanh(-L.sin(qq + 0.25) * (1 + c * 6)) / Lib::tanh(1 + c * 6); zz = t;
    } else { yy = wave(T, p, c, sh); zz = wave(T, p + 0.25, c, sh); }
    const double g = Lib::clamp(V[depth] + (C.I[DEPTH] ? C.I[DEPTH][a] : 0), -1, 1) * (V[fade] > 0.0012 ? std::min(1.0, age / V[fade]) : 1); const bool uni = truthy(S[kUni]);
    yy = Lib::clamp(yy, -1.2, 1.2); if (uni) { yy = yy * 0.5 + 0.5; zz = zz * 0.5 + 0.5; } yy = Lib::clamp(yy * g + V[off], -1, 1); zz = Lib::clamp(zz * g + V[off], -1, 1);
    const double kk = V[smooth] > 0.005 ? L.co(V[smooth] * V[smooth] * 0.6) : 1, stp = 1.0 / nb; double u = or0(y0), v = or0(z0); const bool jump = fa(yy - u) > 0.7 && kk == 1; const double du = (yy - u) * stp, dv = (zz - v) * stp; const float sq = ph < 0.5 ? 1.f : 0.f;
    for (int i = a; i < b; i++) { if (jump) u += (yy - u) * 0.3; else u += du; v += dv; y += (u - y) * kk; z += (v - z) * kk; C.O[OUT][i] = (float)y; C.O[INV][i] = (float)(uni ? 1 - y : -y); C.O[QUAD][i] = (float)z; C.O[SQR][i] = sq; }
    y0 = jump ? u : yy; z0 = zz;
  }
};
Reg rLFO("LFO", Def{{"RATE", "DEPTH", "RESET", "HOLD", "PHASE"}, {{"RESET", 2}, {"HOLD", 3}}, {{"OUT", true}, {"INV", true}, {"QUAD", true}, {"SQR", true}},
                     {"rate", "shape", "chr", "depth", "off", "phase", "fade", "smooth"}, {},
                     [](Kit& L, SMap& S, int v, int) -> Core* { return new LFO(L, S, v); }});

// ======================= STEPS =======================
struct StepMod : Core {
  enum { CLK, RESET, JUMP, AMP, HOLD, MORPH };
  enum { OUT, B, GATE, FIRST };
  enum { amp, glide, morph, swing, chr, off };
  Kit& L; double sr, i_ = 0, t = 0, y = 0, z = 0, w = 0, f = 0, ext = 0, ago = 1e9, per = 0.125, hd = NAN, ch = NAN, was = NAN, at = NAN, x = NAN;
  int kType, kLen, kRate, kBpm, kOn, kNow, kZero, kUni, kA, kB, kC;
  StepMod(Kit& lk, SMap& S) : L(lk), sr(lk.sr) {
    kType = S.id("type"); kLen = S.id("len"); kRate = S.id("rate"); kBpm = S.id("bpm"); kOn = S.id("on"); kNow = S.id("now"); kZero = S.id("zero"); kUni = S.id("uni"); kA = S.id("A"); kB = S.id("B"); kC = S.id("C");
  }
  void next(SMap& S) {
    if (truthy(hd)) return; const double n = truthy(S[kLen]) ? S[kLen] : 16; const int T = i32(S[kType]);
    if (T == 6) { const double sgn = L.rnd() < 0.5 ? -1 : 1; const double r1 = L.rnd(), r2 = L.rnd(); i_ = jmod(i_ + sgn * (1 + i32(r1 * r2 * 5 * or0(ch))) + n * 8, n); }
    else i_ = jmod(i_ + 1, T == 7 ? n * 2 : n);
    if (!truthy(i_)) f = 0.01 * sr;
  }
  void ev(const std::string& p, const Ev& e, SMap& S) override {
    if (p == "HOLD") hd = e.on; else if (!truthy(e.on)) return; else if (p == "RESET") { i_ = 0; t = 0; f = 0.01 * sr; }
    else { if (truthy(ext)) { per = Lib::clamp(ago / sr, 0.01, 4); next(S); } else { ext = 1; i_ = 0; } ago = 0; t = 0; }
  }
  bool msg(Obj& o) override { o.num("i", at).num("t", x).num("y", y).num("z", z); return true; }
  void run(Ctx& C, int a, int b) override {
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const double N = truthy(S[kLen]) ? S[kLen] : 16; const J &A = S.arr(kA), &Bv = S.arr(kB), &Cv = S.arr(kC); ch = V[chr];
    if (A.t != J::Arr) return;
    const double bpm = truthy(S[kBpm]) ? S[kBpm] : 120, per0 = 60 / bpm * (truthy(S[kRate]) ? S[kRate] : 0.25), c = V[chr], dp = Lib::clamp(V[amp] + (C.I[AMP] ? C.I[AMP][a] : 0), -1, 1), mo = Lib::clamp(V[morph] + (C.I[MORPH] ? C.I[MORPH][a] : 0));
    ago += b - a; if (truthy(ext) && ago > sr * 3) ext = 0; const float* jp = C.I[JUMP];
    auto el = [](const J& r, double k) { return r.t == J::Arr && k >= 0 ? jval(r.at((size_t)k)) : NAN; };
    for (int i = a; i < b; i++) {
      double pr = truthy(ext) ? per : per0 * (1 + (i32(i_) & 1 ? -1 : 1) * V[swing] * 0.5); t += 1 / sr;
      if (!truthy(ext) && truthy(S[kOn]) && !truthy(hd)) {
        const double u = (S[kNow] + i / sr - S[kZero]) / per0 / 2, q = std::floor(u), fr = (u - q) * 2, ww = 1 + V[swing] * 0.5, od = fr >= ww ? 1 : 0, atv = q * 2 + od; pr = per0 * (od ? 2 - ww : ww); t = (od ? fr - ww : fr) * per0;
        if (atv != was) { if (T == 6) next(S); else { const double M = T == 7 ? N * 2 : N; i_ = jmod(jmod(atv, M) + N * 2, M); if (!truthy(i_)) f = 0.01 * sr; } was = atv; }
      } else if (!truthy(ext) && t >= pr) { t -= pr; next(S); }
      double k = i_; if (T == 7 && k >= N) k = 2 * N - 1 - k; k = jmod(k, N); if (jp) k = jmod(jmod(k + jround(jp[i] * N), N) + N, N);
      const double xx = std::min(1.0, t / pr); at = k; x = xx; const double nx = T == 7 ? k : jmod(k + 1, N); double p = el(A, k), q = el(Bv, k);
      switch (T) {
        case 1: { const int s = i32(el(Cv, k)); const double zz = std::pow(xx, 1 + (c - 0.4) * 1.5); double m;
          switch (s & 7) { case 0: m = 1; break; case 1: m = zz; break; case 2: m = 1 - zz; break; case 3: m = 0.5 - 0.5 * L.sin(zz + 0.25); break; case 4: m = zz < 0.5 ? 1 : 0; break; case 5: m = 1 - 0.999 * zz * zz; break; case 6: m = fa(L.sin(zz)); break; default: m = std::floor(zz * 4) / 3; }
          p *= m; break; }
        case 2: { const double s = Kit::mix(xx, smo(xx), c); p = Kit::mix(p, el(A, nx), s); q = Kit::mix(q, el(Bv, nx), s); break; }
        case 3: { const double e = std::exp(-xx * (8 - c * 7.5)); p *= e; q *= e; break; }
        case 5: p = Kit::mix(p, q, mo); break;
        case 7: q = 1 - p; break;
      }
      if (T != 5 && T != 7 && mo > 0) p = Kit::mix(p, q, mo); if ((T == 0 || T == 5) && (i32(k) & 3) == 0) p = std::min(1.0, p * (1 + c * 0.25)); if (T == 4) q = Lib::clamp(q + (c - 0.4));
      const bool hi = p > 0.5; if (!truthy(S[kUni])) { p = p * 2 - 1; q = q * 2 - 1; } p = Lib::clamp(p * dp + V[off], -1, 1); q = Lib::clamp(q * dp + V[off], -1, 1);
      if (!(i & 15) || i == a) w = L.co(0.0006 + V[glide] * V[glide] * pr * 0.8); y += (p - y) * w; z += (q - z) * w;
      C.O[OUT][i] = (float)y; C.O[B][i] = (float)z; C.O[GATE][i] = hi && xx < 0.9 ? 1.f : 0.f; if (f > 0) f--; C.O[FIRST][i] = f > 0 ? 1.f : 0.f;
    }
  }
};
Reg rSteps("StepMod", Def{{"CLK", "RESET", "JUMP", "AMP", "HOLD", "MORPH"}, {{"CLK", 0}, {"RESET", 1}, {"HOLD", 4}}, {{"OUT", true}, {"B", true}, {"GATE", true}, {"FIRST", true}},
                           {"amp", "glide", "morph", "swing", "chr", "off"}, {},
                           [](Kit& L, SMap& S, int, int) -> Core* { return new StepMod(L, S); }});

// ======================= SAMPLE & HOLD =======================
struct SampleHold : Core {
  enum { SIGNAL, CLK, CHANCE, SLEW, FREEZE, RATE };
  enum { OA, OB, OC, OD, GATE };
  enum { rate, chance, slew, range, off, chr };
  Kit& L; double sr, v[4] = {0}, y[4] = {0}, d[4] = {0}, ph = 0.99, g = 0, mem[16], i_ = 0, n = 0, q[32] = {0}, x = 0, fz = NAN, ex = NAN, on = NAN, hit = NAN; int kType, kScale, kUni, kLen;
  SampleHold(Kit& lk, SMap& S) : L(lk), sr(lk.sr) { for (double& m : mem) m = L.noise(); kType = S.id("type"); kScale = S.id("scale"); kUni = S.id("uni"); kLen = S.id("len"); }
  void ev(const std::string& p, const Ev& e, SMap&) override { if (p == "FREEZE") fz = e.on; else { ex = sr * 4; on = e.on; if (truthy(e.on)) hit = 1; } }
  bool msg(Obj& o) override { o.arr("v", y, 4).num("n", n).num("i", i_); return true; }
  void run(Ctx& C, int a, int b) override {
    static const std::vector<int> SCS[8] = {{}, {0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11}, {0, 2, 4, 5, 7, 9, 11}, {0, 2, 3, 5, 7, 8, 10}, {0, 3, 5, 7, 10}, {0, 2, 3, 5, 7, 9, 10}, {0, 2, 4, 6, 8, 10}, {0, 7}};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const float* sg = C.I[SIGNAL]; const double c = V[chr], ch = Lib::clamp(V[chance] + (C.I[CHANCE] ? C.I[CHANCE][a] : 0)), hz = V[rate] * (C.I[RATE] ? L.exp2(C.I[RATE][a] * 4) : 1), sl = Lib::clamp(V[slew] + (C.I[SLEW] ? C.I[SLEW][a] : 0)), k = sl < 0.005 ? 1 : L.co(sl * sl * 0.8 * std::min(1.0, 6 / hz));
    const int sci = i32(S[kScale]); const std::vector<int>* SC = sci >= 1 && sci < 8 ? &SCS[sci] : nullptr; const bool uni = truthy(S[kUni]);
    auto fit = [&](double xx) { xx = xx * V[range] + V[off]; if (uni) xx = (xx + (V[range] + 0) * 1) * 0.5 + V[off] * 0.5; if (SC) { const double m = jround(xx * 36), o = std::floor(m / 12), s = m - o * 12; double bst = 0; for (int zz : *SC) if (fa(zz - s) < fa(bst - s)) bst = zz; if (12 - s < fa(bst - s)) return (o + 1) * 12 / 36; return (o * 12 + bst) / 36; } return xx; };
    if (ex > 0) ex -= b - a;
    for (int i = a; i < b; i++) {
      bool ht = truthy(hit); hit = 0; if (!(ex > 0)) { ph += hz / sr; if (ph >= 1) { ph -= 1; ht = true; } on = ph < 0.5 ? 1 : 0; } const double s = sg ? sg[i] * 2 : 0;
      if (ht && (truthy(fz) || (T != 5 && T != 7 && L.rnd() > ch))) ht = false;
      if (T == 1 && !truthy(fz) && truthy(on)) { if (sg) v[0] = s; else { x += (L.noise() * 1.6 - x) * 0.004; v[0] = x * 12; } v[0] = Lib::clamp(v[0], -1, 1); v[1] = -v[0]; }
      if (ht) {
        n++; g = 0.008 * sr; const double r = sg ? Lib::clamp(s, -1, 1) : L.noise();
        switch (T) {
          case 0: v[1] = v[0]; v[0] = r; v[2] = -r; v[3] = fa(r); break;
          case 1: v[2] = r; v[3] = v[0]; break;
          case 2: case 3: v[0] = r; v[1] = L.noise(); v[2] = -r; v[3] = L.noise(); break;
          case 4: { const int nn = 1 + (int)jround(c * 7); for (int j = 31; j > 0; j--) q[j] = q[j - 1]; q[0] = r; for (int j = 0; j < 4; j++) v[j] = q[j * nn]; break; }
          case 5: { const double nn = truthy(S[kLen]) ? S[kLen] : 8; i_ = jmod(i_ + 1, nn); const int ii = i32(i_), ni = i32(nn); if (L.rnd() < c * c * ch) mem[ii & 15] = r;
            auto M = [&](double j) { const int jj = i32(j); return jj >= 0 && jj < 16 ? mem[jj] : NAN; }; v[0] = M(ii); v[1] = M(jmod(ii + (ni >> 1), nn)); v[2] = M(nn - 1 - ii); v[3] = M(jmod(ii * 3, nn)); break; }
          case 6: { const double u = r * 0.5 + 0.5; v[0] = c < 0.5 ? Kit::mix(std::pow(r, 3), r, c * 2) : Kit::mix(r, (r > 0 ? 1 : r < 0 ? -1 : r) * std::pow(fa(r), 0.3), c * 2 - 1); v[1] = jround(u * 5) / 2.5 - 1; v[2] = u * u * 2 - 1; v[3] = std::sqrt(u) * 2 - 1; break; }
          case 7: { const bool h = L.rnd() < Lib::clamp(c * 1.25); v[h ? 0 : 1] = r; v[2] = h ? 1 : -1; v[3] = h ? -1 : 1; break; }
          case 8: { for (int j = 0; j < 4; j++) { double zz = v[j] + (j ? L.noise() : r) * (0.08 + c * 0.6); if (zz > 1) zz = 2 - zz; if (zz < -1) zz = -2 - zz; v[j] = Lib::clamp(zz, -1, 1); } break; }
          case 9: { static const int MM[4] = {1, 2, 3, 5}; for (int j = 0; j < 4; j++) if (jmod(n, MM[j]) == 0 || L.rnd() < c * 0.15) v[j] = j || !sg ? (sg ? s : L.noise()) : r; break; }
        }
      }
      for (int j = 0; j < 4; j++) {
        const double to = fit(v[j]);
        if (T == 2) { const double ww = L.co(0.35 * (1.1 - c) / std::max(0.3, hz) * 1.2); d[j] += (to - d[j]) * ww; y[j] += (d[j] - y[j]) * ww; }
        else if (T == 3) { const double ww = 6.28 * hz * (1.5 + c * 6) / sr; d[j] += (to - y[j]) * ww * ww - d[j] * ww * (1.1 - c); y[j] += d[j]; }
        else y[j] += (to - y[j]) * k;
        if (T < 2 && !SC) v[j] *= 1 - c * c * 0.00004; C.O[OA + j][i] = (float)Lib::clamp(y[j], -1.2, 1.2);
      }
      if (g > 0) g--; C.O[GATE][i] = g > 0 ? 1.f : 0.f;
    }
  }
};
Reg rSH("SampleHold", Def{{"SIGNAL", "CLK", "CHANCE", "SLEW", "FREEZE", "RATE"}, {{"CLK", 1}, {"FREEZE", 4}}, {{"A", true}, {"B", true}, {"C", true}, {"D", true}, {"GATE", true}},
                           {"rate", "chance", "slew", "range", "off", "chr"}, {},
                           [](Kit& L, SMap& S, int, int) -> Core* { return new SampleHold(L, S); }});

// ======================= PITCH =======================
struct PitchCV : Core {
  enum { ADD, BEND, VIB, LEGATO, OCT };
  enum { VOCT, GATE, VEL, TRIG, VIBRATO };
  enum { glide, chr, vib, vrate, vdel, bend, trans, drift };
  Kit& L; double sr, t = 48, m = 48, s = 0, o = 0, ph = 0, age = 9, tr = 0; Wander w; double bd = 0, vel = 0, vs = 0, src = 48, x = 1, sl = NAN, any = NAN, on = NAN, lg = NAN, up = NAN, off_ = NAN; int kType;
  PitchCV(Kit& lk, SMap& S, int v) : L(lk), sr(lk.sr), w(&lk, 0.6, Kit::hash(v)) { kType = S.id("type"); }
  void ev(const std::string& p, const Ev& e, SMap&) override {
    if (p == "NOTE") {
      if (truthy(e.on)) { sl = truthy(e.slide) ? e.slide : on; src = truthy(any) ? m : e.midi; if (!truthy(any)) { m = e.midi; any = 1; } t = e.midi; x = 0; on = 1; vel = e.vel; if (!truthy(e.slide)) age = 0; tr = 0.005 * sr; off_ = L.noise(); }
      else on = 0;
    } else if (p == "LEGATO") lg = e.on; else up = e.on;
  }
  bool msg(Obj& ob) override { ob.num("m", m).num("t", t).num("on", truthy(on) ? 1 : 0); return true; }
  void run(Ctx& C, int a, int b) override {
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const double c = V[chr], g = V[glide], tc = 0.002 + g * g * 0.9; const int n = b - a; const double wn = w.next(n);
    const bool gl = T == 2 ? (truthy(sl) || truthy(lg)) : true; const double k = gl && g > 0.004 ? L.co(tc * 0.35) : L.co(0.0006); age += n / sr;
    const double vb = Lib::clamp(V[vib] + (C.I[VIB] ? C.I[VIB][a] : 0)) * Lib::clamp((age - V[vdel]) * 3); const float *bI = C.I[BEND], *aI = C.I[ADD];
    for (int i = a; i < b; i++) {
      x = std::min(1.0, x + 1 / (tc * sr)); const double xx = gl ? x : 1;
      switch (T) {
        case 1: { const double z = Kit::mix(xx, smo(xx), c); m = src + (t - src) * z; break; }
        case 3: { const double z = src + (t - src) * xx; double q = jround(z); const int pc = (int)jmod(jmod(q, 12) + 12, 12); if (c > 0.5 && xx < 1 && (pc == 1 || pc == 3 || pc == 6 || pc == 8 || pc == 10)) q += t > src ? 1 : -1; m += ((xx >= 1 ? t : q) - m) * 0.05; break; }
        case 4: { const double ww = 6.28 / (tc * 2.5 + 0.01) / sr; s += (t - m) * ww * ww - s * ww * (1.5 - c * 1.3); m += s; break; }
        case 5: { o += ((wn * c * 0.9 + or0(off_) * c * 0.5 * std::exp(-age * 4)) - o) * 0.001; m += (t + o - m) * k; break; }
        case 6: { const double from = (c - 0.5) * 48, z = std::exp(-age / (tc * 0.5 + 0.001)); m = t + from * z; break; }
        default: m += (t - m) * k; if (T == 0 && c > 0.05 && fa(t - m) < 0.02) m = t;
      }
      ph += V[vrate] / sr; if (ph >= 1) ph -= 1; const double v = L.sin(ph) * vb; const double bt = (bI ? bI[i] : 0) * V[bend]; bd += (bt - bd) * (T == 7 ? 0.0006 + (1 - c) * 0.004 : 0.02); vs += (vel - vs) * 0.01;
      const double q = m + jround(V[trans]) + (truthy(up) ? 12 : 0) + v * 0.7 + bd + wn * V[drift] * 0.25;
      C.O[VOCT][i] = (float)((q - 48) / 36 + (aI ? aI[i] : 0)); C.O[GATE][i] = truthy(on) ? 1.f : 0.f; C.O[VEL][i] = (float)vs; if (tr > 0) tr--; C.O[TRIG][i] = tr > 0 ? 1.f : 0.f; C.O[VIBRATO][i] = (float)v;
    }
  }
};
Reg rPitch("PitchCV", Def{{"ADD", "BEND", "VIB", "LEGATO", "OCT"}, {{"LEGATO", 3}, {"OCT", 4}}, {{"VOCT", true}, {"GATE", true}, {"VEL", true}, {"TRIG", true}, {"VIBRATO", true}},
                           {"glide", "chr", "vib", "vrate", "vdel", "bend", "trans", "drift"}, {},
                           [](Kit& L, SMap& S, int v, int) -> Core* { return new PitchCV(L, S, v); }});

// ======================= VECTOR =======================
struct Vector : Core {
  enum { IA, IB, IC, ID, IX, IY, NEXT };
  enum { OUT, REST, OX, OY };
  enum { px, py, orbit, rate, chr, focus, width, drive, level };
  Kit& L; int side; double sr, ph = 0, g[4] = {0}, n = 0; Wander w[4]; double l[4] = {0}, e[4] = {0}, X = 0, Y = 0, gt[4] = {0}, k = NAN; int kType;
  Vector(Kit& lk, SMap& S, int side_) : L(lk), side(side_), sr(lk.sr), w{Wander(&lk, 0.4, 0 * 0.27), Wander(&lk, 0.4, 1 * 0.27), Wander(&lk, 0.4, 2 * 0.27), Wander(&lk, 0.4, 3 * 0.27)} { kType = S.id("type"); }
  void ev(const std::string&, const Ev& ev, SMap&) override { if (truthy(ev.on)) n = jmod(n + 1, 4); }
  bool msg(Obj& o) override { o.num("x", X).num("y", Y).arr("g", g, 4); return true; }
  void run(Ctx& C, int a, int b) override {
    static const float Z[128] = {0};
    SMap& S = *C.S; const double* V = C.V; const int T = i32(S[kType]); const int nb = b - a; const double c = V[chr]; const float* In[4] = {C.I[IA], C.I[IB], C.I[IC], C.I[ID]};
    ph = std::fmod(ph + V[rate] * nb / sr, 1.0); const double wob = 1 + jround(c * 4);
    X = Lib::clamp(V[px] + (C.I[IX] ? C.I[IX][a] : 0) + V[orbit] * L.sin(ph), -1, 1); Y = Lib::clamp(V[py] + (C.I[IY] ? C.I[IY][a] : 0) + V[orbit] * L.sin(ph * wob + 0.25), -1, 1);
    const double f = 1 + V[focus] * 3; double* ww = gt;
    auto near = [&](double p, int j, bool cyc) { double d = fa(p - j); if (cyc) d = std::min(d, 4 - d); return std::max(0.0, 1 - d / (0.6 + c * 1.4)); };
    switch (T) {
      case 1: { const double p = (X + 1) * 1.5; for (int j = 0; j < 4; j++) ww[j] = near(p, j, false); break; }
      case 2: { const double p = std::fmod(std::atan2(X, Y) / 6.283185 + 1.125 + n / 4, 1.0) * 4; for (int j = 0; j < 4; j++) ww[j] = near(p, j, true); break; }
      case 3: for (int j = 0; j < 4; j++) ww[j] = j == n ? 1 : 0; break;
      case 5: for (int j = 0; j < 4; j++) { w[j].d = V[rate] * 0.7 / sr; ww[j] = Lib::clamp(0.5 + w[j].next(nb) * (0.4 + c)); } break;
      case 6: { double mx = 0; int kk = 0; for (int j = 0; j < 4; j++) { const double v = e[j] * (1 + ((j == 0 || j == 3 ? -X : X) + (j < 2 ? Y : -Y)) * 0.5) * (j == k ? 1.05 + c : 1); if (v > mx) { mx = v; kk = j; } } k = kk; for (int j = 0; j < 4; j++) ww[j] = j == kk ? 1 : 0; break; }
      default: { const double r = (X + 1) / 2, t = (Y + 1) / 2, q[4] = {(1 - r) * t, r * t, r * (1 - t), (1 - r) * (1 - t)}; double s = 0; for (int j = 0; j < 4; j++) { ww[j] = std::pow(q[j], f * 0.5); s += ww[j] * ww[j]; } s = 1 / std::sqrt(s + 1e-6); for (int j = 0; j < 4; j++) ww[j] *= s; }
    }
    static const double PN[4] = {-1, 1, 0.6, -0.6}; const double sm = T == 3 ? 0.3 - c * 0.28 : T == 6 ? 0.03 : 0.25, dr = 1 + V[drive] * V[drive] * 6, pan = side * V[width], sx = L.lp1(120 * L.exp2(c * 6));
    float *O = C.O[OUT], *R = C.O[REST]; for (int i = a; i < b; i++) O[i] = R[i] = 0;
    for (int j = 0; j < 4; j++) {
      const float* u = In[j] ? In[j] : Z; const double g0 = g[j], g1 = g0 + (ww[j] - g0) * sm, dg = (g1 - g0) / nb, p = 1 + pan * PN[j]; double gg = g0, lp = l[j], ee = e[j];
      for (int i = a; i < b; i++) {
        gg += dg; double z = u[i]; const double A = fa(z); ee += (A - ee) * (A > ee ? 0.01 : 0.0003);
        if (T == 4) { lp += (z - lp) * sx; const double lo = j == 0 || j == 3 ? lp : 0, hi = j == 1 || j == 2 ? z - lp : 0; z = lo + hi; }
        O[i] = (float)(O[i] + z * gg * p); R[i] = (float)(R[i] + z * (1 - std::min(1.0, gg)) * p);
      }
      g[j] = g1; l[j] = lp; e[j] = ee;
    }
    const double lv = V[level];
    for (int i = a; i < b; i++) {
      double y = O[i];
      if (T == 7) { auto at = [&](int j) { return In[j] ? or0(In[j][i]) : 0.0; }; const double A = at(0), B = at(1), Cc = at(2), D = at(3); y = Kit::mix(y, (A * Cc * (1 - X) + B * D * (1 + X)) * 2, c * 1); }
      O[i] = (float)(Lib::tanh(y * dr) / std::pow(dr, 0.7) * lv); R[i] = (float)(Lib::clamp(R[i] * 0.6, -1.2, 1.2) * lv); C.O[OX][i] = (float)X; C.O[OY][i] = (float)Y;
    }
  }
};
Reg rVector("Vector", Def{{"A", "B", "C", "D", "X", "Y", "NEXT"}, {{"NEXT", 6}}, {{"OUT", false}, {"REST", false}, {"X", true}, {"Y", true}},
                           {"x", "y", "orbit", "rate", "chr", "focus", "width", "drive", "level"}, {},
                           [](Kit& L, SMap& S, int, int side) -> Core* { return new Vector(L, S, side); }});

}  // namespace
}  // namespace parts
}  // namespace wa

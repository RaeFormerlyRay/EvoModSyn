// The small worklets of single modules: Kiln, Molt, Tangle, Bounce and the CDJ's crusher (src/kiln.js, molt.js, tangle.js, bounce.js, cdj.js).
#include <cmath>
#include <cstdio>
#include <memory>
#include "../wa.h"
#include "../wa_json.h"
#include "hw.h"

namespace wa {
namespace {

using hw::jval; using hw::truthy; using hw::jround;
const double PI_ = 3.14159265358979323846;
inline double th(double x) { return x < -3 ? -1 : x > 3 ? 1 : x * (27 + x * x) / (27 + 9 * x * x); }
std::string num(double v) { char b[48]; if (std::isfinite(v)) std::snprintf(b, 48, "%.9g", v); else std::snprintf(b, 48, "null"); return b; }
// Object.assign(S, data) for the listed numeric keys
struct Keys { std::vector<std::pair<const char*, double*>> k; void assign(const J& d) { for (auto& p : k) if (d.has(p.first)) *p.second = jval(d[p.first]); } };

// ---------------------------------------------------------------- Kiln: a warm four-stage cascade
struct Kiln : WorkletProc {
  double sr, cut = 1200, res = 0.2, heat = 0.2, poles = 4, body = 1, run = 1, end = 0;
  double y1 = 0, y2 = 0, y3 = 0, y4 = 0, sc, sh, dc = 0, dco = 0, peak = 0; long n = 0;
  Keys S{{{"cut", &cut}, {"res", &res}, {"heat", &heat}, {"poles", &poles}, {"body", &body}, {"run", &run}, {"end", &end}}};
  explicit Kiln(double r) : sr(r), sc(cut), sh(heat) {}
  bool message(const std::shared_ptr<const J>& p) override { S.assign(*p); return true; }
  bool process(std::vector<Bus>& in, std::vector<Bus>& out, Param**, int N) override {
    if (truthy(end)) return false;
    Bus& o = out[0]; o.silent = false; float* lpO = o[0]; float* bpO = o.ch > 1 ? o[1] : o[0]; const float* inp = !in.empty() && !in[0].silent ? in[0][0] : nullptr;
    if (!truthy(run)) { std::fill(lpO, lpO + N, 0.0f); std::fill(bpO, bpO + N, 0.0f); }
    else for (int i = 0; i < N; i++) {
      sc += (cut - sc) * 0.003; sh += (heat - sh) * 0.002;
      const double fc = std::min(sr * 0.22, std::max(20.0, sc)), g = 1 - std::exp(-2 * PI_ * fc / sr), k = res * 3.7, drive = 1 + sh * 5, x = (inp ? inp[i] : 0) * drive;
      if (std::fabs(x) > peak) peak = std::fabs(x); else peak *= 0.9999;
      const double u = th(x * (1 + body * k * 0.5) - k * y4);
      y1 += g * (u - th(y1)); y2 += g * (th(y1) - th(y2)); y3 += g * (th(y2) - th(y3)); y4 += g * (th(y3) - y4);
      if (!std::isfinite(y4)) { y1 = y2 = y3 = y4 = 0; }
      const double tap = poles == 2 ? y2 : poles == 3 ? y3 : y4, mk = 1 / (1 + sh * 4.2); double lp = tap * mk, bp = (y1 - y2) * 1.8 * mk;
      dc += (lp - dc) * 0.0026; lp -= dc; dco += (bp - dco) * 0.0026; bp -= dco; lpO[i] = (float)lp; bpO[i] = (float)bp;
    }
    if (++n % 32 == 0) post(num(peak));
    return true;
  }
};

// ---------------------------------------------------------------- Molt: a stereo envelope- and LFO-swept filter
struct Molt : WorkletProc {
  double sr, cut = 800, res = 0.3, sweep = 0.5, sens = 0.5, att = 0.01, rel = 0.2, gate = 0, lrate = 1, lshape = 0, ldepth = 0, ldest = 0, inv = 0, ext = 0, run = 1, end = 0;
  Keys S{{{"cut", &cut}, {"res", &res}, {"sweep", &sweep}, {"sens", &sens}, {"att", &att}, {"rel", &rel}, {"gate", &gate}, {"lrate", &lrate}, {"lshape", &lshape}, {"ldepth", &ldepth}, {"ldest", &ldest}, {"inv", &inv}, {"ext", &ext}, {"run", &run}, {"end", &end}}};
  double y[2][4] = {{0}}, dc[2] = {0, 0}, gg[2] = {0.1, 0.1}, fcs[2] = {800, 800}, env = 0, ph = 0, amp[2] = {1, 1}, sres; long n = 0;
  explicit Molt(double r) : sr(r), sres(res) {}
  static double wave(double p, double s) { return s == 1 ? (p < 0.5 ? 1 : -1) : s == 2 ? 2 * p - 1 : s == 3 ? 1 - 2 * p : 1 - 4 * std::fabs(p - 0.5); }
  bool message(const std::shared_ptr<const J>& p) override { S.assign(*p); return true; }
  bool process(std::vector<Bus>& in, std::vector<Bus>& out, Param**, int N) override {
    if (truthy(end)) return false;
    Bus& o = out[0]; o.silent = false; float* oL = o[0]; float* oR = o.ch > 1 ? o[1] : o[0]; float* oE = o.ch > 2 ? o[2] : o[0];
    const bool hasA = !in.empty() && !in[0].silent; const float* L = hasA ? in[0][0] : nullptr; const float* R = hasA ? (in[0].ch > 1 ? in[0][1] : in[0][0]) : nullptr; const float* X = in.size() > 1 && !in[1].silent ? in[1][0] : nullptr;
    if (!truthy(run)) { std::fill(oL, oL + N, 0.0f); std::fill(oR, oR + N, 0.0f); std::fill(oE, oE + N, 0.0f); env = 0; }
    else {
      const double aA = std::exp(-1 / (sr * std::max(0.001, att))), aR = std::exp(-1 / (sr * std::max(0.01, rel))), dph = lrate / sr;
      for (int i = 0; i < N; i++) {
        const double l = L ? L[i] : 0, r = R ? R[i] : l; const double lvl = (truthy(ext) && X ? std::fabs(X[i]) : std::max(std::fabs(l), std::fabs(r))) * sens * 6;
        const double tgt = truthy(gate) ? (lvl > 0.5 ? 1 : 0) : std::min(1.0, lvl); env = tgt > env ? aA * env + (1 - aA) * tgt : aR * env + (1 - aR) * tgt; ph += dph; if (ph >= 1) ph -= 1;
        if ((i & 15) == 0) {
          sres += (res - sres) * 0.2; const double w = wave(ph, lshape);
          for (int c = 0; c < 2; c++) { const double lf = c && truthy(inv) ? -w : w, oct = sweep * env * 5 + (ldest != 1 ? lf * ldepth * 2.5 : 0); const double fc = std::min(std::min(8000.0, sr * 0.2), std::max(30.0, cut * std::pow(2.0, oct)));
            fcs[c] = fc; gg[c] = 1 - std::exp(-2 * PI_ * fc / sr); amp[c] = ldest != 0 ? 1 - ldepth * (0.5 - 0.5 * lf) : 1; }
        }
        const double k = sres * 3.6, mk = 1 + k * 0.32, ga = truthy(gate) ? env : 1;
        for (int c = 0; c < 2; c++) {
          double* s = y[c]; const double g = gg[c], x = c ? r : l, u = th(x - k * s[3]);
          s[0] += g * (u - th(s[0])); s[1] += g * (th(s[0]) - th(s[1])); s[2] += g * (th(s[1]) - th(s[2])); s[3] += g * (th(s[2]) - s[3]); if (!std::isfinite(s[3])) { s[0] = s[1] = s[2] = s[3] = 0; }
          double ov = s[3] * mk * amp[c] * ga; dc[c] += (ov - dc[c]) * 0.0026; ov -= dc[c]; if (c) oR[i] = (float)ov; else oL[i] = (float)ov;
        }
        oE[i] = (float)env;
      }
    }
    if (++n % 16 == 0) post("{\"f1\":" + num(fcs[0]) + ",\"f2\":" + num(fcs[1]) + ",\"env\":" + num(env) + "}");
    return true;
  }
};

// ---------------------------------------------------------------- Tangle: two cross-modulated oscillators, a shift register and a filter
struct Tangle : WorkletProc {
  double sr, f1 = 110, f2 = 3, r1 = 0.3, r2 = 0.2, x1 = 0.1, x2 = 0.1, loop = 0.3, cut = 600, res = 1.2, rf = 0.4, mode = 0, src = 0, run = 1, end = 0;
  Keys S{{{"f1", &f1}, {"f2", &f2}, {"r1", &r1}, {"r2", &r2}, {"x1", &x1}, {"x2", &x2}, {"loop", &loop}, {"cut", &cut}, {"res", &res}, {"rf", &rf}, {"mode", &mode}, {"src", &src}, {"run", &run}, {"end", &end}}};
  double p1 = 0, p2 = 0; int reg = 0b10110010; double last2 = 0, cv = 0, cvS = 0, lp = 0, bp = 0, s1, s2, sc, seed = 22222; long n = 0;
  explicit Tangle(double r) : sr(r), s1(f1), s2(f2), sc(cut) {}
  double rnd() { seed = std::fmod(seed * 16807, 2147483647.0); return seed / 2147483647; }
  bool message(const std::shared_ptr<const J>& p) override { S.assign(*p); return true; }
  bool process(std::vector<Bus>&, std::vector<Bus>& out, Param**, int N) override {
    if (truthy(end)) return false;
    Bus& o = out[0]; o.silent = false; float* ou = o[0]; float* rung = o.ch > 1 ? o[1] : o[0];
    if (!truthy(run)) { std::fill(ou, ou + N, 0.0f); std::fill(rung, rung + N, (float)cvS); }
    else for (int i = 0; i < N; i++) {
      s1 += (f1 - s1) * 0.002; s2 += (f2 - s2) * 0.002; sc += (cut - sc) * 0.002;
      const double t1 = 1 - 4 * std::fabs(p1 - 0.5), t2 = 1 - 4 * std::fabs(p2 - 0.5), q1 = p1 < 0.5 ? 1 : -1, q2 = p2 < 0.5 ? 1 : -1; cvS += (cv - cvS) * 0.02;
      const double F1 = std::min(8000.0, s1 * std::pow(2.0, r1 * cvS * 4 + x1 * t2 * 2)), F2 = std::min(4000.0, s2 * std::pow(2.0, r2 * cvS * 4 + x2 * t1 * 2));
      p1 += F1 / sr; if (p1 >= 1) p1 -= 1; p2 += F2 / sr; if (p2 >= 1) p2 -= 1;
      if (q2 > 0 && last2 <= 0) { const int top = (reg >> 7) & 1, inb = q1 > 0 ? 1 : 0, b = rnd() < loop ? top : inb; reg = ((reg << 1) | b) & 255; cv = (((reg >> 5) & 1) * 4 + ((reg >> 6) & 1) * 2 + ((reg >> 7) & 1)) / 7.0; }
      last2 = q2;
      const double x = src == 0 ? (t1 > t2 ? 0.6 : -0.6) : src == 1 ? t1 * 0.7 : (t1 + t2) * 0.35;
      const double fc = std::min(4500.0, std::max(30.0, sc * std::pow(2.0, rf * cvS * 3))), w = 2 * std::sin(PI_ * std::min(0.24, fc / sr)), qd = 1 / std::max(0.6, res);
      lp += w * bp; const double hp = x - lp - qd * bp; bp += w * hp; if (!std::isfinite(lp) || !std::isfinite(bp)) { lp = 0; bp = 0; }
      const double yv = mode == 0 ? lp : mode == 1 ? bp : hp * 0.6; ou[i] = (float)(std::tanh(yv * 1.2) * 0.8); rung[i] = (float)cvS;
    }
    if (++n % 24 == 0) post(std::to_string(reg));
    return true;
  }
};

// ---------------------------------------------------------------- Bounce: four loop tracks, recorded on the beat
struct Bounce : WorkletProc {
  struct T { std::vector<float> buf; long len = 0; double recAt = -1; bool rec = false, has = false, rev = false; double origin = 0; } tr[4];
  bool end = false; long n = 0;
  std::string peaks(const T& t) const {
    const int N = 160; const long step = std::max(1L, (long)std::floor(t.len / (double)N)); std::string s = "[";
    for (int k = 0; k < N; k++) { double m = 0; for (long j = k * step, e = std::min(t.len, j + step); j < e; j += 8) m = std::max(m, (double)std::fabs(t.buf[j])); s += (k ? "," : "") + num(m); }
    return s + "]";
  }
  bool message(const std::shared_ptr<const J>& p) override {
    const J& d = *p; if (truthy(jval(d["end"]))) { end = true; return true; }
    const int k = (int)d["track"].num(-1); if (k < 0 || k > 3) return true; T& t = tr[k]; const std::string& c = d["cmd"].s;
    if (c == "arm") { t.len = (long)d["len"].num(0); t.buf.assign(std::max(0L, t.len), 0.0f); t.recAt = d["at"].num(0); t.rec = true; t.has = false; }
    else if (c == "clear") { t.buf.clear(); t.len = 0; t.rec = false; t.has = false; }
    else if (c == "rev") t.rev = truthy(jval(d["on"]));
    return true;
  }
  double pos(int k, double frame) const { const T& t = tr[k]; return t.has ? std::fmod(std::fmod(frame - t.origin, (double)t.len) + t.len, (double)t.len) / t.len : t.rec && frame >= t.recAt ? (frame - t.recAt) / t.len : -1; }
  bool process(std::vector<Bus>& in, std::vector<Bus>& out, Param**, int N) override {
    if (end) return false;
    const double frame = (double)cx->frame.load(std::memory_order_relaxed); Bus& o = out[0]; o.silent = false; const bool hasIn = !in.empty() && !in[0].silent;
    for (int k = 0; k < 4; k++) {
      T& t = tr[k]; float* ou = k < o.ch ? o[k] : nullptr; const float* inp = hasIn && k < in[0].ch ? in[0][k] : nullptr;
      if (!t.rec && !t.has) { if (ou) std::fill(ou, ou + N, 0.0f); continue; }
      for (int i = 0; i < N; i++) {
        const double f = frame + i;
        if (t.rec && f >= t.recAt) { const long p = (long)(f - t.recAt); if (p < t.len) t.buf[p] = inp ? inp[i] : 0.0f; else { t.rec = false; t.has = true; t.origin = t.recAt; post("{\"done\":" + std::to_string(k) + ",\"peaks\":" + peaks(t) + "}"); } }
        float v = 0; if (t.has) { const long p = (long)std::fmod(std::fmod(f - t.origin, (double)t.len) + t.len, (double)t.len); v = t.buf[t.rev ? t.len - 1 - p : p]; }
        if (ou) ou[i] = v;
      }
    }
    if (++n % 16 == 0) { std::string s = "{\"pos\":["; for (int k = 0; k < 4; k++) s += (k ? "," : "") + num(pos(k, frame)); post(s + "]}"); }
    return true;
  }
};

// ---------------------------------------------------------------- the CDJ's sample-rate and bit crusher
struct Crush : WorkletProc {
  double ph = 0, h[2] = {0, 0}; bool end = false;
  bool message(const std::shared_ptr<const J>& p) override { if (truthy(jval((*p)["end"]))) end = true; return true; }
  bool process(std::vector<Bus>& in, std::vector<Bus>& out, Param** P, int N) override {
    if (end) return false;
    Bus& o = out[0]; o.silent = false; const double st = P[0]->values[0], b = P[1]->values[0], q = b >= 15.95 ? 0 : std::pow(2.0, b - 1); const double ph0 = ph; double p = ph0;
    const bool hasIn = !in.empty() && !in[0].silent;
    for (int c = 0; c < o.ch; c++) {
      float* y = o[c]; if (!hasIn) { std::fill(y, y + N, 0.0f); continue; } const float* x = c < in[0].ch ? in[0][c] : in[0][0]; double hv = c < 2 ? h[c] : 0; p = ph0;
      for (int k = 0; k < N; k++) { p += 1; if (p >= st) { p -= st; hv = truthy(q) ? jround(x[k] * q) / q : x[k]; } y[k] = (float)hv; } if (c < 2) h[c] = hv;
    }
    ph = p; return true;
  }
};

struct Reg {
  Reg() {
    registerProcessor("kiln-proc", [](const std::string&, double sr) -> WorkletProc* { return new Kiln(sr); });
    registerProcessor("molt-proc", [](const std::string&, double sr) -> WorkletProc* { return new Molt(sr); });
    registerProcessor("tangle-proc", [](const std::string&, double sr) -> WorkletProc* { return new Tangle(sr); });
    registerProcessor("bounce-proc", [](const std::string&, double) -> WorkletProc* { return new Bounce(); });
    registerProcessor("pm-crush", [](const std::string&, double) -> WorkletProc* { return new Crush(); });
  }
} reg;

}  // namespace
}  // namespace wa

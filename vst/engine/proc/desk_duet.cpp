// desk_duet.cpp: pm-strip (the Mix Desk's channel and bus compressor with the console's colour, src/desk.js) and
// duet-tap (Duet's onset follower, src/duet.js), as the page's processors do them.
#include <cmath>
#include <cstdio>
#include "../wa.h"
#include "../wa_json.h"

namespace wa {
namespace {

struct Strip : WorkletProc {
  bool bus, end = false; double sr; double v[5] = {0, 0, 0, 0, 0}, s[5] = {0, 0, 0, 0, 0}; double e = 0, g = 0, x[2] = {0, 0}, lo[2] = {0, 0}, dc[2] = {0, 0}; long n = 0;
  enum { K, GLUE, DRIVE, TYPE, KEYED };
  Strip(const J& o, double rate) : bus(o["bus"].t == J::Bool ? o["bus"].n != 0 : o["bus"].num(0) != 0), sr(rate) {}
  bool message(const std::shared_ptr<const J>& m) override {
    const J& d = *m; if (d.t != J::Obj) return true; if (d["end"].t != J::Null && d["end"].num(1) != 0) { end = true; return true; }
    static const char* KEYS[5] = {"k", "glue", "drive", "type", "keyed"};
    for (int i = 0; i < 5; i++) { const J& x_ = d[KEYS[i]]; if (x_.t != J::Null) v[i] = x_.isNum() ? x_.n : NAN; }
    return true;
  }
  bool process(std::vector<Bus>& in, std::vector<Bus>& out, Param**, int nf) override {
    static const double COLOUR[6][3] = {{1, 0, 0}, {1.25, 0.22, 0.6}, {1.1, 0.06, 0.1}, {1.05, 0.1, 0}, {1.4, 0.34, 0.35}, {1.6, 0.18, 0.5}};
    if (end) return false;
    static const float Z[Q] = {0};
    const Bus& I0 = in[0]; const float* a = I0.silent || I0.ch < 1 ? Z : I0[0]; const float* b = !I0.silent && I0.ch > 1 ? I0[1] : a;
    Bus& O = out[0]; float* l = O[0]; float* r = O.ch > 1 ? O[1] : l;
    const float* key = (v[KEYED] != 0 && v[KEYED] == v[KEYED]) && in.size() > 1 && !in[1].silent && in[1].ch > 0 ? in[1][0] : nullptr;
    auto co = [&](double t) { return 1 - std::exp(-1 / (t * sr)); }; for (int q = 0; q < 3; q++) s[q] += (v[q] - s[q]) * 0.12; s[TYPE] = v[TYPE];
    const double k = bus ? s[GLUE] : s[K], thr = bus ? -8 - 20 * k : -10 - 28 * k, sl = bus ? 0.35 + 0.45 * k : 0.45 + 0.42 * k, at = co(bus ? 0.012 : 0.004 + 0.012 * (1 - k)), re = co(bus ? 0.16 : 0.11);
    const double mk = std::pow(10, 0.7 * sl * std::max(0.0, (bus ? -10 : -12) - thr) / 20); const int ti = (int)s[TYPE]; const double* C = s[TYPE] == ti && ti >= 0 && ti < 6 ? COLOUR[ti] : COLOUR[0];
    const bool on = bus && (s[TYPE] > 0 || s[DRIVE] > 0.01); const double d = C[0] * (0.55 + s[DRIVE] * s[DRIVE] * 5), lean = C[1] * (0.35 + s[DRIVE]), low = C[2] * s[DRIVE];
    for (int i = 0; i < nf; i++) {
      double X = a[i], Y = b[i]; const double p = key ? std::fabs((double)key[i]) : std::max(std::fabs(X), std::fabs(Y));
      if (k > 0.004) {
        e += (p - e) * (p > e ? 0.02 : 0.0008); const double o = 20 * std::log10(e + 1e-6) - thr, w = o < -4 ? 0 : o < 4 ? sl * (o + 4) * (o + 4) / 16 : sl * o; g += (w - g) * (w > g ? at : re);
        const double q = std::exp(-g * 0.115129) * (1 + (mk - 1) * std::min(1.0, k * 20)); X *= q; Y *= q;
      }
      if (on) for (int c = 0; c < 2; c++) {
        double q = c ? Y : X; lo[c] += (q - lo[c]) * 0.012; q = (q + lo[c] * low) * d + lean * 0.4; const double u = x[c], D = q - u, z = D > 1e-4 || D < -1e-4 ? (std::log(std::cosh(q)) - std::log(std::cosh(u))) / D : std::tanh((q + u) * 0.5);
        x[c] = q; double m = z / std::pow(d, 0.82); dc[c] += (m - dc[c]) * 0.0007; m -= dc[c]; if (c) Y = m; else X = m;
      }
      l[i] = (float)X; r[i] = (float)Y;
    }
    if (!(g < 60)) g = 0; if (!(e < 60)) e = 0;
    if (++n % 20 == 0 && k > 0.004) { char t[40]; snprintf(t, 40, "%.17g", g); post(t); }
    return true;
  }
};

// Duet's onset detection function: two bands, posted four frames at a time
struct DuetTap : WorkletProc {
  double sr; int hop = 512; double a, bb, y = 0, xp = 0, l = 0, eh = 0, el = 0, s = 0, ph = 0, pl = 0, wl = 0.35, wh = 1, t0 = 0; int n = 0; bool end = false; std::vector<double> odf, rms;
  explicit DuetTap(double rate) : sr(rate) { a = std::exp(-2 * M_PI * 250 / sr); bb = 1 - std::exp(-2 * M_PI * 150 / sr); }
  bool message(const std::shared_ptr<const J>& m) override {
    const J& d = *m; if (d.t != J::Obj) return true; if (d["end"].t != J::Null && d["end"].num(1) != 0) end = true;
    const J& w = d["w"]; if (w.t == J::Arr) { wl = w.at(0).num(NAN); wh = w.at(1).num(NAN); } return true;
  }
  bool push(double x, double& o, double& r) {
    const double yy = a * (y + x - xp); xp = x; y = yy; l += bb * (x - l); eh += yy * yy; el += l * l; s += x * x;
    if (++n < hop) return false;
    const double ch = std::log(1 + 100 * std::sqrt(eh / n)), cl = std::log(1 + 60 * std::sqrt(el / n));
    o = wh * std::max(0.0, ch - ph) + wl * std::max(0.0, cl - pl); r = std::sqrt(s / n); ph = ch; pl = cl; eh = el = s = 0; n = 0; return true;
  }
  static std::string list(const std::vector<double>& v) { std::string out = "["; char b[40]; for (size_t i = 0; i < v.size(); i++) { if (std::isfinite(v[i])) snprintf(b, 40, "%s%.17g", i ? "," : "", v[i]); else snprintf(b, 40, "%snull", i ? "," : ""); out += b; } return out + "]"; }
  bool process(std::vector<Bus>& in, std::vector<Bus>&, Param**, int nf) override {
    if (end) return false; const Bus& I = in[0]; if (I.silent || I.ch < 1) return true;
    const float* c0 = I[0]; const float* c2 = I.ch > 1 ? I[1] : nullptr; const double now = cx->now();
    for (int i = 0; i < nf; i++) {
      double o, r;
      if (push(c2 ? ((double)c0[i] + c2[i]) * 0.5 : c0[i], o, r)) {
        if (odf.empty()) t0 = now + (i + 1) / sr; odf.push_back(o); rms.push_back(r);
        if (odf.size() >= 4) { char b[96]; snprintf(b, 96, "{\"t0\":%.17g,\"dt\":%.17g,\"odf\":", t0, hop / sr); post(std::string(b) + list(odf) + ",\"rms\":" + list(rms) + "}"); odf.clear(); rms.clear(); }
      }
    }
    return true;
  }
};

struct Reg {
  Reg() {
    registerProcessor("pm-strip", [](const std::string& o, double sr) -> WorkletProc* { J j; parseJson(o, j); return new Strip(j, sr); });
    registerProcessor("duet-tap", [](const std::string&, double sr) -> WorkletProc* { return new DuetTap(sr); });
  }
} reg;

}  // namespace
}  // namespace wa

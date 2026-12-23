// Brick (src/brick.js): an eight-track sample drum box with per-track filter, LFO, bit crush and a bus compressor.
// Knuckle (src/knuckle.js): a two-oscillator percussion voice through a ladder filter.
#include "hw.h"

namespace wa {
namespace hw {
namespace {

#define KEYS X(tune) X(play) X(bitr) X(samp) X(strt) X(slen) X(slic) X(kit) X(fa) X(fd) X(fs) X(fr) X(freq) X(reso) X(type) X(fenv) X(atk) X(hold) X(dec) X(drv) \
  X(sdel) X(srev) X(pan) X(vol) X(spd) X(fade) X(dst) X(wav) X(phs) X(mod) X(dep) X(chk)
#define X(k) k,
enum K : int { KEYS NK };
#undef X
#define X(k) #k,
const Keys KS = {KEYS};
#undef X
#undef KEYS

struct Brick : Core {
  Lib& L; const double sr;
  double level = 0.6, comp = 0.3, cut = 0.5, dtime = 0.75, dfb = 0.4, rsize = 0.4, bpm = 120;
  struct Sample { std::shared_ptr<const J> owner; const std::vector<float>* d = nullptr; double sr = 48000; };
  std::unordered_map<std::string, Sample> B;
  struct Track { Rec s = Rec(KS); double lev = 0.7; } T[8];
  struct Out { double inc = 0, l = 0, r = 0, g = 0, d = 0, bit = 0, sr = 0; bool by = false; };
  struct Voice { bool on = false; double age = 0; Env ef, am; SVF f; Out o; Rec own, s; int k = 0; double vel = 0, t = 0, lr = 0, lq = 0, lp = 0, rate = 1, p = 0, lo = 0, hi = 0, lo2 = 0, dir = 1, hold = 0, hy = NAN, edge = 0; const std::vector<float>* b = nullptr; };
  std::vector<Voice> V; Space sp; double age = 0, env = 0, free_ = 0; int tk = 0;
  explicit Brick(Lib& l) : L(l), sr(l.sr), V(12), sp(&l) { for (auto& v : V) { v.ef = Env(&L); v.am = Env(&L); v.f = SVF(&L); v.own = Rec(KS); v.s = Rec(KS); } }
  double wave(double w, double p, double r) const {
    p -= std::floor(p);
    if (w == 0) return L.sin(p); if (w == 1) return Lib::tri(std::fmod(p + 0.25, 1)); if (w == 2) return p < 0.5 ? 1 : -1; if (w == 3) return 1 - 2 * p; if (w == 4) return 2 * p - 1; if (w == 5) return std::exp(-5 * p);
    return r;
  }
  void ctl(Voice& v) {
    const Rec& s = v.s; Out& o = v.o; double tu = 0, fq = 0, rs = 0, vo = 1, pn = 0, dr = 0; v.t += 16 / sr;
    if (truthy(s[dst])) {
      if (s[mod] != 2) v.lp += 16 / sr / (s[spd] * 60 / bpm); if (std::floor(v.lp * 4) != v.lq) { v.lq = std::floor(v.lp * 4); v.lr = L.noise(); }
      const double x = wave(s[wav], v.lp, v.lr) * s[dep] * (s[fade] > 0.01 ? std::min(1.0, v.t / (s[fade] * 3)) : 1);
      if (s[dst] == 1) tu = x * 12; else if (s[dst] == 3) fq = x * 3; else if (s[dst] == 4) rs = x * 0.6; else if (s[dst] == 5) vo = std::max(0.0, 1 + x); else if (s[dst] == 6) pn = x; else if (s[dst] == 7) dr = x;
    }
    o.inc = v.rate * std::pow(2.0, (s[tune] + tu) / 12); const double f = s[freq] * std::pow(2.0, (cut - 0.5) * 6 + fq + s[fenv] * v.ef.v * 6); o.by = s[type] == 0 && f > 15000; v.f.set(jmin(f, 16000.0), 0.6 + std::pow(Lib::clamp(s[reso] + rs), 2) * 8);
    const double p = Lib::clamp(s[pan] + pn, -1, 1); o.l = std::cos((p + 1) * PI / 4) * 1.3; o.r = std::sin((p + 1) * PI / 4) * 1.3; o.g = s[vol] * s[vol] * vo * T[v.k].lev * (0.3 + 0.7 * v.vel) * 1.5; o.d = Lib::clamp(s[drv] + dr);
    o.bit = s[bitr] > 0.02 ? std::pow(2.0, 15 - s[bitr] * 12) : 0; o.sr = s[bitr] > 0.4 ? 1 + (s[bitr] - 0.4) * 14 : 0;
  }
  void data(const std::shared_ptr<const J>& owner, const J& d) override {
    const J& f = d["d"]; if (f.t != J::F32) return; Sample& b = B[d["key"].s]; b.owner = owner; b.d = f.f.get(); b.sr = d["sr"].num(48000);
  }
  bool msg(std::string& s) override { Obj(s).num("gr", env).done(); return true; }
  void set(const J& o) override {
    for (auto& kv : o.o) {
      const std::string& k = kv.first; const J& x = kv.second;
      if (k == "tr") { for (auto& q : x.a) { const int tk_ = (int)q["k"].num(-1); if (tk_ < 0 || tk_ > 7) continue; T[tk_].s = Rec(KS); T[tk_].s.assign(q["s"], KS); for (auto& v : V) if (v.on && v.k == tk_) v.s = Rec::over(T[tk_].s, v.own); } }
      else if (k.size() == 2 && k[0] == 'l' && k[1] >= '1' && k[1] <= '8') T[k[1] - '1'].lev = x.num() * x.num() * 2;
      else if (k == "level") level = jval(x); else if (k == "comp") comp = jval(x); else if (k == "cut") cut = jval(x); else if (k == "dtime") dtime = jval(x); else if (k == "dfb") dfb = jval(x); else if (k == "rsize") rsize = jval(x); else if (k == "bpm") bpm = jval(x);
    }
    sp.set(dtime * 60 / bpm, dfb, rsize, NAN, NAN);
  }
  void on(const J& e) override {
    const int ek = (int)e["k"].num(-1); if (ek < 0 || ek > 7) return; Track& t = T[ek]; Rec own(KS); if (e["s"].t == J::Obj) own.assign(e["s"], KS); const Rec s = Rec::over(t.s, own);
    auto it = B.find(e["b"].s); if (e["b"].t != J::Str || it == B.end()) return; const Sample& b = it->second;
    for (auto& v : V) if (v.on && (v.k == ek || (truthy(s[chk]) && v.s[chk] == s[chk]))) { v.am.st = 3; v.am.r = 1 - std::exp(-1 / (0.004 * sr)); }
    Voice& v = pick(V); v.own = own; v.s = s; v.k = ek; v.on = true; v.age = ++age; v.vel = e["vel"].num(NAN); v.b = b.d; v.t = 0; v.lr = L.noise(); v.lq = 0; v.lp = s[mod] == 0 ? free_ / (s[spd] * 60 / bpm) : s[phs];
    const double er = e["rate"].num(NAN), es = e["semi"].num(NAN); v.rate = b.sr / sr * (truthy(er) ? er : 1) * std::pow(2.0, (truthy(es) ? es : 0) / 12);
    const double a = e["a"].isNum() ? e["a"].n * b.sr : 0, z = e["z"].isNum() ? e["z"].n * b.sr : (double)b.d->size(), n = z - a, off = Lib::clamp(s[strt] + (s[dst] == 2 ? wave(s[wav], v.lp, v.lr) * s[dep] : 0), 0, 0.97);
    const bool pl = truthy(s[play]); v.p = pl ? z - 2 - off * n : a + off * n; v.lo = a; v.hi = jmin(z, v.p + (pl ? 0 : s[slen] * n)); v.lo2 = pl ? jmax(a, v.p - s[slen] * n) : a; v.dir = pl ? -1 : 1;
    v.am.on(s[atk], 0.01, 1, s[dec], s[atk] + s[hold], true); v.ef.on(s[fa], s[fd], s[fs], s[fr], s[hold] + s[dec], true); v.f.clear(); v.hold = 0; v.edge = 0; ctl(v);
  }
  void render(float* oL, float* oR, int a, int b, const float*, const float*, const float*, std::vector<float*>*) override {
    const double lv = level * level * 1.7, th = 0.5 - comp * 0.42, ra = comp * 0.8, mk = 1 + comp * 0.9;
    for (int i = a; i < b; i++) {
      double l = 0, r = 0, d = 0, h = 0; const bool k = (tk = (tk + 1) & 15) == 0; free_ += 1 / sr;
      for (int n = 0; n < 12; n++) {
        Voice& v = V[n]; if (!v.on) continue; const Rec& s = v.s; const double am = v.am.next(); v.ef.next(); if (!v.am.st) { v.on = false; continue; } if (k) ctl(v);
        const Out& o = v.o; const double ixd = std::floor(v.p), fr = v.p - ixd, left = v.dir > 0 ? v.hi - v.p : v.p - v.lo2; if (left <= 2) { v.on = false; continue; }
        const std::vector<float>& bb = *v.b; const long ix = (long)ixd; const double y0 = ix >= 0 && ix < (long)bb.size() ? (double)bb[ix] : NAN, y1r = ix + 1 >= 0 && ix + 1 < (long)bb.size() ? (double)bb[ix + 1] : 0, y1 = truthy(y1r) ? y1r : 0;
        double y = y0 + (y1 - y0) * fr; if (left < 64) y *= left / 64; if (v.edge < 1) { v.edge += 0.03; y *= v.edge; } v.p += o.inc * v.dir;
        if (truthy(o.sr)) { v.hold -= 1; if (v.hold <= 0) { v.hold += o.sr; v.hy = y; } y = v.hy; } if (truthy(o.bit)) y = jround(y * o.bit) / o.bit;
        if (!o.by) { const double lp = v.f.run(y); y = s[type] == 0 ? lp : s[type] == 1 ? v.f.bp * v.f.k * 1.4 : s[type] == 2 ? v.f.hp : y + v.f.bp * v.f.k * 1.2; } if (o.d > 0.01) y = Lib::tanh(y * (1 + o.d * 8)) * (1 - o.d * 0.45);
        y *= am * o.g; l += y * o.l; r += y * o.r; d += y * s[sdel]; h += y * s[srev];
      }
      sp.run(0, d * 0.7, h * 0.7); l += sp.oL; r += sp.oR; const double pk = std::max(std::fabs(l), std::fabs(r)); env += (pk - env) * (pk > env ? 0.004 : 0.00025);
      const double g = env > th && truthy(ra) ? std::pow(th / env, ra) * mk : mk; oL[i] = (float)(Lib::tanh(l * g) * lv); oR[i] = (float)(Lib::tanh(r * g) * lv);
    }
  }
};
Define<Lib, Brick> regBrick("brick");

struct Knuckle : Core {
  Lib& L; const double sr;
  double f1 = 60, f2 = 90, w1 = 0, w2 = 0, sync = 0, fm = 0, e1 = 0.5, e2 = 0.5, pdec = 0.1, m1s = 0.8, m2s = 0.4, noise = 0.1, cut = 800, res = 0.3, mode = 0, feg = 0.4, fdec = 0.2, nmod = 0, adec = 0.3, atk = 0, drive = 0.2, level = 0.6, rev = 0.1, del = 0, bpm = 120;
  Fields S{F_(f1), F_(f2), F_(w1), F_(w2), F_(sync), F_(fm), F_(e1), F_(e2), F_(pdec), {"m1", &m1s}, {"m2", &m2s}, F_(noise), F_(cut), F_(res), F_(mode), F_(feg), F_(fdec), F_(nmod), F_(adec), F_(atk), F_(drive), F_(level), F_(rev), F_(del), F_(bpm)};
  Ladder lad; Space sp; double p1 = 0, p2 = 0, pe = 0, fe = 0, ae = 0, at = 1, vel = 0.8, m1 = 1, m2 = 1, nz = 0, dc = 0, fc = 800; int k = 0; bool on_ = false;
  explicit Knuckle(Lib& l) : L(l), sr(l.sr), lad(&l), sp(&l) {}
  void set(const J& o) override { S.assign(o); sp.set(45 / bpm, 0.4, 0.45, NAN, NAN); }
  bool msg(std::string& s) override { Obj(s).num("env", ae).num("pe", pe).done(); return true; }
  void on(const J& e) override { vel = e["vel"].num(NAN); m1 = e["r1"].num(NAN); m2 = e["r2"].num(NAN); pe = fe = 0.35 + 0.65 * vel; at = truthy(atk) ? 0 : 1; if (truthy(atk)) ae *= 0.3; else ae = 0.2 + 0.8 * vel; on_ = true; }
  void render(float* oL, float* oR, int a, int b, const float*, const float*, const float*, std::vector<float*>*) override {
    const double kp = std::exp(-1 / (pdec * sr / 3)), kf = std::exp(-1 / (fdec * sr / 3)), ka = std::exp(-1 / (adec * (0.5 + vel * 0.6) * sr / 3)), lv = level * level * 2, dr = 1 + drive * 5;
    for (int i = a; i < b; i++) {
      double y = 0;
      if (on_) {
        pe *= kp; fe *= kf; if (at < 1) { at += 1 / (0.012 * sr); ae += (0.2 + 0.8 * vel - ae) * 0.004; } else { ae *= ka; if (ae < 0.0002) on_ = false; }
        const double d1 = std::min(0.2, f1 * m1 * std::pow(2.0, e1 * pe * 4) / sr); p1 += d1; bool wrap = false; if (p1 >= 1) { p1 -= 1; wrap = true; } const double o1 = truthy(w1) ? Lib::sqr(p1, d1) * 0.7 : Lib::tri(std::fmod(p1 + 0.25, 1));
        const double d2 = std::min(0.2, std::max(0.0, f2 * m2 * std::pow(2.0, e2 * pe * 4) * (1 + o1 * fm * 3) / sr)); p2 += d2; if (p2 >= 1) p2 -= 1; if (truthy(sync) && wrap) p2 = p1 / d1 * d2;
        const double o2 = truthy(w2) ? Lib::sqr(p2, truthy(d2) ? d2 : 1e-6) * 0.7 : Lib::tri(std::fmod(p2 + 0.25, 1)), n = L.noise(); nz += (n - nz) * 0.6;
        if ((k = (k + 1) & 7) == 0) { fc = cut * std::pow(2.0, feg * fe * 5 + nz * nmod * 3); lad.set(jmin(fc, 9000.0), res); }
        const double x = o1 * m1s + o2 * m2s + nz * noise * 0.9, lp = lad.run(x * 0.9); y = (truthy(mode) ? (x * 0.9 - lp) : lp) * ae; y = Lib::tanh(y * dr) / std::pow(dr, 0.5); dc += (y - dc) * 0.001; y -= dc;
      }
      sp.run(0, y * del * 0.7, y * rev * 0.7); oL[i] = (float)(Lib::tanh(y + sp.oL) * lv); oR[i] = (float)(Lib::tanh(y + sp.oR) * lv);
    }
  }
};
Define<Lib, Knuckle> regKnuckle("knuckle");

}  // namespace
}  // namespace hw
}  // namespace wa

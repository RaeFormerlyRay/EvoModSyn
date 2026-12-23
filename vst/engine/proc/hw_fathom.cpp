// Fathom (src/fathom.js): four tracks of FM tone, FM drum and swarm voices with two LFOs each, into chorus, delay, hall.
#include "hw.h"

namespace wa {
namespace hw {
namespace {

#define KEYS X(mono) X(port) X(aa) X(ad) X(ae) X(ra) X(ba) X(bd) X(be) X(rb) X(rb_1) X(mach) X(fa) X(fd) X(fs) X(fr) X(atk) X(dec) X(sus) X(rel) X(swt) X(ndec) \
  X(mod1) X(mod2) X(phs1) X(phs2) X(wav1) X(wav2) X(dst1) X(dst2) X(spd1) X(spd2) X(fad1) X(fad2) X(key1) X(key2) X(dep1) X(dep2) X(al) X(bl) X(mix) X(freq) X(fenv) \
  X(reso) X(type) X(pan) X(vol) X(fold) X(base) X(dtun) X(srr) X(bitr) X(ncol) X(algo) X(rc) X(harm) X(fdbk) X(tune) X(swd) X(nlev) X(tick) X(sdet) X(anim) X(shape) \
  X(swrm) X(ssub) X(snoi) X(sync) X(swid) X(drv) X(scho) X(sdel) X(srev)
#define X(k) k,
enum K : int { KEYS NK };
#undef X
#define X(k) #k,
const Keys KS = {KEYS};
#undef X
const int MOD[2] = {mod1, mod2}, PHS[2] = {phs1, phs2}, WAV[2] = {wav1, wav2}, DST[2] = {dst1, dst2}, SPD[2] = {spd1, spd2}, FAD[2] = {fad1, fad2}, KEY[2] = {key1, key2}, DEP[2] = {dep1, dep2};

struct Fathom : Core {
  Lib& L; const double sr;
  double level = 0.6, drive = 0.1, bright = 0.5, cut = 0.5, decay = 0.5, bpm = 120, dtime = 0.75, dfb = 0.4, rsize = 0.5;
  struct Track { Rec s = Rec(KS); double lev = 0.7, last = 0; } T[4];
  struct Lfo { double p = 0, v = 0, r = 0, hold = 0; bool held = false; };
  struct Out { double f = 0, la = 0, lb = 0, x = 0, y = 0, pl = 0, pr = 0, g = 0, fold = 0, hp = 0, dc = 0, sr = 0, bit = 0; };
  struct Voice {
    bool on = false; double age = 0; double p[8] = {0}; Env ea, eb, ef, am; SVF f1, f2, nf; double hp = 0; Lfo l[2]; double fb = 0, fb2 = 0;
    Rec own, s; int k = 0; double vel = 0, f = 0, cur = 0, gl = 0, t = 0, midi = 0, sw = 0, sk = 0, n = 0, nk = 0, c = 0, hold = 0, hy = NAN, sub = NAN, side = 0; Out o;
  };
  std::vector<Voice> V; Space sp; double free_[2] = {0, 0}; double age = 0; int hot = 0; double dcL = 0, dcR = 0;
  struct Alg { int m, c; };
  static constexpr Alg ALG[8] = {{1 | 8 | 32, 0}, {1 | 16 | 32, 1}, {2 | 8 | 32, 0}, {1 | 32, 1}, {4 | 16 | 32, 0}, {1 | 2 | 4, 2}, {32, 3}, {0, 4}};
  static constexpr double DT[7] = {0, -0.11, 0.13, -0.29, 0.31, -0.47, 0.53};

  explicit Fathom(Lib& l) : L(l), sr(l.sr), V(8), sp(&l) {
    for (auto& v : V) { v.ea = Env(&L); v.eb = Env(&L); v.ef = Env(&L); v.am = Env(&L); v.f1 = SVF(&L); v.f2 = SVF(&L); v.nf = SVF(&L); v.own = Rec(KS); v.s = Rec(KS); }
  }
  double wave(double w, double p, const Lfo& l) const {
    p -= std::floor(p);
    if (w == 0) return L.sin(p); if (w == 1) return Lib::tri(std::fmod(p + 0.25, 1)); if (w == 2) return p < 0.5 ? 1 : -1; if (w == 3) return 1 - 2 * p; if (w == 4) return 2 * p - 1; if (w == 5) return std::exp(-5 * p);
    return l.r;
  }
  void start(const J& e) {
    const int ek = (int)e["k"].num(); if (ek < 0 || ek > 3) return; Track& t = T[ek]; Voice* v = nullptr;
    Rec own(KS); if (e["s"].t == J::Obj) own.assign(e["s"], KS);
    const double mn = own[K::mono] == own[K::mono] ? own[K::mono] : t.s[K::mono];
    if (truthy(mn)) { for (auto& x : V) if (x.on && x.k == ek) { v = &x; break; } for (auto& o : V) if (&o != v && o.on && o.k == ek) o.am.off(); }
    if (!v) v = &pick(V);
    v->own = own; v->s = Rec::over(t.s, own); const Rec& s = v->s;
    const bool was = v->on && v->k == ek; const double dk = std::pow(4.0, decay * 2 - 1), dur = e["dur"].num(NAN), vel = e["vel"].num(NAN), midi = e["midi"].num(NAN);
    v->k = ek; v->on = true; v->age = ++age; v->vel = vel; v->f = Lib::mtof(midi); v->cur = s[port] > 0.01 && truthy(t.last) ? t.last : v->f; t.last = v->f;
    v->gl = 1 - std::exp(-1 / (sr / 16 * (0.004 + s[port] * 0.35))); v->t = 0; v->midi = midi;
    auto hi = [](double r) { return r >= 3 ? 0.35 : 1; };
    const double rbm = (s[rb] != s[rb] || s[rb_1] != s[rb_1]) ? NAN : std::max(s[rb], s[rb_1]);
    v->ea.on(s[aa], s[ad] * dk * hi(s[ra]), s[ae] * (hi(s[ra]) < 1 ? 0.5 : 1), 0.4, dur, !was); v->eb.on(s[ba], s[bd] * dk * hi(rbm), s[be] * (hi(rbm) < 1 ? 0.5 : 1), 0.4, dur, !was);
    const bool drum = s[mach] == 1; v->ef.on(s[fa], s[fd] * dk, s[fs], s[fr], dur, true); v->am.on(s[atk], s[dec] * dk, drum ? 0 : s[sus], s[rel], drum ? 9 : dur, false);
    if (!was) { for (double& x : v->p) x = 0; if (s[mach] == 2) for (int i = 0; i < 8; i++) v->p[i] = L.rnd(); v->f1.clear(); v->f2.clear(); v->hp = 0; v->fb = v->fb2 = 0; }
    v->sw = 1; v->sk = std::exp(-1 / (s[swt] * sr)); v->n = 1; v->nk = std::exp(-1 / (s[ndec] * sr)); v->c = 1; v->hold = 0;
    for (int i = 0; i < 2; i++) { Lfo& l = v->l[i]; const double mo = s[MOD[i]]; l.p = mo == 0 ? free_[i] : s[PHS[i]]; l.r = L.noise(); l.v = 0; l.held = mo == 2; if (l.held) l.hold = wave(s[WAV[i]], free_[i], l); }
    ctl(*v);
  }
  void ctl(Voice& v) {
    const Rec& s = v.s; Out& o = v.o; double pit = 0, la = 0, lb = 0, mx = 0, fq = 0, rs = 0, vo = 1, pn = 0, fo = 0; v.t += 16 / sr;
    for (int i = 0; i < 2; i++) {
      Lfo& l = v.l[i]; const double de = s[DST[i]]; if (!truthy(de)) continue; const double mo = s[MOD[i]], bt = s[SPD[i]] * 60 / bpm, fade = s[FAD[i]] > 0.01 ? std::min(1.0, v.t / (s[FAD[i]] * 3)) : 1;
      const double q = l.p; if (mo != 2) { l.p += 16 / sr / bt; if (l.p >= 1) { if (mo == 3) l.p = 0.9999; else { l.p -= 1; l.r = L.noise(); } } } if (std::floor(l.p * 4) != std::floor(q * 4) && s[WAV[i]] == 6) l.r = L.noise();
      double x = l.held ? l.hold : wave(s[WAV[i]], l.p, l); const double k = s[KEY[i]]; l.v += (x - l.v) * (k > 0.01 ? 0.3 * (1 - k) * (1 - k) + 0.002 : 1); x = l.v * s[DEP[i]] * fade;
      if (de == 1) pit += x * std::fabs(x) * 12; else if (de == 2) la += x; else if (de == 3) lb += x; else if (de == 4) mx += x; else if (de == 5) fq += x * 3; else if (de == 6) rs += x * 0.6; else if (de == 7) vo *= std::max(0.0, 1 + x); else if (de == 8) pn += x; else fo += x;
    }
    v.cur += (v.f - v.cur) * v.gl; const double f = v.cur * std::pow(2.0, pit / 12), br = bright * 2, key = v.midi > 72 ? std::pow(2.0, (72 - v.midi) / 18) : 1; o.f = f;
    o.la = Lib::clamp(s[al] + la * 0.5) * br * key * 0.85; o.lb = Lib::clamp(s[bl] + lb * 0.5) * br * key * 0.85; const double m = Lib::clamp(s[mix] + mx, -1, 1) * 0.5 + 0.5; o.x = std::cos(m * PI / 2); o.y = std::sin(m * PI / 2);
    const double fc = s[freq] * std::pow(2.0, (cut - 0.5) * 6 + fq + s[fenv] * v.ef.v * 5), q = 0.6 + std::pow(Lib::clamp(s[reso] + rs), 2) * 9; v.f1.set(jmin(fc, 15000.0), s[type] == 1 ? 0.6 : q); if (s[type] == 1) v.f2.set(jmin(fc, 15000.0), q);
    const double pan_ = Lib::clamp(s[pan] + pn, -1, 1); o.pl = std::cos((pan_ + 1) * PI / 4) * 1.2; o.pr = std::sin((pan_ + 1) * PI / 4) * 1.2; o.g = s[vol] * vo * T[v.k].lev * (0.35 + 0.65 * v.vel); o.fold = Lib::clamp(s[fold] + fo); o.hp = s[base] > 25 ? L.lp1(s[base]) : 0;
    o.dc = std::pow(2.0, s[dtun] * s[dtun] * 0.25 / 12); o.sr = s[srr] > 0.02 ? 1 + s[srr] * s[srr] * 24 : 0; o.bit = s[bitr] > 0.02 ? std::pow(2.0, 15 - s[bitr] * 12) : 0; if (s[mach] == 1) v.nf.set(s[ncol], 0.7);
  }
  double tone(Voice& v, const Rec& s, const Out& o) {
    double* p = v.p; const Alg& a_ = ALG[std::max(0, std::min(7, (int)s[algo]))]; const double f = o.f / sr, h = s[harm]; const double A = v.ea.v * o.la, B = v.eb.v * o.lb;
    auto hx = [](double x) { return x >= 3 ? 1.6 / x : 1; }; const double rA = s[ra], rB1 = s[rb], rB2 = s[rb_1];
    p[0] += f * s[rc]; p[1] += f * rA * o.dc; p[2] += f * rB1; p[3] += f * rB2 / o.dc; for (int i = 0; i < 4; i++) if (p[i] >= 1) p[i] -= 1;
    const double y3 = L.sin(p[3]); const int m = a_.m; double a2 = 0, a1 = 0, a0 = 0; const double i3 = y3 * B * hx(rB2);
    if (m & 1) a2 += i3; if (m & 2) a1 += i3; if (m & 4) a0 += i3; const double y2 = L.sin(p[2] + a2), i2 = y2 * B * hx(rB1); if (m & 8) a1 += i2; if (m & 16) a0 += i2;
    double y1 = L.sin(p[1] + a1 + (v.fb + v.fb2) * s[fdbk] * 0.28); if (h < 0) y1 = (y1 - h * 0.6 * L.sin(p[1] * 2 + a1)) / (1 - h * 0.4); v.fb2 = v.fb; v.fb = y1; if (m & 32) a0 += y1 * A * hx(rA);
    double y0 = L.sin(p[0] + a0); if (h > 0) y0 = (y0 + h * (0.6 * L.sin(p[0] * 2 + a0) + 0.4 * L.sin(p[0] * 3 + a0))) / (1 + h * 0.5);
    const int c = a_.c;
    return c == 0 ? o.x * y0 + o.y * y1 * std::min(1.0, 0.15 + v.ea.v) : c == 1 ? o.x * y0 + o.y * y2 * std::min(1.0, 0.15 + v.eb.v) : c == 2 ? o.x * y0 + o.y * 0.6 * (y1 * v.ea.v + y2 * v.eb.v) : c == 3 ? o.x * y0 + o.y * 0.6 * v.eb.v * (y2 + y3) : 0.65 * (o.x * (y0 + y2 * v.eb.v) + o.y * (y1 * v.ea.v + y3 * v.eb.v));
  }
  double drum(Voice& v, const Rec& s, const Out& o) {
    v.sw *= v.sk; v.n *= v.nk; v.c *= 0.985; double* p = v.p; const double f = o.f * std::pow(2.0, s[tune] / 12 + v.sw * s[swd] * 5) / sr; p[1] += f * s[ra]; p[0] += f * s[rc]; if (p[1] >= 1) p[1] -= 1; if (p[0] >= 1) p[0] -= 1;
    const double y1 = L.sin(p[1] + v.fb * s[fdbk] * 0.4); v.fb = y1; double y = L.sin(p[0] + y1 * v.ea.v * o.la * (s[ra] >= 3 ? 1.6 / s[ra] : 1)); if (o.fold > 0.01) y = L.sin(y * (0.25 + o.fold * 1.1));
    const double w = L.noise(); v.nf.run(w); return y + v.nf.bp * v.n * s[nlev] * 2.2 + (v.c > 0.001 ? w * v.c * s[tick] * 0.8 : 0);
  }
  double swarm(Voice& v, const Rec& s, const Out&) {
    double* p = v.p; const double f = v.o.f / sr; double a = 0, b = 0;
    for (int i = 0; i < 7; i++) {
      const double d = f * std::pow(2.0, DT[i] * s[sdet] * s[sdet] * 1.4 / 12 * (1 + (i ? s[anim] * 0.8 * L.sin(p[7] * (1 + i * 0.13) + i * 0.17) : 0))); p[i] += d; if (p[i] >= 1) p[i] -= 1;
      double y = -Lib::saw(p[i], d); if (s[shape] > 0.01) y = y * (1 - s[shape]) + Lib::sqr(p[i], d) * s[shape] * 0.8; const double g = i ? s[swrm] * 0.5 : 0.7; if (i % 2 || !i) a += y * g; if (!(i % 2)) b += y * g;
    }
    p[7] += 0.23 / sr; if (p[7] > 1000) p[7] = 0; v.sub = (truthy(v.sub) ? v.sub : 0) + f / 2; if (v.sub >= 1) v.sub -= 1;
    const double su = L.sin(v.sub) * s[ssub] * 0.9, n = s[snoi] > 0.01 ? L.noise() * s[snoi] * 0.4 : 0; double l = a * 0.55 + su + n, r = b * 0.55 + su + n;
    if (s[sync] > 0.01) { l = L.sin(l * (0.25 + s[sync])); r = L.sin(r * (0.25 + s[sync])); } v.side = (l - r) * 0.5 * s[swid]; return (l + r) * 0.5;
  }
  void set(const J& o) override {
    for (auto& kv : o.o) {
      const std::string& k = kv.first; const J& x = kv.second;
      if (k == "tr") { for (auto& q : x.a) { const int tk = (int)q["k"].num(-1); if (tk < 0 || tk > 3) continue; T[tk].s = Rec(KS); T[tk].s.assign(q["s"], KS); for (auto& v : V) if (v.on && v.k == tk) v.s = Rec::over(T[tk].s, v.own); } }
      else if (k.size() == 2 && k[0] == 'l' && k[1] >= '1' && k[1] <= '4') T[k[1] - '1'].lev = x.num() * x.num() * 1.4;
      else if (k == "level") level = x.num(level); else if (k == "drive") drive = x.num(drive); else if (k == "bright") bright = x.num(bright); else if (k == "cut") cut = x.num(cut); else if (k == "decay") decay = x.num(decay);
      else if (k == "bpm") bpm = x.num(bpm); else if (k == "dtime") dtime = x.num(dtime); else if (k == "dfb") dfb = x.num(dfb); else if (k == "rsize") rsize = x.num(rsize);
    }
    sp.set(dtime * 60 / bpm, dfb, rsize, NAN, NAN);
  }
  void on(const J& e) override { start(e); }
  bool msg(std::string& s) override { int n = 0; for (auto& v : V) if (v.on) n++; Obj(s).num("voices", n).done(); return true; }
  void render(float* oL, float* oR, int a, int b, const float*, const float*, const float*, std::vector<float*>*) override {
    const double lv = level * level * 1.5, dr = 1 + drive * 5, dg = 1 / std::pow(dr, 0.55);
    for (int i = a; i < b; i++) {
      double l = 0, r = 0, c = 0, d = 0, h = 0; const bool k = (hot = (hot + 1) & 15) == 0;
      if (k) for (int q = 0; q < 2; q++) { const double sp_ = T[0].s[SPD[q]]; free_[q] += 16 / sr / ((truthy(sp_) ? sp_ : 4) * 60 / bpm); if (free_[q] >= 1) free_[q] -= 1; }
      for (int n = 0; n < 8; n++) {
        Voice& v = V[n]; if (!v.on) continue; const Rec& s = v.s; v.ea.next(); v.eb.next(); v.ef.next(); const double am = v.am.next(); if (!v.am.st) { v.on = false; continue; } if (k) ctl(v); const Out& o = v.o; v.side = 0;
        double y = s[mach] == 0 ? tone(v, s, o) : s[mach] == 1 ? drum(v, s, o) : swarm(v, s, o);
        if (truthy(o.sr)) { v.hold -= 1; if (v.hold <= 0) { v.hold += o.sr; v.hy = y; } y = v.hy; } if (truthy(o.bit)) y = jround(y * o.bit) / o.bit;
        double z = v.f1.run(y); if (s[type] == 1) z = v.f2.run(z); else if (s[type] == 2) z = v.f1.bp * v.f1.k * 1.4; else if (s[type] == 3) z = v.f1.hp; if (truthy(o.hp)) { v.hp += (z - v.hp) * o.hp; z -= v.hp; }
        if (s[drv] > 0.01) z = Lib::tanh(z * (1 + s[drv] * 6)) * (1 - s[drv] * 0.35); z *= am * o.g; const double sd = v.side * am * o.g * 0.7; l += z * o.pl + sd; r += z * o.pr - sd; c += z * s[scho]; d += z * s[sdel]; h += z * s[srev];
      }
      sp.run(c * 0.8, d * 0.8, h * 0.9); l = (l + sp.oL * 0.9) * 0.8; r = (r + sp.oR * 0.9) * 0.8; dcL += (l - dcL) * 0.0006; dcR += (r - dcR) * 0.0006;
      oL[i] = (float)(Lib::tanh((l - dcL) * dr) * dg * lv); oR[i] = (float)(Lib::tanh((r - dcR) * dr) * dg * lv);
    }
  }
};
Define<Lib, Fathom> reg("fathom");

}  // namespace
}  // namespace hw
}  // namespace wa

// One building block on the audio thread (Runner in src/parts.js): a core for every channel, the event queue, gates
// that come in as signals, the knobs (a-rate or every sixteen samples) and the outputs (each voice, and a stereo sum).
#include <algorithm>
#include "parts.h"

namespace wa {
namespace parts {
namespace {

struct Chan { std::unique_ptr<Core> core; std::vector<std::pair<std::string, double>> hi, id;
  double& at(std::vector<std::pair<std::string, double>>& m, const std::string& k, double def) { for (auto& p : m) if (p.first == k) return p.second; m.push_back({k, def}); return m.back().second; } };
struct Now { int at; int c; Ev e; };

struct Proc : WorkletProc {
  const Def& D; double sr; Kit* L = nullptr; SMap S; int nowId;
  std::vector<std::unique_ptr<Chan>> chans; std::vector<Ev> q;
  std::vector<double> inv, ist; std::vector<bool> onIn; bool haveOn = false;  // per input: voices, stereo, has a cable
  int nv = 1, st = 0, run = 0, lead = 0, seen = 0, two = 0; long n12 = 0;
  std::vector<int> gateIx;  // for each gate: its input index
  std::vector<bool> isFast; std::vector<std::vector<float>> spare; std::vector<float> zero;
  std::string out;
  Proc(const Def& d, double rate) : D(d), sr(rate), inv(d.ins.size(), 1), ist(d.ins.size(), 0), onIn(d.ins.size(), false), spare(d.outs.size(), std::vector<float>(Q, 0.0f)), zero(Q, 0.0f) {
    nowId = S.id("now");
    for (auto& g : D.gates) gateIx.push_back(g.second);
    for (auto& p : D.pars) isFast.push_back(std::find(D.fast.begin(), D.fast.end(), p) != D.fast.end());
  }
  int inIx(const std::string& name) const { for (size_t i = 0; i < D.ins.size(); i++) if (D.ins[i] == name) return (int)i; return -1; }
  void ready() { if (!L) L = &libFor<Kit>(cx, "parts", sr); }
  Chan& chan(int c) {
    if ((int)chans.size() <= c) chans.resize(c + 1);
    if (!chans[c]) { chans[c].reset(new Chan()); chans[c]->core.reset(D.make(*L, S, st ? c >> 1 : c, st ? (c & 1 ? 1 : -1) : 0)); }
    return *chans[c];
  }
  void send(int c, Ev e) {
    Chan& h = chan(c);
    if (e.off) { const double* cur = nullptr; for (auto& p : h.id) if (p.first == e.port) cur = &p.second; if (!cur || !(*cur == e.id)) return; e.on = 0; }
    else if (truthy(e.on)) h.at(h.id, e.port, NAN) = e.id;
    h.core->ev(e.port, e, S);
  }
  void fire(const Ev& e) {
    if (has(e.voice)) lead = (int)jmod(e.voice, nv);
    for (int c = 0; c < nv * (st + 1); c++) if (!has(e.voice) || (st ? c >> 1 : c) == (int)jmod(e.voice, nv)) send(c, e);
  }
  static Ev evOf(const J& j) {
    Ev e; e.port = j["port"].s; auto f = [&](const char* k, double& d) { if (j.has(k)) d = jval(j[k]); };
    f("on", e.on); f("vel", e.vel); f("acc", e.acc); f("slide", e.slide); f("midi", e.midi); f("step", e.step); f("dur", e.dur); f("voice", e.voice); f("t", e.t);
    if (j.has("id")) e.id = j["id"].t == J::Str ? -1 : j["id"].num(0); e.off = truthy(jval(j["off"])); return e;
  }
  bool message(const std::shared_ptr<const J>& p) override {
    ready(); const J& d = *p;
    if (d.has("end") && truthy(jval(d["end"]))) { end = true; return true; }
    if (d.has("set")) { S.assign(d["set"]); for (auto& h : chans) if (h) h->core->set(S); }
    if (d.has("ev")) { Ev e = evOf(d["ev"]); size_t i = q.size(); while (i > 0 && q[i - 1].t > e.t) i--; q.insert(q.begin() + i, e); if (q.size() > 600) q.erase(q.begin()); }
    if (d.has("shape")) {
      const J& x = d["shape"]; const int xst = (int)x["st"].num(0); if (xst != st) chans.clear(); nv = (int)x["nv"].num(1); st = xst;
      std::fill(onIn.begin(), onIn.end(), false); haveOn = x.has("inv") && x["inv"].t == J::Obj;
      for (auto& kv : x["inv"].o) { const int k = inIx(kv.first); if (k >= 0) { inv[k] = jval(kv.second); onIn[k] = truthy(inv[k]); } }
      for (auto& kv : x["ist"].o) { const int k = inIx(kv.first); if (k >= 0) ist[k] = jval(kv.second); }
      if ((int)chans.size() > nv * (st + 1)) chans.resize(nv * (st + 1)); lead = nv ? lead % nv : 0;
    }
    if (d.has("run") && d["run"].t != J::Null) { run = (int)jval(d["run"]); if (!run) chans.clear(); }
    if (d.has("hush")) q.clear();
    return true;
  }
  bool end = false;
  bool process(std::vector<Bus>& in, std::vector<Bus>& outs, Param** P, int n) override {
    if (end) return false;
    ready(); const double t0 = cx->frame.load(std::memory_order_relaxed) / sr;
    for (auto& o : outs) { o.zero(n); o.silent = false; }
    if (!run) { while (!q.empty() && q.front().t < t0) q.erase(q.begin()); return true; }
    const int ni = (int)D.ins.size(); int chn[16]; const float* A[16][16];
    for (int k = 0; k < ni; k++) { const bool live = k < (int)in.size() && !in[k].silent && (!haveOn || onIn[k]); chn[k] = live ? in[k].ch : 0; for (int c = 0; c < chn[k]; c++) A[k][c] = in[k][c]; }
    S.setNum(nowId, t0); const int N = nv * (st + 1); const double t1 = t0 + n / sr;
    for (int k = 0; k < ni; k++) { if (chn[k] > 1) two |= 1 << k; else if (!chn[k]) two &= ~(1 << k); }
    std::vector<Now> now;
    while (!q.empty() && q.front().t < t1) { Ev e = q.front(); q.erase(q.begin()); now.push_back({std::max(0, std::min(n - 1, (int)jround((e.t - t0) * sr))), -1, e}); }
    for (size_t gi = 0; gi < D.gates.size(); gi++) {
      const std::string& name = D.gates[gi].first; const int k = gateIx[gi];
      if (!chn[k]) { if (seen & (1 << k)) { seen &= ~(1 << k); for (int c = 0; c < N; c++) { Chan& h = chan(c); double& hv = h.at(h.hi, name, 0); if (truthy(hv)) { hv = 0; Ev e; e.port = name; e.on = 0; now.push_back({0, c, e}); } } } continue; }
      seen |= 1 << k;
      for (int c = 0; c < N; c++) {
        const int v = st ? c >> 1 : c; const float* x = A[k][std::min(chn[k] - 1, inv[k] < 2 ? 0 : truthy(ist[k]) ? v * 2 : v)]; Chan& h = chan(c); double& hv = h.at(h.hi, name, 0); int on = truthy(hv) ? 1 : 0;
        for (int i = 0; i < n; i++) if (on ? x[i] < 0.15 : x[i] > 0.3) { on = on ? 0 : 1; Ev e; e.port = name; e.on = on; e.vel = 0.8; e.id = -1; now.push_back({i, c, e}); }
        hv = on;
      }
    }
    if (now.size() > 1) std::stable_sort(now.begin(), now.end(), [](const Now& a, const Now& b) { return a.at < b.at; });
    Ctx X; X.S = &S; const int np = (int)D.pars.size(); bool moving[32];
    for (int k = 0; k < np; k++) { X.P[k].p = P[k]->values; X.P[k].len = P[k]->constant ? 1 : n; X.V[k] = P[k]->values[0]; moving[k] = !isFast[k] && X.P[k].len > 1; }
    int a = 0; size_t e = 0;
    while (a < n) {
      while (e < now.size() && now[e].at <= a) { const Now& x = now[e++]; if (x.c < 0) fire(x.e); else send(x.c, x.e); }
      int b = std::min(n, (a | 15) + 1); if (e < now.size() && now[e].at < b) b = now[e].at;
      if (a) for (int k = 0; k < np; k++) if (moving[k] || (isFast[k] && X.P[k].len > 1)) X.V[k] = X.P[k][a];
      for (int c = 0; c < N; c++) {
        const int v = st ? c >> 1 : c;
        for (int k = 0; k < ni; k++) X.I[k] = !chn[k] ? nullptr : A[k][std::min(chn[k] - 1, truthy(ist[k]) ? (inv[k] < 2 ? 0 : v * 2) + (st ? c & 1 : 0) : inv[k] < 2 ? 0 : v)];
        for (size_t j = 0; j < D.outs.size(); j++) { Bus& pb = outs[j * 2]; X.O[j] = c < pb.ch ? pb[c] : spare[j].data(); }
        chan(c).core->run(X, a, b);
      }
      a = b;
    }
    const double g = std::pow((double)nv, -0.3);
    for (size_t j = 0; j < D.outs.size(); j++) {
      Bus& poly = outs[j * 2]; Bus& mix = outs[j * 2 + 1]; float* l = mix[0]; float* r = mix.ch > 1 ? mix[1] : nullptr; const bool cv = D.outs[j].second;
      for (int c = 0; c < N && c < poly.ch; c++) { float* x = poly[c]; bool bad = false; for (int i = 0; i < n; i++) if (!(x[i] < 9 && x[i] > -9)) { x[i] = 0; bad = true; } if (bad && c < (int)chans.size()) chans[c].reset(); }
      if (cv) { const int lc = st ? lead * 2 : lead; const float* x = lc < poly.ch ? poly[lc] : zero.data(); std::copy(x, x + n, l); if (r) std::copy(x, x + n, r); continue; }
      for (int c = 0; c < N && c < poly.ch; c++) { const float* x = poly[c]; if (!st) { for (int i = 0; i < n; i++) l[i] = (float)(l[i] + x[i] * g); } else { float* y = (c & 1) ? (r ? r : l) : l; for (int i = 0; i < n; i++) y[i] = (float)(y[i] + x[i] * g); } }
      if (!st && r) std::copy(l, l + n, r);
    }
    if (++n12 % 12 == 0 && run) {
      const int lc = st ? lead * 2 : lead; Obj o(out); if (lc < (int)chans.size() && chans[lc]) chans[lc]->core->msg(o); o.num("two", two).done(); post(out);
    }
    return true;
  }
};

std::map<std::string, Def>& defs() { static std::map<std::string, Def> m; return m; }

}  // namespace

void define(const char* kind, Def d) {
  auto& m = defs(); m[kind] = std::move(d); const Def* p = &m[kind];
  registerProcessor(std::string("part-") + kind, [p](const std::string&, double sr) -> WorkletProc* { return new Proc(*p, sr); });
}

}  // namespace parts
}  // namespace wa

// pm_core.cpp: the processors of src/worklets.js in C++: pm-conductor (keeps the beat from the page's plan),
// pm-voice (pitch, filter envelope, amplifier and wobble for the main voices), pm-drums (plays drum samples) and
// pm-tap (hands blocks of audio to the page). Voices and drum players register by key in a store shared by the
// processors of one context, as the browser's globalThis.PatchMind is.
#include <algorithm>
#include <map>
#include <unordered_map>
#include "../wa.h"
#include "../wa_json.h"

namespace wa {
namespace {

struct Pushable { virtual ~Pushable() = default; virtual void push(const J& e) = 0; virtual void set(const J&) {} virtual void hush() {} };
struct Shared { std::unordered_map<std::string, Pushable*> voices; std::map<double, int> covered; double committed = -1, epoch = 0; };
Shared& shared(Context* cx) { static std::unordered_map<Context*, Shared> s; return s[cx]; }
inline double nowOf(Context* cx) { return cx->frame.load(std::memory_order_relaxed) / cx->sampleRate; }
inline std::string keyOf(const J& j) { return j.t == J::Str ? j.s : j.isNum() ? std::to_string((long long)j.n) : std::string(); }
inline void insertByTime(std::vector<J>& q, const J& e) { const double t = e["t"].num(); size_t i = q.size(); while (i > 0 && q[i - 1]["t"].num() > t) i--; q.insert(q.begin() + i, e); }

// ---------------------------------------------------------------- conductor
struct Conductor : WorkletProc {
  std::vector<J> plan; int played = 0; int64_t frames = 0; double t0 = -1;
  void take(const J& e) {
    Shared& G = shared(cx); const double step = e["step"].num(-1);
    if (step >= 0 && G.covered.count(step)) return;
    if (e["t"].num() < nowOf(cx) - 0.06) return;
    auto it = G.voices.find(keyOf(e["v"])); if (it != G.voices.end()) it->second->push(e);
  }
  void message(const std::string& s) override {
    J d; if (!parseJson(s, d)) return; Shared& G = shared(cx);
    for (auto& e : d["ev"].a) take(e);
    for (auto& x : d["set"].a) { auto it = G.voices.find(keyOf(x["v"])); if (it != G.voices.end()) it->second->set(x); }
    if (d.has("epoch") && d["epoch"].isNum() && d["epoch"].n != G.epoch) { G.epoch = d["epoch"].n; G.covered.clear(); G.committed = -1; plan.clear(); }
    if (d.has("commit") && d["commit"].isNum()) { G.committed = d["commit"].n; for (auto it = G.covered.begin(); it != G.covered.end();) { if (it->first < G.committed - 64) it = G.covered.erase(it); else ++it; } }
    if (d.has("plan")) { plan.clear(); for (auto& e : d["plan"].a) if (!G.covered.count(e["step"].num(-1))) plan.push_back(e); }
    if (d["hush"].num(0) != 0) for (auto& kv : G.voices) kv.second->hush();
  }
  bool process(std::vector<Bus>&, std::vector<Bus>&, Param**, int n) override {
    Shared& G = shared(cx); const double now = nowOf(cx), edge = now + 0.012;
    while (!plan.empty() && plan.front()["t"].num() < edge) {
      J e = plan.front(); plan.erase(plan.begin()); const double step = e["step"].num(-1); if (step <= G.committed) continue;
      G.covered[step] = 1; if (e["t"].num() > now - 0.06) { auto it = G.voices.find(keyOf(e["v"])); if (it != G.voices.end()) { it->second->push(e); played++; } }
    }
    if (t0 < 0) t0 = now;
    frames += n; if (frames >= 94 * 128) { char b[96]; snprintf(b, 96, "{\"played\":%d,\"lost\":0,\"wall\":%.4f}", played, now - t0); post(b); played = 0; frames = 0; t0 = now; }
    return true;
  }
};

// ---------------------------------------------------------------- voice
struct Voice : WorkletProc, Pushable {
  std::string key; std::vector<J> q; double f = 110, ft = 110, fa = 1, env = 0, envT = 0, envA = 1, amp = 0, ampT = 0, ampA = 0.001, ph = 0, rate = 1; int shape = 0; bool dead = false;
  struct St { double t; char k; double v, a; }; std::vector<St> st;
  struct Arp { std::vector<double> iv; double fr, f; int i; double t, end; bool on = false; } arp;
  struct Chip { double t0, dec, pk, end; long long i; bool on = false; } chip;
  double sr;
  Voice(const J& o, double rate_) : sr(rate_) { key = keyOf(o["key"]); f = ft = o["f"].num(110); if (f == 0) f = ft = 110; }
  ~Voice() override { auto& v = shared(cx).voices; auto it = v.find(key); if (it != v.end() && it->second == this) v.erase(it); }
  void attach() { shared(cx).voices[key] = this; }
  double co(double tc) const { return tc > 0 ? 1 - std::exp(-1 / (tc * sr)) : 1; }
  void push(const J& e) override { insertByTime(q, e); }
  void set(const J& s) override { if (s.has("rate")) rate = s["rate"].num(rate); if (s.has("shape")) shape = (int)s["shape"].num(shape); if (s["dispose"].num(0)) { dead = true; auto& v = shared(cx).voices; auto it = v.find(key); if (it != v.end() && it->second == this) v.erase(it); } }
  void hush() override { q.clear(); st.clear(); arp.on = false; chip.on = false; ampT = 0; ampA = co(0.02); }
  void start(const J& e, double now) {
    if (e.has("off") && e["off"].isNum() && e["off"].n) { st.clear(); arp.on = false; chip.on = false; ampT = 0; ampA = co(e["off"].n); return; }
    ft = e["f"].num(ft); const double gl = e["gl"].num(0); fa = gl > 0.0007 ? co(gl) : 1; st.clear();
    auto at = [&](double d, char k, double v, double tc) { st.push_back({now + d, k, v, co(tc)}); };
    arp.on = e.has("arp") && e["arp"].t == J::Arr && !e["arp"].a.empty();
    if (arp.on) { arp.iv.clear(); for (auto& x : e["arp"].a) arp.iv.push_back(x.num()); arp.fr = e["frame"].num(0.05); arp.f = e["f"].num(); arp.i = 0; arp.t = now; arp.end = now + e["dur"].num(); }
    if (e.has("chip") && e["chip"].num(0)) { chip = {now, e["chip"].num(), e["pk"].num(1), now + e["dur"].num(), -1, true}; return; }
    chip.on = false;
    if (!(e.has("leg") && e["leg"].num(0))) {
      if (e["lfo"].num(0)) ph = 0;
      const double ea = e["ea"].num(0), e0 = e["e0"].num(0);
      if (ea > 0) { envT = e0; envA = co(ea); } else { env = e0; envT = e0; }
      at(e["ed"].num(0), 'e', 0, e["etc"].num(0));
      ampT = e["pk"].num(0); ampA = co(e["at"].num(0));
      if (e.has("sus") && e["sus"].isNum()) at(e["sd"].num(0), 'a', e["pk"].num(0) * e["sus"].n, e["stc"].num(0));
    } else if (e.has("pk") && e["pk"].isNum()) { ampT = e["pk"].n; ampA = co(e["at"].num(0)); }
    at(e["dur"].num(0), 'a', 0, e["rel"].num(0));
    std::stable_sort(st.begin(), st.end(), [](const St& a, const St& b) { return a.t < b.t; });
  }
  bool process(std::vector<Bus>&, std::vector<Bus>& outs, Param**, int n) override {
    float* F = outs[0][0]; float* V = outs[1][0]; float* A = outs[2][0]; float* L = outs[3][0]; const double dt = 1 / sr; double t = nowOf(cx);
    for (int i = 0; i < n; i++, t += dt) {
      while (!q.empty() && q.front()["t"].num() <= t) { J e = q.front(); q.erase(q.begin()); start(e, t); }
      while (!st.empty() && st.front().t <= t) { St s = st.front(); st.erase(st.begin()); if (s.k == 'e') { envT = s.v; envA = s.a; } else { ampT = s.v; ampA = s.a; } }
      if (arp.on && t >= arp.t && t < arp.end) { ft = arp.f * arp.iv[arp.i++ % arp.iv.size()]; fa = 1; arp.t += arp.fr; }
      f += (ft - f) * fa; env += (envT - env) * envA;
      if (chip.on) { if (t >= chip.end) { amp = ampT = 0; chip.on = false; } else { const long long k = (long long)std::floor((t - chip.t0) * 60); if (k != chip.i) { chip.i = k; amp = ampT = std::round(15 * std::exp(-k / 60.0 / chip.dec)) / 15 * chip.pk; } } }
      else amp += (ampT - amp) * ampA;
      if (amp < 1e-7 && ampT == 0) amp = 0;
      ph += rate * dt; if (ph >= 1) ph -= std::floor(ph); const double p = ph;
      F[i] = (float)f; V[i] = (float)env; A[i] = (float)amp;
      L[i] = (float)(shape == 0 ? std::sin(p * 2 * M_PI) : shape == 1 ? (p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4) : shape == 2 ? (p < 0.5 ? 2 * p : 2 * p - 2) : p < 0.5 ? 1 : -1);
    }
    return !dead;
  }
};

// ---------------------------------------------------------------- drums
struct Drums : WorkletProc, Pushable {
  std::string key; std::unordered_map<std::string, std::shared_ptr<std::vector<std::vector<float>>>> buf; std::vector<J> q; bool dead = false;
  struct Hit { std::shared_ptr<std::vector<std::vector<float>>> ch; double p, r, g; int out; std::string lane; double hold, tc, k; int wait; double age; int cut; bool done = false; };
  std::vector<Hit> on; double sr;
  Drums(const J& o, double rate) : sr(rate) { key = keyOf(o["key"]); }
  ~Drums() override { auto& v = shared(cx).voices; auto it = v.find(key); if (it != v.end() && it->second == this) v.erase(it); }
  void attach() { shared(cx).voices[key] = this; }
  void message(const std::string& s) override {
    J d; if (!parseJson(s, d)) return;
    if (d.has("keep")) { for (auto it = buf.begin(); it != buf.end();) { bool keep = false; for (auto& x : d["keep"].a) if (it->first.rfind(keyOf(x) + "/", 0) == 0) keep = true; if (keep) ++it; else it = buf.erase(it); } }
    if (d.has("key")) { auto ch = std::make_shared<std::vector<std::vector<float>>>(); for (auto& c : d["ch"].a) ch->push_back(floatsOf(c)); buf[keyOf(d["key"])] = ch; }
  }
  void push(const J& e) override { insertByTime(q, e); }
  void set(const J& s) override { if (s["dispose"].num(0)) { dead = true; auto& v = shared(cx).voices; auto it = v.find(key); if (it != v.end() && it->second == this) v.erase(it); } }
  void hush() override { q.clear(); for (auto& v : on) { v.tc = 0.01; v.hold = 0; } }
  bool process(std::vector<Bus>&, std::vector<Bus>& outs, Param**, int n) override {
    const double now = nowOf(cx), end = now + n / sr;
    while (!q.empty() && q.front()["t"].num() < end) {
      J e = q.front(); q.erase(q.begin()); auto it = buf.find(keyOf(e["b"])); const int off = (int)std::max(0.0, std::round((e["t"].num() - now) * sr));
      if (e.has("choke") && e["choke"].t != J::Null) { const std::string c = keyOf(e["choke"]); for (auto& v : on) if (v.lane == c) v.cut = off; }
      if (it != buf.end() && !it->second->empty()) on.push_back({it->second, -off * 1.0, e["r"].num(1) ? e["r"].num(1) : 1, e["g"].num(1), (int)e["o"].num(0), keyOf(e["lane"]), e.has("hold") && e["hold"].isNum() ? e["hold"].n : 1e9, e["tc"].num(0) ? e["tc"].num(0) : 0.01, 1, off, 0, -1});
    }
    for (auto& v : on) {
      Bus& o = v.out >= 0 && v.out < (int)outs.size() ? outs[v.out] : outs[0];
      const auto& chs = *v.ch; const float* l = chs[0].data(); const float* r = chs.size() > 1 ? chs[1].data() : l; const int len = (int)chs[0].size() - 1;
      double p = v.wait ? 0 : v.p, a = std::exp(-1 / (v.tc * sr)); const double cutA = std::exp(-1 / (0.005 * sr));
      for (int i = v.wait; i < n; i++) {
        if (p >= len) break;
        if (v.cut == i) { v.hold = 0; a = cutA; v.tc = 0.005; v.cut = -1; }
        if (v.age++ / sr > v.hold) v.k *= a;
        const int j = (int)p; const double fr = p - j, g = v.g * v.k;
        o[0][i] += (float)((l[j] + (l[j + 1] - l[j]) * fr) * g); if (o.ch > 1) o[1][i] += (float)((r[j] + (r[j + 1] - r[j]) * fr) * g); p += v.r;
      }
      v.p = p; v.wait = 0; if (p >= len || v.k < 1e-4) v.done = true;
    }
    on.erase(std::remove_if(on.begin(), on.end(), [](const Hit& h) { return h.done; }), on.end());
    if (on.size() > 40) on.erase(on.begin(), on.begin() + (on.size() - 40));
    return !dead;
  }
};

// ---------------------------------------------------------------- tap
struct Tap : WorkletProc {
  int nch, size, w = 0; bool live = true; std::vector<std::vector<float>> b;
  Tap(const J& o) { nch = std::max(1, (int)o["channels"].num(1)); size = std::max(128, (int)o["size"].num(2048)); b.assign(nch, std::vector<float>(size)); }
  void send() {
    if (!w) return; std::string s = "{\"ch\":[";
    for (int c = 0; c < nch; c++) { if (c) s += ","; s += "{\"__f32\":\"" + floatsB64(b[c].data(), w) + "\"}"; }
    char t[48]; snprintf(t, 48, "],\"t\":%.6f}", nowOf(cx)); s += t; post(s); w = 0;
  }
  void message(const std::string& s) override { if (s == "\"flush\"") send(); if (s == "\"stop\"") { send(); live = false; post("{\"end\":true}"); } }
  bool process(std::vector<Bus>& ins, std::vector<Bus>&, Param**, int n) override {
    if (!live) return false; Bus& x = ins[0]; int i = 0;
    while (i < n) { const int k = std::min(n - i, size - w); for (int c = 0; c < nch; c++) { const float* s = x[std::min(c, x.ch - 1)]; for (int j = 0; j < k; j++) b[c][w + j] = x.silent ? 0.0f : s[i + j]; } w += k; i += k; if (w >= size) send(); }
    return true;
  }
};

struct Reg {
  Reg() {
    registerProcessor("pm-conductor", [](const std::string&, double) -> WorkletProc* { return new Conductor(); });
    registerProcessor("pm-voice", [](const std::string& o, double sr) -> WorkletProc* { J j; parseJson(o, j); return new Voice(j, sr); });
    registerProcessor("pm-drums", [](const std::string& o, double sr) -> WorkletProc* { J j; parseJson(o, j); return new Drums(j, sr); });
    registerProcessor("pm-tap", [](const std::string& o, double) -> WorkletProc* { J j; parseJson(o, j); return new Tap(j); });
  }
} reg;

}  // namespace

// voices and drum players join the shared store once they know their context
void attachProcessor(WorkletProc* p) { if (auto* v = dynamic_cast<Voice*>(p)) v->attach(); else if (auto* d = dynamic_cast<Drums*>(p)) d->attach(); }
}  // namespace wa

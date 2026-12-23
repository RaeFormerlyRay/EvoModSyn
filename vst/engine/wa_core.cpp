// wa_core.cpp: buses, AudioParam automation, the node base, the context (operations, rendering, collection).
#include <algorithm>
#include "wa.h"
#include "wa_json.h"

namespace wa {

// ---------------------------------------------------------------- mixing
void mixInto(Bus& d, const Bus& s, int n, Interp in) {
  if (s.silent) return;
  const int dc = d.ch, sc = s.ch;
  auto add = [n](float* o, const float* a, float g) { for (int i = 0; i < n; i++) o[i] += a[i] * g; };
  d.silent = false;
  if (dc == sc) { for (int c = 0; c < dc; c++) add(d[c], s[c], 1); return; }
  if (in == Interp::Speakers) {
    if (sc == 1 && dc == 2) { add(d[0], s[0], 1); add(d[1], s[0], 1); return; }
    if (sc == 1 && dc == 4) { add(d[0], s[0], 1); add(d[1], s[0], 1); return; }
    if (sc == 1 && dc == 6) { add(d[2], s[0], 1); return; }
    if (sc == 2 && dc == 1) { add(d[0], s[0], 0.5f); add(d[0], s[1], 0.5f); return; }
    if (sc == 2 && (dc == 4 || dc == 6)) { add(d[0], s[0], 1); add(d[1], s[1], 1); return; }
    if (sc == 4 && dc == 1) { for (int c = 0; c < 4; c++) add(d[0], s[c], 0.25f); return; }
    if (sc == 4 && dc == 2) { add(d[0], s[0], 0.5f); add(d[0], s[2], 0.5f); add(d[1], s[1], 0.5f); add(d[1], s[3], 0.5f); return; }
    if (sc == 6 && dc == 1) { add(d[0], s[0], 0.7071068f); add(d[0], s[1], 0.7071068f); add(d[0], s[2], 1); add(d[0], s[4], 0.5f); add(d[0], s[5], 0.5f); return; }
    if (sc == 6 && dc == 2) { add(d[0], s[0], 1); add(d[0], s[2], 0.7071068f); add(d[0], s[4], 0.7071068f); add(d[1], s[1], 1); add(d[1], s[2], 0.7071068f); add(d[1], s[5], 0.7071068f); return; }
  }
  for (int c = 0; c < std::min(dc, sc); c++) add(d[c], s[c], 1);
}

// ---------------------------------------------------------------- AudioParam
// ParamEvent::tc holds a Target's time constant; dur a Curve's length. Every event caches the value just before it in
// `v0` (kept in the spare field `dur` for Target, which has no duration).
static inline double rampV(const ParamEvent& to, double v0, double t0, double t) {
  const double t1 = to.time;
  if (t >= t1 || t1 <= t0) return to.value;
  const double f = (t - t0) / (t1 - t0);
  if (to.type == ParamEvent::Linear) return v0 + (to.value - v0) * f;
  if (v0 == 0 || to.value == 0 || (v0 < 0) != (to.value < 0)) return v0;  // the spec: no exponential through zero
  return v0 * std::pow(to.value / v0, f);
}
static inline double curveV(const ParamEvent& e, double t) {
  const auto& c = e.curve->v; const int N = (int)c.size(); if (!N) return e.value;
  if (t >= e.time + e.dur || e.dur <= 0) return c[N - 1];
  double k = (t - e.time) / e.dur * (N - 1); if (k < 0) k = 0; int i = (int)k; if (i >= N - 1) return c[N - 1];
  return c[i] + (c[i + 1] - c[i]) * (k - i);
}

struct Seg {  // evaluates the automation over time, moving forward
  const std::vector<ParamEvent>& ev; double intrinsic; int k = -1;
  Seg(const std::vector<ParamEvent>& e, double in) : ev(e), intrinsic(in) {}
  // start point of a ramp that follows event k
  void endOf(int i, double& v, double& t) const {
    if (i < 0) { v = intrinsic; t = 0; return; }
    const auto& e = ev[i];
    switch (e.type) { case ParamEvent::Curve: v = curveV(e, 1e300); t = e.time + e.dur; return;
      case ParamEvent::Target: v = e.tc > 0 ? e.value + (startV(i) - e.value) : e.value; t = e.time; return;
      default: v = e.value; t = e.time; }
  }
  double startV(int i) const { return ev[i].type == ParamEvent::Target ? ev[i].dur : 0; }
  double at(double t) {
    while (k + 1 < (int)ev.size() && ev[k + 1].time <= t) k++;
    if (k + 1 < (int)ev.size()) { const auto& nx = ev[k + 1];
      if (nx.type == ParamEvent::Linear || nx.type == ParamEvent::Expo) { double v0, t0; endOf(k, v0, t0); return rampV(nx, v0, t0, t); } }
    if (k < 0) return intrinsic;
    const auto& e = ev[k];
    switch (e.type) {
      case ParamEvent::Target: return e.tc > 0 ? e.value + (e.dur - e.value) * std::exp(-(t - e.time) / e.tc) : e.value;
      case ParamEvent::Curve: return curveV(e, t);
      default: return e.value;
    }
  }
};

double Param::valueAt(double t) const { Seg s(ev, intrinsic); return s.at(t); }

// recompute the cached start value of every Target event: the value the events before it reach at its time. Every
// earlier event starts at or before it (they are sorted) and nothing follows them, so that is the last one's value
// (what Seg::at gives over those events alone, without copying them), in one pass.
static void refresh(Param& p) {
  for (size_t i = 0; i < p.ev.size(); i++) if (p.ev[i].type == ParamEvent::Target) {
    const double t = p.ev[i].time; double v;
    if (!i) v = p.intrinsic;
    else { const auto& e = p.ev[i - 1];
      switch (e.type) {
        case ParamEvent::Target: v = e.tc > 0 ? e.value + (e.dur - e.value) * std::exp(-(t - e.time) / e.tc) : e.value; break;
        case ParamEvent::Curve: v = curveV(e, t); break;
        default: v = e.value;
      } }
    p.ev[i].dur = v;
  }
}

void Param::insert(const ParamEvent& e0) {
  ParamEvent e = e0;
  // events at the same time and type replace each other; otherwise a new one goes after its equals
  auto it = std::upper_bound(ev.begin(), ev.end(), e.time, [](double t, const ParamEvent& x) { return t < x.time; });
  if (it != ev.begin() && (it - 1)->time == e.time && (it - 1)->type == e.type) *(it - 1) = e; else ev.insert(it, e);
  refresh(*this);
}
void Param::cancel(double t) {
  ev.erase(std::remove_if(ev.begin(), ev.end(), [t](const ParamEvent& x) { return x.time >= t; }), ev.end());
  refresh(*this);
}
void Param::cancelAndHold(double t) {
  const double v = valueAt(t);
  int ramp = -1; for (size_t i = 0; i < ev.size(); i++) if (ev[i].time > t) { if (ev[i].type == ParamEvent::Linear || ev[i].type == ParamEvent::Expo) ramp = (int)ev[i].type; break; }
  ev.erase(std::remove_if(ev.begin(), ev.end(), [t](const ParamEvent& x) { return x.time > t || (x.type == ParamEvent::Curve && x.time + x.dur > t); }), ev.end());
  ParamEvent hold{ramp >= 0 ? (ParamEvent::Type)ramp : ParamEvent::SetValue, t, v};
  insert(hold);
}
void Param::setValue(double v, double now) {
  intrinsic = v;
  if (!ev.empty()) insert(ParamEvent{ParamEvent::SetValue, now, v});
  last = v;
}

void Param::compute(Context& cx, double t0, int n) {
  const double sr = cx.sampleRate;
  // drop events that are wholly in the past
  if (ev.size() >= 2) {
    size_t drop = 0; while (drop + 1 < ev.size() && ev[drop + 1].time <= t0) drop++;
    if (drop) { Seg s(ev, intrinsic); intrinsic = s.at(ev[drop].time - 1e-9); if (ev[drop].type == ParamEvent::Linear || ev[drop].type == ParamEvent::Expo) intrinsic = ev[drop].value; ev.erase(ev.begin(), ev.begin() + drop); if (ev[0].type == ParamEvent::Linear || ev[0].type == ParamEvent::Expo) ev[0].type = ParamEvent::SetValue; refresh(*this); }
  }
  if (!ev.empty()) {
    bool moved = false; for (auto& e : ev) { if (!e.seen && e.time < t0) { e.time = t0; moved = true; } }
    const double t1 = t0 + n / sr; for (auto& e : ev) if (e.time < t1) e.seen = true;
    if (moved) refresh(*this);
  }
  constant = true;
  if (ev.empty()) { const float v = (float)intrinsic; for (int i = 0; i < n; i++) values[i] = v; }
  else {
    Seg s(ev, intrinsic);
    // constant when the whole block sits on a flat stretch
    s.at(t0); const int k = s.k; const double t1 = t0 + (n - 1) / sr;
    bool flat = k >= 0 && (k + 1 >= (int)ev.size() || ev[k + 1].time > t1) && (ev[k].type == ParamEvent::SetValue || ev[k].type == ParamEvent::Linear || ev[k].type == ParamEvent::Expo || (ev[k].type == ParamEvent::Curve && ev[k].time + ev[k].dur <= t0))
      && !(k + 1 < (int)ev.size() && (ev[k + 1].type == ParamEvent::Linear || ev[k + 1].type == ParamEvent::Expo));
    if (k < 0 && (ev[0].time > t1) && !(ev[0].type == ParamEvent::Linear || ev[0].type == ParamEvent::Expo)) flat = true;
    if (flat || !arate) { const float v = (float)s.at(t0); for (int i = 0; i < n; i++) values[i] = v; }
    else { constant = false; Seg s2(ev, intrinsic); for (int i = 0; i < n; i++) values[i] = (float)s2.at(t0 + i / sr); }
  }
  if (!inputs.empty()) {
    mixInputs(n);
    if (!inBus.silent) { const float* a = inBus[0]; if (!arate) { for (int i = 0; i < n; i++) values[i] += a[0]; } else { for (int i = 0; i < n; i++) values[i] += a[i]; constant = false; } }
  }
  for (int i = 0; i < n; i++) { float& v = values[i]; if (v < minV) v = minV; else if (v > maxV) v = maxV; else if (v != v) v = def; }
  last = values[n - 1];
}

// ---------------------------------------------------------------- nodes
Param* Node::addParam(const std::string& nm, float d, float lo, float hi, bool arate) {
  auto p = std::make_unique<Param>(); p->owner = this; p->name = nm; p->def = d; p->minV = lo; p->maxV = hi; p->arate = arate; p->intrinsic = d; p->last = d;
  params.push_back(std::move(p)); return params.back().get();
}
Param* Node::param(const std::string& nm) { for (auto& p : params) if (p->name == nm) return p.get(); return nullptr; }
void Node::setup(int ni, int no) { numIn = ni; numOut = no; in.resize(ni); out.resize(no); inputs.resize(ni); }
int Node::inputChannels(int i) const {
  int m = 0; for (auto& c : inputs[i]) m = std::max(m, c.node->out[c.out].ch);
  if (mode == CountMode::Explicit) return channelCount;
  if (!m) return 1;
  if (mode == CountMode::ClampedMax) return std::min(m, channelCount);
  return m;
}
static constexpr int HIST = 256;
void Node::record(int n) {
  if ((int)hist.size() < numOut) hist.resize(numOut);
  for (int k = 0; k < numOut; k++) {
    auto& h = hist[k]; const Bus& o = out[k]; if ((int)h.size() < o.ch) h.resize(o.ch, std::vector<float>(HIST, 0.0f));
    for (size_t c = 0; c < h.size(); c++) { float* r = h[c].data(); const bool has = (int)c < o.ch && !o.silent; for (int i = 0; i < n; i++) r[(histW + i) & (HIST - 1)] = has ? o[(int)c][i] : 0.0f; }
  }
  histW += n;
}
const Bus& Node::lateOut(int k, int n) {
  if (!keepsHistory) { keepsHistory = true; cx->collectPending = cx->collectPending; }
  if ((int)late.size() < numOut) late.resize(numOut);
  Bus& b = late[k]; const int ch = k < (int)hist.size() && !hist[k].empty() ? (int)hist[k].size() : 1; b.setChannels(ch); b.silent = k >= (int)hist.size() || hist[k].empty();
  if (b.silent) { b.zero(n); return b; }
  const int64_t from = histW - Q;
  for (int c = 0; c < ch; c++) { const float* r = hist[k][c].data(); float* d = b[c]; for (int i = 0; i < n; i++) d[i] = from + i >= 0 ? r[(from + i) & (HIST - 1)] : 0.0f; }
  return b;
}
void Node::pullInputs(int64_t q, int n) {
  for (int i = 0; i < numIn; i++) {
    int m = 0;
    for (auto& c : inputs[i]) { c.node->pull(q, n); m = std::max(m, c.node->source(c.out, n).ch); }
    Bus& b = in[i];
    b.setChannels(mode == CountMode::Explicit ? channelCount : !m ? 1 : mode == CountMode::ClampedMax ? std::min(m, channelCount) : m); b.zero(n);
    for (auto& c : inputs[i]) mixInto(b, c.node->source(c.out, n), n, interp);
  }
}
void Node::pullParams(int64_t q, int n) {
  const double t0 = cx->frame.load(std::memory_order_relaxed) / cx->sampleRate;
  const bool on = active(n);
  for (auto& p : params) { for (auto& c : p->inputs) c.first->pull(q, n); if (on) p->compute(*cx, t0, n); }
}
void Param::mixInputs(int n) {
  inBus.setChannels(1); inBus.zero(n);
  for (auto& c : inputs) mixInto(inBus, c.first->source(c.second, n), n, Interp::Speakers);
}
void Node::pull(int64_t q, int n) {
  if (stamp == q || busy) return;  // busy: a cycle; whoever asked gets the last block's output
  busy = true; pullInputs(q, n); pullParams(q, n); process(n); stamp = q; busy = false;
  if (keepsHistory) record(n);
}

// ---------------------------------------------------------------- worklet registry
static std::unordered_map<std::string, ProcFactory>& registry() { static std::unordered_map<std::string, ProcFactory> r; return r; }
void registerProcessor(const std::string& name, ProcFactory f) { registry()[name] = std::move(f); }
ProcFactory findProcessor(const std::string& name) { auto it = registry().find(name); return it == registry().end() ? ProcFactory() : it->second; }
void WorkletProc::post(const std::string& json) { if (cx && node) cx->notify(node->id, "msg", json); }

// ---------------------------------------------------------------- context
struct Destination : Node {
  void process(int) override {}
};

Context::Context(double sr) : sampleRate(sr) {
  auto* d = new Destination(); d->cx = this; d->type = "destination"; d->id = 0; d->setup(1, 0); d->channelCount = 2; d->mode = CountMode::Explicit;
  destination = d; ids[0] = d;
}
Context::~Context() {
  while (auto* b = ops.pop()) delete b;
  while (auto* b = spent.pop()) delete b;
  for (auto* nd : nodes) delete nd;
  while (auto* nd = deadQ.pop()) delete nd;
  while (auto* x = noticeQ.pop()) delete x;
  delete destination;
}

Node* Context::byId(int id) { auto it = ids.find(id); return it == ids.end() ? nullptr : it->second; }

void Context::notify(int node, const std::string& kind, const std::string& json) {
  auto* x = new Notice{node, kind, json};
  if (!noticeQ.push(x)) delete x;
}

void Context::kill(Node* nd) {
  if (nd->dead || nd == destination) return;
  nd->dead = true;
  for (auto& c : nd->outgoing) {
    if (c.in >= 0) { auto& v = c.node->inputs[c.in]; v.erase(std::remove_if(v.begin(), v.end(), [nd](const Conn& x) { return x.node == nd; }), v.end()); }
    else { Param* p = c.node->params[-1 - c.in].get(); auto& v = p->inputs; v.erase(std::remove_if(v.begin(), v.end(), [nd](const std::pair<Node*, int>& x) { return x.first == nd; }), v.end()); }
  }
  nd->outgoing.clear();
  auto dropOut = [nd](Node* src) { auto& v = src->outgoing; v.erase(std::remove_if(v.begin(), v.end(), [nd](const Conn& x) { return x.node == nd; }), v.end()); };
  for (auto& lst : nd->inputs) { for (auto& c : lst) dropOut(c.node); lst.clear(); }
  for (auto& p : nd->params) { for (auto& c : p->inputs) dropOut(c.first); p->inputs.clear(); }
  nodes.erase(std::remove(nodes.begin(), nodes.end(), nd), nodes.end());
  if (!deadQ.push(nd)) { /* the queue is full: keep it alive rather than free it here */ }
  collectPending = true;
}

void Context::collect() {
  for (int pass = 0; pass < 8 && collectPending; pass++) {
    collectPending = false;
    std::vector<Node*> victims;
    for (auto* nd : nodes) {
      if (nd->jsAlive || nd->dead) continue;
      bool noIn = true; for (auto& l : nd->inputs) if (!l.empty()) noIn = false; for (auto& p : nd->params) if (!p->inputs.empty()) noIn = false;
      if (nd->outgoing.empty() && !nd->pullAlways) victims.push_back(nd);
      else if (nd->isSource && nd->finished()) victims.push_back(nd);
      else if (noIn && !nd->producesWithoutInput()) victims.push_back(nd);
      else if (nd->pullAlways && noIn && (nd->outgoing.empty() || nd->finished())) victims.push_back(nd);
    }
    for (auto* v : victims) kill(v);
  }
}

void Context::render(float* const* out, int nout, const float* const* inp, int nin, int n) {
  while (auto* batch = ops.pop()) { for (auto& op : *batch) apply(op); if (!spent.push(batch)) delete batch; }  // service() frees it
  hostIn = inp; hostInCount = nin;
  int done = 0;
  while (done < n) {
    const int m = std::min(Q, n - done);
    hostOffset = done;
    quantum++;
    destination->pull(quantum, m);
    for (size_t i = 0; i < nodes.size(); i++) if (nodes[i]->pullAlways) nodes[i]->pull(quantum, m);
    const Bus& b = destination->in[0];
    for (int c = 0; c < nout; c++) {
      float* o = out[c] + done;
      if (b.silent) { std::fill(o, o + m, 0.0f); continue; }
      const float* s = b[std::min(c, b.ch - 1)];
      for (int i = 0; i < m; i++) { float v = s[i]; o[i] = v != v ? 0.0f : v; }
    }
    frame.fetch_add(m, std::memory_order_relaxed);
    done += m;
    for (auto* nd : nodes) if (nd->isSource && nd->finished() && nd->wantsEnded) { nd->wantsEnded = false; notify(nd->id, "ended"); if (!nd->jsAlive) collectPending = true; }
    if (collectPending) collect();
  }
}

// ---------------------------------------------------------------- operations
void Context::apply(Op& op) {
  switch (op.kind) {
    case Op::Add: nodes.push_back(op.a); break;
    case Op::Connect: {
      if (op.y >= op.b->numIn || op.x >= op.a->numOut) break;
      for (auto& c : op.b->inputs[op.y]) if (c.node == op.a && c.out == op.x) return;
      op.b->inputs[op.y].push_back({op.a, op.x, op.y}); op.a->outgoing.push_back({op.b, op.x, op.y}); break; }
    case Op::ConnectParam: {
      for (auto& c : op.p->inputs) if (c.first == op.a && c.second == op.x) return;
      int pi = 0; for (size_t i = 0; i < op.b->params.size(); i++) if (op.b->params[i].get() == op.p) pi = (int)i;
      op.p->inputs.push_back({op.a, op.x}); op.a->outgoing.push_back({op.b, op.x, -1 - pi}); break; }
    case Op::Disconnect: {  // a: source; b: target or null; x: output or -1; y: input or -1
      Node* src = op.a; std::vector<Conn> keep;
      for (auto& c : src->outgoing) {
        bool match = (!op.b || c.node == op.b) && (op.x < 0 || c.out == op.x) && (op.y < 0 || c.in == op.y) && (c.in >= 0 || !op.b);
        if (!match) { keep.push_back(c); continue; }
        if (c.in >= 0) { auto& v = c.node->inputs[c.in]; v.erase(std::remove_if(v.begin(), v.end(), [&](const Conn& x) { return x.node == src && x.out == c.out; }), v.end()); }
        else { auto& v = c.node->params[-1 - c.in]->inputs; v.erase(std::remove_if(v.begin(), v.end(), [&](const std::pair<Node*, int>& x) { return x.first == src && x.second == c.out; }), v.end()); }
      }
      src->outgoing = keep; collectPending = true; break; }
    case Op::DisconnectParam: {
      Node* src = op.a; std::vector<Conn> keep; int pi = -1;
      for (size_t i = 0; i < op.b->params.size(); i++) if (op.b->params[i].get() == op.p) pi = (int)i;
      for (auto& c : src->outgoing) {
        if (c.node == op.b && c.in == -1 - pi && (op.x < 0 || c.out == op.x)) { auto& v = op.p->inputs; v.erase(std::remove_if(v.begin(), v.end(), [&](const std::pair<Node*, int>& x) { return x.first == src && x.second == c.out; }), v.end()); }
        else keep.push_back(c);
      }
      src->outgoing = keep; collectPending = true; break; }
    case Op::Event: {
      Param* p = op.p; ParamEvent e = op.e;
      // a ramp with nothing before it starts now, from the current value
      if ((e.type == ParamEvent::Linear || e.type == ParamEvent::Expo) && p->ev.empty()) p->insert(ParamEvent{ParamEvent::SetValue, now(), p->last});
      p->insert(e); break; }
    case Op::Cancel: op.p->cancel(op.d0); break;
    case Op::CancelHold: op.p->cancelAndHold(op.d0); break;
    case Op::SetParam: op.p->setValue(op.d0, now()); break;
    case Op::Prop: op.a->setProp(op.s, op.d0); break;
    case Op::Data: op.a->setData(op.s, op.data); break;
    case Op::Start: op.a->start(op.d0, op.d1, op.d2); break;
    case Op::Stop: op.a->stop(op.d0); break;
    case Op::Release: op.a->jsAlive = false; collectPending = true; break;
    case Op::Message: op.a->message(op.s, std::static_pointer_cast<const J>(op.data)); break;
    case Op::DisconnectAll: break;
    case Op::Channels: op.a->channelCount = std::max(1, std::min(MAXCH, op.x)); if (op.y >= 0) op.a->mode = (CountMode)op.y; if (op.d0 >= 0) op.a->interp = (Interp)(int)op.d0; break;
  }
}

std::shared_ptr<void> prepareConvolver(const AudioData& b, bool normalize, double sr);

static ParamEvent::Type evType(const std::string& k) {
  if (k == "lin") return ParamEvent::Linear; if (k == "exp") return ParamEvent::Expo; if (k == "tgt") return ParamEvent::Target; if (k == "curve") return ParamEvent::Curve; return ParamEvent::SetValue;
}

// buffers and periodic waves the page has defined, by id (message thread)
struct Store { std::unordered_map<int, std::shared_ptr<AudioData>> buf; std::unordered_map<int, PeriodicWavePtr> wave; };
static std::unordered_map<Context*, Store>& stores() { static std::unordered_map<Context*, Store> s; return s; }

std::string Context::submit(const std::string& json) {
  J root; std::string err;
  if (!parseJson(json, root, &err) || root.t != J::Arr) return "bad json: " + err;
  auto* batch = new std::vector<Op>(); batch->reserve(root.a.size());
  Store& st = stores()[this];
  std::string problems;
  auto node = [&](const J& v) -> Node* { return byId((int)v.num(-1)); };
  for (const J& o : root.a) {
    const std::string& k = o[0].s; Op op{};
    if (k == "new") {
      const int id = (int)o[1].num(); std::string e; Node* nd = makeNode(*this, o[2].s, "", e);
      if (!nd) { problems += "new " + o[2].s + ": " + e + "; "; continue; }
      nd->id = id; nd->cx = this; ids[id] = nd;
      // channel options
      const J& opt = o[3];
      if (opt.has("channelCount")) nd->channelCount = std::max(1, std::min(MAXCH, (int)opt["channelCount"].num()));
      if (opt.has("channelCountMode")) { auto m = opt["channelCountMode"].s; nd->mode = m == "explicit" ? CountMode::Explicit : m == "clamped-max" ? CountMode::ClampedMax : CountMode::Max; }
      if (opt.has("channelInterpretation")) nd->interp = opt["channelInterpretation"].s == "discrete" ? Interp::Discrete : Interp::Speakers;
      for (auto& kv : opt.o) if (kv.second.isNum() && kv.first != "channelCount") nd->setProp(kv.first, kv.second.n);
      for (auto& kv : opt.o) if (kv.second.t == J::Str && kv.first != "channelCountMode" && kv.first != "channelInterpretation") nd->setData(kv.first, std::make_shared<std::string>(kv.second.s));
      op.kind = Op::Add; op.a = nd;
    } else if (k == "con") { op.kind = Op::Connect; op.a = node(o[1]); op.x = (int)o[2].num(); op.b = node(o[3]); op.y = (int)o[4].num(); if (!op.a || !op.b) { problems += "con?; "; continue; } }
    else if (k == "conp") { op.kind = Op::ConnectParam; op.a = node(o[1]); op.x = (int)o[2].num(); op.b = node(o[3]); if (!op.a || !op.b || !(op.p = op.b->param(o[4].s))) { problems += "conp " + o[4].s + "?; "; continue; } }
    else if (k == "dis") { op.kind = Op::Disconnect; op.a = node(o[1]); op.b = o[2].num(-1) >= 0 ? node(o[2]) : nullptr; op.x = (int)o[3].num(-1); op.y = (int)o[4].num(-1); if (!op.a) continue; }
    else if (k == "disp") { op.kind = Op::DisconnectParam; op.a = node(o[1]); op.b = node(o[2]); op.x = (int)o[4].num(-1); if (!op.a || !op.b || !(op.p = op.b->param(o[3].s))) continue; }
    else if (k == "ev" || k == "cancel" || k == "hold" || k == "val") {
      Node* nd = node(o[1]); Param* p = nd ? nd->param(o[2].s) : nullptr; if (!p) { problems += k + " " + o[2].s + "?; "; continue; } op.p = p;
      if (k == "val") { op.kind = Op::SetParam; op.d0 = o[3].num(); }
      else if (k == "cancel") { op.kind = Op::Cancel; op.d0 = o[3].num(); }
      else if (k == "hold") { op.kind = Op::CancelHold; op.d0 = o[3].num(); }
      else { op.kind = Op::Event; op.e.type = evType(o[3].s); op.e.value = o[4].num(); op.e.time = o[5].num();
        if (op.e.type == ParamEvent::Target) op.e.tc = o[6].num();
        if (op.e.type == ParamEvent::Curve) { op.e.dur = o[6].num(); auto c = std::make_shared<FloatArray>(); c->v = b64floats(o[7].s); op.e.curve = c; op.e.value = c->v.empty() ? 0 : c->v.back(); } }
    }
    else if (k == "prop") {
      Node* nd = node(o[1]); if (!nd) continue; const std::string& nm = o[2].s;
      if (nm == "buffer") { op.kind = Op::Data; op.a = nd; op.s = nm; auto it = st.buf.find((int)o[3].num(-1)); op.data = it == st.buf.end() ? nullptr : it->second;
        if (nd->type == "convolver" && op.data) op.data = prepareConvolver(*it->second, o[4].num(1) != 0, sampleRate); }
      else if (nm == "periodicWave") { op.kind = Op::Data; op.a = nd; op.s = nm; auto it = st.wave.find((int)o[3].num(-1)); op.data = it == st.wave.end() ? nullptr : it->second; }
      else if (nm == "curve") { op.kind = Op::Data; op.a = nd; op.s = nm; if (o[3].t == J::Str) { auto c = std::make_shared<FloatArray>(); c->v = b64floats(o[3].s); op.data = c; } }
      else if (o[3].t == J::Str) { op.kind = Op::Data; op.a = nd; op.s = nm; op.data = std::make_shared<std::string>(o[3].s); }
      else { op.kind = Op::Prop; op.a = nd; op.s = nm; op.d0 = o[3].num(); }
    }
    else if (k == "chan") { op.kind = Op::Channels; op.a = node(o[1]); if (!op.a) continue; op.x = (int)o[2].num(2); op.y = (int)o[3].num(-1); op.d0 = o[4].num(-1); }
    else if (k == "buf") {  // ["buf", id, sampleRate, length, [b64 per channel]]
      auto d = std::make_shared<AudioData>(); d->sampleRate = o[2].num(sampleRate); d->length = (int)o[3].num();
      for (auto& c : o[4].a) { auto f = b64floats(c.s); f.resize(d->length); d->ch.push_back(std::move(f)); }
      st.buf[(int)o[1].num()] = d; continue;
    }
    else if (k == "bufch") {  // ["bufch", id, channel, b64]: replaces one channel of a defined buffer (copy on write)
      auto it = st.buf.find((int)o[1].num()); if (it == st.buf.end()) continue;
      auto d = std::make_shared<AudioData>(*it->second); int c = (int)o[2].num(); if (c >= 0 && c < (int)d->ch.size()) { d->ch[c] = b64floats(o[3].s); d->ch[c].resize(d->length); }
      it->second = d; continue;
    }
    else if (k == "freebuf") { st.buf.erase((int)o[1].num()); continue; }
    else if (k == "wave") { st.wave[(int)o[1].num()] = makePeriodicWave(b64floats(o[2].s), b64floats(o[3].s), o[4].num(1) != 0); continue; }
    else if (k == "freewave") { st.wave.erase((int)o[1].num()); continue; }
    else if (k == "start") { op.kind = Op::Start; op.a = node(o[1]); if (!op.a) continue; op.d0 = o[2].num(); op.d1 = o[3].num(); op.d2 = o[4].num(-1); }
    else if (k == "stop") { op.kind = Op::Stop; op.a = node(o[1]); if (!op.a) continue; op.d0 = o[2].num(); }
    else if (k == "ended") { Node* nd = node(o[1]); if (nd) nd->wantsEnded = true; continue; }
    else if (k == "free") { op.kind = Op::Release; op.a = node(o[1]); if (!op.a || op.a == destination) continue; }
    else if (k == "msg") { op.kind = Op::Message; op.a = node(o[1]); if (!op.a) continue; op.s = o[2].s; auto pj = std::make_shared<J>(); if (parseJson(op.s, *pj)) { decodeF32(*pj); op.data = pj; } }
    else { problems += "unknown op " + k + "; "; continue; }
    batch->push_back(std::move(op));
  }
  if (batch->empty()) { delete batch; return problems; }
  while (!ops.push(batch)) { /* the audio thread is behind; wait for it */ }
  return problems;
}

void Context::service() {
  while (auto* b = spent.pop()) delete b;
  while (auto* nd = deadQ.pop()) { auto it = ids.find(nd->id); if (it != ids.end() && it->second == nd) ids.erase(it); delete nd; }
  while (auto* x = noticeQ.pop()) { notices.push_back(std::move(*x)); delete x; }
}
std::vector<Notice> Context::takeNotices() { service(); std::vector<Notice> v; v.swap(notices); return v; }

void Context::reset() {
  // every node but the destination is released and cut loose; the audio thread frees them
  auto* batch = new std::vector<Op>();
  for (auto& kv : ids) if (kv.second != destination) { Op a{}; a.kind = Op::Disconnect; a.a = kv.second; a.x = -1; a.y = -1; batch->push_back(a); Op r{}; r.kind = Op::Release; r.a = kv.second; batch->push_back(r); }
  if (batch->empty()) { delete batch; return; }
  while (!ops.push(batch)) {}
  stores()[this] = Store();
}

}  // namespace wa

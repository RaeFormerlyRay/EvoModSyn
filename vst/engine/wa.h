// wa.h: a native stand-in for the browser's Web Audio engine.
//
// The plugin runs PatchMind's own page (interface and module code) in a web view. web/webaudio.js replaces the page's
// AudioContext with a proxy that sends every graph change here as a list of operations, and all of the sound is
// computed by this engine on the plugin's audio thread. It follows the Web Audio specification: nodes, connections,
// channel up- and down-mixing, AudioParam automation, and cycles that run through a DelayNode.
//
// Threads: operations are parsed on the message thread (Context::submit), which also allocates every object they need.
// The audio thread (Context::render) applies them at the start of its next block, renders, and hands back what it no
// longer needs (dead nodes, finished events) through queues that the message thread empties (Context::service).
#pragma once
#include <atomic>
#include <cmath>
#include <cstdint>
#include <functional>
#include <memory>
#include <mutex>
#include <string>
#include <unordered_map>
#include <vector>

namespace wa {
struct J;

constexpr int Q = 128;          // the longest piece rendered at once (the browser's render quantum)
constexpr int MAXCH = 32;

// ---------------------------------------------------------------- audio buses
struct Bus {
  int ch = 1;
  bool silent = true;
  std::vector<std::vector<float>> data;  // capacity only grows
  Bus() { reserve(2); }
  void reserve(int c) { while ((int)data.size() < c) data.emplace_back(Q, 0.0f); }
  float* operator[](int c) { return data[c].data(); }
  const float* operator[](int c) const { return data[c].data(); }
  void setChannels(int c) { reserve(c); ch = c; }
  void zero(int n) { for (int c = 0; c < ch; c++) std::fill(data[c].begin(), data[c].begin() + n, 0.0f); silent = true; }
};

enum class CountMode { Max, ClampedMax, Explicit };
enum class Interp { Speakers, Discrete };

// mix `src` into `dst` (dst.ch already chosen) following the up/down-mixing rules of the specification
void mixInto(Bus& dst, const Bus& src, int n, Interp in);

// ---------------------------------------------------------------- shared data
struct FloatArray { std::vector<float> v; };
struct AudioData {
  double sampleRate = 48000;
  int length = 0;
  std::vector<std::vector<float>> ch;
};
struct PeriodicWave;  // band-limited tables, in wa_osc.cpp
using PeriodicWavePtr = std::shared_ptr<PeriodicWave>;
PeriodicWavePtr makePeriodicWave(const std::vector<float>& re, const std::vector<float>& im, bool normalise);
PeriodicWavePtr builtinWave(int type);  // 1 square, 2 sawtooth, 3 triangle

// ---------------------------------------------------------------- AudioParam
struct Node;
struct Context;
struct ParamEvent {
  enum Type { SetValue, Linear, Expo, Target, Curve, Hold } type;
  double time, value, tc = 0, dur = 0;
  std::shared_ptr<FloatArray> curve;
  bool seen = false;  // processed at least once; events first processed after their time move to that moment, as in Chromium
};

struct Param {
  Node* owner = nullptr;
  std::string name;
  float def = 0, minV = -3.4e38f, maxV = 3.4e38f;
  bool arate = true;
  double intrinsic = 0;     // the value with no automation
  std::vector<ParamEvent> ev;
  std::vector<std::pair<Node*, int>> inputs;  // node, output index
  Bus inBus;
  float values[Q];
  double last = 0;          // value at the end of the last block (what .value reads)
  bool constant = true;     // all of `values` equal values[0] this block

  void insert(const ParamEvent& e);
  void cancel(double t);
  void cancelAndHold(double t);
  void setValue(double v, double now);  // the .value setter
  double valueAt(double t) const;       // automation only, no inputs
  // fills values[0..n) for the block that starts at time t0
  void compute(Context& cx, double t0, int n);
  void mixInputs(int n);
};

// ---------------------------------------------------------------- nodes
struct Conn { Node* node; int out; int in; };

struct Node {
  int id = 0;
  std::string type;
  Context* cx = nullptr;
  int numIn = 1, numOut = 1;
  int channelCount = 2;
  CountMode mode = CountMode::Max;
  Interp interp = Interp::Speakers;
  std::vector<Bus> in, out;
  std::vector<std::vector<Conn>> inputs;      // per input: where it comes from
  std::vector<Conn> outgoing;                 // to node inputs (in >= 0) or to params (in = -1 - paramIndex)
  std::vector<std::unique_ptr<Param>> params;
  int64_t stamp = -1;
  bool busy = false;
  bool jsAlive = true;
  bool dead = false;
  bool pullAlways = false;  // processed even when nothing downstream listens (analysers, worklets)
  bool wantsEnded = false;
  bool isSource = false;

  virtual ~Node() = default;
  Param* addParam(const std::string& name, float def, float lo, float hi, bool arate = true);
  Param* param(const std::string& name);
  void setup(int nin, int nout);
  // how many channels an input mixes to this block
  int inputChannels(int i) const;
  // Cycles: whoever reaches a node that is still being worked out (a feedback loop) hears its output from exactly one
  // render quantum (128 frames) earlier, as in the browser, whatever size the plugin's blocks are.
  bool keepsHistory = false; int64_t histW = 0; std::vector<std::vector<std::vector<float>>> hist; std::vector<Bus> late;
  const Bus& lateOut(int k, int n);
  void record(int n);
  const Bus& source(int k, int n) { return busy ? lateOut(k, n) : out[k]; }
  virtual void pull(int64_t q, int n);   // pulls inputs and params, then process()
  void pullInputs(int64_t q, int n);
  void pullParams(int64_t q, int n);
  virtual void process(int n) = 0;
  virtual void setProp(const std::string& k, double v) { (void)k; (void)v; }
  virtual void setData(const std::string& k, std::shared_ptr<void> d) { (void)k; (void)d; }
  virtual void start(double when, double offset, double dur) { (void)when; (void)offset; (void)dur; }
  virtual void stop(double when) { (void)when; }
  virtual bool finished() const { return false; }
  virtual bool active(int n) const { (void)n; return true; }  // false: a source not started yet (its params wait, as in Chromium)
  virtual void message(const std::string& json, const std::shared_ptr<const J>& parsed) { (void)json; (void)parsed; }
  // outputs that sound of their own accord: a source, or a node with a tail
  virtual bool producesWithoutInput() const { return isSource; }
};

// worklet processors in C++: one class per registered name
struct WorkletProc {
  virtual ~WorkletProc() = default;
  Context* cx = nullptr;
  Node* node = nullptr;
  // inputs[i] / outputs[i] are buses; params by the order of the node's descriptors. Return false to end.
  virtual bool process(std::vector<Bus>& in, std::vector<Bus>& out, Param** params, int n) = 0;
  virtual void message(const std::string& json) { (void)json; }
  // the same message already parsed on the message thread (Float32Arrays decoded); return false to get the text instead
  virtual bool message(const std::shared_ptr<const J>&) { return false; }
  void post(const std::string& json);  // to the page (port.onmessage)
};
using ProcFactory = std::function<WorkletProc*(const std::string& optionsJson, double sampleRate)>;
void registerProcessor(const std::string& name, ProcFactory f);
ProcFactory findProcessor(const std::string& name);

// ---------------------------------------------------------------- operations (message thread -> audio thread)
struct Op {
  enum Kind { Add, Connect, ConnectParam, Disconnect, DisconnectParam, DisconnectAll, Event, Cancel, CancelHold, SetParam,
              Prop, Data, Start, Stop, Release, Message, Channels } kind;
  Node* a = nullptr; Node* b = nullptr;
  Param* p = nullptr;
  int x = 0, y = 0;
  double d0 = 0, d1 = 0, d2 = 0;
  ParamEvent e{};
  std::string s;
  std::shared_ptr<void> data;
};

// what the audio thread tells the page
struct Notice { int node; std::string kind; std::string json; };

// lock-free single-producer single-consumer queue of pointers
template <class T> struct Spsc {
  explicit Spsc(size_t n = 4096) : buf(n) {}
  bool push(T* v) { auto w = wr.load(std::memory_order_relaxed), nx = (w + 1) % buf.size(); if (nx == rd.load(std::memory_order_acquire)) return false; buf[w] = v; wr.store(nx, std::memory_order_release); return true; }
  T* pop() { auto r = rd.load(std::memory_order_relaxed); if (r == wr.load(std::memory_order_acquire)) return nullptr; T* v = buf[r]; rd.store((r + 1) % buf.size(), std::memory_order_release); return v; }
  std::vector<T*> buf; std::atomic<size_t> wr{0}, rd{0};
};

struct Context {
  explicit Context(double sr);
  ~Context();
  double sampleRate;
  std::atomic<int64_t> frame{0};
  double now() const { return frame.load() / sampleRate; }

  // message thread
  // ops: the JSON array of operations that web/webaudio.js sends. Returns "" or an error text.
  std::string submit(const std::string& json);
  void service();                                     // frees dead nodes, collects notices
  std::vector<Notice> takeNotices();
  std::vector<float> analyserData(int id, int size);  // the latest `size` samples an analyser saw
  float compressorReduction(int id);
  void reset();                                       // drops every node (a fresh page)
  Node* byId(int id);

  // audio thread
  void render(float* const* out, int nout, const float* const* in, int nin, int n);

  // the plugin's inputs, read by MediaStreamSource nodes: bus k = channels 2k, 2k+1
  const float* const* hostIn = nullptr; int hostInCount = 0; int hostOffset = 0;
  void notify(int node, const std::string& kind, const std::string& json = "");

  // internals
  Node* destination = nullptr;
  std::vector<Node*> nodes;            // audio thread's list (for pullAlways and collection)
  std::unordered_map<int, Node*> ids;  // message thread's map
  Spsc<std::vector<Op>> ops{1024}, spent{1024};  // spent: batches the audio thread is done with, freed by service()
  Spsc<Node> deadQ{65536};
  Spsc<Notice> noticeQ{65536};
  std::vector<Notice> notices;
  std::mutex anaLock;
  int64_t quantum = 0;
  bool collectPending = false;
  void apply(Op& op);
  void collect();
  void kill(Node* nd);
};

Node* makeNode(Context& cx, const std::string& type, const std::string& optionsJson, std::string& err);

}  // namespace wa

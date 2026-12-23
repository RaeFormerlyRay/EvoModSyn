// wa_dyn.cpp: DynamicsCompressorNode (after the compressor in WebKit and Chromium: a knee curve, adaptive release,
// 6 ms look-ahead and automatic make-up gain), ConvolverNode (zero-latency partitioned convolution) and a
// ScriptProcessorNode that passes its input through (the page's worklets are used instead).
#include <algorithm>
#include <cstring>
#include "wa.h"
#include "wa_fft.h"

namespace wa {

static inline float db2lin(float d) { return std::pow(10.0f, 0.05f * d); }
static inline float lin2db(float l) { return l <= 0 ? -1000.0f : 20.0f * std::log10(l); }

struct CompressorNode : Node {
  Param *thr, *knee, *ratio, *att, *rel;
  std::atomic<float> reduction{0};
  // state
  std::vector<std::vector<float>> pre; int preW = 0, preLen = 0;
  float detectorAverage = 0, compressorGain = 1, maxAttackDiff = -1, meteringGain = 1;
  float curThr = 1e9, curKnee = 1e9, curRatio = 1e9, k = 5, linearThreshold = 0, kneeThresholdDb = 0, kneeThreshold = 0, ykneeThresholdDb = 0, slope = 1;
  CompressorNode() { setup(1, 1); channelCount = 2; mode = CountMode::ClampedMax;
    thr = addParam("threshold", -24, -100, 0, false); knee = addParam("knee", 30, 0, 40, false); ratio = addParam("ratio", 12, 1, 20, false);
    att = addParam("attack", 0.003f, 0, 1, false); rel = addParam("release", 0.25f, 0, 1, false); }
  float kneeCurve(float x, float kk) const { if (x < linearThreshold) return x; return linearThreshold + (1 - std::exp(-kk * (x - linearThreshold))) / kk; }
  float saturate(float x, float kk) const {
    if (x < kneeThreshold) return kneeCurve(x, kk);
    const float xDb = lin2db(x), yDb = ykneeThresholdDb + slope * (xDb - kneeThresholdDb); return db2lin(yDb);
  }
  float slopeAt(float x, float kk) const {
    if (x < linearThreshold) return 1; const float x2 = x * 1.001f, xDb = lin2db(x), x2Db = lin2db(x2), yDb = lin2db(kneeCurve(x, kk)), y2Db = lin2db(kneeCurve(x2, kk)); return (y2Db - yDb) / (x2Db - xDb);
  }
  float kAtSlope(float desired) const {
    const float xDb = curThr + curKnee, x = db2lin(xDb); float minK = 0.1f, maxK = 10000, kk = 5;
    for (int i = 0; i < 15; i++) { const float s = slopeAt(x, kk); if (s < desired) maxK = kk; else minK = kk; kk = std::sqrt(minK * maxK); }
    return kk;
  }
  void updateCurve(float t, float kn, float r) {
    if (t == curThr && kn == curKnee && r == curRatio) return;
    curThr = t; curKnee = kn; curRatio = r;
    linearThreshold = db2lin(t); slope = 1 / r; kneeThresholdDb = t + kn; kneeThreshold = db2lin(kneeThresholdDb);
    k = kAtSlope(1 / r); ykneeThresholdDb = lin2db(kneeCurve(kneeThreshold, k));
  }
  void process(int n) override {
    Bus& i = in[0]; Bus& o = out[0]; const int ch = std::max(1, i.ch); o.setChannels(ch);
    const double sr = cx->sampleRate;
    if (!preLen) { preLen = 1024; }
    if ((int)pre.size() < ch) pre.resize(ch, std::vector<float>(preLen, 0.0f));
    const int preDelay = std::min(preLen - 1, (int)(0.006 * sr));
    updateCurve(thr->values[0], knee->values[0], ratio->values[0]);
    const float fullRangeGain = saturate(1, k), makeup = std::pow(1 / fullRangeGain, 0.6f), master = makeup;
    const float attackFrames = (float)(std::max(0.001, (double)att->values[0]) * sr), releaseFrames = (float)(sr * rel->values[0]), satReleaseFrames = (float)(0.0025 * sr);
    const float y1 = releaseFrames * 0.09f, y2 = releaseFrames * 0.16f, y3 = releaseFrames * 0.42f, y4 = releaseFrames * 0.98f;
    const float kA = 0.9999999999999998f * y1 + 1.8432219684323923e-16f * y2 - 1.9373394351676423e-16f * y3 + 8.824516011816245e-18f * y4;
    const float kB = -1.5788320352845888f * y1 + 2.3305837032074286f * y2 - 0.9141194204840429f * y3 + 0.1623677525612032f * y4;
    const float kC = 0.5334142869106424f * y1 - 1.272736789213631f * y2 + 0.9258856042207512f * y3 - 0.18656310191776226f * y4;
    const float kD = 0.08783463138207234f * y1 - 0.1694162967925622f * y2 + 0.08588057951595272f * y3 - 0.00429891410546283f * y4;
    const float kE = -0.042416883008123074f * y1 + 0.1115693827987602f * y2 - 0.09764676325265872f * y3 + 0.028494263462021576f * y4;
    const float meterK = (float)(1 - std::exp(-1 / (sr * 0.325)));
    o.silent = false;
    // envelope rate is worked out every 32 frames, as in the original
    for (int s = 0; s < n; s += 32) {
      const int e = std::min(n, s + 32);
      const float desired = std::min(1.0f, detectorAverage), scaledDesired = std::asin(desired) / (float)M_PI_2;
      float envRate; const bool releasing = scaledDesired > compressorGain;
      if (releasing) {
        maxAttackDiff = -1; float diff = lin2db(compressorGain / std::max(1e-9f, scaledDesired)); diff = std::max(-12.0f, std::min(0.0f, diff));
        const float x = (diff + 12) * 0.25f, x2 = x * x, x3 = x2 * x, x4 = x2 * x2, rf = kA + kB * x + kC * x2 + kD * x3 + kE * x4;
        envRate = db2lin(5.0f / std::max(1.0f, rf));
      } else {
        const float diff = lin2db(compressorGain / std::max(1e-9f, scaledDesired));
        if (maxAttackDiff == -1 || maxAttackDiff < diff) maxAttackDiff = diff;
        const float eff = std::max(0.5f, maxAttackDiff), x = 0.25f / eff; envRate = 1 - std::pow(x, 1 / attackFrames);
      }
      for (int j = s; j < e; j++) {
        float peak = 0;
        for (int c = 0; c < ch; c++) { const float v = i.silent || c >= i.ch ? 0 : i[c][j]; pre[c][preW] = v; peak = std::max(peak, std::fabs(v)); }
        const float absIn = peak, shaped = saturate(absIn, k), atten = absIn <= 0.0001f ? 1 : shaped / absIn;
        float attenDb = std::max(2.0f, -lin2db(atten));
        const float satRelease = db2lin(attenDb / satReleaseFrames) - 1, rate = atten > detectorAverage ? satRelease : 1;
        detectorAverage += (atten - detectorAverage) * rate; detectorAverage = std::min(1.0f, detectorAverage); if (detectorAverage != detectorAverage) detectorAverage = 1;
        if (envRate < 1) compressorGain += (scaledDesired - compressorGain) * envRate; else { compressorGain *= envRate; compressorGain = std::min(1.0f, compressorGain); }
        const float post = std::sin((float)M_PI_2 * compressorGain), total = master * post;
        const float dbReal = lin2db(post); if (dbReal < meteringGain) meteringGain = dbReal; else meteringGain += (dbReal - meteringGain) * meterK;
        const int rp = (preW - preDelay + preLen) % preLen;
        for (int c = 0; c < ch; c++) o[c][j] = pre[c][rp] * total;
        preW = (preW + 1) % preLen;
      }
    }
    reduction.store(meteringGain, std::memory_order_relaxed);
  }
};
Node* makeCompressor() { auto* c = new CompressorNode(); c->meteringGain = 0; return c; }
float Context::compressorReduction(int id) { auto* c = dynamic_cast<CompressorNode*>(byId(id)); return c ? c->reduction.load() : 0.0f; }

// ---------------------------------------------------------------- convolution
// One impulse-response channel convolved with one input: the first 128 taps directly, the rest in two partitioned
// stages (128-sample blocks up to 4096, then 4096-sample blocks). Each stage's latency equals where its part of the
// response starts, so the sum has none.
struct Stage {
  int B = 0, P = 0; FFT fft; std::vector<std::vector<std::complex<float>>> H, X; int xi = 0;
  std::vector<float> inb, prev, outb; int fill = 0; std::vector<std::complex<float>> tmp, acc;
  void init(const float* h, int len, int block) {
    B = block; fft.init(2 * B); P = (len + B - 1) / B; H.assign(P, std::vector<std::complex<float>>(2 * B)); X.assign(P, std::vector<std::complex<float>>(2 * B));
    for (int p = 0; p < P; p++) { auto& v = H[p]; for (int i = 0; i < B; i++) { const int k = p * B + i; v[i] = k < len ? h[k] : 0.0f; } fft.run(v.data(), false); }
    inb.assign(B, 0); prev.assign(B, 0); outb.assign(B, 0); fill = 0; tmp.resize(2 * B); acc.resize(2 * B); xi = 0;
  }
  // one sample in, the stage's contribution for this sample out
  inline float tick(float x) {
    if (!P) return 0;
    const float y = outb[fill]; inb[fill] = x;
    if (++fill == B) {
      fill = 0;
      for (int i = 0; i < B; i++) { tmp[i] = prev[i]; tmp[B + i] = inb[i]; }
      fft.run(tmp.data(), false); xi = (xi + P - 1) % P; X[xi] = tmp;
      std::fill(acc.begin(), acc.end(), std::complex<float>(0, 0));
      for (int p = 0; p < P; p++) { const auto& xs = X[(xi + p) % P]; const auto& hs = H[p]; for (int i = 0; i < 2 * B; i++) acc[i] += xs[i] * hs[i]; }
      fft.run(acc.data(), true); const float sc = 1.0f / (2 * B);
      for (int i = 0; i < B; i++) outb[i] = acc[B + i].real() * sc;
      prev = inb;
    }
    return y;
  }
};
struct Convolution {
  std::vector<float> head; std::vector<float> hist; int hp = 0; Stage s1, s2;
  void init(const std::vector<float>& h) {
    const int L = (int)h.size(), H0 = std::min(L, 128); head.assign(h.begin(), h.begin() + H0); hist.assign(128, 0); hp = 0;
    if (L > 128) s1.init(h.data() + 128, std::min(L, 4096) - 128, 128); else s1.P = 0;
    if (L > 4096) s2.init(h.data() + 4096, L - 4096, 4096); else s2.P = 0;
  }
  inline float tick(float x) {
    hist[hp] = x; float y = 0; const int H0 = (int)head.size();
    for (int t = 0; t < H0; t++) y += head[t] * hist[(hp - t + 128) & 127];
    hp = (hp + 1) & 127;
    return y + s1.tick(x) + s2.tick(x);
  }
};

struct ConvolverNode : Node {
  std::shared_ptr<AudioData> buf; bool normalize = true; std::vector<Convolution> conv; int irCh = 0; float scale = 1;
  // a new response is prepared on the message thread and swapped in by the audio thread
  struct Prepared { std::vector<Convolution> conv; int ch; float scale; };
  std::shared_ptr<Prepared> pending;
  ConvolverNode() { setup(1, 1); channelCount = 2; mode = CountMode::ClampedMax; }
  bool producesWithoutInput() const override { return false; }
  void setProp(const std::string& k, double v) override { if (k == "normalize") normalize = v != 0; }
  void setData(const std::string& k, std::shared_ptr<void> d) override {
    if (k != "buffer") return;
    // runs on the audio thread when it arrives through an operation, so the heavy part was done in prepare()
    if (!d) { conv.clear(); irCh = 0; return; }
    auto pr = std::static_pointer_cast<Prepared>(d); extra.clear(); conv = std::move(pr->conv); irCh = pr->ch; scale = pr->scale;
  }
  static std::shared_ptr<Prepared> prepare(const AudioData& b, bool normalize, double sr) {
    auto p = std::make_shared<Prepared>(); const int ch = (int)b.ch.size(); p->ch = ch; p->scale = 1;
    if (normalize && ch) {
      double power = 0; for (auto& c : b.ch) for (float v : c) power += (double)v * v; power = std::sqrt(power / (ch * std::max(1, b.length)));
      power = std::max(power, 0.000125); double sc = 1 / power; sc *= 0.00125; sc *= 44100.0 / sr; if (ch == 4) sc *= 0.5; p->scale = (float)sc;
    }
    for (int c = 0; c < ch; c++) { p->conv.emplace_back(); p->conv.back().init(b.ch[c]); }
    return p;
  }
  std::vector<Convolution> extra;  // a second set for stereo input through a one- or two-channel response
  void process(int n) override {
    Bus& i = in[0]; Bus& o = out[0];
    if (!irCh) { o.setChannels(std::max(1, i.ch)); o.zero(n); return; }
    o.setChannels(2); o.silent = false;
    if (irCh <= 2 && i.ch >= 2 && (int)extra.size() < irCh) { extra = conv; }  // same response, separate history for the right input
    for (int k = 0; k < n; k++) {
      const float L = i.silent ? 0 : i[0][k], R = i.silent ? 0 : (i.ch > 1 ? i[1][k] : L);
      float oL, oR;
      if (irCh == 1) { oL = conv[0].tick(L); oR = i.ch > 1 ? extra[0].tick(R) : oL; }
      else if (irCh == 2) { if (i.ch > 1) { oL = conv[0].tick(L); oR = extra[1].tick(R); } else { oL = conv[0].tick(L); oR = conv[1].tick(L); } }
      else { oL = conv[0].tick(L) + conv[2].tick(R); oR = conv[1].tick(L) + conv[3].tick(R); }
      o[0][k] = oL * scale; o[1][k] = oR * scale;
    }
  }
};
Node* makeConvolver() { return new ConvolverNode(); }
std::shared_ptr<void> prepareConvolver(const AudioData& b, bool normalize, double sr) { return ConvolverNode::prepare(b, normalize, sr); }

// ---------------------------------------------------------------- ScriptProcessor (pass-through)
struct ScriptNode : Node {
  ScriptNode() { setup(1, 1); pullAlways = true; }
  void process(int n) override { Bus& i = in[0]; Bus& o = out[0]; o.setChannels(i.ch); o.silent = i.silent; for (int c = 0; c < i.ch; c++) std::memcpy(o[c], i[c], n * sizeof(float)); }
};
Node* makeScriptProcessor() { return new ScriptNode(); }

}  // namespace wa

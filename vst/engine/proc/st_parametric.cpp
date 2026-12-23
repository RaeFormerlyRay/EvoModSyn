// Parametric (src/parametric.js): an eight-band equaliser with shapes, dynamic bands, morph to a stored curve, note tracking and spin.
#include "studio.h"

namespace wa {
namespace hw {
namespace {

struct Co { double w, k, a, b, c; };
Co coef(double t, double f, double q, double g, double sr) {
  const double A = std::pow(10.0, g / 40); double w = std::tan(PI * std::min(f, sr * 0.47) / sr), k = 1 / q, a = 1, b = 0, c = 0;
  if (t == 1) { k = 1 / (q * A); b = k * (A * A - 1); }
  else if (t == 2) { w /= std::sqrt(A); b = k * (A - 1); c = A * A - 1; }
  else if (t == 3) { w *= std::sqrt(A); a = A * A; b = k * (1 - A) * A; c = 1 - A * A; }
  else if (t == 4) { b = -k; c = -1; }
  else if (t == 5) { a = 0; c = 1; }
  else if (t == 6) b = -k;
  else if (t == 7) { a = 0.12; b = k * std::max(0.12, A * A * 0.88); }
  else if (t == 8) b = -2 * k;
  return {w, k, a, b, c};
}
const char* const NM[5][8] = {{"t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"}, {"f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8"}, {"g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"}, {"q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"}, {"d1", "d2", "d3", "d4", "d5", "d6", "d7", "d8"}};

struct Parametric : Core {
  StudioLib& L; const double sr;
  SP_DECL(type, 0) SP_DECL(spin, 0) SP_DECL(scale, 1) SP_DECL(follow, 0) SP_DECL(morph, 0) SP_DECL(dynt, 0.4) SP_DECL(thr, -30) SP_DECL(side, 0) SP_DECL(drive, 0.2) SP_DECL(out_, 0) SP_DECL(mix, 1) SP_DECL(keyed, 0)
  double Sb[5][8], Pb[5][8];  // t f g q d for each band: the knob, and where it is gliding
  Fields S{F_(type), F_(spin), F_(scale), F_(follow), F_(morph), F_(dynt), F_(thr), F_(side), F_(drive), {"out", &out_}, F_(mix), F_(keyed)};
  struct Band { double on = 0; Co c{0, 0, 1, 0, 0}; double z[4] = {0, 0, 0, 0}, dz[2] = {0, 0}, dw = 0, dk = 1, e = 0, dg = 0, ph, a1 = 0, a2 = 0, a3 = 0, d1 = NAN, d2 = NAN, d3 = NAN, t = NAN, now = NAN; bool want = false; };
  Glide G; Awake aw; Band B[8]; bool hasOther = false; double other[8][4];
  long n = 0; double oct = 0, note = 0, out = 1, ty = 0, dr = 0, mv = 0, any = 0, atk = 0.01, rel = 0.001;
  explicit Parametric(StudioLib& l) : L(l), sr(l.sr), aw(&l, 0.7) {
    const double def[5] = {0, 1000, 0, 1, 0};
    for (int j = 0; j < 5; j++) for (int k = 0; k < 8; k++) { Sb[j][k] = Pb[j][k] = def[j]; S.f.push_back({NM[j][k], &Sb[j][k]}); }
    G.init(&L, {{&type, &P_type, true}, {&spin, &P_spin, false}, {&scale, &P_scale, false}, {&follow, &P_follow, true}, {&morph, &P_morph, false}, {&dynt, &P_dynt, false}, {&thr, &P_thr, false}, {&side, &P_side, true}, {&drive, &P_drive, false},
                {&out_, &P_out_, false}, {&mix, &P_mix, false}, {&keyed, &P_keyed, true}}, 0.03);
    for (int k = 0; k < 8; k++) for (int j = 0; j < 5; j++) G.ks.push_back({&Sb[j][k], &Pb[j][k], j == 0});
    for (auto& b : B) b.ph = L.rnd();
  }
  // band k now: its own knobs, melted towards curve B, scaled, tracked, spun. Returns t, f, q, g
  void place(int k, double tr, double dy, double* o4) const {
    const double m = P_morph; double t = Pb[0][k], f = Pb[1][k], g = Pb[2][k], q = Pb[3][k];
    if (m > 0.001) {
      const double o[4] = {hasOther ? other[k][0] : t, hasOther ? other[k][1] : f, hasOther ? other[k][2] : -g, hasOther ? other[k][3] : q};
      if (t == 0) { t = o[0]; f = o[1]; g = o[2] * m; q = o[3]; } else { f *= std::pow(o[1] / f, m); g += ((truthy(o[0]) ? o[2] : 0) - g) * m; q *= std::pow(o[3] / q, m); if (m > 0.5 && truthy(o[0])) t = o[0]; }
    }
    f *= std::pow(2.0, P_spin + tr); g = g * P_scale + dy; if (P_type == 1 && (t == 1 || t == 7)) q *= 0.35 + std::fabs(g) * 0.13; if (P_type == 3) q *= 1 + std::max(0.0, g) * 0.35;
    o4[0] = t; o4[1] = Lib::clamp(f, 12, 21000); o4[2] = Lib::clamp(q, 0.1, 40); o4[3] = Lib::clamp(g, -30, 24);
  }
  void tick() {
    G.step(); ty = P_type; out = StudioLib::amp(P_out_); dr = P_drive; oct += ((truthy(P_follow) ? (note - 60) / 12 : 0) - oct) * 0.05; any = 0; mv = 0; atk = L.co(0.001 + P_dynt * P_dynt * 0.08) * 1; rel = L.co(0.03 + P_dynt * P_dynt * 1.2);
    for (int k = 0; k < 8; k++) {
      Band& b = B[k]; const double d = Pb[4][k]; b.want = std::fabs(d) > 0.01 && Pb[0][k] > 0;
      if (b.want) { const double o = 20 * std::log10(b.e + 1e-6) - P_thr; b.dg = d * Lib::clamp(o, 0, 24) * 0.75; mv += std::fabs(b.dg); any = 1; } else { b.dg = 0; b.e = 0; }
      double tr = oct; if (ty == 4) { b.ph += (0.05 + k * 0.023) * 16 / sr; if (b.ph > 1) b.ph -= 1; tr += (L.sin(b.ph) + 0.5 * L.sin(b.ph * 3 + k * 0.2)) * 0.28 * (0.3 + dr); }
      double o4[4]; place(k, tr, b.dg, o4); const double t = o4[0], f = o4[1], q = o4[2], g = o4[3]; b.now = f;
      const double on = truthy(t) && (t > 3 || g > 0.03 || g < -0.03) && !(t == 4 && f < 21) && !(t == 5 && f > 20500) ? 1 : 0; if (b.on != on || b.t != t) { b.z[0] = b.z[1] = b.z[2] = b.z[3] = 0; b.on = on; b.t = t; }
      if (b.want) { const Co c = coef(7, f, std::min(4.0, std::max(0.5, q)), 0, sr); b.dw = c.w; b.dk = c.k; const double h = 1 / (1 + b.dw * (b.dw + b.dk)); b.d1 = h; b.d2 = b.dw * h; b.d3 = b.dw * b.dw * h; }
      if (!truthy(on)) continue; const Co c = coef(t, f, q, g, sr); b.c = c; b.a1 = 1 / (1 + c.w * (c.w + c.k)); b.a2 = c.w * b.a1; b.a3 = c.w * b.a2;
    }
  }
  void set(const J& o) override { S.assign(o); }
  void data(const std::shared_ptr<const J>&, const J& d) override {
    if (!d.has("b")) return; const J& b = d["b"];
    if (b.t == J::Arr) { hasOther = true; for (int k = 0; k < 8; k++) for (int j = 0; j < 4; j++) other[k][j] = jval(b[k][j]); } else if (b.t == J::Null) hasOther = false;
  }
  void on(const J& e) override { const J& nn = e["n"]; if (nn.isNum()) note = nn.num(0); }
  bool msg(std::string& s) override {
    std::string dg = "[", fr = "["; char t[48];
    for (int k = 0; k < 8; k++) { snprintf(t, 48, "%s%.9g", k ? "," : "", B[k].dg); dg += t; if (std::isfinite(B[k].now)) snprintf(t, 48, "%s%.9g", k ? "," : "", B[k].now); else snprintf(t, 48, "%snull", k ? "," : ""); fr += t; }
    Obj(s).raw("dg", dg + "]").raw("fr", fr + "]").num("tr", oct).done(); return true;
  }
  void render(float* oL, float* oR, int from, int to, const float* iL, const float* iR, const float* kL, std::vector<float*>* cv) override {
    float* c0 = cvAt(cv, 0);
    if (!aw.on(from, to, {iL, iR})) { for (int i = from; i < to; i++) oL[i] = oR[i] = c0[i] = 0; return; }
    auto sat = [](double v1) { return v1 > 0 ? 0.4 + 0.4 * Lib::tanh((v1 - 0.4) * 2.5) : -0.4 + 0.4 * Lib::tanh((v1 + 0.4) * 2.5); };
    for (int i = from; i < to; i++) {
      if ((n++ & 15) == 0) tick(); const double x0 = iL[i], y0 = iR[i]; double l = x0, r = y0; if (truthy(P_side)) { const double m = (l + r) * 0.5; r = (l - r) * 0.5; l = m; }
      if (truthy(any)) {
        const double x = truthy(P_keyed) ? kL[i] : P_side == 2 ? r : (truthy(P_side) ? l : (l + r) * 0.5);
        for (auto& b : B) { if (!b.want) continue; double* z = b.dz; const double v3 = x - z[1], v1 = b.d1 * z[0] + b.d2 * v3, v2 = z[1] + b.d2 * z[0] + b.d3 * v3; z[0] = 2 * v1 - z[0]; z[1] = 2 * v2 - z[1]; const double a = std::fabs(v1 * b.dk); b.e += (a - b.e) * (a > b.e ? atk : rel); }
      }
      for (auto& b : B) {
        if (!truthy(b.on)) continue; double* z = b.z; const Co& c = b.c; const double a1 = b.a1, a2 = b.a2, a3 = b.a3;
        if (P_side != 2) { const double v3 = l - z[1]; double v1 = a1 * z[0] + a2 * v3; const double v2 = z[1] + a2 * z[0] + a3 * v3; if (ty == 3 && (v1 > 0.4 || v1 < -0.4)) v1 = sat(v1); z[0] = 2 * v1 - z[0]; z[1] = 2 * v2 - z[1]; double w = c.b * v1; if (ty == 2) { w *= 1 + dr * 2; w = Lib::tanh(w + 0.35 * w * w) / (1 + dr * 1.4); } l = c.a * l + w + c.c * v2; }
        if (P_side != 1) { const double v3 = r - z[3]; double v1 = a1 * z[2] + a2 * v3; const double v2 = z[3] + a2 * z[2] + a3 * v3; if (ty == 3 && (v1 > 0.4 || v1 < -0.4)) v1 = sat(v1); z[2] = 2 * v1 - z[2]; z[3] = 2 * v2 - z[3]; double w = c.b * v1; if (ty == 2) { w *= 1 + dr * 2; w = Lib::tanh(w + 0.35 * w * w) / (1 + dr * 1.4); } r = c.a * r + w + c.c * v2; }
      }
      if (truthy(P_side)) { const double m = l; l = m + r; r = m - r; } l = l * out * P_mix + x0 * (1 - P_mix); r = r * out * P_mix + y0 * (1 - P_mix); if (l > 0.95 || l < -0.95) l = Lib::tanh(l); if (r > 0.95 || r < -0.95) r = Lib::tanh(r);
      oL[i] = (float)l; oR[i] = (float)r; c0[i] = (float)std::min(1.0, mv / 24);
    }
  }
};
Define<StudioLib, Parametric> reg("parametric");

}  // namespace
}  // namespace hw
}  // namespace wa

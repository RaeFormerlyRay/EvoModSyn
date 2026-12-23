// wa_json.h: the small JSON reader the engine needs for the page's operations, plus base64 float arrays.
#pragma once
#include <cstdlib>
#include <cstring>
#include <map>
#include <memory>
#include <string>
#include <vector>

namespace wa {

struct J {
  enum T { Null, Bool, Num, Str, Arr, Obj, F32 } t = Null;
  double n = 0;
  std::string s;
  std::vector<J> a;
  std::map<std::string, J> o;
  std::shared_ptr<std::vector<float>> f;  // F32: a Float32Array, decoded by decodeF32 (off the audio thread)
  bool isNum() const { return t == Num || t == Bool; }
  double num(double d = 0) const { return isNum() ? n : d; }
  const J& operator[](int i) const { return at((size_t)i); }
  const J& operator[](size_t i) const { return at(i); }
  const J& at(size_t i) const { static J none; return i < a.size() ? a[i] : none; }
  const J& operator[](const char* k) const { static J none; auto it = o.find(k); return it == o.end() ? none : it->second; }
  bool has(const char* k) const { return o.count(k) > 0; }
  size_t size() const { return t == Arr ? a.size() : 0; }
};

struct JParser {
  const char* p; const char* e; std::string err;
  JParser(const std::string& s) : p(s.data()), e(s.data() + s.size()) {}
  void ws() { while (p < e && (*p == ' ' || *p == '\n' || *p == '\r' || *p == '\t')) p++; }
  bool parse(J& out) {
    ws(); if (p >= e) { err = "end"; return false; }
    char c = *p;
    if (c == '{') { out.t = J::Obj; p++; ws(); if (p < e && *p == '}') { p++; return true; }
      for (;;) { ws(); J k; if (!str(k.s)) return false; ws(); if (p >= e || *p != ':') { err = "colon"; return false; } p++; J v; if (!parse(v)) return false; out.o[k.s] = std::move(v); ws(); if (p < e && *p == ',') { p++; continue; } if (p < e && *p == '}') { p++; return true; } err = "obj"; return false; } }
    if (c == '[') { out.t = J::Arr; p++; ws(); if (p < e && *p == ']') { p++; return true; }
      for (;;) { J v; if (!parse(v)) return false; out.a.push_back(std::move(v)); ws(); if (p < e && *p == ',') { p++; continue; } if (p < e && *p == ']') { p++; return true; } err = "arr"; return false; } }
    if (c == '"') { out.t = J::Str; return str(out.s); }
    if (c == 't' && e - p >= 4 && !strncmp(p, "true", 4)) { out.t = J::Bool; out.n = 1; p += 4; return true; }
    if (c == 'f' && e - p >= 5 && !strncmp(p, "false", 5)) { out.t = J::Bool; out.n = 0; p += 5; return true; }
    if (c == 'n' && e - p >= 4 && !strncmp(p, "null", 4)) { out.t = J::Null; p += 4; return true; }
    char* q; out.n = strtod(p, &q); if (q == p) { err = "value"; return false; } out.t = J::Num; p = q; return true;
  }
  bool str(std::string& s) {
    if (p >= e || *p != '"') { err = "string"; return false; } p++;
    while (p < e && *p != '"') {
      if (*p == '\\' && p + 1 < e) { p++; char c = *p++;
        switch (c) { case 'n': s += '\n'; break; case 't': s += '\t'; break; case 'r': s += '\r'; break; case 'b': s += '\b'; break; case 'f': s += '\f'; break;
          case 'u': { if (e - p < 4) return false; unsigned u = strtoul(std::string(p, 4).c_str(), nullptr, 16); p += 4;
            if (u < 0x80) s += (char)u; else if (u < 0x800) { s += (char)(0xC0 | (u >> 6)); s += (char)(0x80 | (u & 63)); } else { s += (char)(0xE0 | (u >> 12)); s += (char)(0x80 | ((u >> 6) & 63)); s += (char)(0x80 | (u & 63)); } break; }
          default: s += c; }
      } else s += *p++;
    }
    if (p >= e) { err = "unterminated"; return false; } p++; return true;
  }
};

inline bool parseJson(const std::string& s, J& out, std::string* err = nullptr) { JParser jp(s); bool ok = jp.parse(out); if (!ok && err) *err = jp.err; return ok; }

inline std::string jsonStr(const std::string& s) {
  std::string o = "\""; for (char c : s) { if (c == '"' || c == '\\') { o += '\\'; o += c; } else if (c == '\n') o += "\\n"; else if ((unsigned char)c < 32) { char b[8]; snprintf(b, 8, "\\u%04x", c); o += b; } else o += c; } return o + "\"";
}

inline std::vector<float> b64floats(const std::string& s);
// a float array from the page: a plain array, or {__f32: base64} for a Float32Array
inline std::vector<float> floatsOf(const J& j) { if (j.t == J::F32) return *j.f; if (j.t == J::Obj) return b64floats(j["__f32"].s); std::vector<float> v; v.reserve(j.a.size()); for (auto& x : j.a) v.push_back((float)x.num()); return v; }

// turns every {__f32: base64} inside j into an F32 value
inline void decodeF32(J& j) {
  if (j.t == J::Obj) { auto it = j.o.find("__f32"); if (it != j.o.end() && j.o.size() == 1 && it->second.t == J::Str) { auto v = std::make_shared<std::vector<float>>(b64floats(it->second.s)); j.o.clear(); j.t = J::F32; j.f = std::move(v); return; } for (auto& kv : j.o) decodeF32(kv.second); }
  else if (j.t == J::Arr) for (auto& x : j.a) decodeF32(x);
}

// little-endian float32 array as base64
inline std::vector<float> b64floats(const std::string& s) {
  static int T[256]; static bool init = false;
  if (!init) { for (int i = 0; i < 256; i++) T[i] = -1; const char* A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; for (int i = 0; i < 64; i++) T[(unsigned char)A[i]] = i; init = true; }
  std::vector<unsigned char> b; b.reserve(s.size() * 3 / 4); unsigned v = 0; int bits = 0;
  for (unsigned char c : s) { int x = T[c]; if (x < 0) continue; v = (v << 6) | x; bits += 6; if (bits >= 8) { bits -= 8; b.push_back((v >> bits) & 255); } }
  std::vector<float> f(b.size() / 4); if (!f.empty()) memcpy(f.data(), b.data(), f.size() * 4); return f;
}
inline std::string floatsB64(const float* f, size_t n) {
  const char* A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const unsigned char* b = (const unsigned char*)f; size_t len = n * 4; std::string o; o.reserve((len + 2) / 3 * 4);
  for (size_t i = 0; i < len; i += 3) { unsigned v = b[i] << 16; if (i + 1 < len) v |= b[i + 1] << 8; if (i + 2 < len) v |= b[i + 2];
    o += A[(v >> 18) & 63]; o += A[(v >> 12) & 63]; o += i + 1 < len ? A[(v >> 6) & 63] : '='; o += i + 2 < len ? A[v & 63] : '='; }
  return o;
}

}  // namespace wa

// wa_render: runs a script of operations through the engine offline and writes the output as raw float32.
// Script (JSON): {"sampleRate":48000, "frames":N, "channels":2, "start":frame, "batches":[{"at":frame, "ops":[...]}, ...]}
// The clock starts at "start" (default 0); "at" counts from time 0.
// Usage: wa_render script.json out.f32 [block]
#include <cstdio>
#include <fstream>
#include <sstream>
#include "../engine/wa.h"
#include "../engine/wa_json.h"
int main(int argc, char** argv) {
  if (argc < 3) { fprintf(stderr, "usage: wa_render script.json out.f32 [block]\n"); return 2; }
  std::ifstream f(argv[1]); std::stringstream ss; ss << f.rdbuf();
  wa::J s; std::string err; if (!wa::parseJson(ss.str(), s, &err)) { fprintf(stderr, "bad script: %s\n", err.c_str()); return 1; }
  const double sr = s["sampleRate"].num(48000); const int frames = (int)s["frames"].num(48000), nch = (int)s["channels"].num(2), block = argc > 3 ? atoi(argv[3]) : 128;
  wa::Context cx(sr); const int64_t start = (int64_t)s["start"].num(0); cx.frame = start;
  std::vector<std::vector<float>> out(nch, std::vector<float>(frames));
  std::vector<float*> ptr(nch);
  size_t bi = 0; const auto& batches = s["batches"].a;
  for (int pos = 0; pos < frames;) {
    while (bi < batches.size() && batches[bi]["at"].num() - start <= pos) {
      std::string ops; // re-serialise the ops array
      std::function<std::string(const wa::J&)> ser = [&](const wa::J& j) -> std::string {
        switch (j.t) { case wa::J::Null: return "null"; case wa::J::Bool: return j.n ? "true" : "false"; case wa::J::Num: { char b[40]; snprintf(b, 40, "%.17g", j.n); return b; }
          case wa::J::Str: return wa::jsonStr(j.s); case wa::J::Arr: { std::string o = "["; for (size_t i = 0; i < j.a.size(); i++) { if (i) o += ","; o += ser(j.a[i]); } return o + "]"; }
          case wa::J::Obj: { std::string o = "{"; bool first = true; for (auto& kv : j.o) { if (!first) o += ","; first = false; o += wa::jsonStr(kv.first) + ":" + ser(kv.second); } return o + "}"; } }
        return "null"; };
      std::string e = cx.submit(ser(batches[bi]["ops"])); if (!e.empty()) fprintf(stderr, "ops@%d: %s\n", pos, e.c_str());
      bi++;
    }
    int n = block; if (bi < batches.size()) n = std::min<int>(n, (int)(batches[bi]["at"].num() - start) - pos); n = std::min(n, frames - pos); if (n <= 0) n = 1;
    for (int c = 0; c < nch; c++) ptr[c] = out[c].data() + pos;
    cx.render(ptr.data(), nch, nullptr, 0, n); cx.service();
    pos += n;
  }
  FILE* o = fopen(argv[2], "wb"); for (int i = 0; i < frames; i++) for (int c = 0; c < nch; c++) fwrite(&out[c][i], 4, 1, o); fclose(o);
  for (auto& nt : cx.takeNotices()) fprintf(stderr, "notice %d %s %s\n", nt.node, nt.kind.c_str(), nt.json.c_str());
  return 0;
}

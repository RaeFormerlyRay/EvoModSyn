// wa_fft.h: a plain radix-2 complex FFT (for the convolver and the oscillator tables).
#pragma once
#include <cmath>
#include <complex>
#include <vector>

namespace wa {

struct FFT {
  int n = 0, lg = 0;
  std::vector<std::complex<float>> tw;
  std::vector<int> rev;
  explicit FFT(int size = 0) { if (size) init(size); }
  void init(int size) {
    n = size; lg = 0; while ((1 << lg) < n) lg++;
    tw.resize(n / 2); for (int i = 0; i < n / 2; i++) tw[i] = std::polar(1.0f, (float)(-2 * M_PI * i / n));
    rev.resize(n); for (int i = 0; i < n; i++) { int r = 0; for (int b = 0; b < lg; b++) if (i & (1 << b)) r |= 1 << (lg - 1 - b); rev[i] = r; }
  }
  // in place; inverse leaves the result unscaled (divide by n yourself)
  void run(std::complex<float>* x, bool inverse) const {
    for (int i = 0; i < n; i++) if (i < rev[i]) std::swap(x[i], x[rev[i]]);
    for (int len = 2; len <= n; len <<= 1) {
      const int half = len >> 1, step = n / len;
      for (int i = 0; i < n; i += len)
        for (int j = 0; j < half; j++) {
          std::complex<float> w = tw[j * step]; if (inverse) w = std::conj(w);
          const std::complex<float> u = x[i + j], v = x[i + j + half] * w;
          x[i + j] = u + v; x[i + j + half] = u - v;
        }
    }
  }
};

}  // namespace wa

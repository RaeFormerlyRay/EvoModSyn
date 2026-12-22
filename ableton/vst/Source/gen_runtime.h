// The small part of gen~ that the rack's code uses, for the generated RackEngine.
// Semantics follow ableton/tests/gensim.js, which the Max device is tested against:
// peek/poke floor the index and ignore anything out of range, % is fmod.
#pragma once
#include <cmath>
#include <cstdint>
#include <vector>

// a view on a buffer~ or Data: channel-major samples
struct GenBuf {
    double* d = nullptr;
    int n = 0;
    int ch = 1;
};

// a buffer~ holding an audio file: float32 samples, channel-major
struct GenBufF {
    float* d = nullptr;
    int n = 0;
    int ch = 1;
};

// storage for a gen Data
struct GenData {
    std::vector<double> v;
    int n, ch;
    GenData (int size, int chans) : v ((size_t) size * (size_t) chans, 0.0), n (size), ch (chans) {}
    GenBuf buf() { return { v.data(), n, ch }; }
    void clear() { std::fill (v.begin(), v.end(), 0.0); }
};

// gen's a % b on doubles: written as a % FM % b by the translator
struct GenFmodTag {};
struct GenFmodLeft { double a; };
inline GenFmodLeft operator% (double a, GenFmodTag) { return { a }; }
inline double operator% (GenFmodLeft l, double b) { return b != 0.0 ? std::fmod (l.a, b) : 0.0; }

// gen's a / b, which is 0 when b is 0: written as a / DV / b
struct GenDivTag {};
struct GenDivLeft { double a; };
inline GenDivLeft operator/ (double a, GenDivTag) { return { a }; }
inline double operator/ (GenDivLeft l, double b) { return b != 0.0 ? l.a / b : 0.0; }

struct GenRuntime {
    double samplerate = 48000.0;
    static constexpr GenFmodTag FM {};
    static constexpr GenDivTag DV {};

    static inline double gx_peek (const GenBuf& b, double i, double c = 0) {
        if (! (i >= 0.0 && i < (double) b.n) || ! (c >= 0.0 && c < (double) b.ch)) return 0.0;
        return b.d[(size_t) c * (size_t) b.n + (size_t) i];
    }
    static inline double gx_poke (GenBuf& b, double v, double i, double c = 0) {
        if (! (i >= 0.0 && i < (double) b.n) || ! (c >= 0.0 && c < (double) b.ch)) return 0.0;
        b.d[(size_t) c * (size_t) b.n + (size_t) i] = v;
        return 0.0;
    }
    static inline double gx_peek (const GenBufF& b, double i, double c = 0) {
        if (! (i >= 0.0 && i < (double) b.n) || ! (c >= 0.0 && c < (double) b.ch)) return 0.0;
        return (double) b.d[(size_t) c * (size_t) b.n + (size_t) i];
    }
    static inline double gx_poke (GenBufF& b, double v, double i, double c = 0) {
        if (! (i >= 0.0 && i < (double) b.n) || ! (c >= 0.0 && c < (double) b.ch)) return 0.0;
        b.d[(size_t) c * (size_t) b.n + (size_t) i] = (float) v;
        return 0.0;
    }
    static inline double gx_dim (const GenBuf& b) { return b.n; }
    static inline double gx_channels (const GenBuf& b) { return b.ch; }
    static inline double gx_dim (const GenBufF& b) { return b.n; }
    static inline double gx_channels (const GenBufF& b) { return b.ch; }
    static inline double gx_clamp (double x, double lo, double hi) { return x < lo ? lo : (x > hi ? hi : x); }
    static inline double gx_floor (double x) { return std::floor (x); }
    static inline double gx_max (double a, double b) { return a > b ? a : b; }
    static inline double gx_min (double a, double b) { return a < b ? a : b; }
    static inline double gx_abs (double x) { return std::fabs (x); }
    static inline double gx_pow (double a, double b) { return std::pow (a, b); }
    static inline double gx_sin (double x) { return std::sin (x); }
    static inline double gx_cos (double x) { return std::cos (x); }
    static inline double gx_tan (double x) { return std::tan (x); }
    static inline double gx_tanh (double x) { return std::tanh (x); }
    static inline double gx_exp (double x) { return std::exp (x); }
    static inline double gx_log (double x) { return std::log (x); }
    static inline double gx_log10 (double x) { return std::log10 (x); }
    static inline double gx_sqrt (double x) { return std::sqrt (x); }
    static inline double gx_fract (double x) { return x - std::floor (x); }
    static inline double gx_isnan (double x) { return std::isnan (x) ? 1.0 : 0.0; }
    inline double gx_mstosamps (double ms) const { return ms * samplerate / 1000.0; }

#ifdef PM_GENSIM_NOISE
    // bit-identical to tests/gensim.js, for the equivalence test
    double seed = 22222;
    void resetNoise() { seed = 22222; }
    inline double gx_noise() { seed = std::fmod (seed * 1103515245.0 + 12345.0, 2147483648.0); return seed / 1073741824.0 - 1.0; }
#else
    uint32_t seed = 22222u;
    void resetNoise() { seed = 22222u; }
    inline double gx_noise() {   // xorshift32, white in -1..1
        seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5;
        return (double) seed / 2147483648.0 - 1.0;
    }
#endif
};

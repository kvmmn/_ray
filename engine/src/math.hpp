#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <string>

namespace ray {

constexpr float PI = 3.14159265358979323846f;
constexpr float TWO_PI = 6.28318530717958647692f;
constexpr float DEG2RAD = PI / 180.0f;

inline float clampf(float v, float lo, float hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

inline float lerpf(float a, float b, float t) {
    return a + (b - a) * t;
}

inline float smoothstep(float e0, float e1, float x) {
    float t = clampf((x - e0) / (e1 - e0), 0.0f, 1.0f);
    return t * t * (3.0f - 2.0f * t);
}

struct Vec2 {
    float x = 0.0f, y = 0.0f;
    Vec2() = default;
    Vec2(float x_, float y_) : x(x_), y(y_) {}
    Vec2 operator+(const Vec2& o) const { return {x + o.x, y + o.y}; }
    Vec2 operator-(const Vec2& o) const { return {x - o.x, y - o.y}; }
    Vec2 operator*(float s) const { return {x * s, y * s}; }
};

struct Vec3 {
    float x = 0.0f, y = 0.0f, z = 0.0f;
    Vec3() = default;
    Vec3(float v) : x(v), y(v), z(v) {}
    Vec3(float x_, float y_, float z_) : x(x_), y(y_), z(z_) {}

    Vec3 operator+(const Vec3& o) const { return {x + o.x, y + o.y, z + o.z}; }
    Vec3 operator-(const Vec3& o) const { return {x - o.x, y - o.y, z - o.z}; }
    Vec3 operator-() const { return {-x, -y, -z}; }
    Vec3 operator*(float s) const { return {x * s, y * s, z * s}; }
    Vec3 operator/(float s) const { float inv = 1.0f / s; return {x * inv, y * inv, z * inv}; }
    Vec3 operator*(const Vec3& o) const { return {x * o.x, y * o.y, z * o.z}; }
    Vec3& operator+=(const Vec3& o) { x += o.x; y += o.y; z += o.z; return *this; }
    Vec3& operator*=(float s) { x *= s; y *= s; z *= s; return *this; }
};

inline Vec3 operator*(float s, const Vec3& v) { return {v.x * s, v.y * s, v.z * s}; }

inline float dot(const Vec3& a, const Vec3& b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
}

inline Vec3 cross(const Vec3& a, const Vec3& b) {
    return {
        a.y * b.z - a.z * b.y,
        a.z * b.x - a.x * b.z,
        a.x * b.y - a.y * b.x
    };
}

inline float lengthSq(const Vec3& v) { return dot(v, v); }
inline float length(const Vec3& v) { return std::sqrt(lengthSq(v)); }

inline Vec3 normalize(const Vec3& v) {
    float len = length(v);
    if (len < 1e-8f) return {0.0f, 1.0f, 0.0f};
    return v * (1.0f / len);
}

inline Vec3 lerp(const Vec3& a, const Vec3& b, float t) {
    return a + (b - a) * t;
}

inline Vec3 clamp(const Vec3& v, float lo, float hi) {
    return {clampf(v.x, lo, hi), clampf(v.y, lo, hi), clampf(v.z, lo, hi)};
}

inline Vec3 vmin(const Vec3& a, const Vec3& b) {
    return {std::min(a.x, b.x), std::min(a.y, b.y), std::min(a.z, b.z)};
}

inline Vec3 vmax(const Vec3& a, const Vec3& b) {
    return {std::max(a.x, b.x), std::max(a.y, b.y), std::max(a.z, b.z)};
}

inline void buildOrthonormalBasis(const Vec3& n, Vec3& t, Vec3& b) {
    Vec3 up = (std::fabs(n.y) < 0.99f) ? Vec3(0.0f, 1.0f, 0.0f) : Vec3(1.0f, 0.0f, 0.0f);
    t = normalize(cross(up, n));
    b = cross(n, t);
}

struct Vec4 {
    float x = 0.0f, y = 0.0f, z = 0.0f, w = 1.0f;
};

struct Mat4 {
    float m[16] = {0};

    static Mat4 identity() {
        Mat4 r;
        r.m[0] = r.m[5] = r.m[10] = r.m[15] = 1.0f;
        return r;
    }

    static Mat4 lookAt(const Vec3& eye, const Vec3& target, const Vec3& up) {
        Vec3 f = normalize(target - eye);
        Vec3 r = normalize(cross(f, up));
        Vec3 u = cross(r, f);

        Mat4 res = identity();
        res.m[0] = r.x;  res.m[4] = r.y;  res.m[8]  = r.z;  res.m[12] = -dot(r, eye);
        res.m[1] = u.x;  res.m[5] = u.y;  res.m[9]  = u.z;  res.m[13] = -dot(u, eye);
        res.m[2] = -f.x; res.m[6] = -f.y; res.m[10] = -f.z; res.m[14] = dot(f, eye);
        res.m[3] = 0.0f; res.m[7] = 0.0f; res.m[11] = 0.0f; res.m[15] = 1.0f;
        return res;
    }

    static Mat4 perspective(float fovYRad, float aspect, float zNear, float zFar) {
        float f = 1.0f / std::tan(fovYRad * 0.5f);
        Mat4 res;
        res.m[0] = f / aspect;
        res.m[5] = f;
        res.m[10] = (zFar + zNear) / (zNear - zFar);
        res.m[11] = -1.0f;
        res.m[14] = (2.0f * zFar * zNear) / (zNear - zFar);
        return res;
    }

    static Mat4 ortho(float l, float r, float b, float t, float zn, float zf) {
        Mat4 res = identity();
        res.m[0] = 2.0f / (r - l);
        res.m[5] = 2.0f / (t - b);
        res.m[10] = -2.0f / (zf - zn);
        res.m[12] = -(r + l) / (r - l);
        res.m[13] = -(t + b) / (t - b);
        res.m[14] = -(zf + zn) / (zf - zn);
        return res;
    }

    Vec4 mulPoint(const Vec3& p) const {
        return {
            m[0] * p.x + m[4] * p.y + m[8]  * p.z + m[12],
            m[1] * p.x + m[5] * p.y + m[9]  * p.z + m[13],
            m[2] * p.x + m[6] * p.y + m[10] * p.z + m[14],
            m[3] * p.x + m[7] * p.y + m[11] * p.z + m[15]
        };
    }

    Mat4 operator*(const Mat4& b) const {
        Mat4 out;
        for (int c = 0; c < 4; ++c) {
            for (int r = 0; r < 4; ++r) {
                float sum = 0.0f;
                for (int k = 0; k < 4; ++k) {
                    sum += m[k * 4 + r] * b.m[c * 4 + k];
                }
                out.m[c * 4 + r] = sum;
            }
        }
        return out;
    }
};

// Deterministic SplitMix64 RNG
struct RNG {
    uint64_t state;
    explicit RNG(uint64_t seed = 1337ULL) : state(seed ? seed : 0x9E3779B97F4A7C15ULL) {}

    uint64_t nextU64() {
        uint64_t z = (state += 0x9E3779B97F4A7C15ULL);
        z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ULL;
        z = (z ^ (z >> 27)) * 0x94D049BB133111EBULL;
        return z ^ (z >> 31);
    }

    float uniform() {
        return static_cast<float>((nextU64() >> 40) & 0xFFFFFFULL) / 16777216.0f;
    }

    float range(float lo, float hi) {
        return lo + (hi - lo) * uniform();
    }

    float signedUniform() {
        return uniform() * 2.0f - 1.0f;
    }
};

// Deterministic integer hash for procedural noise
inline uint32_t hash32(uint32_t x) {
    x ^= x >> 16;
    x *= 0x7feb352dU;
    x ^= x >> 15;
    x *= 0x846ca68bU;
    x ^= x >> 16;
    return x;
}

inline float hash3f(int x, int y, int z, uint32_t seed) {
    uint32_t h = hash32(static_cast<uint32_t>(x) * 374761393U +
                        static_cast<uint32_t>(y) * 668265263U +
                        static_cast<uint32_t>(z) * 2147483647U +
                        seed * 1597334677U);
    return static_cast<float>(h & 0x00FFFFFFU) / 16777216.0f;
}

inline float fade(float t) {
    return t * t * t * (t * (t * 6.0f - 15.0f) + 10.0f);
}

inline float valueNoise3D(float x, float y, float z, uint32_t seed) {
    int xi = static_cast<int>(std::floor(x));
    int yi = static_cast<int>(std::floor(y));
    int zi = static_cast<int>(std::floor(z));
    float xf = x - xi;
    float yf = y - yi;
    float zf = z - zi;
    float u = fade(xf);
    float v = fade(yf);
    float w = fade(zf);

    float c000 = hash3f(xi,     yi,     zi,     seed);
    float c100 = hash3f(xi + 1, yi,     zi,     seed);
    float c010 = hash3f(xi,     yi + 1, zi,     seed);
    float c110 = hash3f(xi + 1, yi + 1, zi,     seed);
    float c001 = hash3f(xi,     yi,     zi + 1, seed);
    float c101 = hash3f(xi + 1, yi,     zi + 1, seed);
    float c011 = hash3f(xi,     yi + 1, zi + 1, seed);
    float c111 = hash3f(xi + 1, yi + 1, zi + 1, seed);

    float x00 = lerpf(c000, c100, u);
    float x10 = lerpf(c010, c110, u);
    float x01 = lerpf(c001, c101, u);
    float x11 = lerpf(c011, c111, u);
    float y0  = lerpf(x00, x10, v);
    float y1  = lerpf(x01, x11, v);
    return lerpf(y0, y1, w) * 2.0f - 1.0f;
}

inline float fbm3D(float x, float y, float z, int octaves, uint32_t seed, float lacunarity = 2.03f, float gain = 0.5f) {
    float amp = 0.5f;
    float freq = 1.0f;
    float sum = 0.0f;
    float norm = 0.0f;
    for (int i = 0; i < octaves; ++i) {
        sum += amp * valueNoise3D(x * freq, y * freq, z * freq, seed + static_cast<uint32_t>(i * 101));
        norm += amp;
        freq *= lacunarity;
        amp *= gain;
    }
    return norm > 0.0f ? (sum / norm) : 0.0f;
}

inline float ridged3D(float x, float y, float z, int octaves, uint32_t seed, float lacunarity = 2.05f, float gain = 0.52f) {
    float amp = 0.5f;
    float freq = 1.0f;
    float sum = 0.0f;
    float norm = 0.0f;
    for (int i = 0; i < octaves; ++i) {
        float n = 1.0f - std::fabs(valueNoise3D(x * freq, y * freq, z * freq, seed + static_cast<uint32_t>(i * 137)));
        n = n * n;
        sum += amp * n;
        norm += amp;
        freq *= lacunarity;
        amp *= gain;
    }
    return norm > 0.0f ? (sum / norm) : 0.0f;
}

// Color utilities
inline float srgbToLinear(float c) {
    c = clampf(c, 0.0f, 1.0f);
    return (c <= 0.04045f) ? (c / 12.92f) : std::pow((c + 0.055f) / 1.055f, 2.4f);
}

inline float linearToSrgb(float c) {
    c = clampf(c, 0.0f, 1.0f);
    return (c <= 0.0031308f) ? (c * 12.92f) : (1.055f * std::pow(c, 1.0f / 2.4f) - 0.055f);
}

inline Vec3 srgbToLinear(const Vec3& c) {
    return {srgbToLinear(c.x), srgbToLinear(c.y), srgbToLinear(c.z)};
}

inline Vec3 linearToSrgb(const Vec3& c) {
    return {linearToSrgb(c.x), linearToSrgb(c.y), linearToSrgb(c.z)};
}

inline Vec3 hexToLinear(const std::string& hex) {
    std::string s = hex;
    if (!s.empty() && s[0] == '#') s = s.substr(1);
    if (s.size() != 6) return {0.5f, 0.2f, 0.3f};
    auto parseByte = [](char hi, char lo) -> float {
        auto val = [](char c) -> int {
            if (c >= '0' && c <= '9') return c - '0';
            if (c >= 'a' && c <= 'f') return 10 + (c - 'a');
            if (c >= 'A' && c <= 'F') return 10 + (c - 'A');
            return 0;
        };
        return static_cast<float>((val(hi) << 4) | val(lo)) / 255.0f;
    };
    return srgbToLinear(Vec3(parseByte(s[0], s[1]), parseByte(s[2], s[3]), parseByte(s[4], s[5])));
}

inline Vec3 acesFilm(const Vec3& x) {
    constexpr float a = 2.51f;
    constexpr float b = 0.03f;
    constexpr float c = 2.43f;
    constexpr float d = 0.59f;
    constexpr float e = 0.14f;
    auto f = [=](float v) {
        v = std::max(0.0f, v);
        return clampf((v * (a * v + b)) / (v * (c * v + d) + e), 0.0f, 1.0f);
    };
    return {f(x.x), f(x.y), f(x.z)};
}

} // namespace ray

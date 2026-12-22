#include "organism_renderer.hpp"
#include "json.hpp"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <stdexcept>
#include <thread>
#include <vector>

namespace ray {
namespace {

// -----------------------------------------------------------------------------
// Math / Color Helpers
// -----------------------------------------------------------------------------

inline float satf(float x) { return clampf(x, 0.0f, 1.0f); }

inline float smin(float a, float b, float k) {
    float h = clampf(0.5f + 0.5f * (b - a) / k, 0.0f, 1.0f);
    return lerpf(b, a, h) - k * h * (1.0f - h);
}

inline float lum709(const Vec3& c) {
    return 0.2126f * c.x + 0.7152f * c.y + 0.0722f * c.z;
}

inline Vec3 hslToLinear(float hDeg, float s, float l) {
    float h = std::fmod(hDeg, 360.0f);
    if (h < 0.0f) h += 360.0f;
    h /= 60.0f;
    float c = (1.0f - std::fabs(2.0f * l - 1.0f)) * satf(s);
    float x = c * (1.0f - std::fabs(std::fmod(h, 2.0f) - 1.0f));
    float m = l - 0.5f * c;
    Vec3 rgb;
    if (h < 1.0f) rgb = {c, x, 0.0f};
    else if (h < 2.0f) rgb = {x, c, 0.0f};
    else if (h < 3.0f) rgb = {0.0f, c, x};
    else if (h < 4.0f) rgb = {0.0f, x, c};
    else if (h < 5.0f) rgb = {x, 0.0f, c};
    else rgb = {c, 0.0f, x};
    return srgbToLinear(Vec3(satf(rgb.x + m), satf(rgb.y + m), satf(rgb.z + m)));
}

inline Vec3 thinFilmIridescence(float opd) {
    // Harmonized nacreous opal interference curve (rose-pearl, peach-gold, violet-aqua; avoids muddy green)
    constexpr float tau = TWO_PI;
    float r = 0.56f + 0.44f * std::cos(tau * (opd + 0.02f));
    float g = 0.44f + 0.34f * std::cos(tau * (opd + 0.24f));
    float b = 0.60f + 0.40f * std::cos(tau * (opd + 0.52f));
    return Vec3(srgbToLinear(satf(r)), srgbToLinear(satf(g)), srgbToLinear(satf(b)));
}

inline Vec3 cubicHermite(const Vec3& p0, const Vec3& p1, const Vec3& p2, const Vec3& p3, float t) {
    // Catmull-Rom spline with local min/max clamp to prevent halo ringing
    float t2 = t * t;
    float t3 = t2 * t;
    Vec3 c = 0.5f * ((2.0f * p1) +
                     (-p0 + p2) * t +
                     (2.0f * p0 - 5.0f * p1 + 4.0f * p2 - p3) * t2 +
                     (-p0 + 3.0f * p1 - 3.0f * p2 + p3) * t3);
    Vec3 lo = vmin(vmin(p0, p1), vmin(p2, p3));
    Vec3 hi = vmax(vmax(p0, p1), vmax(p2, p3));
    // Allow tiny controlled overshoot for razor-sharp coral crests
    Vec3 pad = (hi - lo) * 0.08f;
    return vmin(vmax(c, lo - pad), hi + pad);
}

inline float catmullRom1D(float p0, float p1, float p2, float p3, float t) {
    float t2 = t * t;
    float t3 = t2 * t;
    return 0.5f * ((2.0f * p1) +
                   (-p0 + p2) * t +
                   (2.0f * p0 - 5.0f * p1 + 4.0f * p2 - p3) * t2 +
                   (-p0 + 3.0f * p1 - 3.0f * p2 + p3) * t3);
}

inline float pixelHash(int x, int y, uint32_t seed) {
    uint32_t h = hash32(static_cast<uint32_t>(x) * 374761393U +
                        static_cast<uint32_t>(y) * 668265263U +
                        seed * 1442695041U);
    return static_cast<float>(h & 0x00FFFFFFU) / 16777216.0f;
}

inline Vec2 rot2(const Vec2& p, float angle) {
    float c = std::cos(angle);
    float s = std::sin(angle);
    return {p.x * c - p.y * s, p.x * s + p.y * c};
}

inline float dot2(const Vec2& a, const Vec2& b) {
    return a.x * b.x + a.y * b.y;
}

inline float len2(const Vec2& a) {
    return std::sqrt(a.x * a.x + a.y * a.y);
}

inline Vec2 norm2(const Vec2& a) {
    float l = len2(a);
    return l > 1e-6f ? Vec2{a.x / l, a.y / l} : Vec2{1.0f, 0.0f};
}

// Distance from p to segment a-b, returns parametric t in [0,1] via outT
inline float distToSeg(const Vec2& p, const Vec2& a, const Vec2& b, float& outT) {
    Vec2 ab = b - a;
    float denom = dot2(ab, ab);
    if (denom < 1e-9f) {
        outT = 0.0f;
        return len2(p - a);
    }
    outT = satf(dot2(p - a, ab) / denom);
    Vec2 q = a + ab * outT;
    return len2(p - q);
}

// Fast 2D fBM using existing noise primitives
inline float fbm2(float x, float y, float z, int octaves, uint32_t seed) {
    return fbm3D(x, y, z, octaves, seed);
}

inline float ridged2(float x, float y, float z, int octaves, uint32_t seed) {
    return ridged3D(x, y, z, octaves, seed);
}

// -----------------------------------------------------------------------------
// World Backdrop Buffer (Upscaled Linear RGB + Normals + Ridge Mask)
// -----------------------------------------------------------------------------

struct WorldBuffer {
    int w = 0;
    int h = 0;
    std::vector<Vec3> color;      // linear RGB
    std::vector<float> lum;       // luminance
    std::vector<Vec3> normal;     // 3D normal (+x right, +y up, +z viewer)
    std::vector<float> ridge;     // [0..1] coral crest / edge energy

    Vec3 sampleBilinear(float fx, float fy) const {
        fx = clampf(fx, 0.0f, static_cast<float>(w - 1));
        fy = clampf(fy, 0.0f, static_cast<float>(h - 1));
        int x0 = static_cast<int>(fx);
        int y0 = static_cast<int>(fy);
        int x1 = std::min(x0 + 1, w - 1);
        int y1 = std::min(y0 + 1, h - 1);
        float tx = fx - static_cast<float>(x0);
        float ty = fy - static_cast<float>(y0);
        const Vec3& c00 = color[static_cast<size_t>(y0) * w + x0];
        const Vec3& c10 = color[static_cast<size_t>(y0) * w + x1];
        const Vec3& c01 = color[static_cast<size_t>(y1) * w + x0];
        const Vec3& c11 = color[static_cast<size_t>(y1) * w + x1];
        return lerp(lerp(c00, c10, tx), lerp(c01, c11, tx), ty);
    }

    Vec3 sampleNormalBilinear(float fx, float fy) const {
        fx = clampf(fx, 0.0f, static_cast<float>(w - 1));
        fy = clampf(fy, 0.0f, static_cast<float>(h - 1));
        int x0 = static_cast<int>(fx);
        int y0 = static_cast<int>(fy);
        int x1 = std::min(x0 + 1, w - 1);
        int y1 = std::min(y0 + 1, h - 1);
        float tx = fx - static_cast<float>(x0);
        float ty = fy - static_cast<float>(y0);
        const Vec3& n00 = normal[static_cast<size_t>(y0) * w + x0];
        const Vec3& n10 = normal[static_cast<size_t>(y0) * w + x1];
        const Vec3& n01 = normal[static_cast<size_t>(y1) * w + x0];
        const Vec3& n11 = normal[static_cast<size_t>(y1) * w + x1];
        return normalize(lerp(lerp(n00, n10, tx), lerp(n01, n11, tx), ty));
    }
};

WorldBuffer buildWorldBuffer(const ImageRGBA& src, int dstW, int dstH, int numThreads) {
    WorldBuffer wb;
    wb.w = dstW;
    wb.h = dstH;
    const size_t srcN = static_cast<size_t>(src.width) * src.height;
    std::vector<Vec3> srcLin(srcN);
    const Vec3 matte(0.020f, 0.018f, 0.032f);
    for (size_t i = 0; i < srcN; ++i) {
        const uint8_t* p = src.rgba.data() + i * 4;
        float a = static_cast<float>(p[3]) / 255.0f;
        Vec3 c = srgbToLinear(Vec3(p[0] / 255.0f, p[1] / 255.0f, p[2] / 255.0f));
        srcLin[i] = lerp(matte, c, a);
    }

    // Separable Catmull-Rom resize: horizontal then vertical
    std::vector<Vec3> horiz(static_cast<size_t>(src.height) * dstW);
    auto sampleSrcClamped = [&](int sx, int sy) -> const Vec3& {
        sx = std::clamp(sx, 0, src.width - 1);
        sy = std::clamp(sy, 0, src.height - 1);
        return srcLin[static_cast<size_t>(sy) * src.width + sx];
    };

    const bool exactSize = (src.width == dstW && src.height == dstH);
    wb.color.resize(static_cast<size_t>(dstW) * dstH);

    if (exactSize) {
        wb.color = std::move(srcLin);
    } else {
        auto runRows = [&](int y0, int y1, auto&& fn) {
            for (int y = y0; y < y1; ++y) fn(y);
        };
        auto parallelFor = [&](int count, auto&& fn) {
            if (numThreads <= 1 || count < 64) {
                runRows(0, count, fn);
                return;
            }
            std::vector<std::thread> pool;
            pool.reserve(static_cast<size_t>(numThreads));
            int chunk = (count + numThreads - 1) / numThreads;
            for (int t = 0; t < numThreads; ++t) {
                int s = t * chunk;
                int e = std::min(count, s + chunk);
                if (s >= e) break;
                pool.emplace_back([s, e, &fn]() {
                    for (int i = s; i < e; ++i) fn(i);
                });
            }
            for (auto& th : pool) th.join();
        };

        // Precompute horizontal indices & weights
        struct Tap { int i0, i1, i2, i3; float t; };
        std::vector<Tap> xTaps(static_cast<size_t>(dstW));
        float sxScale = static_cast<float>(src.width) / static_cast<float>(dstW);
        for (int x = 0; x < dstW; ++x) {
            float u = (static_cast<float>(x) + 0.5f) * sxScale - 0.5f;
            int ix = static_cast<int>(std::floor(u));
            xTaps[static_cast<size_t>(x)] = {
                std::clamp(ix - 1, 0, src.width - 1),
                std::clamp(ix,     0, src.width - 1),
                std::clamp(ix + 1, 0, src.width - 1),
                std::clamp(ix + 2, 0, src.width - 1),
                u - static_cast<float>(ix)
            };
        }

        parallelFor(src.height, [&](int y) {
            Vec3* dstRow = horiz.data() + static_cast<size_t>(y) * dstW;
            for (int x = 0; x < dstW; ++x) {
                const Tap& tp = xTaps[static_cast<size_t>(x)];
                dstRow[x] = cubicHermite(
                    sampleSrcClamped(tp.i0, y),
                    sampleSrcClamped(tp.i1, y),
                    sampleSrcClamped(tp.i2, y),
                    sampleSrcClamped(tp.i3, y),
                    tp.t
                );
            }
        });

        float syScale = static_cast<float>(src.height) / static_cast<float>(dstH);
        parallelFor(dstH, [&](int y) {
            float v = (static_cast<float>(y) + 0.5f) * syScale - 0.5f;
            int iy = static_cast<int>(std::floor(v));
            float ty = v - static_cast<float>(iy);
            int y0 = std::clamp(iy - 1, 0, src.height - 1);
            int y1 = std::clamp(iy,     0, src.height - 1);
            int y2 = std::clamp(iy + 1, 0, src.height - 1);
            int y3 = std::clamp(iy + 2, 0, src.height - 1);
            const Vec3* r0 = horiz.data() + static_cast<size_t>(y0) * dstW;
            const Vec3* r1 = horiz.data() + static_cast<size_t>(y1) * dstW;
            const Vec3* r2 = horiz.data() + static_cast<size_t>(y2) * dstW;
            const Vec3* r3 = horiz.data() + static_cast<size_t>(y3) * dstW;
            Vec3* outRow = wb.color.data() + static_cast<size_t>(y) * dstW;
            for (int x = 0; x < dstW; ++x) {
                Vec3 c = cubicHermite(r0[x], r1[x], r2[x], r3[x], ty);
                outRow[x] = clamp(c, 0.0f, 1.0f);
            }
        });
    }

    // Subtle unsharp mask on luminance (especially helpful when upscaling 1024 -> 1920)
    const float upscaleFactor = std::max(
        static_cast<float>(dstW) / std::max(1, src.width),
        static_cast<float>(dstH) / std::max(1, src.height)
    );
    const float sharpenAmt = clampf((upscaleFactor - 1.0f) * 0.28f, 0.0f, 0.26f);

    wb.lum.resize(static_cast<size_t>(dstW) * dstH);
    for (size_t i = 0; i < wb.color.size(); ++i) {
        wb.lum[i] = lum709(wb.color[i]);
    }

    if (sharpenAmt > 0.01f) {
        std::vector<float> sharpLum(wb.lum.size());
        for (int y = 0; y < dstH; ++y) {
            int ym = std::max(0, y - 1);
            int yp = std::min(dstH - 1, y + 1);
            for (int x = 0; x < dstW; ++x) {
                int xm = std::max(0, x - 1);
                int xp = std::min(dstW - 1, x + 1);
                float c = wb.lum[static_cast<size_t>(y) * dstW + x];
                float blur = 0.25f * (
                    wb.lum[static_cast<size_t>(y) * dstW + xm] +
                    wb.lum[static_cast<size_t>(y) * dstW + xp] +
                    wb.lum[static_cast<size_t>(ym) * dstW + x] +
                    wb.lum[static_cast<size_t>(yp) * dstW + x]
                );
                float detail = clampf(c - blur, -0.18f, 0.18f);
                float nl = satf(c + detail * sharpenAmt);
                sharpLum[static_cast<size_t>(y) * dstW + x] = nl;
                if (c > 1e-4f) {
                    float gain = clampf(nl / c, 0.72f, 1.32f);
                    wb.color[static_cast<size_t>(y) * dstW + x] = clamp(
                        wb.color[static_cast<size_t>(y) * dstW + x] * gain, 0.0f, 1.0f
                    );
                }
            }
        }
        wb.lum.swap(sharpLum);
    }

    // Multi-scale Sobel 3D normals + ridge/crest mask
    wb.normal.resize(static_cast<size_t>(dstW) * dstH);
    wb.ridge.resize(static_cast<size_t>(dstW) * dstH);

    auto lumAt = [&](int x, int y) -> float {
        x = std::clamp(x, 0, dstW - 1);
        y = std::clamp(y, 0, dstH - 1);
        return wb.lum[static_cast<size_t>(y) * dstW + x];
    };

    // Smooth macro luminance for clean volumetric light wrapping
    std::vector<float> tmpLum(wb.lum.size());
    std::vector<float> macroLum(wb.lum.size());
    const int rad = 2;
    for (int y = 0; y < dstH; ++y) {
        for (int x = 0; x < dstW; ++x) {
            float sum = 0.0f;
            for (int dx = -rad; dx <= rad; ++dx) sum += lumAt(x + dx, y);
            tmpLum[static_cast<size_t>(y) * dstW + x] = sum / static_cast<float>(rad * 2 + 1);
        }
    }
    for (int y = 0; y < dstH; ++y) {
        for (int x = 0; x < dstW; ++x) {
            float sum = 0.0f;
            for (int dy = -rad; dy <= rad; ++dy) {
                int sy = std::clamp(y + dy, 0, dstH - 1);
                sum += tmpLum[static_cast<size_t>(sy) * dstW + x];
            }
            macroLum[static_cast<size_t>(y) * dstW + x] = sum / static_cast<float>(rad * 2 + 1);
        }
    }

    auto mLumAt = [&](int x, int y) -> float {
        x = std::clamp(x, 0, dstW - 1);
        y = std::clamp(y, 0, dstH - 1);
        return macroLum[static_cast<size_t>(y) * dstW + x];
    };

    auto computeNormals = [&](int y0, int y1) {
        for (int y = y0; y < y1; ++y) {
            for (int x = 0; x < dstW; ++x) {
                // Fine Sobel (coral fronds & striations)
                float tl = lumAt(x - 1, y - 1), tc = lumAt(x, y - 1), tr = lumAt(x + 1, y - 1);
                float ml = lumAt(x - 1, y),                          mr = lumAt(x + 1, y);
                float bl = lumAt(x - 1, y + 1), bc = lumAt(x, y + 1), br = lumAt(x + 1, y + 1);
                float gxF = (tr + 2.0f * mr + br) - (tl + 2.0f * ml + bl);
                float gyF = (bl + 2.0f * bc + br) - (tl + 2.0f * tc + tr);

                // Macro Sobel (rock ridges & coral mounds)
                float mtl = mLumAt(x - 3, y - 3), mtc = mLumAt(x, y - 3), mtr = mLumAt(x + 3, y - 3);
                float mml = mLumAt(x - 3, y),                             mmr = mLumAt(x + 3, y);
                float mbl = mLumAt(x - 3, y + 3), mbc = mLumAt(x, y + 3), mbr = mLumAt(x + 3, y + 3);
                float gxM = (mtr + 2.0f * mmr + mbr) - (mtl + 2.0f * mml + mbl);
                float gyM = (mbl + 2.0f * mbc + mbr) - (mtl + 2.0f * mtc + mtr);

                float gx = gxF * 0.62f + gxM * 0.58f;
                float gy = gyF * 0.62f + gyM * 0.58f;

                // +X right, +Y up (opposite pixel y), +Z toward camera
                Vec3 n = normalize(Vec3(-gx * 3.8f, gy * 3.8f, 1.0f));
                size_t idx = static_cast<size_t>(y) * dstW + x;
                wb.normal[idx] = n;

                // Crest / ridge mask: high local luminance above macro + sharp edge gradient
                float gradMag = std::sqrt(gxF * gxF + gyF * gyF);
                float localCrest = std::max(0.0f, wb.lum[idx] - macroLum[idx] + 0.04f);
                wb.ridge[idx] = satf(gradMag * 2.2f + localCrest * 3.6f + wb.lum[idx] * 0.32f);
            }
        }
    };

    if (numThreads <= 1 || dstH < 64) {
        computeNormals(0, dstH);
    } else {
        std::vector<std::thread> pool;
        int chunk = (dstH + numThreads - 1) / numThreads;
        for (int t = 0; t < numThreads; ++t) {
            int s = t * chunk;
            int e = std::min(dstH, s + chunk);
            if (s >= e) break;
            pool.emplace_back([s, e, &computeNormals]() { computeNormals(s, e); });
        }
        for (auto& th : pool) th.join();
    }

    return wb;
}

// -----------------------------------------------------------------------------
// NCA Grid Bicubic Sampler (smooth even from 32x32!)
// -----------------------------------------------------------------------------

struct NcaSample {
    float c0 = 0.0f; // silhouette / mass
    float c1 = 0.0f; // internal density / cytoskeleton
    float c2 = 0.0f; // lamellae / folds
    float c3 = 0.0f; // pigment / bioluminescence
};

NcaSample sampleNcaBicubic(const NcaGrid& g, float nx, float ny) {
    NcaSample out;
    if (!g.valid()) return out;
    // Map local organism coordinates [-1.35, 1.35] to grid coordinates
    float u = ((nx / 1.35f) * 0.5f + 0.5f) * static_cast<float>(g.cols - 1);
    float v = ((ny / 1.35f) * 0.5f + 0.5f) * static_cast<float>(g.rows - 1);
    if (u < -0.5f || u > g.cols - 0.5f || v < -0.5f || v > g.rows - 0.5f) return out;
    u = clampf(u, 0.0f, static_cast<float>(g.cols - 1));
    v = clampf(v, 0.0f, static_cast<float>(g.rows - 1));

    int ix = static_cast<int>(std::floor(u));
    int iy = static_cast<int>(std::floor(v));
    float tx = u - static_cast<float>(ix);
    float ty = v - static_cast<float>(iy);

    auto at = [&](int cx, int cy, int ch) -> float {
        cx = std::clamp(cx, 0, g.cols - 1);
        cy = std::clamp(cy, 0, g.rows - 1);
        size_t idx = (static_cast<size_t>(cy) * g.cols + cx) * g.channels + ch;
        return clampf(g.data[idx], -1.0f, 1.0f);
    };

    auto evalCh = [&](int ch) -> float {
        if (ch >= g.channels) return 0.0f;
        float rowVals[4];
        for (int dy = -1; dy <= 2; ++dy) {
            rowVals[dy + 1] = catmullRom1D(
                at(ix - 1, iy + dy, ch),
                at(ix,     iy + dy, ch),
                at(ix + 1, iy + dy, ch),
                at(ix + 2, iy + dy, ch),
                tx
            );
        }
        return clampf(catmullRom1D(rowVals[0], rowVals[1], rowVals[2], rowVals[3], ty), -1.0f, 1.0f);
    };

    out.c0 = evalCh(0);
    out.c1 = evalCh(1);
    out.c2 = evalCh(2);
    out.c3 = evalCh(3);
    return out;
}

// -----------------------------------------------------------------------------
// Precomputed Organic Anatomy (Deterministic per Seed + State)
// -----------------------------------------------------------------------------

struct PolySeg {
    Vec2 a, b;       // local organism coordinates (origin = center, radius = 1)
    float rA, rB;    // half-width at a, b
    float tA, tB;    // normalized progression along branch [0..1]
    float energy;    // glow / thickness weight
    float phase;     // animation / color variation
    uint8_t isTip;   // signal contact tip indicator
    uint8_t isEdge;  // signal kind flag
};

struct AABB {
    float minX = 1e9f, minY = 1e9f, maxX = -1e9f, maxY = -1e9f;
    void expand(const Vec2& p, float pad) {
        minX = std::min(minX, p.x - pad);
        minY = std::min(minY, p.y - pad);
        maxX = std::max(maxX, p.x + pad);
        maxY = std::max(maxY, p.y + pad);
    }
    bool contains(const Vec2& p, float pad = 0.0f) const {
        return p.x >= minX - pad && p.x <= maxX + pad &&
               p.y >= minY - pad && p.y <= maxY + pad;
    }
};

struct Vesicle {
    Vec2 pos;       // local coords
    float r;        // radius
    float depth;    // [0..1] 0=surface, 1=deep
    float tint;     // hue shift
    float glow;     // inner glow weight
    bool detached;  // true = floating outside body (apoptosis bleb)
    bool hasBridge; // faint cytoplasmic strand back to body
    Vec2 bridgeRoot;
};

struct NucleusLobe {
    Vec2 pos;
    float r;
    float glow;
    float angle;
    float stretch;
};

struct Spore {
    Vec2 posPx;     // pixel coordinates
    float radiusPx;
    float alpha;
    float tint;
    float softness;
    float bright;
};

struct ContactLight {
    Vec2 posPx;
    float radiusPx;
    float strength;
    Vec3 color;
};

struct TrailRibbon {
    Vec2 aPx, bPx;
    float widthPx;
    float weight;
    float phase;
};

struct Palette {
    Vec3 coreGlow;     // warm glowing heart
    Vec3 cytoTransmit; // Beer-Lambert transmission tint
    Vec3 cytoAbsorb;   // Beer-Lambert absorption coefficients sigma_rgb
    Vec3 rimIridesce;  // primary iridescent rim tint
    Vec3 stressAccent; // crimson/amber fracture accent
    Vec3 worldLight;   // light cast onto world ridges
    Vec3 contactLight; // signal tip spark light
    Vec3 shadowTint;   // deep tinted shadow beneath Ray
};

struct OrganismScene {
    Vec2 centerPx;
    float radiusPx = 180.0f;
    float aspect = 16.0f / 9.0f;
    float headingAngle = 0.0f;
    float speedMag = 0.0f;

    Vec3 keyLight;
    Vec3 fillLight;
    Palette pal;

    // Derived artistic weights
    float stressAmt = 0.0f;
    float coherenceAmt = 0.7f;
    float vitalityAmt = 0.7f;
    float curiosityAmt = 0.6f;
    float motilityAmt = 0.5f;
    float metabolismAmt = 0.6f;
    float proliferationAmt = 0.4f;
    float apoptosisAmt = 0.1f;
    float diffAmt = 0.6f;
    float warmthAmt = 0.5f;
    float tensionAmt = 0.25f;

    // Precomputed lobe harmonics (for organic non-circular silhouette)
    float lobePhase[4] = {0};
    float lobeAmp[4] = {0};
    float lobeFreq[4] = {3, 5, 7, 11};
    Vec2 ncaCenterShift = {0.0f, 0.0f};

    std::vector<PolySeg> vessels;
    AABB vesselsBox;

    std::vector<PolySeg> fractures;
    AABB fracturesBox;

    std::vector<PolySeg> tendrils;
    AABB tendrilsBox;

    std::vector<Vesicle> innerBuds;
    AABB innerBudsBox;

    std::vector<Vesicle> blebs;
    AABB blebsBox;

    std::vector<NucleusLobe> nucLobes;
    Vec2 nucCenter = {0.0f, 0.0f};

    std::vector<ContactLight> contacts;
    std::vector<TrailRibbon> trailRibbons;
    std::vector<Spore> spores;

    // Combined bounding box in pixel space for fast culling
    int bx0 = 0, by0 = 0, bx1 = 0, by1 = 0;
};

// Recursively append a curved organic vessel branch
void addVesselBranch(
    std::vector<PolySeg>& segs,
    AABB& box,
    RNG& rng,
    Vec2 start,
    float angle,
    float length,
    float radius,
    int depth,
    int maxDepth,
    float curlBias,
    float time,
    float energy,
    float tOffset
) {
    const int steps = (depth == 0) ? 10 : (depth == 1 ? 8 : 6);
    Vec2 cur = start;
    float curAngle = angle;
    float stepLen = length / static_cast<float>(steps);
    float phase0 = rng.range(0.0f, TWO_PI);

    for (int i = 0; i < steps; ++i) {
        float u0 = static_cast<float>(i) / static_cast<float>(steps);
        float u1 = static_cast<float>(i + 1) / static_cast<float>(steps);
        float wave = std::sin(u0 * 4.5f + phase0 + time * 0.7f) * 0.22f + curlBias * 0.14f;
        curAngle += wave + rng.range(-0.18f, 0.18f);
        Vec2 next = cur + Vec2(std::cos(curAngle), std::sin(curAngle)) * stepLen;

        // Keep vessels safely tucked inside organism cytoplasm
        if (len2(next) > 0.90f && depth > 0) {
            curAngle += (curlBias >= 0 ? 0.55f : -0.55f);
            next = cur + Vec2(std::cos(curAngle), std::sin(curAngle)) * (stepLen * 0.65f);
        }

        float rA = radius * lerpf(1.0f, 0.56f, u0);
        float rB = radius * lerpf(1.0f, 0.56f, u1);
        PolySeg s{cur, next, rA, rB, tOffset + u0 * (1.0f - tOffset) * 0.5f,
                  tOffset + u1 * (1.0f - tOffset) * 0.5f, energy, phase0, 0, 0};
        segs.push_back(s);
        box.expand(cur, rA * 4.5f);
        box.expand(next, rB * 4.5f);

        // Occasional side branch
        if (depth < maxDepth && i >= 2 && i < steps - 1 && (i == steps / 2 || (depth == 0 && i == steps - 3))) {
            float forkDir = (rng.uniform() > 0.5f ? 1.0f : -1.0f);
            float forkAng = curAngle + forkDir * rng.range(0.42f, 0.85f);
            addVesselBranch(
                segs, box, rng, next, forkAng,
                length * rng.range(0.48f, 0.68f),
                rB * 0.70f,
                depth + 1, maxDepth,
                -curlBias * 0.8f + forkDir * 0.5f,
                time, energy * 0.82f, s.tB
            );
        }
        cur = next;
    }
}

// Recursive lightning-like stress fissure crack
void addFractureBranch(
    std::vector<PolySeg>& segs,
    AABB& box,
    RNG& rng,
    Vec2 start,
    float angle,
    float length,
    float width,
    int depth,
    float energy
) {
    const int steps = (depth == 0) ? 9 : 5;
    Vec2 cur = start;
    float curAng = angle;
    float stepLen = length / static_cast<float>(steps);
    float phase0 = rng.range(0.0f, TWO_PI);

    for (int i = 0; i < steps; ++i) {
        float u0 = static_cast<float>(i) / static_cast<float>(steps);
        float u1 = static_cast<float>(i + 1) / static_cast<float>(steps);
        // Sharp jagged zig-zag deflection characteristic of glass/crystal stress cracks
        curAng += rng.range(-0.62f, 0.62f) * (i % 2 == 0 ? 1.0f : -1.0f);
        Vec2 next = cur + Vec2(std::cos(curAng), std::sin(curAng)) * (stepLen * rng.range(0.75f, 1.25f));
        float rA = width * lerpf(1.0f, 0.28f, u0);
        float rB = width * lerpf(1.0f, 0.28f, u1);
        segs.push_back({cur, next, rA, rB, u0, u1, energy, phase0, 0, 0});
        box.expand(cur, rA * 6.0f + 0.04f);
        box.expand(next, rB * 6.0f + 0.04f);

        if (depth == 0 && (i == 3 || i == 6) && rng.uniform() < 0.78f) {
            float sign = (rng.uniform() > 0.5f ? 1.0f : -1.0f);
            addFractureBranch(segs, box, rng, next, curAng + sign * rng.range(0.55f, 1.05f),
                              length * rng.range(0.35f, 0.55f), rB * 0.68f, depth + 1, energy * 0.78f);
        }
        cur = next;
    }
}

void addBezierStrand(
    std::vector<PolySeg>& segs,
    AABB& box,
    Vec2 p0, Vec2 p1, Vec2 p2, Vec2 p3,
    float rStart, float rEnd,
    int steps,
    float energy,
    float phase,
    bool hasTip,
    bool isEdge
) {
    Vec2 prev = p0;
    for (int i = 1; i <= steps; ++i) {
        float t = static_cast<float>(i) / static_cast<float>(steps);
        float it = 1.0f - t;
        Vec2 q = p0 * (it * it * it) +
                 p1 * (3.0f * it * it * t) +
                 p2 * (3.0f * it * t * t) +
                 p3 * (t * t * t);
        float tPrev = static_cast<float>(i - 1) / static_cast<float>(steps);
        // Gentle flare at base, tapered graceful tip
        float flare0 = 1.0f + 0.65f * std::exp(-tPrev * 7.5f);
        float flare1 = 1.0f + 0.65f * std::exp(-t * 7.5f);
        float rA = lerpf(rStart, rEnd, std::pow(tPrev, 0.78f)) * flare0;
        float rB = lerpf(rStart, rEnd, std::pow(t, 0.78f)) * flare1;
        uint8_t tipFlag = (hasTip && i == steps) ? 1 : 0;
        segs.push_back({prev, q, rA, rB, tPrev, t, energy, phase, tipFlag, static_cast<uint8_t>(isEdge ? 1 : 0)});
        box.expand(prev, rA * 3.8f + 0.05f);
        box.expand(q, rB * 3.8f + 0.05f);
        prev = q;
    }
}

OrganismScene buildScene(const OrganismSpec& spec, int W, int H) {
    OrganismScene sc;
    sc.centerPx = {spec.pos.x * static_cast<float>(W), spec.pos.y * static_cast<float>(H)};
    float unitPx = static_cast<float>(std::min(W, H));
    sc.radiusPx = std::max(28.0f, spec.radius * spec.body.scale * unitPx);
    sc.aspect = static_cast<float>(W) / static_cast<float>(std::max(1, H));

    sc.speedMag = len2(spec.vel);
    if (sc.speedMag > 1e-4f) {
        sc.headingAngle = std::atan2(spec.vel.y, spec.vel.x);
    }

    // Matching crimson-reef upper-left key light (+Y up, +Z toward viewer)
    sc.keyLight = normalize(Vec3(-0.62f, 0.55f, 0.56f));
    sc.fillLight = normalize(Vec3(0.68f, -0.44f, 0.58f));

    sc.vitalityAmt = satf(spec.body.vitality);
    sc.warmthAmt = satf(spec.body.warmth);
    sc.tensionAmt = satf(spec.body.tension);
    sc.curiosityAmt = satf(spec.body.curiosity);
    sc.coherenceAmt = satf(spec.body.coherence);
    sc.proliferationAmt = satf(spec.programs.proliferation);
    sc.stressAmt = satf(std::max(spec.programs.stress, spec.body.tension * 0.78f));
    sc.motilityAmt = satf(spec.programs.motility);
    sc.metabolismAmt = satf(spec.programs.metabolism);
    sc.apoptosisAmt = satf(spec.programs.apoptosis);
    sc.diffAmt = satf(spec.programs.differentiation);

    // Rich harmonious spectral palette driven by body.hue + programs
    float baseHue = spec.body.hue;
    float deathFade = satf((sc.apoptosisAmt - 0.25f) * 1.15f + (0.50f - sc.vitalityAmt) * 0.85f);
    float stressMix = satf((sc.stressAmt - 0.25f) * 1.35f);

    float coreHue = baseHue + lerpf(10.0f, -12.0f, stressMix) + (sc.warmthAmt - 0.5f) * -16.0f;
    float cytoHue = baseHue + lerpf(-28.0f, -42.0f, stressMix) + lerpf(0.0f, -35.0f, deathFade);
    float rimHue = baseHue + lerpf(168.0f, -16.0f, stressMix * 0.68f); // opal aqua-violet complement when calm, crimson-gold when stressed
    if (deathFade > 0.35f) {
        // Dying Ray shifts to haunting smoked-plum / ghostly pearl-rose / cool slate opal
        rimHue = lerpf(rimHue, 315.0f, satf((deathFade - 0.35f) * 1.2f) * 0.72f);
    }

    sc.pal.coreGlow = lerp(
        hslToLinear(coreHue, lerpf(0.90f, 0.48f, deathFade), lerpf(0.66f, 0.44f, deathFade)),
        hslToLinear(8.0f, 0.96f, 0.58f),
        stressMix * 0.52f
    );
    sc.pal.cytoTransmit = lerp(
        hslToLinear(cytoHue, lerpf(0.84f, 0.42f, deathFade), lerpf(0.46f, 0.32f, deathFade)),
        hslToLinear(348.0f, 0.88f, 0.36f),
        stressMix * 0.54f
    );
    // Stronger Beer-Lambert absorption for deep translucent jewel-glass contrast!
    Vec3 tClamped = clamp(sc.pal.cytoTransmit, 0.03f, 0.94f);
    sc.pal.cytoAbsorb = Vec3(
        -std::log(tClamped.x) * lerpf(1.55f, 2.25f, deathFade),
        -std::log(tClamped.y) * lerpf(1.55f, 2.25f, deathFade),
        -std::log(tClamped.z) * lerpf(1.55f, 2.25f, deathFade)
    );
    sc.pal.rimIridesce = lerp(
        hslToLinear(rimHue, lerpf(0.76f, 0.36f, deathFade), lerpf(0.68f, 0.50f, deathFade)),
        hslToLinear(20.0f, 0.96f, 0.66f),
        stressMix * 0.48f
    );
    sc.pal.stressAccent = lerp(
        hslToLinear(352.0f, 1.0f, 0.56f),
        hslToLinear(26.0f, 1.0f, 0.68f),
        0.35f
    );
    sc.pal.worldLight = lerp(sc.pal.coreGlow, sc.pal.rimIridesce, 0.22f);
    sc.pal.contactLight = lerp(hslToLinear(baseHue + 16.0f, 0.94f, 0.72f), sc.pal.rimIridesce, 0.30f);
    sc.pal.shadowTint = Vec3(0.025f, 0.018f, 0.055f);

    RNG rng(static_cast<uint64_t>(spec.seed) * 0x9E3779B97F4A7C15ULL + 1337ULL);

    // Organic non-circular harmonic lobes
    for (int i = 0; i < 4; ++i) {
        sc.lobePhase[i] = rng.range(0.0f, TWO_PI);
    }
    sc.lobeAmp[0] = lerpf(0.065f, 0.135f, sc.stressAmt * 0.6f + (1.0f - sc.coherenceAmt) * 0.4f);
    sc.lobeAmp[1] = lerpf(0.042f, 0.105f, sc.stressAmt * 0.7f + sc.diffAmt * 0.3f);
    sc.lobeAmp[2] = lerpf(0.018f, 0.068f, sc.stressAmt * 0.85f + sc.tensionAmt * 0.15f);
    sc.lobeAmp[3] = lerpf(0.008f, 0.038f, sc.stressAmt);

    // Slight nucleus offset along velocity/seed
    Vec2 headingDir(std::cos(sc.headingAngle), std::sin(sc.headingAngle));
    sc.nucCenter = Vec2(rng.range(-0.07f, 0.07f), rng.range(-0.07f, 0.07f)) +
                   headingDir * clampf(sc.speedMag * 2.2f, 0.0f, 0.12f);

    // Multi-lobed pulsing nucleus
    int nucCount = 3 + static_cast<int>((1.0f - sc.coherenceAmt) * 3.0f + sc.apoptosisAmt * 2.5f);
    float scatter = lerpf(0.09f, 0.28f, satf(sc.apoptosisAmt * 0.8f + (1.0f - sc.coherenceAmt) * 0.6f));
    for (int i = 0; i < nucCount; ++i) {
        float ang = (TWO_PI * static_cast<float>(i) / static_cast<float>(nucCount)) + rng.range(-0.38f, 0.38f);
        float dist = (i == 0 ? 0.02f : rng.range(0.05f, scatter));
        NucleusLobe l;
        l.pos = sc.nucCenter + Vec2(std::cos(ang), std::sin(ang)) * dist;
        l.r = (i == 0 ? lerpf(0.24f, 0.15f, deathFade) : rng.range(0.11f, 0.19f)) *
              lerpf(1.0f, 0.72f, deathFade * 0.6f);
        l.glow = (i == 0 ? 1.0f : rng.range(0.55f, 0.90f)) * lerpf(0.32f, 1.05f, sc.vitalityAmt);
        l.angle = rng.range(0.0f, TWO_PI);
        l.stretch = rng.range(0.82f, 1.24f);
        sc.nucLobes.push_back(l);
    }

    // Branching metabolic vascular network radiating from nucleus
    RNG vRng(static_cast<uint64_t>(spec.seed) * 0xBF58476D1CE4E5B9ULL + 71ULL);
    int trunkCount = 5 + static_cast<int>(sc.metabolismAmt * 4.5f + sc.warmthAmt * 1.5f);
    int maxDepth = (sc.metabolismAmt > 0.35f) ? 2 : 1;
    float vEnergy = lerpf(0.22f, 1.15f, sc.metabolismAmt * 0.7f + sc.vitalityAmt * 0.3f) *
                    lerpf(1.0f, 0.42f, deathFade);
    for (int i = 0; i < trunkCount; ++i) {
        float ang = (TWO_PI * static_cast<float>(i) / static_cast<float>(trunkCount)) +
                    vRng.range(-0.28f, 0.28f) + std::sin(spec.time * 0.15f + i) * 0.06f;
        Vec2 start = sc.nucCenter + Vec2(std::cos(ang), std::sin(ang)) * vRng.range(0.05f, 0.13f);
        float len = vRng.range(0.46f, 0.76f) * lerpf(0.75f, 1.05f, sc.metabolismAmt);
        float rad = vRng.range(0.015f, 0.026f) * lerpf(0.78f, 1.18f, sc.metabolismAmt);
        float curl = (i % 2 == 0 ? 1.0f : -1.0f) * vRng.range(0.4f, 1.1f);
        addVesselBranch(sc.vessels, sc.vesselsBox, vRng, start, ang, len, rad, 0, maxDepth, curl, spec.time, vEnergy, 0.0f);
    }

    // Stress fracture veins (crystalline lightning fissures under tension/stress)
    if (sc.stressAmt > 0.22f) {
        RNG fRng(static_cast<uint64_t>(spec.seed) * 0x94D049BB133111EBULL + 313ULL);
        int crackCount = 3 + static_cast<int>((sc.stressAmt - 0.15f) * 11.0f);
        float fEnergy = satf((sc.stressAmt - 0.18f) * 1.35f);
        for (int i = 0; i < crackCount; ++i) {
            float ang = (TWO_PI * static_cast<float>(i) / static_cast<float>(crackCount)) + fRng.range(-0.35f, 0.35f);
            Vec2 start(std::cos(ang) * fRng.range(0.78f, 0.96f), std::sin(ang) * fRng.range(0.78f, 0.96f));
            float inward = ang + PI + fRng.range(-0.35f, 0.35f);
            float len = fRng.range(0.32f, 0.68f) * lerpf(0.7f, 1.15f, fEnergy);
            float wid = fRng.range(0.007f, 0.014f);
            addFractureBranch(sc.fractures, sc.fracturesBox, fRng, start, inward, len, wid, 0, fEnergy);
        }
    }

    // Dividing mitotic buds / vacuoles nestled inside translucent cytoplasm
    RNG bRng(static_cast<uint64_t>(spec.seed) * 0xD6E8FEB86659FD93ULL + 97ULL);
    int budCount = 10 + static_cast<int>(sc.proliferationAmt * 20.0f);
    for (int i = 0; i < budCount; ++i) {
        float ang = bRng.range(0.0f, TWO_PI);
        float dist = std::sqrt(bRng.uniform()) * 0.72f + 0.10f;
        Vec2 pos = sc.nucCenter * 0.45f + Vec2(std::cos(ang), std::sin(ang)) * dist;
        float r = bRng.range(0.024f, 0.072f) * lerpf(0.75f, 1.25f, sc.proliferationAmt);
        Vesicle v;
        v.pos = pos;
        v.r = r;
        v.depth = bRng.range(0.12f, 0.78f);
        v.tint = bRng.range(-0.22f, 0.32f);
        v.glow = bRng.range(0.35f, 1.0f) * lerpf(0.38f, 1.0f, sc.vitalityAmt);
        v.detached = false;
        v.hasBridge = false;
        sc.innerBuds.push_back(v);
        sc.innerBudsBox.expand(v.pos, v.r * 2.2f);

        // Occasional kissing mitotic doublet pair when proliferation is high
        if (sc.proliferationAmt > 0.40f && bRng.uniform() < 0.38f) {
            float dAng = bRng.range(0.0f, TWO_PI);
            Vesicle pair = v;
            pair.r = v.r * bRng.range(0.68f, 0.92f);
            pair.pos = v.pos + Vec2(std::cos(dAng), std::sin(dAng)) * (v.r + pair.r) * 0.74f;
            sc.innerBuds.push_back(pair);
            sc.innerBudsBox.expand(pair.pos, pair.r * 2.2f);
        }
    }

    // Apoptosis blebbing & detached drifting vesicles
    float blebStrength = satf((sc.apoptosisAmt - 0.18f) * 1.35f + (0.62f - sc.coherenceAmt) * 0.95f);
    if (blebStrength > 0.08f) {
        RNG blRng(static_cast<uint64_t>(spec.seed) * 0xA0761D6478BD642FULL + 505ULL);
        int count = 4 + static_cast<int>(blebStrength * 16.0f);
        for (int i = 0; i < count; ++i) {
            float ang = blRng.range(0.0f, TWO_PI);
            bool detached = (i % 3 != 0) && (blebStrength > 0.25f);
            float dist = detached ? blRng.range(1.06f, 1.68f) : blRng.range(0.84f, 1.06f);
            float r = detached ? blRng.range(0.032f, 0.095f) : blRng.range(0.075f, 0.165f);
            Vesicle v;
            v.pos = Vec2(std::cos(ang), std::sin(ang)) * dist;
            v.r = r * lerpf(0.7f, 1.25f, blebStrength);
            v.depth = blRng.range(0.0f, 0.35f);
            v.tint = blRng.range(-0.35f, 0.35f);
            v.glow = blRng.range(0.28f, 0.85f) * lerpf(0.45f, 0.95f, sc.vitalityAmt + 0.2f);
            v.detached = detached;
            v.hasBridge = detached && dist < 1.34f && blRng.uniform() < 0.65f;
            v.bridgeRoot = Vec2(std::cos(ang), std::sin(ang)) * 0.82f;
            sc.blebs.push_back(v);
            sc.blebsBox.expand(v.pos, v.r * 2.5f + 0.18f);
        }
    }

    // Directed sensory pseudopodia reaching toward signals
    RNG tRng(static_cast<uint64_t>(spec.seed) * 0xE7037ED1A0B428DBULL + 421ULL);
    float reachGain = lerpf(0.68f, 1.12f, sc.motilityAmt * 0.6f + sc.curiosityAmt * 0.4f);

    auto appendSignalTendrils = [&](const Vec2& targetLocal, float strength, bool isEdge) {
        float dist = len2(targetLocal);
        if (dist < 0.20f) return;
        Vec2 dir = norm2(targetLocal);
        Vec2 perp(-dir.y, dir.x);
        float tipDist = std::min(dist, std::max(dist * reachGain, 0.95f));
        Vec2 tip = dir * tipDist;

        // Primary sinuous thick translucent pseudopod + 2-3 organic intertwining feelers
        int strandCount = isEdge ? 4 : 3;
        for (int s = 0; s < strandCount; ++s) {
            float spread = (s == 0) ? 0.0f : (s == 1 ? 1.0f : (s == 2 ? -1.0f : 0.48f));
            float baseAngleOffset = spread * tRng.range(0.24f, 0.48f);
            Vec2 rootDir = rot2(dir, baseAngleOffset);
            Vec2 p0 = rootDir * (s == 0 ? 0.54f : 0.64f);

            // Graceful organic S-bend sweeping curves (not rigid parallel chopsticks!)
            float archSign = (s % 2 == 0 ? 1.0f : -1.0f);
            float amp1 = (s == 0 ? 0.22f : tRng.range(0.32f, 0.58f)) * archSign * (isEdge ? 0.85f : 1.25f);
            float amp2 = (s == 0 ? -0.18f : -tRng.range(0.24f, 0.46f)) * archSign * (isEdge ? 0.72f : 1.18f);
            float sway1 = amp1 + std::sin(spec.time * 0.9f + s * 2.1f) * 0.09f;
            float sway2 = amp2 + std::cos(spec.time * 0.75f + s * 1.7f) * 0.08f;

            Vec2 p1 = (tip - p0) * 0.34f + p0 + perp * (sway1 * tipDist * 0.38f);
            Vec2 p2 = (tip - p0) * 0.70f + p0 + perp * (sway2 * tipDist * 0.34f);
            Vec2 p3 = tip + perp * (spread * (isEdge ? 0.11f : 0.20f)) + dir * (s == 0 ? 0.04f : tRng.range(-0.14f, 0.08f));

            float r0 = (s == 0 ? 0.072f : tRng.range(0.022f, 0.042f)) * lerpf(0.80f, 1.20f, strength);
            float r1 = (s == 0 ? 0.011f : tRng.range(0.005f, 0.010f));
            int steps = 18;
            float energy = (s == 0 ? 1.0f : 0.70f) * satf(strength * 1.15f);
            addBezierStrand(sc.tendrils, sc.tendrilsBox, p0, p1, p2, p3, r0, r1, steps,
                            energy, tRng.range(0.0f, TWO_PI), s == 0, isEdge);

            // Delicate gripping / sensing fingerlets splaying at coral ridge contacts
            if (isEdge && s == 0 && strength > 0.3f) {
                for (int f = -1; f <= 1; ++f) {
                    if (f == 0) continue;
                    Vec2 fRoot = p2 * 0.32f + p3 * 0.68f;
                    Vec2 fDir = rot2(dir, static_cast<float>(f) * tRng.range(0.42f, 0.72f));
                    Vec2 fEnd = fRoot + fDir * tRng.range(0.18f, 0.32f);
                    Vec2 fC1 = (fEnd - fRoot) * 0.35f + fRoot + perp * (static_cast<float>(f) * 0.06f);
                    Vec2 fC2 = (fEnd - fRoot) * 0.70f + fRoot;
                    addBezierStrand(sc.tendrils, sc.tendrilsBox, fRoot, fC1, fC2, fEnd,
                                    0.018f, 0.005f, 7, energy * 0.85f, tRng.range(0.0f, TWO_PI), true, true);
                }
            }
        }

        // Local bioluminescent contact spark lighting the coral ridge at the tip
        Vec2 tipPx = sc.centerPx + tip * sc.radiusPx;
        ContactLight cl;
        cl.posPx = tipPx;
        cl.radiusPx = sc.radiusPx * (isEdge ? 1.15f : 0.85f) * lerpf(0.75f, 1.25f, strength);
        cl.strength = strength * lerpf(0.35f, 1.25f, sc.vitalityAmt * 0.55f + sc.curiosityAmt * 0.45f) *
                      (isEdge ? 1.25f : 0.85f);
        cl.color = isEdge ? lerp(sc.pal.contactLight, sc.pal.stressAccent, sc.stressAmt * 0.55f)
                          : lerp(sc.pal.rimIridesce, sc.pal.coreGlow, 0.45f);
        sc.contacts.push_back(cl);
    };

    for (const auto& sig : spec.signals) {
        Vec2 sigPx(sig.x * static_cast<float>(W), sig.y * static_cast<float>(H));
        Vec2 local = (sigPx - sc.centerPx) * (1.0f / sc.radiusPx);
        bool isEdge = (sig.kind == "sharp_edge" || sig.kind == "edge" || sig.kind == "ridge" || sig.kind == "stress");
        appendSignalTendrils(local, satf(sig.strength), isEdge);
    }

    // Even when no explicit signals are given, emit 2-3 subtle exploratory sensory wisps if curiosity > 0.3
    if (spec.signals.empty() && sc.curiosityAmt > 0.25f) {
        int wisps = 2 + (sc.curiosityAmt > 0.6f ? 1 : 0);
        for (int i = 0; i < wisps; ++i) {
            float ang = sc.headingAngle + (static_cast<float>(i) - 0.5f * (wisps - 1)) * 1.35f + tRng.range(-0.3f, 0.3f);
            float dist = tRng.range(1.22f, 1.55f);
            appendSignalTendrils(Vec2(std::cos(ang), std::sin(ang)) * dist, sc.curiosityAmt * 0.55f, false);
        }
    }

    // Subtle cytoplasmic bridges linking recently detached blebbing vesicles back to body
    for (const auto& bl : sc.blebs) {
        if (!bl.hasBridge) continue;
        Vec2 mid = (bl.bridgeRoot + bl.pos) * 0.5f + rot2(norm2(bl.pos - bl.bridgeRoot), PI * 0.5f) * 0.06f;
        addBezierStrand(sc.tendrils, sc.tendrilsBox, bl.bridgeRoot, mid, mid, bl.pos,
                        0.015f, 0.008f, 6, 0.36f * bl.glow, tRng.range(0.0f, TWO_PI), false, false);
    }

    // Living trail residue ribbons
    if (!spec.trail.empty()) {
        for (size_t i = 0; i < spec.trail.size(); ++i) {
            Vec2 a(spec.trail[i].x * W, spec.trail[i].y * H);
            Vec2 b = (i + 1 < spec.trail.size())
                ? Vec2(spec.trail[i + 1].x * W, spec.trail[i + 1].y * H)
                : sc.centerPx;
            float w = (i + 1 < spec.trail.size())
                ? 0.5f * (spec.trail[i].weight + spec.trail[i + 1].weight)
                : spec.trail[i].weight;
            TrailRibbon tr;
            tr.aPx = a;
            tr.bPx = b;
            tr.widthPx = sc.radiusPx * lerpf(0.28f, 0.62f, satf(w));
            tr.weight = satf(w);
            tr.phase = static_cast<float>(i) * 1.7f;
            sc.trailRibbons.push_back(tr);
        }
    }

    // Ambient floating bio-spores / micro-plankton catching Ray's light
    RNG sRng(static_cast<uint64_t>(spec.seed) * 0x2545F4914F6CDD1DULL + 809ULL);
    int sporeCount = 105 + static_cast<int>(sc.apoptosisAmt * 40.0f + sc.metabolismAmt * 25.0f);
    sc.spores.reserve(static_cast<size_t>(sporeCount));
    for (int i = 0; i < sporeCount; ++i) {
        float ang = sRng.range(0.0f, TWO_PI);
        float distR = lerpf(0.85f, 3.05f, std::pow(sRng.uniform(), 0.72f));
        // Drift gently with time
        float drift = spec.time * sRng.range(0.02f, 0.08f);
        Vec2 posPx = sc.centerPx + Vec2(std::cos(ang + drift), std::sin(ang + drift)) * (distR * sc.radiusPx);
        if (posPx.x < -20 || posPx.x > W + 20 || posPx.y < -20 || posPx.y > H + 20) continue;
        Spore sp;
        sp.posPx = posPx;
        float bokeh = sRng.uniform();
        sp.radiusPx = (bokeh > 0.86f) ? sRng.range(4.2f, 9.5f) : sRng.range(1.1f, 3.4f);
        sp.softness = (bokeh > 0.86f) ? 0.82f : sRng.range(0.25f, 0.55f);
        sp.alpha = (bokeh > 0.86f ? 0.22f : sRng.range(0.25f, 0.72f)) * (1.0f - satf((distR - 1.1f) / 2.2f) * 0.62f);
        sp.tint = sRng.range(0.0f, 1.0f);
        sp.bright = sRng.range(0.45f, 1.45f) * lerpf(0.55f, 1.15f, sc.vitalityAmt);
        sc.spores.push_back(sp);
    }

    // Tight pixel-space bounding box covering body + glow + shadow + tendrils + contacts + trail + spores
    float pad = sc.radiusPx * 2.8f;
    float minX = sc.centerPx.x - pad;
    float minY = sc.centerPx.y - pad;
    float maxX = sc.centerPx.x + pad;
    float maxY = sc.centerPx.y + pad;

    auto expandLocalBox = [&](const AABB& b, float extraLocal) {
        if (b.minX > b.maxX) return;
        minX = std::min(minX, sc.centerPx.x + (b.minX - extraLocal) * sc.radiusPx);
        minY = std::min(minY, sc.centerPx.y + (b.minY - extraLocal) * sc.radiusPx);
        maxX = std::max(maxX, sc.centerPx.x + (b.maxX + extraLocal) * sc.radiusPx);
        maxY = std::max(maxY, sc.centerPx.y + (b.maxY + extraLocal) * sc.radiusPx);
    };
    expandLocalBox(sc.tendrilsBox, 0.45f);
    expandLocalBox(sc.blebsBox, 0.5f);
    for (const auto& cl : sc.contacts) {
        minX = std::min(minX, cl.posPx.x - cl.radiusPx);
        minY = std::min(minY, cl.posPx.y - cl.radiusPx);
        maxX = std::max(maxX, cl.posPx.x + cl.radiusPx);
        maxY = std::max(maxY, cl.posPx.y + cl.radiusPx);
    }
    for (const auto& tr : sc.trailRibbons) {
        float wPad = tr.widthPx * 2.6f;
        minX = std::min(minX, std::min(tr.aPx.x, tr.bPx.x) - wPad);
        minY = std::min(minY, std::min(tr.aPx.y, tr.bPx.y) - wPad);
        maxX = std::max(maxX, std::max(tr.aPx.x, tr.bPx.x) + wPad);
        maxY = std::max(maxY, std::max(tr.aPx.y, tr.bPx.y) + wPad);
    }
    for (const auto& sp : sc.spores) {
        float spPad = sp.radiusPx * 2.2f + 4.0f;
        minX = std::min(minX, sp.posPx.x - spPad);
        minY = std::min(minY, sp.posPx.y - spPad);
        maxX = std::max(maxX, sp.posPx.x + spPad);
        maxY = std::max(maxY, sp.posPx.y + spPad);
    }

    sc.bx0 = std::clamp(static_cast<int>(std::floor(minX)), 0, W);
    sc.by0 = std::clamp(static_cast<int>(std::floor(minY)), 0, H);
    sc.bx1 = std::clamp(static_cast<int>(std::ceil(maxX)), 0, W);
    sc.by1 = std::clamp(static_cast<int>(std::ceil(maxY)), 0, H);
    return sc;
}

// -----------------------------------------------------------------------------
// Evolved Organic Body Field (SDF + Sculpted 3D Thickness/Height + Aux Channels)
// -----------------------------------------------------------------------------

struct BodySample {
    float sdf = 1.0f;       // < 0 inside, > 0 outside
    float height = 0.0f;    // sculpted 3D surface elevation / thickness [0..~1.15]
    float lamella = 0.0f;   // concentric ectoderm fold crest [0..1]
    float flute = 0.0f;     // radial flute/rib ridge [0..1]
    float cellTex = 0.0f;   // micro-cellular organic surface variation
    float blebAmt = 0.0f;   // [0..1] if pixel lies on a blebbing herniation/vesicle
    float nca1 = 0.0f;
    float nca2 = 0.0f;
    float nca3 = 0.0f;
};

BodySample evalBody(const OrganismScene& sc, const OrganismSpec& spec, const Vec2& p, bool fastSdfOnly = false) {
    BodySample out;
    const uint32_t seed = spec.seed;
    const float t = spec.time;

    // Gentle hydrodynamic swimming deformation along heading vector
    Vec2 q = p;
    if (sc.speedMag > 1e-4f) {
        Vec2 lr = rot2(p, -sc.headingAngle);
        float stretch = clampf(sc.speedMag * 2.5f, 0.0f, 0.14f);
        lr.x /= (1.0f + stretch);
        lr.y /= (1.0f - stretch * 0.45f);
        // Subtle trailing skirt lag behind movement
        if (lr.x < 0.0f) {
            lr.y *= 1.0f + (-lr.x) * stretch * 0.55f;
        }
        q = rot2(lr, sc.headingAngle);
    }

    // Domain warp for living organic asymmetry (never a clean circle!)
    float warpAmt = lerpf(0.11f, 0.22f, sc.stressAmt * 0.5f + (1.0f - sc.coherenceAmt) * 0.5f);
    float wx = fbm2(q.x * 1.45f + 2.1f, q.y * 1.45f - 1.3f, t * 0.18f, 3, seed + 17);
    float wy = fbm2(q.x * 1.45f - 3.7f, q.y * 1.45f + 4.2f, t * 0.18f, 3, seed + 53);
    Vec2 qw(q.x + wx * warpAmt, q.y + wy * warpAmt);

    float r = len2(qw);
    float ang = std::atan2(qw.y, qw.x);

    // Sample actual evolved NCA grid (bicubic!)
    NcaSample nca = sampleNcaBicubic(spec.ncaGrid, qw.x, qw.y);
    out.nca1 = nca.c1;
    out.nca2 = nca.c2;
    out.nca3 = nca.c3;

    // Multi-harmonic organic radius modulation
    float radMod = 0.89f;
    radMod += sc.lobeAmp[0] * std::cos(ang * sc.lobeFreq[0] + sc.lobePhase[0] + t * 0.22f);
    radMod += sc.lobeAmp[1] * std::sin(ang * sc.lobeFreq[1] + sc.lobePhase[1] - t * 0.17f);

    // Calm high-diff: graceful scalloped medusa pleats
    float medusaPleat = std::cos(ang * (8.0f + std::floor(sc.diffAmt * 4.0f)) + sc.lobePhase[2] * 0.5f + t * 0.15f);
    radMod += sc.diffAmt * 0.032f * (0.5f + 0.5f * medusaPleat);

    // Stress/tension: sharper fluted ridges & defensive crystalline micro-spines!
    if (sc.stressAmt > 0.15f) {
        float sW = satf((sc.stressAmt - 0.12f) * 1.25f);
        float fluteWave = std::pow(0.5f + 0.5f * std::cos(ang * 9.0f + sc.lobePhase[2] + wx * 1.8f), 4.2f);
        float microSpine = std::pow(0.5f + 0.5f * std::cos(ang * 17.0f - sc.lobePhase[3] + wy * 2.2f), 7.5f);
        radMod += sW * (fluteWave * 0.18f + microSpine * 0.11f - 0.04f);
    }

    // Evolved NCA channel 0 physically carves and inflates Ray's silhouette
    if (spec.ncaGrid.valid()) {
        radMod += nca.c0 * lerpf(0.18f, 0.29f, 1.0f - sc.coherenceAmt * 0.35f);
    }

    // High apoptosis: ragged eroding thinning membrane bays
    float eroAmt = satf((sc.apoptosisAmt - 0.20f) * 1.2f + (0.55f - sc.coherenceAmt) * 0.6f);
    if (eroAmt > 0.02f) {
        float eroNoise = fbm2(qw.x * 3.4f, qw.y * 3.4f, t * 0.25f + 5.0f, 3, seed + 229);
        radMod -= eroAmt * (0.09f + 0.12f * std::max(0.0f, eroNoise));
    }

    float sdf = r - radMod;

    // Smoothly blend blebbing vesicles onto/near the membrane
    float blebFactor = 0.0f;
    if (!sc.blebs.empty() && sc.blebsBox.contains(p, 0.22f)) {
        for (const auto& bl : sc.blebs) {
            float dBl = len2(p - bl.pos) - bl.r;
            if (dBl < 0.08f) {
                float k = bl.detached ? 0.018f : 0.095f;
                float prevSdf = sdf;
                sdf = smin(sdf, dBl, k);
                float w = satf((prevSdf - dBl + 0.06f) / 0.12f);
                blebFactor = std::max(blebFactor, w);
            }
        }
    }

    out.sdf = sdf;
    out.blebAmt = blebFactor;
    if (fastSdfOnly || sdf > 0.06f) return out;

    // --- Sculpted 3D Thickness / Heightfield (LUSCIOUSSMOOTH GLASS-GEL DOME!) ---
    float dIn = std::max(0.0f, -sdf);
    float rNorm = clampf(r / std::max(0.35f, radMod), 0.0f, 1.0f);

    // Broad, wet, pillowy jellyfish/radiolarian glass dome so specular highlights sweep gracefully!
    float dome = std::sqrt(satf(1.0f - rNorm * rNorm * 0.96f));
    float edgeBevel = smoothstep(0.0f, 0.24f, dIn);
    float h = dome * lerpf(0.72f, 1.02f, edgeBevel);

    // For detached/herniating blebs, inflate tiny distinct glossy organic droplet domes
    if (blebFactor > 0.05f && !sc.blebs.empty()) {
        float bh = 0.0f;
        for (const auto& bl : sc.blebs) {
            float d = len2(p - bl.pos);
            if (d < bl.r * 1.15f) {
                float u = satf(1.0f - (d / bl.r) * (d / bl.r));
                bh = std::max(bh, std::sqrt(u) * (bl.detached ? 0.58f : 0.78f));
            }
        }
        h = lerpf(h, bh, blebFactor * 0.85f);
    }

    // Smooth raised central nucleus vault (gives clear 3D heart mass)
    float nucDist = len2(p - sc.nucCenter);
    h += 0.14f * std::exp(-nucDist * nucDist * 6.8f) * lerpf(0.65f, 1.1f, sc.coherenceAmt);

    // NCA internal cytoskeleton gently swells organic fluid chambers
    if (spec.ncaGrid.valid()) {
        h += nca.c1 * 0.085f * smoothstep(0.0f, 0.30f, dIn);
    }

    // Delicate ectoderm lamellae folds ONLY near the translucent outer skirt (no agate zebra stripes!)
    float skirtBand = smoothstep(0.01f, 0.12f, dIn) * (1.0f - smoothstep(0.22f, 0.52f, dIn));
    float lamWave = 0.5f + 0.5f * std::sin(dIn * 22.0f + nca.c2 * 1.9f + wx * 1.6f);
    float lamSoft = lamWave * lamWave;
    out.lamella = lamSoft * skirtBand * (0.45f + 0.55f * sc.diffAmt);
    h += (lamSoft - 0.5f) * skirtBand * (0.018f + sc.diffAmt * 0.018f) * (1.0f - blebFactor * 0.7f);

    // Smooth radial sculpted pleats/ribs restricted strictly to outer skirt/mid-body (ZERO center pinching!)
    float fluteFreq = 7.0f + std::floor(sc.diffAmt * 3.0f);
    float fluteWave = 0.5f + 0.5f * std::cos(ang * fluteFreq + sc.lobePhase[1] * 0.5f + wx * 1.25f);
    fluteWave = std::pow(fluteWave, lerpf(1.6f, 3.2f, sc.stressAmt));
    float flGate = smoothstep(0.36f, 0.78f, rNorm) * (1.0f - blebFactor * 0.75f);
    out.flute = fluteWave * flGate;
    h += fluteWave * flGate * lerpf(0.032f, 0.088f, sc.stressAmt * 0.72f + sc.tensionAmt * 0.28f);

    // Subtle organic liquid-gel cellular undulation (keeps normals silky & wet, NOT crunchy gravel!)
    float cellMacro = fbm2(qw.x * 2.8f, qw.y * 2.8f, t * 0.10f, 2, seed + 141);
    float cellMicro = fbm2(qw.x * 6.4f, qw.y * 6.4f, t * 0.08f, 2, seed + 307);
    out.cellTex = (cellMacro * 0.5f + 0.5f) * 0.65f + (cellMicro * 0.5f + 0.5f) * 0.35f;
    h += cellMacro * lerpf(0.022f, 0.044f, sc.stressAmt * 0.55f + eroAmt * 0.45f) +
         cellMicro * lerpf(0.006f, 0.016f, sc.stressAmt * 0.5f + eroAmt * 0.5f);

    // Collapsed sagging hollows during apoptosis
    if (eroAmt > 0.1f) {
        float collapse = fbm2(qw.x * 3.2f + 1.3f, qw.y * 3.2f - 2.0f, 0.0f, 2, seed + 409);
        h -= eroAmt * std::max(0.0f, collapse) * 0.19f * edgeBevel;
    }

    out.height = std::max(0.0f, h);
    return out;
}

// -----------------------------------------------------------------------------
// Fast Polyline Distance Query
// -----------------------------------------------------------------------------

struct SegHit {
    float normDist = 10.0f; // dist / interpolatedRadius
    float rawDist = 10.0f;
    float tAlong = 0.0f;
    float energy = 0.0f;
    float phase = 0.0f;
    Vec2 dir = {1.0f, 0.0f};
    float sideSigned = 0.0f; // [-1..1] across tube cross-section
    float rad = 0.01f;
    uint8_t isEdge = 0;
};

SegHit queryPolySet(const std::vector<PolySeg>& segs, const AABB& box, const Vec2& p, float extraPad) {
    SegHit best;
    if (segs.empty() || !box.contains(p, extraPad)) return best;
    for (const auto& s : segs) {
        float maxR = std::max(s.rA, s.rB) * 4.2f + extraPad;
        if (p.x < std::min(s.a.x, s.b.x) - maxR || p.x > std::max(s.a.x, s.b.x) + maxR ||
            p.y < std::min(s.a.y, s.b.y) - maxR || p.y > std::max(s.a.y, s.b.y) + maxR) {
            continue;
        }
        float t = 0.0f;
        float d = distToSeg(p, s.a, s.b, t);
        float r = lerpf(s.rA, s.rB, t);
        float nd = d / std::max(1e-4f, r);
        if (nd < best.normDist) {
            best.normDist = nd;
            best.rawDist = d;
            best.tAlong = lerpf(s.tA, s.tB, t);
            best.energy = s.energy;
            best.phase = s.phase;
            Vec2 ab = s.b - s.a;
            best.dir = norm2(ab);
            Vec2 q = s.a + ab * t;
            Vec2 perp(-best.dir.y, best.dir.x);
            best.sideSigned = clampf(dot2(p - q, perp) / std::max(1e-4f, r), -1.0f, 1.0f);
            best.rad = r;
            best.isEdge = s.isEdge;
        }
    }
    return best;
}

// -----------------------------------------------------------------------------
// Band Renderer (executed in parallel across hardware threads)
// -----------------------------------------------------------------------------

void renderBand(
    int yStart,
    int yEnd,
    const WorldBuffer& wb,
    const OrganismScene& sc,
    const OrganismSpec& spec,
    std::vector<uint8_t>& outRGB
) {
    const int W = wb.w;
    const float invR = 1.0f / sc.radiusPx;
    const Vec3 V(0.0f, 0.0f, 1.0f);

    // Light shadow offset opposite upper-left key light (in pixel space, +y down)
    const Vec2 shadowOffPx(-sc.keyLight.x * sc.radiusPx * 0.30f,
                           sc.keyLight.y * sc.radiusPx * 0.32f);

    // Fine difference step for organic 3D surface normal
    const float eps = std::max(0.0055f, 1.35f * invR);
    const float aaWidth = std::max(0.0045f, 1.45f * invR);

    for (int y = yStart; y < yEnd; ++y) {
        uint8_t* dstRow = outRGB.data() + static_cast<size_t>(y) * W * 3;
        const bool rowInBox = (y >= sc.by0 && y < sc.by1);

        if (!rowInBox) {
            // Fast path: untouched upscaled razor-sharp world pixel
            const size_t rowBase = static_cast<size_t>(y) * W;
            for (int x = 0; x < W; ++x) {
                Vec3 c = linearToSrgb(wb.color[rowBase + x]);
                float d = (pixelHash(x, y, spec.seed) - 0.5f) * (0.7f / 255.0f);
                dstRow[x * 3 + 0] = static_cast<uint8_t>(clampf((c.x + d) * 255.0f + 0.5f, 0.0f, 255.0f));
                dstRow[x * 3 + 1] = static_cast<uint8_t>(clampf((c.y + d) * 255.0f + 0.5f, 0.0f, 255.0f));
                dstRow[x * 3 + 2] = static_cast<uint8_t>(clampf((c.z + d) * 255.0f + 0.5f, 0.0f, 255.0f));
            }
            continue;
        }

        const size_t rowBase = static_cast<size_t>(y) * W;
        const float fy = static_cast<float>(y) + 0.5f;

        for (int x = 0; x < W; ++x) {
            Vec3 col = wb.color[rowBase + x];

            if (x >= sc.bx0 && x < sc.bx1) {
                const float fx = static_cast<float>(x) + 0.5f;
                const Vec2 pPx(fx, fy);
                const Vec2 p = (pPx - sc.centerPx) * invR;
                const float distLocal = len2(p);
                const Vec3 Nw = wb.normal[rowBase + x];
                const float ridge = wb.ridge[rowBase + x];

                // -------------------------------------------------------------
                // Layer 1: Living Trail Residue on the world floor
                // -------------------------------------------------------------
                if (!sc.trailRibbons.empty()) {
                    float trailField = 0.0f;
                    for (const auto& tr : sc.trailRibbons) {
                        float pad = tr.widthPx * 2.2f;
                        if (fx < std::min(tr.aPx.x, tr.bPx.x) - pad || fx > std::max(tr.aPx.x, tr.bPx.x) + pad ||
                            fy < std::min(tr.aPx.y, tr.bPx.y) - pad || fy > std::max(tr.aPx.y, tr.bPx.y) + pad) {
                            continue;
                        }
                        float tSeg = 0.0f;
                        float d = distToSeg(pPx, tr.aPx, tr.bPx, tSeg);
                        float u = d / std::max(1.0f, tr.widthPx);
                        if (u < 1.9f) {
                            float f = std::exp(-u * u * 1.45f) * tr.weight;
                            trailField = std::max(trailField, f);
                        }
                    }
                    if (trailField > 0.015f) {
                        float breakup = fbm2(fx * 0.022f, fy * 0.022f, spec.time * 0.14f, 2, spec.seed + 601);
                        float sheen = trailField * smoothstep(-0.32f, 0.55f, breakup) * (0.35f + 1.15f * ridge);
                        Vec3 wakeCol = lerp(sc.pal.cytoTransmit * 1.35f, sc.pal.rimIridesce, 0.52f + 0.35f * breakup);
                        col += wakeCol * sheen * lerpf(0.24f, 0.44f, sc.vitalityAmt);
                    }
                }

                // -------------------------------------------------------------
                // Layer 2: Directional Contact Shadow + Refractive Caustics
                // -------------------------------------------------------------
                if (distLocal < 2.25f) {
                    Vec2 pSh = (pPx - (sc.centerPx + shadowOffPx)) * invR;
                    float shDist = len2(pSh);
                    if (shDist < 1.55f) {
                        BodySample shBody = evalBody(sc, spec, pSh, true);
                        float shSoft = 1.0f - smoothstep(-0.28f, 0.52f, shBody.sdf);
                        float density = lerpf(0.42f, 0.72f, sc.coherenceAmt * 0.55f + sc.vitalityAmt * 0.45f);
                        float shAmt = shSoft * density * (1.0f - smoothstep(0.95f, 1.55f, shDist) * 0.5f);
                        col = lerp(col, col * Vec3(0.22f, 0.20f, 0.30f) + sc.pal.shadowTint * 0.3f, shAmt);

                        // Subtle transmitted caustic shimmer inside Ray's soft shadow on coral ridges!
                        if (shSoft > 0.05f && shSoft < 0.92f) {
                            float caust = ridged2(pSh.x * 4.8f, pSh.y * 4.8f, spec.time * 0.35f, 2, spec.seed + 77);
                            caust = std::pow(caust, 3.2f) * shSoft * (1.0f - shSoft) * 4.0f * (0.4f + 1.1f * ridge);
                            col += lerp(sc.pal.coreGlow, sc.pal.rimIridesce, 0.35f) * caust * 0.26f * sc.vitalityAmt;
                        }
                    }
                }

                // -------------------------------------------------------------
                // Layer 3: Bioluminescent Volumetric Light Casting onto Coral
                // (tightly catches actual coral crests while keeping troughs dark!)
                // -------------------------------------------------------------
                if (distLocal < 2.85f) {
                    Vec2 toRayPx = sc.centerPx - pPx;
                    float dPx = len2(toRayPx);
                    float dNorm = dPx * invR;
                    Vec3 Lray = normalize(Vec3(toRayPx.x, -toRayPx.y, sc.radiusPx * 0.50f));
                    float ndl = std::max(0.0f, dot(Nw, Lray));
                    float falloff = 1.0f / (1.0f + dNorm * dNorm * 1.25f);
                    float window = 1.0f - smoothstep(1.15f, 2.80f, dNorm);
                    float lightPow = lerpf(0.24f, 0.96f, sc.vitalityAmt * 0.52f + sc.metabolismAmt * 0.48f);
                    float crestCatch = 0.10f + 1.85f * std::pow(ridge, 1.35f);
                    Vec3 rayIrr = lerp(sc.pal.worldLight, sc.pal.rimIridesce, smoothstep(0.8f, 2.2f, dNorm) * 0.48f);
                    col += rayIrr * (std::pow(ndl, 1.35f) * 0.88f + 0.12f) * falloff * window * crestCatch * lightPow;
                }

                // Signal Contact Spark Lights illuminating actual coral edges beneath tips
                for (const auto& cl : sc.contacts) {
                    Vec2 toCl = cl.posPx - pPx;
                    float d = len2(toCl);
                    if (d < cl.radiusPx) {
                        float u = d / cl.radiusPx;
                        Vec3 Lc = normalize(Vec3(toCl.x, -toCl.y, cl.radiusPx * 0.22f));
                        float ndl = std::max(0.0f, dot(Nw, Lc));
                        float fall = std::exp(-u * u * 4.5f) * (1.0f - u);
                        col += cl.color * fall * (0.14f + 1.95f * std::pow(ridge, 1.25f)) *
                               (0.28f + 1.05f * ndl) * cl.strength * 0.92f;
                    }
                }

                // -------------------------------------------------------------
                // Layer 4: Directed Sensory Pseudopodia (Behind / Intertwining Rim)
                // -------------------------------------------------------------
                float tendrilAlpha = 0.0f;
                Vec3 tendrilColor(0.0f);
                SegHit tHit = queryPolySet(sc.tendrils, sc.tendrilsBox, p, 0.18f);
                if (tHit.normDist < 3.6f) {
                    // Outer soft bioluminescent aura around filament
                    if (tHit.normDist >= 1.0f) {
                        float aura = std::exp(-(tHit.normDist - 1.0f) * 2.2f) * 0.16f * tHit.energy *
                                     lerpf(0.35f, 1.0f, sc.vitalityAmt);
                        col += lerp(sc.pal.rimIridesce, sc.pal.coreGlow, 0.3f) * aura;
                    }
                    // Real 3D translucent cylindrical gel tube!
                    float tubeMask = 1.0f - smoothstep(0.86f, 1.12f, tHit.normDist);
                    if (tubeMask > 0.002f) {
                        float u = tHit.sideSigned; // [-1..1] across filament width
                        float nz = std::sqrt(std::max(0.0f, 1.0f - u * u));
                        Vec2 perp(-tHit.dir.y, tHit.dir.x);
                        // Tube normal in +Y up coordinates
                        Vec3 Nt = normalize(Vec3(perp.x * u * 0.92f, -perp.y * u * 0.92f, nz));

                        // Refract world coral through filament tube!
                        float refrPx = (4.5f + tHit.rad * sc.radiusPx * 0.72f) * nz;
                        Vec2 refrUV(fx + Nt.x * refrPx, fy - Nt.y * refrPx);
                        Vec3 bgT = wb.sampleBilinear(refrUV.x, refrUV.y);
                        Vec3 tintedT = bgT * lerp(Vec3(0.55f, 0.50f, 0.65f), sc.pal.cytoTransmit * 1.45f, 0.42f);

                        // Inner glowing neural/metabolic core thread pulsing toward the signal
                        float pulse = 0.72f + 0.28f * std::sin(tHit.tAlong * 16.0f - spec.time * 2.4f + tHit.phase);
                        float coreThread = std::exp(-u * u * 9.5f) * pulse * tHit.energy;
                        Vec3 coreCol = tHit.isEdge
                            ? lerp(sc.pal.coreGlow, sc.pal.stressAccent, sc.stressAmt * 0.45f)
                            : lerp(sc.pal.coreGlow, sc.pal.rimIridesce, 0.42f);

                        // Fresnel rim + crisp wet specular highlight along filament spine
                        float ndvT = satf(Nt.z);
                        float fresT = std::pow(1.0f - ndvT, 2.8f);
                        Vec3 Ht = normalize(sc.keyLight + V);
                        float specT = std::pow(std::max(0.0f, dot(Nt, Ht)), 46.0f);
                        float sssT = std::pow(satf(dot(V, -sc.keyLight + Nt * 0.55f)), 2.6f);

                        tendrilColor = tintedT * 0.78f +
                                       coreCol * (coreThread * 0.95f + sssT * 0.35f) * lerpf(0.45f, 1.05f, sc.vitalityAmt) +
                                       sc.pal.rimIridesce * fresT * 0.68f +
                                       Vec3(1.0f, 0.95f, 0.92f) * specT * 0.92f;
                        tendrilAlpha = tubeMask * lerpf(0.58f, 0.88f, tHit.energy);
                    }
                }

                // -------------------------------------------------------------
                // Layer 5: Evolved Translucent Gelatinous Body + Organelles
                // -------------------------------------------------------------
                bool inBodyReach = (distLocal < 1.92f);
                if (inBodyReach) {
                    BodySample bs = evalBody(sc, spec, p, false);

                    // Subtle outer bioluminescent corona + faint translucent chiffon skirt glow
                    if (bs.sdf > -0.02f && bs.sdf < 0.36f) {
                        float halo = std::exp(-std::max(0.0f, bs.sdf) * 10.5f) *
                                     lerpf(0.05f, 0.17f, sc.vitalityAmt * 0.6f + sc.metabolismAmt * 0.4f);
                        // Add whisper of translucent outer veil ruffle
                        float angSk = std::atan2(p.y, p.x);
                        float veil = 0.5f + 0.5f * std::sin(angSk * 11.0f + bs.nca2 * 2.5f + spec.time * 0.3f);
                        float skirt = std::exp(-std::max(0.0f, bs.sdf) * 18.0f) * veil * 0.14f * sc.coherenceAmt;
                        Vec3 haloCol = lerp(sc.pal.rimIridesce, sc.pal.coreGlow, 0.42f);
                        col += haloCol * (halo + skirt);
                    }

                    // Composite tendrils behind Ray's rim first
                    if (tendrilAlpha > 0.001f && bs.sdf > -0.04f) {
                        col = lerp(col, tendrilColor, tendrilAlpha * smoothstep(-0.04f, 0.02f, bs.sdf));
                    }

                    float bodyAlpha = 1.0f - smoothstep(-aaWidth, aaWidth, bs.sdf);
                    if (bodyAlpha > 0.002f) {
                        // Compute silky 3D surface normal from slightly wider central difference for liquid-glass smoothness
                        float nEps = eps * 1.65f;
                        float hxP = evalBody(sc, spec, {p.x + nEps, p.y}, false).height;
                        float hxM = evalBody(sc, spec, {p.x - nEps, p.y}, false).height;
                        float hyP = evalBody(sc, spec, {p.x, p.y + nEps}, false).height;
                        float hyM = evalBody(sc, spec, {p.x, p.y - nEps}, false).height;
                        float dhdx = (hxP - hxM) / (2.0f * nEps);
                        float dhdy = (hyP - hyM) / (2.0f * nEps);

                        // +X right, +Y up (invert pixel dy), +Z toward camera
                        float slopeScale = 0.96f;
                        Vec3 N = normalize(Vec3(-dhdx * slopeScale, dhdy * slopeScale, 1.0f));
                        float ndv = satf(dot(N, V));
                        float ndlKey = satf(dot(N, sc.keyLight));
                        float ndlFill = satf(dot(N, sc.fillLight));
                        float thick = bs.height;
                        float dIn = std::max(0.0f, -bs.sdf);

                        // ---- TRUE LENS REFRACTION + CHROMATIC DISPERSION ----
                        // Magnified/bent crimson coral visible cleanly through Ray's translucent glass-gel body!
                        float refrStrength = sc.radiusPx * (0.055f + 0.165f * thick + 0.105f * (1.0f - ndv));
                        Vec2 refrVec(N.x * refrStrength, -N.y * refrStrength);
                        float disp = 0.16f + 0.22f * (1.0f - ndv);
                        Vec3 refrWorld(
                            wb.sampleBilinear(fx + refrVec.x * (1.0f + disp), fy + refrVec.y * (1.0f + disp)).x,
                            wb.sampleBilinear(fx + refrVec.x,                  fy + refrVec.y).y,
                            wb.sampleBilinear(fx + refrVec.x * (1.0f - disp), fy + refrVec.y * (1.0f - disp)).z
                        );

                        // Beer-Lambert optical absorption: crystal-clear outer skirt, deep jewel-velvet thick interior!
                        float optDepth = thick * lerpf(1.15f, 1.95f, satf(0.45f + bs.nca1 * 0.35f)) *
                                         lerpf(1.0f, 0.85f, bs.blebAmt * 0.5f);
                        Vec3 transmit(
                            std::exp(-sc.pal.cytoAbsorb.x * optDepth),
                            std::exp(-sc.pal.cytoAbsorb.y * optDepth),
                            std::exp(-sc.pal.cytoAbsorb.z * optDepth)
                        );
                        // Directional 3D dome self-shading (deep shadow side down-right gives unmistakable volume!)
                        float domeShade = lerpf(0.24f, 1.18f, satf(ndlKey * 0.82f + ndlFill * 0.18f + 0.14f));
                        Vec3 deepVelvet = sc.pal.cytoTransmit * lerpf(0.06f, 0.20f, domeShade) +
                                          sc.pal.shadowTint * (1.0f - ndlKey) * 0.55f;
                        Vec3 bodyCol = refrWorld * transmit * lerpf(0.58f, 1.24f, domeShade) +
                                       deepVelvet * smoothstep(0.08f, 0.72f, thick);

                        // Soft gelatinous subsurface body tint (subtler on blebs so they stay dark smoked glass pearls!)
                        float cytoMilk = smoothstep(0.06f, 0.56f, thick) * (0.06f + 0.08f * bs.cellTex) * (1.0f - bs.blebAmt * 0.55f);
                        bodyCol += sc.pal.cytoTransmit * cytoMilk * domeShade * lerpf(0.45f, 0.95f, sc.vitalityAmt);

                        // Blebbing droplet inner dim core + glass rim (varied translucent depth)
                        if (bs.blebAmt > 0.1f) {
                            float blebDark = smoothstep(0.18f, 0.80f, ndv) * bs.blebAmt;
                            float bVar = 0.55f + 0.45f * bs.cellTex;
                            bodyCol = lerp(bodyCol, bodyCol * Vec3(0.36f, 0.30f, 0.44f) + sc.pal.coreGlow * 0.10f * sc.vitalityAmt * bVar, blebDark * 0.72f);
                        }

                        // Internal coordinate bent by dome lens curvature
                        Vec2 pInt = p - Vec2(N.x, -N.y) * (0.14f * (1.0f - thick * 0.45f));

                        // ---- INTERNAL ORGANELLE 1: Branching Metabolic Vascular Network ----
                        if (!sc.vessels.empty() && bs.blebAmt < 0.65f) {
                            SegHit vh = queryPolySet(sc.vessels, sc.vesselsBox, pInt, 0.08f);
                            if (vh.normDist < 4.5f) {
                                float pulse = 0.74f + 0.26f * std::sin(vh.tAlong * 11.0f - spec.time * 1.9f + vh.phase);
                                float core = std::exp(-vh.normDist * vh.normDist * 1.65f);
                                float halo = std::exp(-vh.normDist * 0.90f) * 0.38f;
                                // Dark subtle vascular wall flanking filament for crisp biological depth
                                float wall = std::exp(-std::pow(vh.normDist - 1.55f, 2.0f) * 2.4f) * 0.28f;
                                bodyCol *= (1.0f - wall * (1.0f - bs.blebAmt));
                                Vec3 vCol = lerp(sc.pal.coreGlow, sc.pal.rimIridesce, vh.tAlong * 0.40f);
                                bodyCol += vCol * (core * 1.15f + halo) * pulse * vh.energy *
                                           lerpf(0.55f, 1.15f, thick) * (1.0f - bs.blebAmt);
                            }
                        }

                        // ---- INTERNAL ORGANELLE 2: Dividing Mitotic Buds / Lipid Vacuoles ----
                        if (!sc.innerBuds.empty() && sc.innerBudsBox.contains(pInt, 0.14f) && bs.blebAmt < 0.7f) {
                            for (const auto& bud : sc.innerBuds) {
                                Vec2 dp = pInt - bud.pos;
                                float d = len2(dp);
                                if (d < bud.r * 1.55f) {
                                    float u = d / bud.r;
                                    if (u < 1.0f) {
                                        float nzB = std::sqrt(std::max(0.0f, 1.0f - u * u));
                                        Vec3 Nb = normalize(Vec3(dp.x / bud.r, -dp.y / bud.r, nzB));
                                        float rimB = std::pow(1.0f - satf(Nb.z), 2.3f);
                                        Vec3 Hb = normalize(sc.keyLight + V);
                                        float specB = std::pow(std::max(0.0f, dot(Nb, Hb)), 44.0f);
                                        float depthAtt = lerpf(1.0f, 0.54f, bud.depth);
                                        // Rich dark translucent rim cradling a pearlescent glowing droplet
                                        bodyCol *= lerpf(1.0f, 0.62f, rimB * 0.75f);
                                        Vec3 bCol = hslToLinear(spec.body.hue + bud.tint * 55.0f, 0.80f, 0.64f);
                                        bodyCol += bCol * (0.42f * nzB + 0.48f * rimB) * bud.glow * depthAtt;
                                        bodyCol += Vec3(1.0f, 0.97f, 0.94f) * specB * 0.88f * depthAtt;
                                    } else {
                                        float softHalo = std::exp(-(u - 1.0f) * 3.8f) * 0.16f * bud.glow;
                                        bodyCol += sc.pal.coreGlow * softHalo;
                                    }
                                }
                            }
                        }

                        // ---- INTERNAL ORGANELLE 3: Multi-Lobed Pulsing Nucleus + Dark Chromatin ----
                        if (bs.blebAmt < 0.72f) {
                            float nucField = 0.0f;
                            float chromatinField = 0.0f;
                            float coreHeart = 0.0f;
                            float breath = 1.0f + 0.045f * std::sin(spec.time * 1.4f + static_cast<float>(spec.seed) * 0.3f);

                            for (const auto& l : sc.nucLobes) {
                                Vec2 dp = rot2(pInt - l.pos, l.angle);
                                dp.x /= l.stretch;
                                float d = len2(dp) / (l.r * breath);
                                if (d < 2.3f) {
                                    float g = std::exp(-d * d * 2.0f);
                                    nucField = std::max(nucField, g * l.glow);
                                    float ring = std::exp(-std::pow(d - 0.90f, 2.0f) * 6.5f);
                                    chromatinField = std::max(chromatinField, ring);
                                    float heart = std::exp(-d * d * 7.2f);
                                    coreHeart = std::max(coreHeart, heart * l.glow);
                                }
                            }

                            if (chromatinField > 0.01f || nucField > 0.01f) {
                                float nTex = ridged2(pInt.x * 7.2f, pInt.y * 7.2f, spec.time * 0.2f, 2, spec.seed + 512);
                                // Deep velvety chromatin ring makes the incandescent core FLOAT in 3D space!
                                float darkAmt = chromatinField * (0.55f + 0.28f * nTex) * (1.0f - bs.blebAmt);
                                bodyCol *= (1.0f - darkAmt * 0.78f);

                                Vec3 nGlowCol = lerp(sc.pal.coreGlow, Vec3(1.0f, 0.92f, 0.80f), coreHeart * 0.65f);
                                float nucEnergy = lerpf(0.36f, 1.48f, sc.vitalityAmt * 0.55f + sc.metabolismAmt * 0.45f);
                                bodyCol += nGlowCol * (nucField * 0.62f + coreHeart * 1.10f) *
                                           (0.75f + 0.35f * nTex) * nucEnergy * (1.0f - bs.blebAmt);
                            }
                        }

                        // ---- INTERNAL ORGANELLE 4: Stress Fracture Veins ----
                        if (!sc.fractures.empty() && sc.stressAmt > 0.20f) {
                            SegHit fh = queryPolySet(sc.fractures, sc.fracturesBox, p, 0.06f);
                            if (fh.normDist < 4.5f) {
                                float crease = std::exp(-std::pow(fh.normDist - 1.35f, 2.0f) * 2.8f) * 0.62f * fh.energy;
                                bodyCol *= (1.0f - crease);
                                float fissure = std::exp(-fh.normDist * fh.normDist * 1.8f);
                                float bleed = std::exp(-fh.normDist * 0.75f) * 0.32f;
                                bodyCol += lerp(sc.pal.stressAccent, Vec3(1.0f, 0.93f, 0.76f), fissure * 0.58f) *
                                           (fissure * 1.65f + bleed) * fh.energy;
                            }
                        }

                        // ---- SUBSURFACE SCATTERING (SSS) ----
                        Vec3 sssVec = normalize(-sc.keyLight + N * 0.58f);
                        float backLight = std::pow(satf(dot(V, sssVec)), 2.8f);
                        float thinEdge = std::exp(-thick * 2.4f) * smoothstep(0.0f, 0.16f, dIn);
                        float internalScatter = (0.34f + 0.85f * thinEdge) * (0.55f + 0.45f * bs.flute);
                        Vec3 sssCol = lerp(sc.pal.cytoTransmit * 1.55f, sc.pal.coreGlow, 0.52f);
                        bodyCol += sssCol * (backLight * 0.62f + thinEdge * 0.42f) * internalScatter *
                                   lerpf(0.32f, 0.96f, sc.vitalityAmt);

                        // ---- DIRECTIONAL FRESNEL, SUBTLE NACRE & GLASS RIM (NO chalky outline!) ----
                        float opd = (1.0f - ndv) * 0.92f + thick * 0.42f + bs.lamella * 0.28f +
                                    bs.nca3 * 0.20f + spec.time * 0.025f;
                        Vec3 iri = thinFilmIridescence(opd);
                        float fres = 0.03f + 0.97f * std::pow(1.0f - ndv, 3.6f);
                        // Directional weighting: bright crescent facing key/fill lights, deep glass on neutral edges!
                        float rimDir = 0.36f + 0.92f * std::pow(ndlKey, 0.85f) + 0.48f * std::pow(ndlFill, 1.3f);
                        float iriStrength = lerpf(0.22f, 0.54f, sc.coherenceAmt * 0.55f + sc.diffAmt * 0.45f);
                        bodyCol += iri * (fres * 0.62f * rimDir + bs.lamella * 0.16f + bs.flute * 0.14f) * iriStrength;

                        // Subtle glass lip sheen along membrane curve (directionally modulated, NOT uniform sticker border!)
                        float memRim = std::exp(-std::pow(dIn / 0.055f, 2.0f)) * rimDir * 0.55f;
                        Vec3 rimCol = lerp(sc.pal.rimIridesce, iri, 0.40f);
                        if (sc.stressAmt > 0.3f) {
                            rimCol = lerp(rimCol, sc.pal.stressAccent, (sc.stressAmt - 0.3f) * 0.82f);
                        }
                        bodyCol += rimCol * (fres * 0.36f * rimDir + memRim * lerpf(0.22f, 0.52f, sc.stressAmt * 0.45f + 0.25f));

                        // ---- WET GELATINOUS SPECULAR & CLEARCOAT ----
                        Vec3 Hkey = normalize(sc.keyLight + V);
                        Vec3 Hfill = normalize(sc.fillLight + V);
                        float ndhKey = std::max(0.0f, dot(N, Hkey));
                        float ndhFill = std::max(0.0f, dot(N, Hfill));
                        float specTight = std::pow(ndhKey, 168.0f) * 1.55f; // razor crisp wet glass highlight!
                        float specBroad = std::pow(ndhKey, 26.0f) * 0.17f;  // subtle curved dome sheen without blowing out!
                        float specFill = std::pow(ndhFill, 56.0f) * 0.38f;  // cool opposing rim glint!
                        bodyCol += Vec3(1.0f, 0.97f, 0.94f) * (specTight + specBroad);
                        bodyCol += lerp(sc.pal.rimIridesce, Vec3(0.76f, 0.88f, 1.0f), 0.5f) * specFill;

                        // Soft optical edge blend (razor clean anti-aliased transition)
                        col = lerp(col, bodyCol, bodyAlpha);
                    }
                }

                // -------------------------------------------------------------
                // Layer 6: Ambient Floating Bio-Spores / Micro-Plankton
                // -------------------------------------------------------------
                if (!sc.spores.empty()) {
                    for (const auto& sp : sc.spores) {
                        float dx = fx - sp.posPx.x;
                        float dy = fy - sp.posPx.y;
                        float lim = sp.radiusPx * 2.1f;
                        if (std::fabs(dx) > lim || std::fabs(dy) > lim) continue;
                        float d = std::sqrt(dx * dx + dy * dy);
                        float u = d / sp.radiusPx;
                        if (u < 2.0f) {
                            float core = 1.0f - smoothstep(1.0f - sp.softness, 1.0f + sp.softness * 0.35f, u);
                            float halo = std::exp(-u * u * 1.4f) * 0.28f;
                            Vec3 sCol = lerp(sc.pal.coreGlow, sc.pal.rimIridesce, sp.tint);
                            col += sCol * (core * 0.72f + halo) * sp.alpha * sp.bright;
                        }
                    }
                }

                // -------------------------------------------------------------
                // Gentle Filmic Highlight Rolloff (keeps bright cores & wet speculars
                // silky without crushing untouched world shadows/midtones!)
                // -------------------------------------------------------------
                auto softRoll = [](float v) -> float {
                    if (v <= 0.68f) return std::max(0.0f, v);
                    float x = (v - 0.68f) / 0.85f;
                    // Smooth ACES-inspired knee compressing HDR highlights into [0.68..1.0]
                    return clampf(0.68f + 0.32f * (x * (1.22f + 0.25f * x)) / (1.0f + x * (1.12f + 0.25f * x)), 0.0f, 1.0f);
                };
                col = Vec3(softRoll(col.x), softRoll(col.y), softRoll(col.z));
            }

            Vec3 srgb = linearToSrgb(col);
            float dither = (pixelHash(x, y, spec.seed) - 0.5f) * (0.75f / 255.0f);
            dstRow[x * 3 + 0] = static_cast<uint8_t>(clampf((srgb.x + dither) * 255.0f + 0.5f, 0.0f, 255.0f));
            dstRow[x * 3 + 1] = static_cast<uint8_t>(clampf((srgb.y + dither) * 255.0f + 0.5f, 0.0f, 255.0f));
            dstRow[x * 3 + 2] = static_cast<uint8_t>(clampf((srgb.z + dither) * 255.0f + 0.5f, 0.0f, 255.0f));
        }
    }
}

} // namespace

// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------

OrganismSpec loadOrganismSpec(const std::string& jsonPath) {
    json::Value root = json::parseFile(jsonPath);
    OrganismSpec spec;

    spec.seed = static_cast<uint32_t>(std::max(0, root.integer("seed", 42)));
    spec.time = root.num("time", 0.0f);
    spec.radius = root.num("radius", 0.17f);

    if (root.has("pos") && root.at("pos").isArray() && root.at("pos").aval.size() >= 2) {
        spec.pos.x = static_cast<float>(root.at("pos").aval[0].nval);
        spec.pos.y = static_cast<float>(root.at("pos").aval[1].nval);
    }
    if (root.has("vel") && root.at("vel").isArray() && root.at("vel").aval.size() >= 2) {
        spec.vel.x = static_cast<float>(root.at("vel").aval[0].nval);
        spec.vel.y = static_cast<float>(root.at("vel").aval[1].nval);
    }
    if (root.has("body") && root.at("body").isObject()) {
        const auto& b = root.at("body");
        spec.body.vitality = b.num("vitality", spec.body.vitality);
        spec.body.warmth = b.num("warmth", spec.body.warmth);
        spec.body.tension = b.num("tension", spec.body.tension);
        spec.body.curiosity = b.num("curiosity", spec.body.curiosity);
        spec.body.coherence = b.num("coherence", spec.body.coherence);
        spec.body.hue = b.num("hue", spec.body.hue);
        spec.body.scale = b.num("scale", spec.body.scale);
    }
    if (root.has("programs") && root.at("programs").isObject()) {
        const auto& p = root.at("programs");
        spec.programs.proliferation = p.num("proliferation", spec.programs.proliferation);
        spec.programs.stress = p.num("stress", spec.programs.stress);
        spec.programs.motility = p.num("motility", spec.programs.motility);
        spec.programs.metabolism = p.num("metabolism", spec.programs.metabolism);
        spec.programs.apoptosis = p.num("apoptosis", spec.programs.apoptosis);
        spec.programs.differentiation = p.num("differentiation", spec.programs.differentiation);
    }
    if (root.has("ncaGrid") && root.at("ncaGrid").isObject()) {
        const auto& n = root.at("ncaGrid");
        spec.ncaGrid.rows = n.integer("rows", 0);
        spec.ncaGrid.cols = n.integer("cols", 0);
        spec.ncaGrid.channels = n.integer("channels", 0);
        if (n.has("data") && n.at("data").isArray()) {
            const auto& arr = n.at("data").aval;
            spec.ncaGrid.data.reserve(arr.size());
            for (const auto& v : arr) {
                spec.ncaGrid.data.push_back(static_cast<float>(v.nval));
            }
        }
    }
    if (root.has("signals") && root.at("signals").isArray()) {
        for (const auto& s : root.at("signals").aval) {
            if (!s.isObject()) continue;
            SignalPoint sp;
            sp.x = s.num("x", 0.5f);
            sp.y = s.num("y", 0.5f);
            sp.kind = s.str("kind", "calm_region");
            sp.strength = s.num("strength", 0.6f);
            spec.signals.push_back(sp);
        }
    }
    if (root.has("trail") && root.at("trail").isArray()) {
        for (const auto& t : root.at("trail").aval) {
            if (!t.isObject()) continue;
            TrailPoint tp;
            tp.x = t.num("x", 0.5f);
            tp.y = t.num("y", 0.5f);
            tp.weight = t.num("weight", 0.5f);
            spec.trail.push_back(tp);
        }
    }

    return spec;
}

std::vector<uint8_t> renderOrganism(
    const ImageRGBA& world,
    const OrganismSpec& spec,
    const OrganismRenderOptions& opts,
    int& outWidth,
    int& outHeight
) {
    if (world.width <= 0 || world.height <= 0 || world.rgba.empty()) {
        throw std::runtime_error("renderOrganism: invalid world image");
    }

    outWidth = (opts.width > 0) ? opts.width : world.width;
    outHeight = (opts.height > 0) ? opts.height : world.height;

    int numThreads = opts.threads;
    if (numThreads <= 0) {
        unsigned int hc = std::thread::hardware_concurrency();
        numThreads = hc > 0 ? static_cast<int>(hc) : 4;
    }
    numThreads = std::clamp(numThreads, 1, 32);

    WorldBuffer wb = buildWorldBuffer(world, outWidth, outHeight, numThreads);
    OrganismScene sc = buildScene(spec, outWidth, outHeight);

    std::vector<uint8_t> outRGB(static_cast<size_t>(outWidth) * static_cast<size_t>(outHeight) * 3);

    if (numThreads == 1 || outHeight < 64) {
        renderBand(0, outHeight, wb, sc, spec, outRGB);
    } else {
        std::vector<std::thread> pool;
        pool.reserve(static_cast<size_t>(numThreads));
        int chunk = (outHeight + numThreads - 1) / numThreads;
        for (int t = 0; t < numThreads; ++t) {
            int y0 = t * chunk;
            int y1 = std::min(outHeight, y0 + chunk);
            if (y0 >= y1) break;
            pool.emplace_back([y0, y1, &wb, &sc, &spec, &outRGB]() {
                renderBand(y0, y1, wb, sc, spec, outRGB);
            });
        }
        for (auto& th : pool) th.join();
    }

    return outRGB;
}

} // namespace ray

#include "renderer.hpp"
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <iostream>
#include <limits>
#include <thread>

namespace ray {

namespace {

constexpr int TILE_SIZE = 64;

struct GBuffer {
    int w = 0, h = 0;
    std::vector<float> depth;      // ndc z in [0, 1] (smaller = closer)
    std::vector<Vec3> worldPos;
    std::vector<Vec3> normal;
    std::vector<Vec3> albedo;
    std::vector<Vec3> sssColor;
    std::vector<float> cavity;
    std::vector<float> subsurface;
    std::vector<float> roughness;
    std::vector<float> emissive;

    void allocate(int width, int height) {
        w = width;
        h = height;
        size_t n = static_cast<size_t>(w) * static_cast<size_t>(h);
        depth.assign(n, 1.0f);
        worldPos.assign(n, Vec3(0.0f));
        normal.assign(n, Vec3(0.0f));
        albedo.assign(n, Vec3(0.0f));
        sssColor.assign(n, Vec3(0.0f));
        cavity.assign(n, 1.0f);
        subsurface.assign(n, 0.0f);
        roughness.assign(n, 0.5f);
        emissive.assign(n, 0.0f);
    }
};

struct ShadowMap {
    int size = 0;
    Mat4 lightVP;
    std::vector<float> depth;

    void allocate(int s) {
        size = s;
        depth.assign(static_cast<size_t>(s) * static_cast<size_t>(s), 1.0f);
    }
};

struct ProjectedVert {
    float sx, sy; // screen pixels
    float z;      // depth in [0, 1]
    float invW;   // 1 / clip.w
    Vec3 world;
    float tZ;     // 0 at prism base (-Z), 1 at prism tip (+Z)
};

// 6 faces of a unit box with outward CCW winding (when viewed from outside)
// Corner bit layout: bit0 = +X, bit1 = +Y, bit2 = +Z
constexpr int FACE_VERTS[6][4] = {
    {1, 5, 7, 3}, // +X
    {0, 2, 6, 4}, // -X
    {2, 3, 7, 6}, // +Y
    {0, 4, 5, 1}, // -Y
    {4, 6, 7, 5}, // +Z (tip)
    {0, 1, 3, 2}  // -Z (base)
};

inline float edgeFn(float ax, float ay, float bx, float by, float cx, float cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

inline void rasterizeTriGBuf(
    GBuffer& gb,
    int tileX0, int tileY0, int tileX1, int tileY1,
    const ProjectedVert& v0,
    const ProjectedVert& v1,
    const ProjectedVert& v2,
    const Vec3& faceNormal,
    const PrismInstance& p
) {
    float area = edgeFn(v0.sx, v0.sy, v1.sx, v1.sy, v2.sx, v2.sy);
    if (std::fabs(area) < 1e-4f) return;

    // Ensure positive area winding for consistent edge test
    const ProjectedVert* a = &v0;
    const ProjectedVert* b = &v1;
    const ProjectedVert* c = &v2;
    if (area < 0.0f) {
        std::swap(b, c);
        area = -area;
    }

    int minX = std::max(tileX0, static_cast<int>(std::floor(std::min({a->sx, b->sx, c->sx}))));
    int maxX = std::min(tileX1 - 1, static_cast<int>(std::ceil(std::max({a->sx, b->sx, c->sx}))));
    int minY = std::max(tileY0, static_cast<int>(std::floor(std::min({a->sy, b->sy, c->sy}))));
    int maxY = std::min(tileY1 - 1, static_cast<int>(std::ceil(std::max({a->sy, b->sy, c->sy}))));

    if (minX > maxX || minY > maxY) return;

    float invArea = 1.0f / area;

    // Precompute edge step deltas
    float dE0dx = -(c->sy - b->sy), dE0dy = (c->sx - b->sx);
    float dE1dx = -(a->sy - c->sy), dE1dy = (a->sx - c->sx);
    float dE2dx = -(b->sy - a->sy), dE2dy = (b->sx - a->sx);

    float px0 = static_cast<float>(minX) + 0.5f;
    float py0 = static_cast<float>(minY) + 0.5f;

    float rowE0 = edgeFn(b->sx, b->sy, c->sx, c->sy, px0, py0);
    float rowE1 = edgeFn(c->sx, c->sy, a->sx, a->sy, px0, py0);
    float rowE2 = edgeFn(a->sx, a->sy, b->sx, b->sy, px0, py0);

    for (int y = minY; y <= maxY; ++y) {
        float e0 = rowE0;
        float e1 = rowE1;
        float e2 = rowE2;
        size_t rowOff = static_cast<size_t>(y) * static_cast<size_t>(gb.w);

        for (int x = minX; x <= maxX; ++x) {
            if (e0 >= 0.0f && e1 >= 0.0f && e2 >= 0.0f) {
                float w0 = e0 * invArea;
                float w1 = e1 * invArea;
                float w2 = e2 * invArea;
                float z = w0 * a->z + w1 * b->z + w2 * c->z;

                size_t idx = rowOff + static_cast<size_t>(x);
                if (z >= 0.0f && z < gb.depth[idx]) {
                    gb.depth[idx] = z;

                    // Perspective-correct interpolation for worldPos and prism axial tZ
                    float iw = w0 * a->invW + w1 * b->invW + w2 * c->invW;
                    float invIw = (iw > 1e-8f) ? (1.0f / iw) : 1.0f;
                    float pw0 = w0 * a->invW * invIw;
                    float pw1 = w1 * b->invW * invIw;
                    float pw2 = w2 * c->invW * invIw;

                    Vec3 wp = a->world * pw0 + b->world * pw1 + c->world * pw2;
                    float tz = clampf(a->tZ * pw0 + b->tZ * pw1 + c->tZ * pw2, 0.0f, 1.0f);

                    gb.worldPos[idx]   = wp;
                    gb.normal[idx]     = faceNormal;
                    gb.albedo[idx]     = lerp(p.colorBase, p.colorTip, tz);
                    gb.sssColor[idx]   = p.sssColor;
                    gb.cavity[idx]     = lerpf(p.cavityBase, p.cavityTip, tz);
                    gb.subsurface[idx] = p.subsurface;
                    gb.roughness[idx]  = p.roughness;
                    gb.emissive[idx]   = p.emissive;
                }
            }
            e0 += dE0dx;
            e1 += dE1dx;
            e2 += dE2dx;
        }
        rowE0 += dE0dy;
        rowE1 += dE1dy;
        rowE2 += dE2dy;
    }
}

inline void rasterizeTriDepthOnly(
    std::vector<float>& depthBuf,
    int bufW,
    int tileX0, int tileY0, int tileX1, int tileY1,
    const ProjectedVert& v0,
    const ProjectedVert& v1,
    const ProjectedVert& v2
) {
    float area = edgeFn(v0.sx, v0.sy, v1.sx, v1.sy, v2.sx, v2.sy);
    if (std::fabs(area) < 1e-4f) return;

    const ProjectedVert* a = &v0;
    const ProjectedVert* b = &v1;
    const ProjectedVert* c = &v2;
    if (area < 0.0f) {
        std::swap(b, c);
        area = -area;
    }

    int minX = std::max(tileX0, static_cast<int>(std::floor(std::min({a->sx, b->sx, c->sx}))));
    int maxX = std::min(tileX1 - 1, static_cast<int>(std::ceil(std::max({a->sx, b->sx, c->sx}))));
    int minY = std::max(tileY0, static_cast<int>(std::floor(std::min({a->sy, b->sy, c->sy}))));
    int maxY = std::min(tileY1 - 1, static_cast<int>(std::ceil(std::max({a->sy, b->sy, c->sy}))));
    if (minX > maxX || minY > maxY) return;

    float invArea = 1.0f / area;
    float dE0dx = -(c->sy - b->sy), dE0dy = (c->sx - b->sx);
    float dE1dx = -(a->sy - c->sy), dE1dy = (a->sx - c->sx);
    float dE2dx = -(b->sy - a->sy), dE2dy = (b->sx - a->sx);

    float px0 = static_cast<float>(minX) + 0.5f;
    float py0 = static_cast<float>(minY) + 0.5f;
    float rowE0 = edgeFn(b->sx, b->sy, c->sx, c->sy, px0, py0);
    float rowE1 = edgeFn(c->sx, c->sy, a->sx, a->sy, px0, py0);
    float rowE2 = edgeFn(a->sx, a->sy, b->sx, b->sy, px0, py0);

    for (int y = minY; y <= maxY; ++y) {
        float e0 = rowE0, e1 = rowE1, e2 = rowE2;
        size_t rowOff = static_cast<size_t>(y) * static_cast<size_t>(bufW);
        for (int x = minX; x <= maxX; ++x) {
            if (e0 >= 0.0f && e1 >= 0.0f && e2 >= 0.0f) {
                float w0 = e0 * invArea;
                float w1 = e1 * invArea;
                float w2 = e2 * invArea;
                float z = w0 * a->z + w1 * b->z + w2 * c->z;
                size_t idx = rowOff + static_cast<size_t>(x);
                if (z >= 0.0f && z < depthBuf[idx]) {
                    depthBuf[idx] = z;
                }
            }
            e0 += dE0dx; e1 += dE1dx; e2 += dE2dx;
        }
        rowE0 += dE0dy; rowE1 += dE1dy; rowE2 += dE2dy;
    }
}

inline bool projectPrismCorners(
    const PrismInstance& p,
    const Mat4& vp,
    int width, int height,
    bool isOrtho,
    ProjectedVert outVerts[8],
    int& minX, int& maxX, int& minY, int& maxY
) {
    Vec3 ex = p.axisX * p.halfExt.x;
    Vec3 ey = p.axisY * p.halfExt.y;
    Vec3 ez = p.axisZ * p.halfExt.z;

    float fMinX = 1e9f, fMaxX = -1e9f;
    float fMinY = 1e9f, fMaxY = -1e9f;
    int behindCount = 0;

    for (int i = 0; i < 8; ++i) {
        float sx = (i & 1) ? 1.0f : -1.0f;
        float sy = (i & 2) ? 1.0f : -1.0f;
        float sz = (i & 4) ? 1.0f : -1.0f;
        Vec3 wp = p.center + ex * sx + ey * sy + ez * sz;

        Vec4 clip = vp.mulPoint(wp);
        if (!isOrtho && clip.w <= 0.15f) {
            ++behindCount;
            clip.w = 0.15f;
        }
        float invW = isOrtho ? 1.0f : (1.0f / clip.w);
        float ndcX = clip.x * invW;
        float ndcY = clip.y * invW;
        float ndcZ = clip.z * invW * 0.5f + 0.5f;

        float px = (ndcX * 0.5f + 0.5f) * static_cast<float>(width);
        float py = (0.5f - ndcY * 0.5f) * static_cast<float>(height);

        outVerts[i] = {px, py, ndcZ, invW, wp, (sz > 0.0f) ? 1.0f : 0.0f};
        fMinX = std::min(fMinX, px);
        fMaxX = std::max(fMaxX, px);
        fMinY = std::min(fMinY, py);
        fMaxY = std::max(fMaxY, py);
    }

    if (behindCount == 8) return false;
    if (fMaxX < 0.0f || fMinX >= static_cast<float>(width) ||
        fMaxY < 0.0f || fMinY >= static_cast<float>(height)) {
        return false;
    }

    minX = std::max(0, static_cast<int>(std::floor(fMinX)));
    maxX = std::min(width - 1, static_cast<int>(std::ceil(fMaxX)));
    minY = std::max(0, static_cast<int>(std::floor(fMinY)));
    maxY = std::min(height - 1, static_cast<int>(std::ceil(fMaxY)));
    return (minX <= maxX && minY <= maxY);
}

void buildShadowMap(
    const WorldSpec& world,
    const std::vector<PrismInstance>& prisms,
    int mapSize,
    int numThreads,
    ShadowMap& sm
) {
    sm.allocate(mapSize);
    if (prisms.empty() || mapSize <= 0) return;

    // Compute tight world AABB
    Vec3 bmin(1e9f), bmax(-1e9f);
    for (const auto& p : prisms) {
        float r = length(p.halfExt);
        bmin = vmin(bmin, p.center - Vec3(r));
        bmax = vmax(bmax, p.center + Vec3(r));
    }
    Vec3 center = (bmin + bmax) * 0.5f;
    float radius = length(bmax - bmin) * 0.52f;

    Vec3 lightDir = normalize(world.lighting.keyDir);
    Vec3 lightPos = center + lightDir * (radius * 1.4f);
    Vec3 up = (std::fabs(lightDir.y) < 0.98f) ? Vec3(0.0f, 1.0f, 0.0f) : Vec3(0.0f, 0.0f, 1.0f);
    Mat4 lightView = Mat4::lookAt(lightPos, center, up);
    Mat4 lightProj = Mat4::ortho(-radius, radius, -radius, radius, 0.1f, radius * 3.0f);
    sm.lightVP = lightProj * lightView;

    int tilesX = (mapSize + TILE_SIZE - 1) / TILE_SIZE;
    int tilesY = (mapSize + TILE_SIZE - 1) / TILE_SIZE;
    int numTiles = tilesX * tilesY;

    // Pass 1: Parallel tile binning
    std::vector<std::vector<std::vector<uint32_t>>> threadBins(numThreads);
    for (auto& tb : threadBins) tb.resize(numTiles);

    std::vector<std::thread> workers;
    size_t nPrisms = prisms.size();
    for (int t = 0; t < numThreads; ++t) {
        workers.emplace_back([&, t]() {
            size_t start = (nPrisms * t) / numThreads;
            size_t end   = (nPrisms * (t + 1)) / numThreads;
            auto& bins = threadBins[t];
            ProjectedVert verts[8];
            for (size_t i = start; i < end; ++i) {
                if (!prisms[i].castsShadow) continue;
                int x0, x1, y0, y1;
                if (!projectPrismCorners(prisms[i], sm.lightVP, mapSize, mapSize, true, verts, x0, x1, y0, y1)) continue;
                int tx0 = x0 / TILE_SIZE, tx1 = x1 / TILE_SIZE;
                int ty0 = y0 / TILE_SIZE, ty1 = y1 / TILE_SIZE;
                for (int ty = ty0; ty <= ty1; ++ty) {
                    for (int tx = tx0; tx <= tx1; ++tx) {
                        bins[ty * tilesX + tx].push_back(static_cast<uint32_t>(i));
                    }
                }
            }
        });
    }
    for (auto& w : workers) w.join();
    workers.clear();

    // Pass 2: Parallel tile depth rasterization
    std::atomic<int> nextTile{0};
    for (int t = 0; t < numThreads; ++t) {
        workers.emplace_back([&]() {
            ProjectedVert verts[8];
            while (true) {
                int tid = nextTile.fetch_add(1);
                if (tid >= numTiles) break;
                int tx = tid % tilesX;
                int ty = tid / tilesX;
                int tx0 = tx * TILE_SIZE;
                int ty0 = ty * TILE_SIZE;
                int tx1 = std::min(mapSize, tx0 + TILE_SIZE);
                int ty1 = std::min(mapSize, ty0 + TILE_SIZE);

                for (int src = 0; src < numThreads; ++src) {
                    for (uint32_t idx : threadBins[src][tid]) {
                        const PrismInstance& p = prisms[idx];
                        int x0, x1, y0, y1;
                        if (!projectPrismCorners(p, sm.lightVP, mapSize, mapSize, true, verts, x0, x1, y0, y1)) continue;

                        Vec3 faceNormals[6] = {
                            p.axisX, -p.axisX, p.axisY, -p.axisY, p.axisZ, -p.axisZ
                        };
                        for (int f = 0; f < 6; ++f) {
                            if (dot(faceNormals[f], lightDir) <= 0.0f) continue;
                            const auto& v0 = verts[FACE_VERTS[f][0]];
                            const auto& v1 = verts[FACE_VERTS[f][1]];
                            const auto& v2 = verts[FACE_VERTS[f][2]];
                            const auto& v3 = verts[FACE_VERTS[f][3]];
                            rasterizeTriDepthOnly(sm.depth, mapSize, tx0, ty0, tx1, ty1, v0, v1, v2);
                            rasterizeTriDepthOnly(sm.depth, mapSize, tx0, ty0, tx1, ty1, v0, v2, v3);
                        }
                    }
                }
            }
        });
    }
    for (auto& w : workers) w.join();
}

float sampleShadowPCF(const ShadowMap& sm, const Vec3& worldPos, const Vec3& normal, const Vec3& lightDir) {
    if (sm.size <= 0) return 1.0f;

    // Normal offset + constant bias eliminates self-shadow acne on tiny prisms
    Vec3 biasedPos = worldPos + normal * 0.032f + lightDir * 0.024f;
    Vec4 lp = sm.lightVP.mulPoint(biasedPos);
    float u = lp.x * 0.5f + 0.5f;
    float v = 0.5f - lp.y * 0.5f;
    float z = lp.z * 0.5f + 0.5f;
    if (u < 0.002f || u > 0.998f || v < 0.002f || v > 0.998f || z < 0.0f || z > 1.0f) {
        return 1.0f;
    }

    static constexpr float POISSON[9][2] = {
        { 0.000f,  0.000f},
        { 0.926f,  0.112f},
        {-0.854f,  0.341f},
        { 0.214f, -0.941f},
        {-0.332f, -0.785f},
        { 0.541f,  0.674f},
        {-0.587f, -0.145f},
        { 0.482f, -0.412f},
        {-0.184f,  0.812f}
    };

    float texel = 1.65f / static_cast<float>(sm.size);
    float vis = 0.0f;
    float bias = 0.0014f;
    for (int i = 0; i < 9; ++i) {
        int sx = std::clamp(static_cast<int>((u + POISSON[i][0] * texel) * sm.size), 0, sm.size - 1);
        int sy = std::clamp(static_cast<int>((v + POISSON[i][1] * texel) * sm.size), 0, sm.size - 1);
        float smZ = sm.depth[static_cast<size_t>(sy) * sm.size + sx];
        vis += (z - bias <= smZ) ? 1.0f : 0.0f;
    }
    return vis / 9.0f;
}

// 3-scale Screen-Space Horizon/Hemisphere Ambient Occlusion (Micro + Meso + Macro)
void computeMultiScaleAO(const GBuffer& gb, int ssaa, int numThreads, std::vector<float>& outAO) {
    int W = gb.w, H = gb.h;
    outAO.assign(static_cast<size_t>(W) * static_cast<size_t>(H), 1.0f);

    static constexpr int DIRS = 8;
    float dirCos[DIRS], dirSin[DIRS];
    for (int d = 0; d < DIRS; ++d) {
        float ang = static_cast<float>(d) * (TWO_PI / static_cast<float>(DIRS));
        dirCos[d] = std::cos(ang);
        dirSin[d] = std::sin(ang);
    }

    // 3 scales: micro needle grooves, meso petal tiers, macro canyon hollows
    const float scaleRadiiPx[3] = {4.0f * ssaa, 16.0f * ssaa, 48.0f * ssaa};
    const float scaleMaxDist[3] = {0.22f, 0.95f, 3.2f};
    const float scaleWeight[3]  = {0.42f, 0.36f, 0.22f};

    std::atomic<int> nextRow{0};
    std::vector<std::thread> workers;
    for (int t = 0; t < numThreads; ++t) {
        workers.emplace_back([&]() {
            while (true) {
                int y = nextRow.fetch_add(1);
                if (y >= H) break;
                size_t rowOff = static_cast<size_t>(y) * W;

                for (int x = 0; x < W; ++x) {
                    size_t idx = rowOff + x;
                    if (gb.depth[idx] >= 0.99999f) continue;

                    const Vec3& P = gb.worldPos[idx];
                    const Vec3& N = gb.normal[idx];

                    // Interleaved spatial rotation to prevent banding
                    uint32_t h = hash32(static_cast<uint32_t>(x * 1973 + y * 9277 + 26699));
                    float rot = static_cast<float>(h & 0xFFFFU) / 65536.0f * (TWO_PI / DIRS);
                    float cr = std::cos(rot), sr = std::sin(rot);

                    float totalOcc = 0.0f;
                    for (int s = 0; s < 3; ++s) {
                        float occ = 0.0f;
                        float maxR = scaleRadiiPx[s];
                        float maxDist = scaleMaxDist[s];

                        for (int d = 0; d < DIRS; ++d) {
                            float dx = dirCos[d] * cr - dirSin[d] * sr;
                            float dy = dirCos[d] * sr + dirSin[d] * cr;

                            float maxHorizon = 0.0f;
                            // 2 steps per direction per scale = 48 taps total -> fast & butter smooth!
                            for (int step = 1; step <= 2; ++step) {
                                float r = maxR * (static_cast<float>(step) * 0.5f);
                                int sx = static_cast<int>(static_cast<float>(x) + dx * r);
                                int sy = static_cast<int>(static_cast<float>(y) + dy * r);
                                if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;
                                size_t sIdx = static_cast<size_t>(sy) * W + sx;
                                if (gb.depth[sIdx] >= 0.99999f) continue;

                                Vec3 diff = gb.worldPos[sIdx] - P;
                                float dist = length(diff);
                                if (dist < 1e-4f || dist > maxDist) continue;

                                float nDotD = dot(N, diff) / dist;
                                if (nDotD > 0.06f) {
                                    float atten = 1.0f - (dist / maxDist);
                                    float contrib = (nDotD - 0.06f) * atten * atten;
                                    if (contrib > maxHorizon) maxHorizon = contrib;
                                }
                            }
                            occ += maxHorizon;
                        }
                        occ = clampf((occ / static_cast<float>(DIRS)) * 2.15f, 0.0f, 1.0f);
                        totalOcc += occ * scaleWeight[s];
                    }

                    outAO[idx] = clampf(1.0f - totalOcc, 0.04f, 1.0f);
                }
            }
        });
    }
    for (auto& w : workers) w.join();
}

} // namespace

RenderResult renderWorld(
    const WorldSpec& world,
    const std::vector<PrismInstance>& prisms,
    const RenderOptions& opts
) {
    auto t0 = std::chrono::steady_clock::now();

    int ssaa = std::clamp(opts.ssaa, 1, 4);
    int outW = opts.width;
    int outH = opts.height;
    int W = outW * ssaa;
    int H = outH * ssaa;
    int numThreads = opts.threads > 0 ? opts.threads : std::max(1, static_cast<int>(std::thread::hardware_concurrency()));

    float aspect = static_cast<float>(outW) / static_cast<float>(outH);
    Mat4 view = Mat4::lookAt(world.camera.position, world.camera.target, world.camera.up);
    Mat4 proj = Mat4::perspective(world.camera.fovYDeg * DEG2RAD, aspect, world.camera.zNear, world.camera.zFar);
    Mat4 vp = proj * view;

    GBuffer gb;
    gb.allocate(W, H);

    int tilesX = (W + TILE_SIZE - 1) / TILE_SIZE;
    int tilesY = (H + TILE_SIZE - 1) / TILE_SIZE;
    int numTiles = tilesX * tilesY;

    // 1. Parallel tile binning for primary camera
    std::vector<std::vector<std::vector<uint32_t>>> threadBins(numThreads);
    for (auto& tb : threadBins) tb.resize(numTiles);

    std::vector<std::thread> workers;
    size_t nPrisms = prisms.size();
    for (int t = 0; t < numThreads; ++t) {
        workers.emplace_back([&, t]() {
            size_t start = (nPrisms * t) / numThreads;
            size_t end   = (nPrisms * (t + 1)) / numThreads;
            auto& bins = threadBins[t];
            ProjectedVert verts[8];
            for (size_t i = start; i < end; ++i) {
                int x0, x1, y0, y1;
                if (!projectPrismCorners(prisms[i], vp, W, H, false, verts, x0, x1, y0, y1)) continue;
                int tx0 = x0 / TILE_SIZE, tx1 = x1 / TILE_SIZE;
                int ty0 = y0 / TILE_SIZE, ty1 = y1 / TILE_SIZE;
                for (int ty = ty0; ty <= ty1; ++ty) {
                    for (int tx = tx0; tx <= tx1; ++tx) {
                        bins[ty * tilesX + tx].push_back(static_cast<uint32_t>(i));
                    }
                }
            }
        });
    }
    for (auto& w : workers) w.join();
    workers.clear();

    // 2. Parallel tiled G-buffer rasterization
    std::atomic<int> nextTile{0};
    for (int t = 0; t < numThreads; ++t) {
        workers.emplace_back([&]() {
            ProjectedVert verts[8];
            while (true) {
                int tid = nextTile.fetch_add(1);
                if (tid >= numTiles) break;
                int tx = tid % tilesX;
                int ty = tid / tilesX;
                int tx0 = tx * TILE_SIZE;
                int ty0 = ty * TILE_SIZE;
                int tx1 = std::min(W, tx0 + TILE_SIZE);
                int ty1 = std::min(H, ty0 + TILE_SIZE);

                for (int src = 0; src < numThreads; ++src) {
                    for (uint32_t idx : threadBins[src][tid]) {
                        const PrismInstance& p = prisms[idx];
                        int x0, x1, y0, y1;
                        if (!projectPrismCorners(p, vp, W, H, false, verts, x0, x1, y0, y1)) continue;

                        Vec3 faceNormals[6] = {
                            p.axisX, -p.axisX, p.axisY, -p.axisY, p.axisZ, -p.axisZ
                        };
                        Vec3 faceOffsets[6] = {
                            p.axisX * p.halfExt.x, -p.axisX * p.halfExt.x,
                            p.axisY * p.halfExt.y, -p.axisY * p.halfExt.y,
                            p.axisZ * p.halfExt.z, -p.axisZ * p.halfExt.z
                        };

                        for (int f = 0; f < 6; ++f) {
                            Vec3 fc = p.center + faceOffsets[f];
                            if (dot(faceNormals[f], world.camera.position - fc) <= 0.0f) continue;

                            const auto& v0 = verts[FACE_VERTS[f][0]];
                            const auto& v1 = verts[FACE_VERTS[f][1]];
                            const auto& v2 = verts[FACE_VERTS[f][2]];
                            const auto& v3 = verts[FACE_VERTS[f][3]];
                            rasterizeTriGBuf(gb, tx0, ty0, tx1, ty1, v0, v1, v2, faceNormals[f], p);
                            rasterizeTriGBuf(gb, tx0, ty0, tx1, ty1, v0, v2, v3, faceNormals[f], p);
                        }
                    }
                }
            }
        });
    }
    for (auto& w : workers) w.join();
    workers.clear();

    auto t1 = std::chrono::steady_clock::now();

    // 3. Directional shadow map
    ShadowMap sm;
    if (opts.shadowMapSize > 0) {
        buildShadowMap(world, prisms, opts.shadowMapSize, numThreads, sm);
    }

    auto t2 = std::chrono::steady_clock::now();

    // 4. Multi-scale screen-space ambient occlusion
    std::vector<float> ssao;
    computeMultiScaleAO(gb, ssaa, numThreads, ssao);

    auto t3 = std::chrono::steady_clock::now();

    // 5. Deferred physically-inspired shading pass (linear HDR)
    std::vector<Vec3> hdr(static_cast<size_t>(W) * static_cast<size_t>(H));
    const LightingSpec& L = world.lighting;
    Vec3 camPos = world.camera.position;

    std::atomic<int> nextRow{0};
    for (int t = 0; t < numThreads; ++t) {
        workers.emplace_back([&]() {
            while (true) {
                int y = nextRow.fetch_add(1);
                if (y >= H) break;
                float vFrac = static_cast<float>(y) / static_cast<float>(H - 1);
                size_t rowOff = static_cast<size_t>(y) * W;

                for (int x = 0; x < W; ++x) {
                    size_t idx = rowOff + x;
                    if (gb.depth[idx] >= 0.99999f) {
                        hdr[idx] = lerp(L.bgTop, L.bgBottom, vFrac);
                        continue;
                    }

                    const Vec3& P = gb.worldPos[idx];
                    Vec3 N = normalize(gb.normal[idx]);
                    Vec3 V = normalize(camPos - P);
                    if (dot(N, V) < 0.0f) N = -N;

                    const Vec3& albedo = gb.albedo[idx];
                    float rough = gb.roughness[idx];
                    float sss = gb.subsurface[idx];

                    // Combine geometric cavity & 3-scale SSAO
                    float aoRaw = ssao[idx] * gb.cavity[idx];
                    float ao = lerpf(1.0f, aoRaw, L.aoStrength);
                    float aoSoft = std::pow(ao, 0.72f);

                    // Directional shadow visibility
                    float shadowVis = sampleShadowPCF(sm, P, N, L.keyDir);
                    float shadow = lerpf(1.0f, shadowVis, L.shadowStrength);

                    // Key light (wrapped + crisp Lambert for tactile micro-prism facets)
                    // Modulate direct key & specular by AO so deep cavities stay pure velvety obsidian (no white core speckles!)
                    float nDotL = dot(N, L.keyDir);
                    float diffCrisp = std::max(0.0f, nDotL);
                    float diffWrap  = clampf((nDotL + 0.32f) / 1.32f, 0.0f, 1.0f);
                    float diff = lerpf(diffCrisp, diffWrap, 0.38f);
                    float directAO = lerpf(0.18f, 1.0f, aoSoft);

                    // Micro-facet specular (Blinn-Phong normalized approx, gated by cavity/AO)
                    Vec3 Hvec = normalize(L.keyDir + V);
                    float nDotH = std::max(0.0f, dot(N, Hvec));
                    float shininess = lerpf(56.0f, 6.0f, rough);
                    float spec = std::pow(nDotH, shininess) * lerpf(0.22f, 0.02f, rough) * ao * gb.cavity[idx];

                    Vec3 keyContrib = (albedo * diff + Vec3(spec)) * L.keyColor * (L.keyIntensity * shadow * directAO);

                    // Subsurface crimson scatter & internal ruby glow
                    Vec3 sssContrib(0.0f);
                    if (sss > 0.001f) {
                        float backLit = clampf(dot(-L.keyDir, V) * 0.5f + 0.5f, 0.0f, 1.0f);
                        float wrapSss = clampf((nDotL + 0.65f) / 1.65f, 0.0f, 1.0f);
                        float sssEnergy = sss * (0.28f + 0.72f * wrapSss) * (0.35f + 0.65f * shadow) * (0.55f + 0.45f * backLit);
                        sssContrib = gb.sssColor[idx] * albedo * sssEnergy * 1.45f * aoSoft;
                    }

                    // Secondary cool twilight fill light (upper-right)
                    float fillDiff = clampf((dot(N, L.fillDir) + 0.35f) / 1.35f, 0.0f, 1.0f);
                    Vec3 fillContrib = albedo * L.fillColor * (L.fillIntensity * fillDiff * aoSoft);

                    // Hemisphere sky/ground ambient modulated by multi-scale AO
                    // Preserves true obsidian-black cavities while keeping shadowed walls silky mauve-plum
                    float hemi = clampf(N.y * 0.5f + 0.5f, 0.0f, 1.0f);
                    Vec3 ambColor = lerp(L.groundColor, L.skyColor, hemi);
                    float albLum = albedo.x * 0.2126f + albedo.y * 0.7152f + albedo.z * 0.0722f;
                    Vec3 ambAlbedo = lerp(albedo, Vec3(albLum), 0.34f);
                    Vec3 ambContrib = ambAlbedo * ambColor * (L.ambientIntensity * ao);

                    // Grazing rim light catching crisp prism tips
                    float fresnel = std::pow(1.0f - clampf(dot(N, V), 0.0f, 1.0f), 2.8f);
                    float rimDirGate = clampf(dot(N, L.keyDir) * 0.45f + 0.65f, 0.15f, 1.0f);
                    Vec3 rimContrib = lerp(albedo, L.rimColor, 0.62f) * (fresnel * L.rimIntensity * rimDirGate * (0.35f + 0.65f * shadow) * aoSoft);

                    // Subtle micro-facet edge crispness (detects 1px normal/depth ridge transitions for hyper-real micro-detail!)
                    float edgePop = 0.0f;
                    if (x > 0 && x + 1 < W && y > 0 && y + 1 < H) {
                        const Vec3& nL = gb.normal[idx - 1];
                        const Vec3& nU = gb.normal[idx - W];
                        float nDiff = (1.0f - clampf(dot(N, nL), 0.0f, 1.0f)) + (1.0f - clampf(dot(N, nU), 0.0f, 1.0f));
                        float dDiff = std::max(0.0f, gb.depth[idx - 1] - gb.depth[idx]) + std::max(0.0f, gb.depth[idx - W] - gb.depth[idx]);
                        edgePop = clampf(nDiff * 0.14f + dDiff * 14.0f, 0.0f, 0.24f) * ao * (0.35f + 0.65f * shadow);
                    }
                    Vec3 edgeContrib = lerp(albedo, L.keyColor, 0.35f) * edgePop;

                    // Emissive inner glow (for hot crimson-orange bloom cores)
                    Vec3 emisContrib = albedo * gb.emissive[idx];

                    Vec3 col = keyContrib + sssContrib + fillContrib + ambContrib + rimContrib + edgeContrib + emisContrib;

                    // Atmospheric plum depth haze for far canyon layers
                    float camDist = length(camPos - P);
                    if (camDist > L.fogStart && L.fogDensity > 0.0f) {
                        float fogAmt = 1.0f - std::exp(-(camDist - L.fogStart) * L.fogDensity);
                        col = lerp(col, L.fogColor, clampf(fogAmt, 0.0f, 0.85f));
                    }

                    hdr[idx] = col;
                }
            }
        });
    }
    for (auto& w : workers) w.join();
    workers.clear();

    // 6. Linear SSAA downsample + filmic tone mapping + color grading -> sRGB
    RenderResult res;
    res.width = outW;
    res.height = outH;
    res.rgb.resize(static_cast<size_t>(outW) * static_cast<size_t>(outH) * 3);

    float invSamples = 1.0f / static_cast<float>(ssaa * ssaa);
    std::atomic<int> nextOutRow{0};
    for (int t = 0; t < numThreads; ++t) {
        workers.emplace_back([&]() {
            while (true) {
                int oy = nextOutRow.fetch_add(1);
                if (oy >= outH) break;
                for (int ox = 0; ox < outW; ++ox) {
                    Vec3 accum(0.0f);
                    for (int sy = 0; sy < ssaa; ++sy) {
                        size_t rOff = static_cast<size_t>(oy * ssaa + sy) * W + static_cast<size_t>(ox * ssaa);
                        for (int sx = 0; sx < ssaa; ++sx) {
                            accum += hdr[rOff + sx];
                        }
                    }
                    Vec3 lin = accum * invSamples * L.exposure;

                    // ACES filmic tone map
                    Vec3 mapped = acesFilm(lin);

                    // Saturation adjustment in linear/tonemapped space
                    float lum = mapped.x * 0.2126f + mapped.y * 0.7152f + mapped.z * 0.0722f;
                    mapped = lerp(Vec3(lum), mapped, L.saturation);

                    // Convert to sRGB + gentle S-curve contrast
                    Vec3 srgb = linearToSrgb(clamp(mapped, 0.0f, 1.0f));
                    if (std::fabs(L.contrast - 1.0f) > 1e-4f) {
                        srgb = clamp((srgb - Vec3(0.5f)) * L.contrast + Vec3(0.5f), 0.0f, 1.0f);
                    }

                    size_t dst = (static_cast<size_t>(oy) * outW + ox) * 3;
                    res.rgb[dst + 0] = static_cast<uint8_t>(clampf(srgb.x * 255.0f + 0.5f, 0.0f, 255.0f));
                    res.rgb[dst + 1] = static_cast<uint8_t>(clampf(srgb.y * 255.0f + 0.5f, 0.0f, 255.0f));
                    res.rgb[dst + 2] = static_cast<uint8_t>(clampf(srgb.z * 255.0f + 0.5f, 0.0f, 255.0f));
                }
            }
        });
    }
    for (auto& w : workers) w.join();

    auto t4 = std::chrono::steady_clock::now();
    auto ms = [](auto a, auto b) {
        return std::chrono::duration<double, std::milli>(b - a).count();
    };
    std::cout << "[ray-render] Prisms=" << prisms.size()
              << " | Res=" << outW << "x" << outH << " (SSAA " << ssaa << "x)"
              << " | Raster=" << static_cast<int>(ms(t0, t1)) << "ms"
              << " Shadow=" << static_cast<int>(ms(t1, t2)) << "ms"
              << " AO=" << static_cast<int>(ms(t2, t3)) << "ms"
              << " Shade=" << static_cast<int>(ms(t3, t4)) << "ms"
              << " Total=" << static_cast<int>(ms(t0, t4)) << "ms\n";

    return res;
}

} // namespace ray

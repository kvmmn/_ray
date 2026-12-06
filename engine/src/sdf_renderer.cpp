#include "sdf_renderer.hpp"
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <iostream>
#include <limits>
#include <thread>
#include <vector>

namespace ray {

namespace {

constexpr int TILE_SIZE = 32;

inline float smoothQuant(float x, float edge = 0.16f) {
    float fl = std::floor(x);
    float fr = x - fl;
    return fl + smoothstep(0.5f - edge, 0.5f + edge, fr);
}

inline float hash1(float n, uint32_t seed) {
    int ni = static_cast<int>(std::floor(n));
    return hash3f(ni, 17, 31, seed);
}

inline float hash2(int ix, int iz, uint32_t seed) {
    return hash3f(ix, 0, iz, seed);
}

inline float fbm1D(float x, int octaves, uint32_t seed) {
    return fbm3D(x, 0.37f, 1.13f, octaves, seed);
}

inline float ridged2D(float x, float z, int octaves, uint32_t seed) {
    return ridged3D(x, 0.41f, z, octaves, seed);
}

inline float sdBox(const Vec3& p, const Vec3& b) {
    Vec3 q = {std::fabs(p.x) - b.x, std::fabs(p.y) - b.y, std::fabs(p.z) - b.z};
    Vec3 qp = {std::max(q.x, 0.0f), std::max(q.y, 0.0f), std::max(q.z, 0.0f)};
    return length(qp) + std::min(std::max(q.x, std::max(q.y, q.z)), 0.0f);
}

inline float smax(float a, float b, float k) {
    if (k <= 1e-5f) return std::max(a, b);
    float h = clampf(0.5f + 0.5f * (a - b) / k, 0.0f, 1.0f);
    return lerpf(b, a, h) + k * h * (1.0f - h);
}

struct HitMat {
    Vec3 albedo = {0.2f, 0.1f, 0.2f};
    Vec3 sssColor = {0.6f, 0.08f, 0.15f};
    float subsurface = 0.0f;
    float roughness = 0.6f;
    float cavity = 1.0f;
    float emissive = 0.0f;
};

struct DistSample {
    float d = 1e6f;
    int objIdx = -1;
};

// Precomputed fast SDF scene objects
enum class ObjKind { Citadel, StrataWall, VoxelShelf, CoralFan, CoralMound };

struct SDFObject {
    ObjKind kind = ObjKind::CoralFan;
    uint32_t seed = 1;
    bool castsShadow = true;

    // World bounding sphere for ultra-fast tile + ray culling
    Vec3 bCenter;
    float bRadius = 1.0f;

    // Local orthonormal frame
    Vec3 origin;
    Vec3 axisX;
    Vec3 axisY;
    Vec3 axisZ;

    // Color ramps
    const ColorRamp* ramp = nullptr;
    const ColorRamp* ramp2 = nullptr;

    // Parameters (reused cleanly across kinds)
    float radius = 1.0f;
    Vec2 scaleXY = {1.0f, 1.0f};
    float cupDepth = 0.45f;
    int tierCount = 5;
    float lobeFreq = 5.0f;
    float lobeAmp = 0.18f;
    float subLobeFreq = 16.0f;
    float subLobeAmp = 0.08f;
    float ribFreq = 90.0f;
    float ribAmp = 0.08f;
    float tipJitter = 0.02f;
    float arcStart = 0.0f;
    float arcEnd = TWO_PI;
    float minPhi = 0.35f;
    float maxPhi = 1.52f;
    float cavityRadius = 0.18f;
    float cavityDarkness = 0.92f;
    float innerBoost = 0.0f;
    bool hasSideTint = false;
    Vec3 sideTintColor;
    Vec3 sideTintDir;
    float sideTintStrength = 0.0f;

    // Citadel / Wall / Shelf fields
    float widthRight = 3.0f;
    float widthLeft = 2.5f;
    float upperHeight = 1.5f;
    float lowerDepth = 2.4f;
    float corniceY = 0.0f;
    float slopeRight = -0.25f;
    float slopeLeft = 0.05f;
    float strataFreq = 32.0f;
    float columnScale = 0.04f;
    float encrustStrength = 0.45f;
    bool hasLeftWing = false;
    Vec3 leftWingOffset;
    Vec3 leftWingSize;
    float wallLen = 3.0f;
    float heightEnd = 2.0f;
    float reliefDepth = 0.5f;
    float baseSlopeY = 0.0f;
    float noiseScale = 1.5f;
    float depthSpan = 1.5f;
    Vec3 voxelSize = {0.14f, 0.024f, 0.08f};
};

// -----------------------------------------------------------------------------
// 1. Unified Seamless 3D Architectural Fractal Citadel SDF
//    (Exact 90-deg strata corner + glowing cornice + surreal fractal spires
//     + 100% solid vertical basalt micro-column buttresses underneath!)
// -----------------------------------------------------------------------------
inline float evalCitadelSDF(const SDFObject& o, const Vec3& p, HitMat* matOut) {
    // Transform world p to rotated citadel frame centered at the sharp 90-deg prow corner
    Vec3 d = p - o.origin;
    Vec3 q = {dot(d, o.axisX), dot(d, o.axisY), dot(d, o.axisZ)};

    // Perspective-sloped architectural bedding coordinate:
    // At the 90-deg prow corner (q.x=0, q.z=0), yBed == q.y (100% seamless wrap around the corner!).
    // Along right face (q.x > 0), strata & cornice slope cleanly down-right (~20 deg);
    // Along shadowed left face (q.z < 0), strata & cornice slope cleanly down-left into the alcove!
    float bedSlope = o.slopeRight * std::max(0.0f, q.x) + o.slopeLeft * std::max(0.0f, -q.z);
    float corniceLocalY = o.corniceY + bedSlope + 0.03f * fbm3D(q.x * 1.4f, 0.2f, q.z * 1.4f, 2, o.seed + 11);
    float yBed = q.y - bedSlope;

    // Main prow monolith occupies x in [0, widthRight], z in [-widthLeft, 0]
    float aboveCornice = std::max(0.0f, q.y - corniceLocalY);
    float cragTop = ridged2D(q.x * 1.25f, q.z * 1.25f, 3, o.seed + 41) * 0.62f
                  + ridged2D(q.x * 4.2f,  q.z * 4.2f,  2, o.seed + 67) * 0.22f;
    // Sharp pyramidal prow peak near (q.x ~ 0.15, q.z ~ -0.15), tapering organically down-right & left!
    float prowPeak = 0.58f * std::exp(-((q.x - 0.15f) * (q.x - 0.15f) + (q.z + 0.15f) * (q.z + 0.15f)) * 0.42f);
    float localTopY = corniceLocalY + o.upperHeight * 0.72f + prowPeak + cragTop - 0.25f;

    // Stepped terraced ziggurat setback above the cornice
    float setback = aboveCornice * 0.46f;
    float stepSetback = std::floor(aboveCornice * 3.8f) * 0.072f;
    float totalSetback = lerpf(setback, stepSetback, 0.45f);

    Vec3 mainCenter = {
        o.widthRight * 0.5f + totalSetback * 0.5f,
        (localTopY - o.lowerDepth) * 0.5f,
        -o.widthLeft * 0.5f - totalSetback * 0.5f
    };
    Vec3 mainHalf = {
        std::max(0.15f, o.widthRight * 0.5f - totalSetback * 0.5f),
        std::max(0.20f, (localTopY + o.lowerDepth) * 0.5f),
        std::max(0.15f, o.widthLeft * 0.5f - totalSetback * 0.5f)
    };
    float baseDist = sdBox(q - mainCenter, mainHalf);

    // Secondary left wing promontory sitting behind-left, angled with the same architectural slope,
    // carving the deep shadowed 90-deg alcove & crowned with surreal fractal spires!
    if (o.hasLeftWing) {
        Vec3 wc = o.leftWingOffset;
        Vec3 ws = o.leftWingSize * 0.5f;
        float wingSlope = o.slopeRight * (q.x - wc.x);
        float wingTop = wc.y + wingSlope + ws.y * 0.90f
                      + ridged2D(q.x * 2.1f, q.z * 2.1f, 3, o.seed + 91) * 0.65f
                      + ridged2D(q.x * 6.5f, q.z * 6.5f, 2, o.seed + 107) * 0.22f;
        Vec3 wCenter = {wc.x, (wingTop - o.lowerDepth) * 0.5f, wc.z};
        Vec3 wHalf   = {ws.x, std::max(0.2f, (wingTop + o.lowerDepth) * 0.5f), ws.z};
        float wingDist = sdBox(q - wCenter, wHalf);
        baseDist = std::min(baseDist, wingDist);
    }

    // Fast skip when far from cliff surface
    if (baseDist > 0.65f) {
        return baseDist - 0.30f;
    }

    // Smooth blend between upper horizontal strata zone (1.0) and lower vertical basalt column zone (0.0)
    float upperMask = smoothstep(corniceLocalY - 0.10f, corniceLocalY + 0.05f, q.y);
    float lowerMask = 1.0f - upperMask;

    // --- UPPER ZONE: Razor-sharp continuous horizontal micro-strata wrapping the 90-deg corner! ---
    float strataMacro = fbm1D(yBed * o.strataFreq * 0.48f, 3, o.seed + 13);
    float strataMid   = std::sin(yBed * o.strataFreq * 3.8f + strataMacro * 2.6f);
    float strataMicro = std::sin(yBed * o.strataFreq * 9.8f);
    float strataDisp  = (strataMacro * 0.045f + strataMid * 0.018f + strataMicro * 0.008f);

    // Prominent glowing architectural cornice ledge wrapping BOTH faces of the 90-deg corner!
    float dCorn = (q.y - corniceLocalY) / 0.072f;
    float corniceBump = 0.165f * std::exp(-dCorn * dCorn);

    // Surreal hyper-real fractal mineral encrustations (2-scale quantized cubic ridged spires & coral stone foam!)
    float qx1 = smoothQuant(q.x / 0.068f, 0.14f) * 0.068f;
    float qy1 = smoothQuant(yBed / 0.056f, 0.14f) * 0.056f;
    float qz1 = smoothQuant(q.z / 0.068f, 0.14f) * 0.068f;
    float fracMeso = ridged3D(qx1 * 5.6f, qy1 * 5.6f, qz1 * 5.6f, 3, o.seed + 137);

    float qx2 = smoothQuant(q.x / 0.026f, 0.15f) * 0.026f;
    float qz2 = smoothQuant(q.z / 0.026f, 0.15f) * 0.026f;
    float fracMicro = ridged3D(qx2 * 14.0f, yBed * 10.0f, qz2 * 14.0f, 2, o.seed + 193);

    float cragMask = smoothstep(corniceLocalY - 0.04f, corniceLocalY + 0.28f, q.y);
    float encrustDisp = (fracMeso * 0.18f + fracMicro * 0.058f) * o.encrustStrength * (0.30f + 0.70f * cragMask);
    float upperDisp = strataDisp + corniceBump + encrustDisp;

    // --- LOWER ZONE: 100% Solid Sculpted 3D Terraced Basalt Organ-Pipe Buttress Mountains! ---
    // Dramatic bulbous protruding vertical rock piers + deep vertical shadowed ravines
    float pierMacro = ridged2D(q.x * 1.45f + 0.3f, q.z * 1.45f - 0.2f, 3, o.seed + 223);
    float pierSub   = ridged2D(q.x * 4.0f,  q.z * 4.0f,  2, o.seed + 257);

    // Tight interlocking vertical square micro-columns (razor-sharp vertical shafts + chiseled stepped tops!)
    float cs = std::max(0.016f, o.columnScale);
    int ix = static_cast<int>(std::floor(q.x / cs));
    int iz = static_cast<int>(std::floor(q.z / cs));
    float colRand = hash2(ix, iz, o.seed + 307);

    float colCellEdgeX = std::fabs((q.x / cs - std::floor(q.x / cs)) - 0.5f);
    float colCellEdgeZ = std::fabs((q.z / cs - std::floor(q.z / cs)) - 0.5f);
    float colGroove = smoothstep(0.32f, 0.50f, std::max(colCellEdgeX, colCellEdgeZ));

    // Columns step boldly outward & downward into tiered rocky organ-pipe buttress mountains!
    // Prominent stepped horizontal terraces on the column clusters expose bright sunlit square caps!
    float downDepth = std::max(0.0f, corniceLocalY - q.y);
    float stepField = downDepth * 3.1f + pierMacro * 2.4f + colRand * 0.95f;
    float colTier = smoothQuant(stepField, 0.11f);
    float capHighlight = smoothstep(0.72f, 0.96f, stepField - std::floor(stepField));
    float colProtrude = (pierMacro * 0.62f + pierSub * 0.24f + colRand * 0.11f)
                      + (colTier * 0.18f)
                      - colGroove * 0.044f;

    // Subtle horizontal fracture joints breaking columns into surreal faceted mineral blocks
    float jointGroove = smoothstep(0.92f, 0.99f, std::fabs(std::sin(q.y * 9.5f + colRand * 6.28f)));
    colProtrude -= jointGroove * 0.020f;

    float totalDisp = upperMask * upperDisp + lowerMask * colProtrude;
    float finalD = (baseDist - totalDisp) * 0.40f;

    if (matOut) {
        const ColorRamp& rStrata = *o.ramp;
        const ColorRamp& rCol = o.ramp2 ? *o.ramp2 : *o.ramp;

        // Upper strata: rich dark plum-obsidian beds + brilliant glowing rose-pink cornice & fractal ridge crests!
        float sTone = clampf(0.24f + strataMacro * 0.24f + strataMid * 0.14f
                           + corniceBump * 5.2f + fracMeso * 0.44f * cragMask + fracMicro * 0.16f, 0.04f, 0.99f);
        Vec3 cStrata = rStrata.sample(sTone);

        // Lower basalt columns: deep plum gorges + luminous mauve-rose sunlit buttress piers & flat chiseled caps!
        float cTone = clampf(0.26f + pierMacro * 0.54f + pierSub * 0.24f + colRand * 0.22f
                           + capHighlight * 0.26f - colGroove * 0.30f, 0.05f, 0.99f);
        Vec3 cCols = rCol.sample(cTone);

        matOut->albedo     = lerp(cCols, cStrata, upperMask);
        matOut->sssColor   = lerp(rCol.subsurfaceColor, rStrata.subsurfaceColor, upperMask);
        matOut->subsurface = lerpf(rCol.subsurface, rStrata.subsurface, upperMask);
        matOut->roughness  = lerpf(rCol.roughness, rStrata.roughness, upperMask);
        float microCav = lerpf(clampf(0.96f - colGroove * 0.48f - jointGroove * 0.26f + capHighlight * 0.14f, 0.22f, 1.0f),
                               clampf(0.62f + strataMid * 0.26f + corniceBump * 2.8f + fracMeso * 0.24f, 0.22f, 1.0f),
                               upperMask);
        matOut->cavity     = clampf(microCav, 0.16f, 1.0f);
        matOut->emissive   = 0.0f;
    }

    return finalD;
}

// -----------------------------------------------------------------------------
// 2. Continuous Canyon Strata Wall + Vertical Column Base SDF
// -----------------------------------------------------------------------------
inline float evalStrataWallSDF(const SDFObject& o, const Vec3& p, HitMat* matOut) {
    Vec3 d = p - o.origin;
    Vec3 q = {dot(d, o.axisX), dot(d, o.axisY), dot(d, o.axisZ)};

    float uNorm = clampf(q.x / std::max(0.1f, o.wallLen) + 0.5f, 0.0f, 1.0f);
    float localH = lerpf(o.upperHeight, o.heightEnd, uNorm);
    float topCrag = ridged2D(q.x * 0.85f * o.noiseScale, 0.5f, 3, o.seed + 41) * 0.45f;
    Vec3 halfExt = {o.wallLen * 0.52f, (localH + topCrag) * 0.5f, 0.45f};
    float baseDist = sdBox(q - Vec3(0.0f, topCrag * 0.25f, -0.35f), halfExt);
    if (baseDist > 0.60f) return baseDist - 0.32f;

    // Sloped sedimentary bedding coordinate
    float yBed = q.y - q.x * o.baseSlopeY;
    float sMacro = fbm1D(yBed * 11.0f, 3, o.seed + 13);
    float sMid   = std::sin(yBed * 44.0f + sMacro * 2.4f);
    float sMicro = std::sin(yBed * 115.0f);
    float crag   = ridged3D(q.x * 1.1f * o.noiseScale, yBed * 1.1f * o.noiseScale, 0.3f, 3, o.seed + 89);

    // Lower section transitions smoothly into vertical canyon basalt columns
    float colMask = smoothstep(-localH * 0.10f, -localH * 0.28f, q.y);
    float cs = 0.055f;
    float cx = q.x / cs;
    float colGroove = smoothstep(0.36f, 0.50f, std::fabs((cx - std::floor(cx)) - 0.5f));
    float colRand = hash1(cx, o.seed + 151);

    float strataDisp = sMacro * 0.08f + sMid * 0.025f + sMicro * 0.010f + crag * o.reliefDepth * 0.42f;
    float colDisp    = crag * o.reliefDepth * 0.45f + colRand * 0.06f - colGroove * 0.032f;

    float disp = lerpf(strataDisp, colDisp, colMask);
    float finalD = (baseDist - disp) * 0.48f;

    if (matOut) {
        const ColorRamp& r = *o.ramp;
        float tone = clampf(0.22f + crag * 0.42f + sMacro * 0.22f + sMid * 0.12f - colMask * colGroove * 0.25f, 0.02f, 0.96f);
        matOut->albedo     = r.sample(tone);
        matOut->sssColor   = r.subsurfaceColor;
        matOut->subsurface = r.subsurface;
        matOut->roughness  = r.roughness;
        matOut->cavity     = clampf(0.55f + (1.0f - colMask) * sMid * 0.26f - colMask * colGroove * 0.45f + crag * 0.22f, 0.14f, 1.0f);
        matOut->emissive   = 0.0f;
    }
    return finalD;
}

// -----------------------------------------------------------------------------
// 3. Solid Zero-Gap Continuous Volumetric Radial Fluted Coral Fan SDF!
//    Cylindrical-bowl formulation (rho, theta, lz):
//    - Bold scalloped concentric ruffled chrysanthemum tiers
//    - Razor-sharp quantized radial crystal-prism flutes radiating from core to rim
//    - Deep velvety obsidian concave amphitheater cavity
//    - 100% solid watertight volume with zero comb gaps & zero sphere artifacts!
// -----------------------------------------------------------------------------
inline float evalCoralFanSDF(const SDFObject& o, const Vec3& p, HitMat* matOut) {
    Vec3 d = p - o.origin;
    float lx = dot(d, o.axisX) / o.scaleXY.x;
    float ly = dot(d, o.axisY) / o.scaleXY.y;
    float lz = dot(d, o.axisZ);

    float r3 = std::sqrt(lx * lx + ly * ly + lz * lz);
    float minScale = std::min(o.scaleXY.x, o.scaleXY.y);
    // Safe bounding-sphere early-out (always returns >= 0.12 so never falsely triggers hitEps!)
    if (r3 > o.radius * 1.48f) {
        return (r3 - o.radius * 1.32f) * minScale;
    }

    float rho = std::sqrt(lx * lx + ly * ly);
    float theta = (rho > 1e-5f) ? std::atan2(ly, lx) : 0.0f;
    float ct = std::cos(theta);
    float st = std::sin(theta);

    // 1. Bold scalloped chrysanthemum outer silhouette (macro lobes + ruffled sub-lobes)
    float warp = fbm3D(ct * 1.45f, st * 1.45f, 0.4f, 3, o.seed + 19);
    float arch = std::fabs(std::sin(theta * 0.5f * o.lobeFreq + warp * 0.78f));
    float macroLobe = (std::pow(arch, 0.50f) * 2.0f - 1.0f) * 0.72f + warp * 0.28f;

    float subArch = std::fabs(std::sin(theta * 0.5f * o.subLobeFreq + warp * 1.45f));
    float subLobe = (std::pow(subArch, 0.66f) * 2.0f - 1.0f) * 0.58f
                  + fbm3D(ct * 3.8f, st * 3.8f, 1.3f, 2, o.seed + 53) * 0.42f;

    // 2. Silky hair-thin quantized radial crystal-prism fluting (220..560 fine interlocking strands!)
    float ribN = std::clamp(o.ribFreq * 4.4f, 160.0f, 560.0f);
    float ribCoord = (theta + PI) * (ribN / TWO_PI);
    float ribCell = std::floor(ribCoord);
    float ribFr   = ribCoord - ribCell;
    float prismGroove = smoothstep(0.32f, 0.50f, std::fabs(ribFr - 0.5f));
    float prismRand   = hash1(ribCell, o.seed + 109) * 2.0f - 1.0f;

    // Coherent sweeping radial flute bundles (adjacent 5-8 fine strands form sculpted petal ribs!)
    float ribBundle = fbm3D(ct * o.ribFreq * 0.15f, st * o.ribFreq * 0.15f, 0.8f, 3, o.seed + 163);
    float ribFine   = std::sin(theta * o.ribFreq * 1.35f + ribBundle * 2.2f);
    float ribMicro  = std::sin(theta * ribN * 1.5f + warp * 4.0f);

    // Outer scalloped + silky micro-serrated fan radius R_outer(theta) (smooth petal arches + fine crystal teeth!)
    float outerMod = 1.0f
        + macroLobe * o.lobeAmp
        + subLobe * (o.subLobeAmp * 0.62f)
        + ribBundle * (o.ribAmp * 0.58f)
        + ribFine * (o.ribAmp * 0.14f)
        + prismRand * (o.tipJitter * 0.85f + 0.008f);
    float rOuter = std::max(0.10f, o.radius * outerMod);

    // Normalized radial progress uR in [0 (obsidian center) .. 1 (outer crown tips)]
    float uR = clampf(rho / rOuter, 0.0f, 1.25f);

    // 3. Concentric Stepped Ruffled Petal Tiers (4..7 bold amphitheater rings!)
    float tierN = static_cast<float>(std::max(2, o.tierCount));
    float tierWarp = fbm3D(ct * 2.6f, st * 2.6f, uR * 3.8f, 2, o.seed + 233) * 0.32f
                   + std::sin(theta * (o.lobeFreq * 1.35f) + warp * 2.2f) * 0.16f;
    float tCoord = std::max(0.0f, uR * tierN + tierWarp);
    float tIdx   = std::floor(tCoord);
    float tFrac  = tCoord - tIdx;
    float tNorm  = clampf((tIdx + 0.5f) / tierN, 0.0f, 1.0f);

    // Sculpted ruffled petal wave profile: rises smoothly toward each tier's outer crest, drops crisply behind it!
    float tierCrest = smoothstep(0.05f, 0.74f, tFrac) * (1.0f - smoothstep(0.86f, 1.0f, tFrac) * 0.52f);
    float tierStepH = (tierCrest * 0.115f + (1.0f - tNorm) * 0.055f) * o.radius;

    // 4. Concave Amphitheater Bowl Depth Profile zSurface(rho, theta)
    float cavMask = smoothstep(o.cavityRadius * 0.35f, o.cavityRadius * 1.45f, uR);
    float bowlBase = lerpf(-o.cupDepth * o.radius * 0.95f,
                            o.radius * (0.28f * std::sin(clampf(uR, 0.0f, 1.0f) * PI * 0.85f) - 0.18f * uR * uR),
                            cavMask);

    // Fine silky 3D radial fluted height relief (continuous parallel strands with subtle crisp shadow grooves!)
    float fluteRelief = (ribBundle * 0.088f + ribFine * 0.024f + ribMicro * 0.008f
                       + prismRand * 0.011f - prismGroove * 0.020f)
                      * o.radius * (0.38f + 0.62f * uR) * cavMask;

    float zFront = bowlBase + tierStepH * cavMask + fluteRelief;
    float zBack  = -o.radius * (0.42f + o.cupDepth * 0.55f);

    // Smoothly beveled solid intersection of front fluted face, serrated outer rim, and solid back
    float dFront = lz - zFront;
    float dRim   = rho - (rOuter - prismGroove * 0.014f * o.radius);
    float dBack  = zBack - lz;

    float dSolid = std::max(smax(dFront, dRim, 0.030f * o.radius), dBack);
    float finalD = dSolid * minScale * 0.42f;

    if (matOut) {
        const ColorRamp& ramp = *o.ramp;

        // Concentric color ramp: deep obsidian core -> glowing crimson inner ruffles -> dusty rose crown!
        float colU = clampf(
            uR * 0.72f + tNorm * 0.18f + tierCrest * 0.10f
            + macroLobe * 0.05f + ribBundle * 0.07f - (1.0f - cavMask) * 0.50f,
            0.0f, 1.0f
        );
        Vec3 col = ramp.sample(colU);

        // Silky fine-strand radial striation shading (crisp fibrous coral detail!)
        float fluteShade = clampf(
            0.88f + ribBundle * 0.26f + ribFine * 0.16f + ribMicro * 0.08f + prismRand * 0.09f
            - prismGroove * 0.34f + tierCrest * 0.18f,
            0.34f, 1.28f
        );
        col *= fluteShade;

        // Optional directional flank tint (sunlit pale blush left rim or cool slate-lavender right flank!)
        if (o.hasSideTint && o.sideTintStrength > 0.001f) {
            Vec3 wDir = normalize(d);
            float align = clampf(dot(wDir, o.sideTintDir) * 0.5f + 0.5f, 0.0f, 1.0f);
            float mask = smoothstep(0.42f, 0.90f, align) * smoothstep(0.28f, 0.85f, uR);
            col = lerp(col, o.sideTintColor * fluteShade, mask * o.sideTintStrength);
        }

        // Deep velvety obsidian cavity + tier-overlap crevice darkening + fine radial groove AO
        float coreCav = lerpf(1.0f - o.cavityDarkness * 0.92f, 1.0f, smoothstep(0.08f, 0.46f, uR) * cavMask);
        float tierCrevice = clampf(0.44f + 0.56f * smoothstep(0.0f, 0.36f, tFrac), 0.38f, 1.0f);
        float grooveCav = clampf(1.0f - prismGroove * 0.36f + ribBundle * 0.14f, 0.34f, 1.0f);

        matOut->albedo     = col;
        matOut->sssColor   = ramp.subsurfaceColor;
        matOut->subsurface = ramp.subsurface * cavMask;
        matOut->roughness  = ramp.roughness;
        matOut->cavity     = clampf(coreCav * tierCrevice * grooveCav, 0.03f, 1.0f);
        matOut->emissive   = (o.innerBoost > 0.0f) ? (o.innerBoost * smoothstep(0.85f, 0.18f, uR) * cavMask * 0.35f) : 0.0f;
    }

    return finalD;
}

// -----------------------------------------------------------------------------
// 4. Solid 3D Ridged Multifractal Coral Mountain Mound SDF (Dark Indigo Peaks!)
// -----------------------------------------------------------------------------
inline float evalCoralMoundSDF(const SDFObject& o, const Vec3& p, HitMat* matOut) {
    Vec3 d = p - o.origin;
    float lx = dot(d, o.axisX) / o.scaleXY.x;
    float ly = dot(d, o.axisY) / o.scaleXY.y;
    float lz = dot(d, o.axisZ);

    float minScale = std::min(o.scaleXY.x, o.scaleXY.y);
    // Asymmetric conical mound (narrower peak toward +ly, broader shaggy base toward -ly)
    float coneTaper = lerpf(1.12f, 0.62f, smoothstep(-o.radius * 0.6f, o.radius * 0.85f, ly));
    Vec3 qs = {lx / coneTaper, ly, lz * 1.15f};
    float r = length(qs);
    // Safe bounding-sphere early-out (always returns >= 0.12 so never falsely hits!)
    if (r > o.radius * 1.48f) return (r - o.radius * 1.30f) * minScale * 0.65f;

    // 4-octave rocky ridged coral humps + fine quantized nodular micro-flutes!
    float warp = fbm3D(lx * 1.4f, ly * 1.4f, lz * 1.4f, 2, o.seed + 13);
    float macroHump = ridged3D(lx * 1.9f + warp * 0.4f, ly * 1.9f, lz * 1.9f, 3, o.seed + 37);
    float mesoTuft  = ridged3D(lx * 5.8f, ly * 5.8f, lz * 5.8f, 3, o.seed + 83);

    // High-frequency quantized radial coral micro-bristles carved into the solid mound!
    float qx = smoothQuant(lx / 0.045f, 0.16f) * 0.045f;
    float qy = smoothQuant(ly / 0.045f, 0.16f) * 0.045f;
    float qz = smoothQuant(lz / 0.045f, 0.16f) * 0.045f;
    float microCoral = ridged3D(qx * 16.0f, qy * 16.0f, qz * 16.0f, 2, o.seed + 149);

    float disp = (macroHump - 0.35f) * o.radius * 0.34f
               + (mesoTuft  - 0.45f) * o.radius * 0.14f
               + (microCoral - 0.5f) * o.radius * 0.055f;

    float finalD = (r - o.radius * 0.86f - disp) * minScale * 0.38f;

    if (matOut) {
        const ColorRamp& ramp = *o.ramp;
        float hTone = clampf(0.10f + macroHump * 0.44f + mesoTuft * 0.28f + microCoral * 0.20f, 0.02f, 0.96f);
        Vec3 col = ramp.sample(hTone);

        // Occasional subtle deep-ruby coral polyps nestled in dark valleys (just like crop2!)
        if (macroHump < 0.30f && mesoTuft > 0.64f) {
            float rubyMix = smoothstep(0.64f, 0.85f, mesoTuft) * 0.65f;
            col = lerp(col, hexToLinear("#6d0e24"), rubyMix);
        }

        matOut->albedo     = col;
        matOut->sssColor   = ramp.subsurfaceColor;
        matOut->subsurface = ramp.subsurface;
        matOut->roughness  = ramp.roughness;
        matOut->cavity     = clampf(0.22f + macroHump * 0.48f + microCoral * 0.30f, 0.08f, 1.0f);
        matOut->emissive   = 0.0f;
    }

    return finalD;
}

// -----------------------------------------------------------------------------
// 5. Solid 3-Scale Stepped Architectural Slate Voxel Terrace SDF (ZERO gaps!)
// -----------------------------------------------------------------------------
inline float evalVoxelShelfSDF(const SDFObject& o, const Vec3& p, HitMat* matOut) {
    Vec3 d = p - o.origin;
    Vec3 q = {dot(d, o.axisX), dot(d, o.axisY), dot(d, o.axisZ)}; // X=along ridge, Y=up, Z=depth

    // Solid bedrock slab bounding box extending deep downward so there are ZERO bottom voids!
    Vec3 boxCenter = {0.0f, -0.85f, 0.0f};
    Vec3 boxHalf   = {o.wallLen * 0.54f, 0.85f + o.upperHeight, o.depthSpan * 0.54f};
    float roughBox = sdBox(q - boxCenter, boxHalf);
    if (roughBox > 0.45f) return roughBox - 0.22f;

    // 3 nested quantized architectural stair scales (macro terraces -> meso slate blocks -> micro cubes!)
    float vx1 = o.voxelSize.x * 1.45f, vz1 = o.voxelSize.z * 1.45f;
    float vx2 = o.voxelSize.x * 0.68f, vz2 = o.voxelSize.z * 0.68f;
    float vx3 = o.voxelSize.x * 0.30f, vz3 = o.voxelSize.z * 0.30f;

    float qx1 = smoothQuant(q.x / vx1, 0.14f) * vx1;
    float qz1 = smoothQuant(q.z / vz1, 0.14f) * vz1;
    float h1 = ridged2D(qx1 * 0.85f * o.noiseScale, qz1 * 0.85f * o.noiseScale, 3, o.seed + 17);
    h1 = std::floor(h1 * 7.0f) / 7.0f;

    float qx2 = smoothQuant(q.x / vx2, 0.14f) * vx2;
    float qz2 = smoothQuant(q.z / vz2, 0.14f) * vz2;
    float h2 = ridged2D(qx2 * 2.2f * o.noiseScale, qz2 * 2.2f * o.noiseScale, 2, o.seed + 59);
    h2 = std::floor(h2 * 5.0f) / 5.0f;

    float qx3 = smoothQuant(q.x / vx3, 0.16f) * vx3;
    float qz3 = smoothQuant(q.z / vz3, 0.16f) * vz3;
    float h3 = ridged2D(qx3 * 5.5f * o.noiseScale, qz3 * 5.5f * o.noiseScale, 2, o.seed + 113);

    // Smooth envelope along depth Z so front/back blend organically into the reef floor
    float zEnv = clampf(1.0f - std::pow(std::fabs(q.z) / (o.depthSpan * 0.56f), 2.4f), 0.15f, 1.0f);
    float surfY = (h1 * 0.66f + h2 * 0.24f + h3 * 0.10f) * o.upperHeight * zEnv - 0.15f;

    // Fine horizontal stacked slate-plate grooves carved into every vertical stair riser!
    float plateGroove = std::sin(q.y / std::max(0.008f, o.voxelSize.y) * TWO_PI);
    float plateDisp = plateGroove * 0.008f;

    // Intersect terrain heightfield with horizontal X/Z footprint box
    float dHeight = q.y - surfY;
    float dFootprint = std::max(std::fabs(q.x) - o.wallLen * 0.52f, std::fabs(q.z) - o.depthSpan * 0.52f) - plateDisp;
    float finalD = std::max(dHeight, dFootprint) * 0.45f;

    if (matOut) {
        const ColorRamp& r = *o.ramp;
        float heightFrac = clampf((q.y + 0.35f) / std::max(0.25f, o.upperHeight), 0.0f, 1.0f);
        float tone = clampf(0.14f + heightFrac * 0.48f + h2 * 0.22f + h3 * 0.16f + plateGroove * 0.08f, 0.02f, 0.96f);
        matOut->albedo     = r.sample(tone);
        matOut->sssColor   = r.subsurfaceColor;
        matOut->subsurface = r.subsurface;
        matOut->roughness  = r.roughness;
        matOut->cavity     = clampf(0.32f + heightFrac * 0.48f + plateGroove * 0.20f, 0.14f, 1.0f);
        matOut->emissive   = 0.0f;
    }

    return finalD;
}

inline float evalObjectSDF(const SDFObject& o, const Vec3& p, HitMat* matOut = nullptr) {
    switch (o.kind) {
        case ObjKind::Citadel:    return evalCitadelSDF(o, p, matOut);
        case ObjKind::StrataWall: return evalStrataWallSDF(o, p, matOut);
        case ObjKind::VoxelShelf: return evalVoxelShelfSDF(o, p, matOut);
        case ObjKind::CoralFan:   return evalCoralFanSDF(o, p, matOut);
        case ObjKind::CoralMound: return evalCoralMoundSDF(o, p, matOut);
    }
    return 1e6f;
}

inline bool raySphereIntersect(const Vec3& ro, const Vec3& rd, const Vec3& center, float rad, float& t0, float& t1) {
    Vec3 oc = ro - center;
    float b = dot(oc, rd);
    float c = dot(oc, oc) - rad * rad;
    float disc = b * b - c;
    if (disc < 0.0f) return false;
    float s = std::sqrt(disc);
    t0 = -b - s;
    t1 = -b + s;
    return t1 > 0.0f;
}

static const ColorRamp& resolveRamp(const WorldSpec& world, const std::string& name) {
    static ColorRamp fallback = []() {
        ColorRamp r;
        r.stops = {{0.0f, hexToLinear("#0d0418")}, {0.5f, hexToLinear("#782542")}, {1.0f, hexToLinear("#d8869a")}};
        return r;
    }();
    auto it = world.palettes.find(name);
    return (it != world.palettes.end()) ? it->second : fallback;
}

std::vector<SDFObject> compileSDFScene(const WorldSpec& world) {
    std::vector<SDFObject> objs;

    // 1. Unified Architectural Fractal Citadels
    for (const auto& c : world.citadels) {
        SDFObject o;
        o.kind = ObjKind::Citadel;
        o.seed = c.seed ^ (world.seed * 2246822519U);
        o.castsShadow = c.castsShadow;
        o.origin = c.prowPos;

        float yr = c.yawDeg * DEG2RAD;
        o.axisX = {std::cos(yr), 0.0f, -std::sin(yr)}; // recedes back-right along right face
        o.axisY = {0.0f, 1.0f, 0.0f};
        o.axisZ = {std::sin(yr), 0.0f,  std::cos(yr)}; // outward normal of right face

        o.widthRight = c.widthRight;
        o.widthLeft = c.widthLeft;
        o.upperHeight = c.upperHeight;
        o.lowerDepth = c.lowerDepth;
        o.corniceY = c.corniceYOffset;
        o.slopeRight = c.slopeRight;
        o.slopeLeft = c.slopeLeft;
        o.strataFreq = c.strataFreq;
        o.columnScale = c.columnScale;
        o.encrustStrength = c.encrustStrength;
        o.hasLeftWing = c.hasLeftWing;
        o.leftWingOffset = c.leftWingOffset;
        o.leftWingSize = c.leftWingSize;
        o.ramp = &resolveRamp(world, c.strataPalette);
        o.ramp2 = &resolveRamp(world, c.columnPalette);

        // Generous tight bounding sphere enclosing main bastion + left wing + columns
        Vec3 localMid = {
            o.hasLeftWing ? (o.widthRight * 0.25f) : (o.widthRight * 0.5f),
            (o.upperHeight - o.lowerDepth) * 0.5f,
            -o.widthLeft * 0.45f
        };
        o.bCenter = o.origin + o.axisX * localMid.x + o.axisY * localMid.y + o.axisZ * localMid.z;
        float spanMax = std::max({o.widthRight + (o.hasLeftWing ? 3.2f : 0.0f), o.widthLeft + 1.5f, o.upperHeight + o.lowerDepth});
        o.bRadius = spanMax * 0.85f + 0.9f;
        objs.push_back(o);
    }

    // 2. Canyon & Ceiling Strata Walls
    for (const auto& sw : world.strataWalls) {
        Vec3 span = sw.p1 - sw.p0;
        Vec3 hSpan = {span.x, 0.0f, span.z};
        float len = length(hSpan);
        if (len < 1e-3f) continue;

        SDFObject o;
        o.kind = ObjKind::StrataWall;
        o.seed = sw.seed ^ (world.seed * 2246822519U);
        o.castsShadow = sw.castsShadow;
        o.origin = (sw.p0 + sw.p1) * 0.5f;
        o.axisX = hSpan / len;
        o.axisY = {0.0f, 1.0f, 0.0f};
        o.axisZ = normalize(cross(o.axisX, o.axisY));
        if (o.axisZ.z < 0.0f) { o.axisZ = -o.axisZ; o.axisX = -o.axisX; }

        o.wallLen = len;
        o.upperHeight = sw.height;
        o.heightEnd = (sw.heightEnd > 0.0f) ? sw.heightEnd : sw.height;
        o.reliefDepth = sw.reliefDepth;
        o.baseSlopeY = sw.baseSlopeY;
        o.noiseScale = sw.noiseScale;
        o.ramp = &resolveRamp(world, sw.palette);

        o.bCenter = o.origin;
        float hMax = std::max(o.upperHeight, o.heightEnd);
        o.bRadius = std::sqrt(len * len * 0.25f + hMax * hMax * 0.25f + 1.5f) + 0.7f;
        objs.push_back(o);
    }

    // 3. Solid Stepped Slate Voxel Terraces
    for (const auto& vs : world.voxelShelves) {
        Vec3 span = vs.p1 - vs.p0;
        float len = length(span);
        if (len < 1e-3f) continue;

        SDFObject o;
        o.kind = ObjKind::VoxelShelf;
        o.seed = vs.seed ^ (world.seed * 668265263U);
        o.castsShadow = true;
        o.origin = (vs.p0 + vs.p1) * 0.5f;

        Vec3 dirU = span / len;
        Vec3 dirUp = {0.0f, 1.0f, 0.0f};
        Vec3 dirN = normalize(cross(dirU, dirUp));
        if (dirN.z < 0.0f) dirN = -dirN;
        dirU = normalize(cross(dirUp, dirN));

        float tr = vs.tiltDeg * DEG2RAD;
        float pr = vs.pitchDeg * DEG2RAD;
        Vec3 bU = normalize(dirU * std::cos(tr) + dirUp * std::sin(tr));
        Vec3 bV = normalize(dirUp * std::cos(tr) - dirU * std::sin(tr));
        Vec3 bN = normalize(dirN * std::cos(pr) + bV * std::sin(pr));
        bV = normalize(cross(bN, bU));

        o.axisX = bU;
        o.axisY = bV;
        o.axisZ = bN;
        o.wallLen = len;
        o.depthSpan = vs.depthSpan;
        o.upperHeight = vs.height;
        o.voxelSize = vs.voxelSize;
        o.noiseScale = vs.noiseScale;
        o.ramp = &resolveRamp(world, vs.palette);

        o.bCenter = o.origin - Vec3(0.0f, 0.55f, 0.0f);
        o.bRadius = std::sqrt(len * len * 0.28f + vs.depthSpan * vs.depthSpan * 0.30f + (vs.height + 1.5f) * (vs.height + 1.5f)) + 0.4f;
        objs.push_back(o);
    }

    // 4. Radial Fluted Coral Fans & Fractal Coral Mountains
    for (const auto& bl : world.blooms) {
        SDFObject o;
        o.kind = bl.bushMode ? ObjKind::CoralMound : ObjKind::CoralFan;
        o.seed = bl.seed ^ (world.seed * 2654435761U);
        o.castsShadow = true;
        o.origin = bl.position;

        Vec3 aim = normalize(bl.aim);
        Vec3 right, up;
        if (std::fabs(aim.y) < 0.96f) {
            right = normalize(cross(Vec3(0.0f, 1.0f, 0.0f), aim));
            up = cross(aim, right);
            if (right.x < 0.0f) { right = -right; up = -up; }
        } else {
            buildOrthonormalBasis(aim, right, up);
        }
        o.axisX = right;
        o.axisY = up;
        o.axisZ = aim;

        o.radius = bl.radius;
        o.scaleXY = bl.scaleXY;
        o.cupDepth = bl.cupDepth;
        o.tierCount = bl.tierCount;
        o.lobeFreq = bl.lobeFreq;
        o.lobeAmp = bl.lobeAmp;
        o.subLobeFreq = bl.subLobeFreq;
        o.subLobeAmp = bl.subLobeAmp;
        o.ribFreq = bl.ribFreq;
        o.ribAmp = bl.ribAmp;
        o.tipJitter = bl.tipJitter;
        o.arcStart = bl.arcStartDeg * DEG2RAD;
        o.arcEnd = bl.arcEndDeg * DEG2RAD;
        o.minPhi = std::max(bl.minPolarDeg, 18.0f) * DEG2RAD;
        o.maxPhi = std::min(bl.maxPolarDeg, 94.0f) * DEG2RAD;
        o.cavityRadius = bl.cavityRadius;
        o.cavityDarkness = bl.cavityDarkness;
        o.innerBoost = bl.innerBoost;
        o.hasSideTint = bl.hasSideTint;
        o.sideTintColor = bl.sideTintColor;
        o.sideTintDir = bl.sideTintDir;
        o.sideTintStrength = bl.sideTintStrength;
        o.ramp = &resolveRamp(world, bl.palette);

        o.bCenter = o.origin;
        o.bRadius = o.radius * std::max({o.scaleXY.x, o.scaleXY.y, 1.0f}) * 1.42f;
        objs.push_back(o);
    }

    return objs;
}

struct ActiveObj {
    int idx;
    float t0;
    float t1;
};

inline float evalNearbySDF(
    const std::vector<SDFObject>& objs,
    const int* nearIds, int nNear,
    const Vec3& p
) {
    float best = 1e6f;
    for (int i = 0; i < nNear; ++i) {
        float d = evalObjectSDF(objs[nearIds[i]], p, nullptr);
        if (d < best) best = d;
    }
    return best;
}

inline Vec3 calcNormal(const SDFObject& o, const Vec3& p, float eps) {
    // 4-tap tetrahedron gradient (exact & fast!)
    const Vec3 k0 = { 1.0f, -1.0f, -1.0f};
    const Vec3 k1 = {-1.0f, -1.0f,  1.0f};
    const Vec3 k2 = {-1.0f,  1.0f, -1.0f};
    const Vec3 k3 = { 1.0f,  1.0f,  1.0f};
    Vec3 n = k0 * evalObjectSDF(o, p + k0 * eps)
           + k1 * evalObjectSDF(o, p + k1 * eps)
           + k2 * evalObjectSDF(o, p + k2 * eps)
           + k3 * evalObjectSDF(o, p + k3 * eps);
    return normalize(n);
}

inline float calcSoftShadow(
    const std::vector<SDFObject>& objs,
    const Vec3& ro, const Vec3& rd,
    float mint, float maxt, float kSoft
) {
    // Pre-cull shadow-casting objects intersected by this shadow ray
    ActiveObj sCands[32];
    int nS = 0;
    for (size_t i = 0; i < objs.size(); ++i) {
        if (!objs[i].castsShadow) continue;
        float t0, t1;
        if (raySphereIntersect(ro, rd, objs[i].bCenter, objs[i].bRadius, t0, t1)) {
            if (t1 > mint && t0 < maxt && nS < 32) {
                sCands[nS++] = {static_cast<int>(i), std::max(mint, t0), std::min(maxt, t1)};
            }
        }
    }
    if (nS == 0) return 1.0f;

    float res = 1.0f;
    float t = mint;
    for (int step = 0; step < 34 && t < maxt; ++step) {
        Vec3 p = ro + rd * t;
        float h = 1e6f;
        float nextEntry = maxt;
        for (int i = 0; i < nS; ++i) {
            if (t >= sCands[i].t0 - 0.1f && t <= sCands[i].t1 + 0.1f) {
                float d = evalObjectSDF(objs[sCands[i].idx], p, nullptr);
                if (d < h) h = d;
            } else if (sCands[i].t0 > t && sCands[i].t0 < nextEntry) {
                nextEntry = sCands[i].t0;
            }
        }
        if (h < 0.0025f) return 0.0f;
        if (h > 1e5f) {
            t = nextEntry + 0.01f;
            continue;
        }
        res = std::min(res, kSoft * h / t);
        t += clampf(h, 0.025f, 0.55f);
    }
    return clampf(res, 0.0f, 1.0f);
}

inline float calc3DAO(
    const std::vector<SDFObject>& objs,
    const Vec3& pos, const Vec3& nor,
    int hitObjIdx
) {
    // Collect objects within 0.65 world units of hit point
    int nearIds[16];
    int nNear = 0;
    for (size_t i = 0; i < objs.size(); ++i) {
        float distC = length(pos - objs[i].bCenter);
        if (distC <= objs[i].bRadius + 0.65f && nNear < 16) {
            nearIds[nNear++] = static_cast<int>(i);
        }
    }
    if (nNear == 0) nearIds[nNear++] = hitObjIdx;

    // 6-step volumetric 3D SDF ambient occlusion (micro crevices -> meso folds -> macro canyon!)
    static constexpr float STEP_D[6] = {0.018f, 0.048f, 0.105f, 0.21f, 0.38f, 0.62f};
    float occ = 0.0f;
    float weight = 1.0f;
    for (int i = 0; i < 6; ++i) {
        float hr = STEP_D[i];
        float d = evalNearbySDF(objs, nearIds, nNear, pos + nor * hr);
        occ += std::max(0.0f, (hr - d) / hr) * weight;
        weight *= 0.66f;
    }
    return clampf(1.0f - occ * 0.44f, 0.04f, 1.0f);
}

inline Vec3 shadePixelRay(
    const WorldSpec& world,
    const std::vector<SDFObject>& objs,
    const std::vector<int>& tileObjs,
    const Vec3& ro, const Vec3& rd,
    float vFrac
) {
    const LightingSpec& L = world.lighting;

    // Intersect ray with tile's pre-culled object bounding spheres
    ActiveObj cands[48];
    int nCands = 0;
    float tGlobalMin = world.camera.zFar;
    float tGlobalMax = world.camera.zNear;

    for (int idx : tileObjs) {
        float t0, t1;
        if (raySphereIntersect(ro, rd, objs[idx].bCenter, objs[idx].bRadius, t0, t1)) {
            t0 = std::max(world.camera.zNear, t0);
            t1 = std::min(world.camera.zFar, t1);
            if (t0 < t1 && nCands < 48) {
                cands[nCands++] = {idx, t0, t1};
                if (t0 < tGlobalMin) tGlobalMin = t0;
                if (t1 > tGlobalMax) tGlobalMax = t1;
            }
        }
    }

    if (nCands == 0) {
        return lerp(L.bgTop, L.bgBottom, vFrac);
    }

    // Raymarch forward through active bounding intervals
    float t = tGlobalMin;
    int hitObj = -1;
    for (int step = 0; step < 150 && t < tGlobalMax; ++step) {
        Vec3 p = ro + rd * t;
        float bestD = 1e6f;
        int bestIdx = -1;
        float nextEntry = tGlobalMax;

        for (int i = 0; i < nCands; ++i) {
            if (t >= cands[i].t0 - 0.12f && t <= cands[i].t1 + 0.12f) {
                float d = evalObjectSDF(objs[cands[i].idx], p, nullptr);
                if (d < bestD) {
                    bestD = d;
                    bestIdx = cands[i].idx;
                }
            } else if (cands[i].t0 > t && cands[i].t0 < nextEntry) {
                nextEntry = cands[i].t0;
            }
        }

        if (bestIdx < 0) {
            t = nextEntry + 0.005f;
            continue;
        }

        float hitEps = std::max(0.0012f, 0.00048f * t);
        if (bestD < hitEps) {
            hitObj = bestIdx;
            break;
        }
        t += std::max(bestD, hitEps * 0.85f);
    }

    if (hitObj < 0) {
        return lerp(L.bgTop, L.bgBottom, vFrac);
    }

    Vec3 P = ro + rd * t;
    float normEps = std::max(0.0014f, 0.00058f * t);
    Vec3 N = calcNormal(objs[hitObj], P, normEps);
    Vec3 V = -rd;
    if (dot(N, V) < 0.0f) N = -N;

    HitMat mat;
    evalObjectSDF(objs[hitObj], P, &mat);

    // True 3D volumetric SDF Ambient Occlusion + geometric micro-cavity
    float sdfAO = calc3DAO(objs, P, N, hitObj);
    float aoRaw = sdfAO * mat.cavity;
    float ao = lerpf(1.0f, aoRaw, L.aoStrength);
    float aoSoft = std::pow(ao, 0.72f);

    // True raytraced soft penumbra shadow!
    float shadowVis = calcSoftShadow(objs, P + N * (normEps * 4.5f), L.keyDir, 0.03f, 18.0f, 10.5f);
    float shadow = lerpf(1.0f, shadowVis, L.shadowStrength);

    // Key light (wrapped + crisp Lambert + micro-facet specular)
    float nDotL = dot(N, L.keyDir);
    float diffCrisp = std::max(0.0f, nDotL);
    float diffWrap  = clampf((nDotL + 0.28f) / 1.28f, 0.0f, 1.0f);
    float diff = lerpf(diffCrisp, diffWrap, 0.34f);
    float directAO = lerpf(0.22f, 1.0f, aoSoft);

    Vec3 Hvec = normalize(L.keyDir + V);
    float nDotH = std::max(0.0f, dot(N, Hvec));
    float shininess = lerpf(48.0f, 6.0f, mat.roughness);
    float spec = std::pow(nDotH, shininess) * lerpf(0.20f, 0.02f, mat.roughness) * ao * mat.cavity;

    Vec3 keyContrib = (mat.albedo * diff + Vec3(spec)) * L.keyColor * (L.keyIntensity * shadow * directAO);

    // Crimson subsurface scattering / warm ruby internal bounce
    Vec3 sssContrib(0.0f);
    if (mat.subsurface > 0.001f) {
        float backLit = clampf(dot(-L.keyDir, V) * 0.5f + 0.5f, 0.0f, 1.0f);
        float wrapSss = clampf((nDotL + 0.65f) / 1.65f, 0.0f, 1.0f);
        float sssEnergy = mat.subsurface * (0.28f + 0.72f * wrapSss) * (0.38f + 0.62f * shadow) * (0.55f + 0.45f * backLit);
        sssContrib = mat.sssColor * mat.albedo * sssEnergy * 1.45f * aoSoft;
    }

    // Secondary cool twilight fill light (upper-right)
    float fillDiff = clampf((dot(N, L.fillDir) + 0.35f) / 1.35f, 0.0f, 1.0f);
    Vec3 fillContrib = mat.albedo * L.fillColor * (L.fillIntensity * fillDiff * aoSoft);

    // Hemisphere twilight sky/ground ambient modulated by true 3D SDF AO
    float hemi = clampf(N.y * 0.5f + 0.5f, 0.0f, 1.0f);
    Vec3 ambColor = lerp(L.groundColor, L.skyColor, hemi);
    float albLum = mat.albedo.x * 0.2126f + mat.albedo.y * 0.7152f + mat.albedo.z * 0.0722f;
    Vec3 ambAlbedo = lerp(mat.albedo, Vec3(albLum), 0.32f);
    Vec3 ambContrib = ambAlbedo * ambColor * (L.ambientIntensity * ao);

    // Subtle grazing rim highlight catching crystal ridges
    float fresnel = std::pow(1.0f - clampf(dot(N, V), 0.0f, 1.0f), 2.8f);
    float rimGate = clampf(dot(N, L.keyDir) * 0.45f + 0.62f, 0.15f, 1.0f);
    Vec3 rimContrib = lerp(mat.albedo, L.rimColor, 0.55f) * (fresnel * L.rimIntensity * rimGate * (0.35f + 0.65f * shadow) * aoSoft);

    Vec3 emisContrib = mat.albedo * mat.emissive;

    Vec3 col = keyContrib + sssContrib + fillContrib + ambContrib + rimContrib + emisContrib;

    // Atmospheric plum depth haze for far canyon layers
    if (t > L.fogStart && L.fogDensity > 0.0f) {
        float fogAmt = 1.0f - std::exp(-(t - L.fogStart) * L.fogDensity);
        col = lerp(col, L.fogColor, clampf(fogAmt, 0.0f, 0.85f));
    }

    return col;
}

} // namespace

RenderResult renderWorldSDF(const WorldSpec& world, const RenderOptions& opts) {
    auto t0 = std::chrono::steady_clock::now();

    int W = opts.width;
    int H = opts.height;
    int ssaa = std::clamp(opts.ssaa, 1, 4);
    int numThreads = opts.threads > 0 ? opts.threads : std::max(1, static_cast<int>(std::thread::hardware_concurrency()));

    std::vector<SDFObject> objs = compileSDFScene(world);

    // Camera basis
    float aspect = static_cast<float>(W) / static_cast<float>(H);
    Vec3 camPos = world.camera.position;
    Vec3 forward = normalize(world.camera.target - camPos);
    Vec3 right   = normalize(cross(forward, world.camera.up));
    Vec3 up      = cross(right, forward);
    float tanHalfY = std::tan(world.camera.fovYDeg * 0.5f * DEG2RAD);
    float tanHalfX = tanHalfY * aspect;

    // Project every SDF object's bounding sphere to 32x32 screen tiles for ultra-fast culling
    int tilesX = (W + TILE_SIZE - 1) / TILE_SIZE;
    int tilesY = (H + TILE_SIZE - 1) / TILE_SIZE;
    int numTiles = tilesX * tilesY;
    std::vector<std::vector<int>> tileLists(numTiles);

    Mat4 view = Mat4::lookAt(camPos, world.camera.target, world.camera.up);
    Mat4 proj = Mat4::perspective(world.camera.fovYDeg * DEG2RAD, aspect, world.camera.zNear, world.camera.zFar);
    Mat4 vp   = proj * view;

    for (size_t i = 0; i < objs.size(); ++i) {
        const auto& o = objs[i];
        float fMinX = 1e9f, fMaxX = -1e9f, fMinY = 1e9f, fMaxY = -1e9f;
        bool anyFront = false;
        for (int c = 0; c < 8; ++c) {
            Vec3 corner = o.bCenter + Vec3(
                (c & 1) ? o.bRadius : -o.bRadius,
                (c & 2) ? o.bRadius : -o.bRadius,
                (c & 4) ? o.bRadius : -o.bRadius
            );
            Vec4 clip = vp.mulPoint(corner);
            if (clip.w <= 0.1f) {
                anyFront = true;
                fMinX = 0; fMaxX = static_cast<float>(W);
                fMinY = 0; fMaxY = static_cast<float>(H);
                break;
            }
            anyFront = true;
            float px = ((clip.x / clip.w) * 0.5f + 0.5f) * static_cast<float>(W);
            float py = (0.5f - (clip.y / clip.w) * 0.5f) * static_cast<float>(H);
            fMinX = std::min(fMinX, px); fMaxX = std::max(fMaxX, px);
            fMinY = std::min(fMinY, py); fMaxY = std::max(fMaxY, py);
        }
        if (!anyFront) continue;
        int tx0 = std::clamp(static_cast<int>(std::floor(fMinX)) / TILE_SIZE, 0, tilesX - 1);
        int tx1 = std::clamp(static_cast<int>(std::ceil(fMaxX))  / TILE_SIZE, 0, tilesX - 1);
        int ty0 = std::clamp(static_cast<int>(std::floor(fMinY)) / TILE_SIZE, 0, tilesY - 1);
        int ty1 = std::clamp(static_cast<int>(std::ceil(fMaxY))  / TILE_SIZE, 0, tilesY - 1);
        for (int ty = ty0; ty <= ty1; ++ty) {
            for (int tx = tx0; tx <= tx1; ++tx) {
                tileLists[ty * tilesX + tx].push_back(static_cast<int>(i));
            }
        }
    }

    auto makeRay = [&](float px, float py) -> Vec3 {
        float ndcX = (px / static_cast<float>(W)) * 2.0f - 1.0f;
        float ndcY = 1.0f - (py / static_cast<float>(H)) * 2.0f;
        return normalize(forward + right * (ndcX * tanHalfX) + up * (ndcY * tanHalfY));
    };

    // Pass 1: Parallel tiled primary raymarch (1 sample/pixel)
    std::vector<Vec3> hdr(static_cast<size_t>(W) * static_cast<size_t>(H));
    std::atomic<int> nextTile{0};
    std::vector<std::thread> workers;

    for (int t = 0; t < numThreads; ++t) {
        workers.emplace_back([&]() {
            while (true) {
                int tid = nextTile.fetch_add(1);
                if (tid >= numTiles) break;
                int tx = tid % tilesX;
                int ty = tid / tilesX;
                int x0 = tx * TILE_SIZE, y0 = ty * TILE_SIZE;
                int x1 = std::min(W, x0 + TILE_SIZE);
                int y1 = std::min(H, y0 + TILE_SIZE);
                const auto& tObjs = tileLists[tid];

                for (int y = y0; y < y1; ++y) {
                    float vFrac = static_cast<float>(y) / static_cast<float>(H - 1);
                    size_t rowOff = static_cast<size_t>(y) * W;
                    for (int x = x0; x < x1; ++x) {
                        Vec3 rd = makeRay(static_cast<float>(x) + 0.5f, static_cast<float>(y) + 0.5f);
                        hdr[rowOff + x] = shadePixelRay(world, objs, tObjs, camPos, rd, vFrac);
                    }
                }
            }
        });
    }
    for (auto& w : workers) w.join();
    workers.clear();

    auto t1 = std::chrono::steady_clock::now();

    // Pass 2: Adaptive 4x SSAA on high-contrast/detail pixels when ssaa >= 2
    std::atomic<size_t> refinedCount{0};
    if (ssaa >= 2) {
        std::vector<Vec3> hdrOut = hdr;
        nextTile.store(0);
        static constexpr float SUB_OFF[3][2] = {
            {-0.25f, -0.25f},
            { 0.25f, -0.25f},
            {-0.25f,  0.25f}
        };

        for (int t = 0; t < numThreads; ++t) {
            workers.emplace_back([&]() {
                size_t localRefined = 0;
                while (true) {
                    int tid = nextTile.fetch_add(1);
                    if (tid >= numTiles) break;
                    int tx = tid % tilesX;
                    int ty = tid / tilesX;
                    int x0 = tx * TILE_SIZE, y0 = ty * TILE_SIZE;
                    int x1 = std::min(W, x0 + TILE_SIZE);
                    int y1 = std::min(H, y0 + TILE_SIZE);
                    const auto& tObjs = tileLists[tid];

                    for (int y = y0; y < y1; ++y) {
                        float vFrac = static_cast<float>(y) / static_cast<float>(H - 1);
                        size_t rowOff = static_cast<size_t>(y) * W;
                        for (int x = x0; x < x1; ++x) {
                            const Vec3& c = hdr[rowOff + x];
                            float maxDiff = 0.0f;
                            if (x > 0)     maxDiff = std::max(maxDiff, length(c - hdr[rowOff + x - 1]));
                            if (x + 1 < W) maxDiff = std::max(maxDiff, length(c - hdr[rowOff + x + 1]));
                            if (y > 0)     maxDiff = std::max(maxDiff, length(c - hdr[rowOff - W + x]));
                            if (y + 1 < H) maxDiff = std::max(maxDiff, length(c - hdr[rowOff + W + x]));

                            if (maxDiff > 0.045f || ssaa >= 4) {
                                Vec3 sum = c;
                                for (int s = 0; s < 3; ++s) {
                                    Vec3 rd = makeRay(static_cast<float>(x) + 0.5f + SUB_OFF[s][0],
                                                      static_cast<float>(y) + 0.5f + SUB_OFF[s][1]);
                                    sum += shadePixelRay(world, objs, tObjs, camPos, rd, vFrac);
                                }
                                hdrOut[rowOff + x] = sum * 0.25f;
                                ++localRefined;
                            }
                        }
                    }
                }
                refinedCount.fetch_add(localRefined);
            });
        }
        for (auto& w : workers) w.join();
        workers.clear();
        hdr.swap(hdrOut);
    }

    // Tone mapping + grading -> sRGB
    const LightingSpec& L = world.lighting;
    RenderResult res;
    res.width = W;
    res.height = H;
    res.rgb.resize(static_cast<size_t>(W) * static_cast<size_t>(H) * 3);

    for (size_t i = 0; i < static_cast<size_t>(W) * static_cast<size_t>(H); ++i) {
        Vec3 lin = hdr[i] * L.exposure;
        Vec3 mapped = acesFilm(lin);
        float lum = mapped.x * 0.2126f + mapped.y * 0.7152f + mapped.z * 0.0722f;
        mapped = lerp(Vec3(lum), mapped, L.saturation);
        Vec3 srgb = linearToSrgb(clamp(mapped, 0.0f, 1.0f));
        if (std::fabs(L.contrast - 1.0f) > 1e-4f) {
            srgb = clamp((srgb - Vec3(0.5f)) * L.contrast + Vec3(0.5f), 0.0f, 1.0f);
        }
        res.rgb[i * 3 + 0] = static_cast<uint8_t>(clampf(srgb.x * 255.0f + 0.5f, 0.0f, 255.0f));
        res.rgb[i * 3 + 1] = static_cast<uint8_t>(clampf(srgb.y * 255.0f + 0.5f, 0.0f, 255.0f));
        res.rgb[i * 3 + 2] = static_cast<uint8_t>(clampf(srgb.z * 255.0f + 0.5f, 0.0f, 255.0f));
    }

    auto t2 = std::chrono::steady_clock::now();
    auto ms = [](auto a, auto b) {
        return std::chrono::duration<double, std::milli>(b - a).count();
    };
    std::cout << "[ray-sdf] Objects=" << objs.size()
              << " | Res=" << W << "x" << H << " (SSAA " << ssaa << "x, refined="
              << (100 * refinedCount.load() / std::max<size_t>(1, static_cast<size_t>(W) * H)) << "%)"
              << " | Pass1=" << static_cast<int>(ms(t0, t1)) << "ms"
              << " Pass2+Grade=" << static_cast<int>(ms(t1, t2)) << "ms"
              << " Total=" << static_cast<int>(ms(t0, t2)) << "ms\n";

    return res;
}

} // namespace ray

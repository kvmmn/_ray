#include "geometry.hpp"
#include <algorithm>
#include <cmath>
#include <iostream>

namespace ray {

static const ColorRamp& resolveRamp(const WorldSpec& world, const std::string& name) {
    static ColorRamp fallback = []() {
        ColorRamp r;
        r.stops = {{0.0f, hexToLinear("#0d0418")}, {0.5f, hexToLinear("#782542")}, {1.0f, hexToLinear("#d8869a")}};
        return r;
    }();
    auto it = world.palettes.find(name);
    return (it != world.palettes.end()) ? it->second : fallback;
}

// -----------------------------------------------------------------------------
// 1. Hyper-Detailed Volumetric Fluted Chrysanthemum / Coral Fan Generator
// -----------------------------------------------------------------------------
static void emitFlutedRosette(
    const Vec3& origin,
    const Vec3& aimIn,
    float radius,
    const Vec2& scaleXY,
    float cupDepth,
    int tierCount,
    int subLayers,
    float density,
    float needleWidth,
    float needleThickness,
    float lobeFreq,
    float lobeAmp,
    float subLobeFreq,
    float subLobeAmp,
    float ribFreq,
    float ribAmp,
    float tipJitter,
    float arcStartDeg,
    float arcEndDeg,
    float minPolarDeg,
    float maxPolarDeg,
    float cavityRadius,
    float cavityDarkness,
    float innerBoost,
    bool hasSideTint,
    const Vec3& sideTintColor,
    const Vec3& sideTintDir,
    float sideTintStrength,
    const ColorRamp& ramp,
    uint32_t seed,
    std::vector<PrismInstance>& out
) {
    RNG rng(seed);
    Vec3 aim = normalize(aimIn);
    Vec3 right, up;
    if (std::fabs(aim.y) < 0.96f) {
        right = normalize(cross(Vec3(0.0f, 1.0f, 0.0f), aim));
        up = cross(aim, right);
        if (right.x < 0.0f) {
            right = -right;
            up = -up;
        }
    } else {
        buildOrthonormalBasis(aim, right, up);
    }

    float arcStart = arcStartDeg * DEG2RAD;
    float arcEnd   = arcEndDeg * DEG2RAD;
    float arcSpan  = std::max(0.05f, arcEnd - arcStart);

    // A. Deep obsidian concave core cavity (recessed dark radial lining, zero grainy end-caps)
    if (cavityRadius > 0.01f) {
        int coreRings = 3;
        float coreR = radius * cavityRadius;
        for (int rIdx = 0; rIdx < coreRings; ++rIdx) {
            float rf = (static_cast<float>(rIdx) + 0.5f) / static_cast<float>(coreRings);
            int cnt = static_cast<int>(std::clamp(56.0f * (0.5f + rf) * density * std::sqrt(std::max(0.3f, radius)), 32.0f, 200.0f));
            for (int i = 0; i < cnt; ++i) {
                float u = (static_cast<float>(i) + rng.range(0.15f, 0.85f)) / static_cast<float>(cnt);
                float theta = arcStart + arcSpan * u;
                float phi = lerpf(22.0f * DEG2RAD, std::max(minPolarDeg, 32.0f) * DEG2RAD, rf);

                float ct = std::cos(theta), st = std::sin(theta);
                float sp = std::sin(phi), cp = std::cos(phi);
                Vec3 dir = normalize(right * (ct * sp * scaleXY.x) + up * (st * sp * scaleXY.y) + aim * cp);

                float len = coreR * lerpf(0.65f, 1.35f, rf) * rng.range(0.85f, 1.18f);
                Vec3 basePos = origin - aim * (cupDepth * radius * 0.48f);
                Vec3 center = basePos + dir * (len * 0.42f);

                Vec3 pX, pY;
                buildOrthonormalBasis(dir, pX, pY);

                PrismInstance p;
                p.center = center;
                p.axisX = pX;
                p.axisY = pY;
                p.axisZ = dir;
                p.halfExt = {needleWidth * 0.90f, needleThickness * 0.95f, len * 0.52f};
                Vec3 darkCol = ramp.sample(0.03f * rf) * (1.0f - cavityDarkness * 0.84f);
                p.colorBase = darkCol * 0.22f;
                p.colorTip  = darkCol * 0.78f;
                p.sssColor  = ramp.subsurfaceColor;
                p.cavityBase = 0.03f;
                p.cavityTip  = 0.12f;
                p.subsurface = ramp.subsurface * 0.35f;
                p.roughness  = clampf(ramp.roughness + 0.22f, 0.4f, 0.96f);
                out.push_back(p);
            }
        }
    }

    // B. Sculpted Concentric Ruffled Petal Tiers with Long Continuous Fluted Shafts & Micro-Terrace Cascades
    int tiers = std::max(1, tierCount);
    int layers = std::max(1, subLayers);

    // Ensure inner tiers flare outward enough so viewer sees long gleaming radial shafts instead of dotty end-caps!
    float effMinPolar = std::max(minPolarDeg, 32.0f);
    float effMaxPolar = std::max(effMinPolar + 12.0f, maxPolarDeg);

    for (int t = 0; t < tiers; ++t) {
        float tNorm = (tiers == 1) ? 1.0f : (static_cast<float>(t) / static_cast<float>(tiers - 1));
        float tMid  = (static_cast<float>(t) + 0.5f) / static_cast<float>(tiers);

        // Stepped amphitheater radius: bold overlapping crimson inner ruffles -> massive rose outer crown
        float rOuterBase = radius * lerpf(std::max(0.24f, cavityRadius + 0.13f), 1.0f, std::pow(tMid, 0.94f));
        // Long sweeping radial shafts reach deep inward under the inner tier for continuous striated ribs!
        float rInnerBase = rOuterBase * lerpf(0.18f, 0.34f, tNorm);

        float polarBase = lerpf(effMinPolar, effMaxPolar, std::pow(tNorm, 0.85f)) * DEG2RAD;
        float polarBand = ((effMaxPolar - effMinPolar) / static_cast<float>(tiers)) * 0.48f * DEG2RAD;

        uint32_t tierSeed = seed + static_cast<uint32_t>(t * 7919 + 131);
        float tierPhase = rng.range(0.0f, TWO_PI);

        // High-density ultra-fine interlocking radial flutes (up to 1650 strands on hero fans!)
        float circumference = arcSpan * rOuterBase * 0.5f * (scaleXY.x + scaleXY.y);
        float spacing = std::max(0.0042f, needleWidth * 0.72f);
        int angularCount = static_cast<int>(std::clamp((circumference / spacing) * density, 56.0f, 1650.0f));

        for (int ly = 0; ly < layers; ++ly) {
            float lyFrac = (layers == 1) ? 0.5f : (static_cast<float>(ly) / static_cast<float>(layers - 1));
            float phaseShift = (static_cast<float>(ly) * 0.41f) / static_cast<float>(angularCount);

            for (int a = 0; a < angularCount; ++a) {
                float u = (static_cast<float>(a) + 0.5f + rng.signedUniform() * 0.08f) / static_cast<float>(angularCount);
                float theta = arcStart + arcSpan * std::fmod(std::max(0.0f, u + phaseShift), 1.0f);

                float ct = std::cos(theta);
                float st = std::sin(theta);

                // 1. Broad arched chrysanthemum petal lobes with deep organic clefts between macro petals
                float warp = fbm3D(ct * 1.55f + std::cos(tierPhase), st * 1.55f + std::sin(tierPhase), tNorm * 2.3f, 3, tierSeed);
                float arch = std::fabs(std::sin((theta * 0.5f * lobeFreq) + tierPhase + warp * 0.72f));
                float macroLobe = (std::pow(arch, 0.52f) * 2.0f - 1.0f) * 0.72f + warp * 0.28f;

                // 2. Sculpted secondary ruffled petal clusters (gives inner crimson tiers bold pleated ruffles!)
                float subArch = std::fabs(std::sin((theta * 0.5f * subLobeFreq) + tierPhase * 2.3f + warp * 1.5f));
                float subLobe = (std::pow(subArch, 0.68f) * 2.0f - 1.0f) * 0.58f
                    + fbm3D(ct * subLobeFreq * 0.20f, st * subLobeFreq * 0.20f, tNorm * 3.8f, 2, tierSeed + 37) * 0.42f;

                // 3. Multi-octave coherent parallel fluted ribs (adjacent 3-6 ultra-fine prisms form razor-sharp ribs!)
                float ribPrimary = fbm3D(
                    ct * ribFreq * 0.15f,
                    st * ribFreq * 0.15f,
                    tNorm * 4.4f + lyFrac * 0.18f,
                    3, tierSeed + 97
                );
                float ribFine = std::sin(theta * ribFreq * 1.85f + ribPrimary * 2.2f);
                float ribMicro = std::sin(theta * ribFreq * 4.2f + warp * 5.0f);

                // 4. Stepped radial micro-terrace cascade: sub-layers step cleanly inward to create
                //    multiple razor-sharp ruffled ledges across the face of each giant petal!
                float terraceStep = lerpf(0.74f, 1.02f, lyFrac);
                float microStep = rng.signedUniform() * tipJitter;

                float contourMod = 1.0f
                    + macroLobe * lobeAmp
                    + subLobe * (subLobeAmp * 0.68f)
                    + ribPrimary * (ribAmp * 0.90f)
                    + ribFine * (ribAmp * 0.26f)
                    + microStep;

                float rTip = std::max(0.04f, rOuterBase * contourMod * terraceStep);
                float rRoot = std::min(rTip * 0.52f, rInnerBase * lerpf(0.45f, 0.82f, lyFrac));

                // Deep 3D sculpted radial canyon fluting: ribs stand proudly forward while adjacent
                // flutes drop back so grazing key light carves razor-sharp radial pinstripes!
                float phi = polarBase
                    + (lyFrac - 0.5f) * polarBand
                    + ribPrimary * 0.125f
                    + ribFine * 0.052f
                    + ribMicro * 0.018f
                    + macroLobe * 0.062f
                    + rng.signedUniform() * 0.010f;

                phi = clampf(phi, 0.12f, PI * 0.58f);

                float sp = std::sin(phi);
                float cp = std::cos(phi);

                Vec3 localDir = normalize(Vec3(
                    ct * sp * scaleXY.x,
                    st * sp * scaleXY.y,
                    cp
                ));
                Vec3 worldDir = normalize(right * localDir.x + up * localDir.y + aim * localDir.z);

                // Pronounced amphitheater tier recess: inner crimson petals stand cleanly IN FRONT
                // of outer rose tiers, casting crisp dark tier-boundary shadows!
                bool isSubstrate = (layers > 1 && ly == 0);
                if (isSubstrate) {
                    rTip *= 0.965f; // keep ragged front crystal tips defining the silhouette!
                }
                float tierRecess = cupDepth * radius * (0.34f * tNorm + 0.48f * (1.0f - cp))
                    + (lyFrac * 0.06f * radius) + (isSubstrate ? 0.045f * radius : 0.0f);
                Vec3 anchor = origin - aim * tierRecess;

                float prismLen = std::max(0.05f, rTip - rRoot);
                Vec3 center = anchor + worldDir * (rRoot + prismLen * 0.5f);

                // Mathematically watertight interlocking radial crystal-needle cross-section:
                // Scales width dynamically with actual circumferential arc spacing at rTip so outer crowns
                // NEVER split into comb gaps while keeping razor-sharp 1-2px fluted relief!
                float arcStep = (arcSpan * rTip * 0.5f * (scaleXY.x + scaleXY.y)) / static_cast<float>(angularCount);
                float baseW = std::max(needleWidth * 0.85f, arcStep * 1.18f);
                float widthScale = rng.range(0.90f, 1.12f);
                float wHalf = baseW * (isSubstrate ? 0.98f : 0.60f) * widthScale;
                float tHalf = needleThickness * (isSubstrate ? 0.95f : 1.18f) * lerpf(0.85f, 1.15f, tNorm) * rng.range(0.92f, 1.22f);

                Vec3 tangent = normalize(cross(worldDir, aim));
                if (lengthSq(tangent) < 1e-5f) buildOrthonormalBasis(worldDir, tangent, up);
                Vec3 bitangent = cross(worldDir, tangent);
                float roll = ribFine * 0.36f + ribMicro * 0.14f + rng.signedUniform() * 0.10f;
                float cr = std::cos(roll), sr = std::sin(roll);
                Vec3 pX = tangent * cr + bitangent * sr;
                Vec3 pY = bitangent * cr - tangent * sr;

                // Sculpted concentric + radial color gradient:
                // Inner tiers = glowing deep ruby-crimson crests over obsidian crevices;
                // Outer tiers = dusty wine-rose ribs rising to pale sunlit blush-pink tips!
                float baseColorU = clampf(tNorm * 0.56f + lyFrac * 0.08f - 0.14f, 0.0f, 1.0f);
                float tipColorU  = clampf(tNorm * 0.78f + lyFrac * 0.14f + macroLobe * 0.07f + ribPrimary * 0.10f + 0.06f, 0.0f, 1.0f);

                Vec3 colBase = ramp.sample(baseColorU);
                Vec3 colTip  = ramp.sample(tipColorU);

                // High-definition radial striation contrast (dark micro-grooves vs bright crystal ridges)
                float ribTone = clampf(0.82f + ribPrimary * 0.34f + ribFine * 0.24f + ribMicro * 0.10f, 0.34f, 1.28f);
                colBase *= ribTone * 0.58f;
                colTip  *= ribTone * 1.20f;

                if (hasSideTint && sideTintStrength > 0.001f) {
                    float align = clampf(dot(worldDir, sideTintDir) * 0.5f + 0.5f, 0.0f, 1.0f);
                    float mask = smoothstep(0.42f, 0.90f, align) * smoothstep(0.20f, 0.80f, tNorm);
                    float wMix = mask * sideTintStrength;
                    colBase = lerp(colBase, sideTintColor * 0.62f, wMix * 0.72f);
                    colTip  = lerp(colTip,  sideTintColor, wMix);
                }

                // Deep tier-overlap & radial flute cavity shading
                float tierCav = lerpf(1.0f - cavityDarkness * 0.74f, 1.0f, std::pow(tMid, 0.65f));
                float grooveCav = clampf(0.58f + ribPrimary * 0.28f + ribFine * 0.24f + lyFrac * 0.16f, 0.12f, 1.0f);

                PrismInstance p;
                p.center = center;
                p.axisX = pX;
                p.axisY = pY;
                p.axisZ = worldDir;
                p.halfExt = {wHalf, tHalf, prismLen * 0.5f};
                p.colorBase = colBase;
                p.colorTip  = colTip;
                p.sssColor  = ramp.subsurfaceColor;
                p.cavityBase = clampf(tierCav * grooveCav * 0.34f, 0.04f, 0.88f);
                p.cavityTip  = clampf(tierCav * grooveCav * 1.06f, 0.20f, 1.0f);
                p.subsurface = ramp.subsurface;
                p.roughness  = clampf(ramp.roughness + rng.signedUniform() * 0.06f, 0.22f, 0.94f);
                p.emissive   = (innerBoost > 0.0f) ? (innerBoost * (1.0f - tNorm * 0.82f) * 0.32f) : 0.0f;
                out.push_back(p);
            }
        }
    }
}

// -----------------------------------------------------------------------------
// 2. True 3D Fractal Coral Mountain Mound (replaces circular bushMode domes!)
// -----------------------------------------------------------------------------
static void emitFractalCoralMound(
    const RadialBloomSpec& spec,
    const ColorRamp& ramp,
    uint32_t seed,
    std::vector<PrismInstance>& out
) {
    RNG rng(seed);
    Vec3 aim = normalize(spec.aim);
    Vec3 right, up;
    if (std::fabs(aim.y) < 0.96f) {
        right = normalize(cross(Vec3(0.0f, 1.0f, 0.0f), aim));
        up = cross(aim, right);
        if (right.x < 0.0f) { right = -right; up = -up; }
    } else {
        buildOrthonormalBasis(aim, right, up);
    }

    // Build a dense 3D ridged multifractal coral hill with shaggy outward-fanning micro-prisms
    // (ZERO circular donut holes — looks like alien dark-indigo velvet coral spires & ridges!)
    int nRings = std::clamp(static_cast<int>(18.0f * spec.density), 14, 28);
    float rx = spec.radius * spec.scaleXY.x;
    float ry = spec.radius * spec.scaleXY.y;

    for (int r = 0; r < nRings; ++r) {
        float rf = (static_cast<float>(r) + 0.5f) / static_cast<float>(nRings);
        // More needles on outer slopes, dense crown at peak
        int segs = std::max(14, static_cast<int>(lerpf(18.0f, 150.0f, rf) * spec.density * std::sqrt(std::max(0.5f, spec.radius))));
        for (int s = 0; s < segs; ++s) {
            float theta = (static_cast<float>(s) + rng.range(0.1f, 0.9f)) / static_cast<float>(segs) * TWO_PI;
            float ct = std::cos(theta);
            float st = std::sin(theta);

            // Asymmetric conical rocky spire profile (narrower craggy peak, wider terraced base)
            float spireWarp = fbm3D(ct * 1.8f, st * 1.8f, rf * 2.2f, 3, seed + 17);
            float ridge = ridged3D(ct * 3.1f + 0.5f, st * 3.1f + 0.5f, rf * 3.5f, 4, seed + 53);
            float fineTuft = ridged3D(ct * 9.5f, st * 9.5f, rf * 8.0f, 2, seed + 113);

            // Map polar (rf, theta) to a sculpted 3D mountain dome
            float radFactor = rf * (0.85f + 0.30f * spireWarp);
            // Taper width near top (y > 0) for iconic conical peak silhouette (like crop2!)
            float coneTaper = lerpf(1.08f, 0.62f, clampf(st * 0.5f + 0.5f, 0.0f, 1.0f) * (1.0f - rf * 0.4f));
            float lx = ct * radFactor * rx * coneTaper;
            float ly = (st * radFactor * 0.72f + (1.0f - rf) * 0.42f - 0.14f) * ry;
            float lz = ((1.0f - rf * rf) * 0.78f + ridge * 0.36f + fineTuft * 0.14f) * spec.radius * 0.75f;

            Vec3 surfPos = spec.position + right * lx + up * ly + aim * lz;

            // Shaggy coral micro-tuft direction: radiates out from local ridge crest + slightly upward
            Vec3 localOut = normalize(
                right * (ct * rf * 0.85f + spireWarp * 0.25f) +
                up    * (st * rf * 0.65f + 0.48f + (ridge - 0.4f) * 0.35f) +
                aim   * (lerpf(0.95f, 0.35f, rf) + fineTuft * 0.25f)
            );

            // Emit a mini fan of 2-3 tightly clustered micro-needles per ridge sample for rich shaggy fractal texture
            int cluster = (fineTuft > 0.52f) ? 3 : 2;
            for (int c = 0; c < cluster; ++c) {
                Vec3 jitterDir = normalize(localOut +
                    right * rng.signedUniform() * 0.26f +
                    up    * rng.signedUniform() * 0.26f +
                    aim   * rng.signedUniform() * 0.18f);

                float len = spec.radius * lerpf(0.14f, 0.28f, fineTuft) * rng.range(0.75f, 1.32f);
                Vec3 center = surfPos + jitterDir * (len * 0.45f);

                Vec3 pX, pY;
                buildOrthonormalBasis(jitterDir, pX, pY);
                float wHalf = spec.needleWidth * 0.62f * rng.range(0.78f, 1.25f);
                float tHalf = spec.needleThickness * 0.72f * rng.range(0.80f, 1.28f);

                // Deep nocturnal indigo with subtle ridge-crest steel-violet highlights & dark ravines
                float hTone = clampf(0.12f + (1.0f - rf) * 0.28f + ridge * 0.38f + fineTuft * 0.24f, 0.02f, 0.96f);
                Vec3 colTip  = ramp.sample(hTone);
                Vec3 colBase = ramp.sample(hTone * 0.35f) * 0.55f;

                // Subtle deep-crevice dark ruby polyp accents tucked in occasional valleys (just like crop2!)
                if (ridge < 0.26f && fineTuft > 0.68f && rng.uniform() < 0.22f) {
                    Vec3 rubyAccent = hexToLinear("#6e0c22");
                    colTip = lerp(colTip, rubyAccent, 0.65f);
                    colBase = lerp(colBase, rubyAccent * 0.35f, 0.65f);
                }

                PrismInstance p;
                p.center = center;
                p.axisX = pX;
                p.axisY = pY;
                p.axisZ = jitterDir;
                p.halfExt = {wHalf, tHalf, len * 0.5f};
                p.colorBase = colBase;
                p.colorTip  = colTip;
                p.sssColor  = ramp.subsurfaceColor;
                p.cavityBase = clampf(0.08f + ridge * 0.26f, 0.04f, 0.55f);
                p.cavityTip  = clampf(0.32f + ridge * 0.48f + fineTuft * 0.22f, 0.16f, 1.0f);
                p.subsurface = ramp.subsurface;
                p.roughness  = clampf(ramp.roughness + rng.signedUniform() * 0.08f, 0.35f, 0.95f);
                out.push_back(p);
            }
        }
    }
}

void generateRadialPrismBloom(
    const RadialBloomSpec& spec,
    const ColorRamp& ramp,
    uint32_t worldSeed,
    std::vector<PrismInstance>& out
) {
    uint32_t seed = spec.seed ^ (worldSeed * 2654435761U);

    if (!spec.bushMode) {
        emitFlutedRosette(
            spec.position, spec.aim, spec.radius, spec.scaleXY, spec.cupDepth,
            spec.tierCount, spec.subLayers, spec.density,
            spec.needleWidth, spec.needleThickness,
            spec.lobeFreq, spec.lobeAmp, spec.subLobeFreq, spec.subLobeAmp,
            spec.ribFreq, spec.ribAmp, spec.tipJitter,
            spec.arcStartDeg, spec.arcEndDeg, spec.minPolarDeg, spec.maxPolarDeg,
            spec.cavityRadius, spec.cavityDarkness, spec.innerBoost,
            spec.hasSideTint, spec.sideTintColor, spec.sideTintDir, spec.sideTintStrength,
            ramp, seed, out
        );
        return;
    }

    emitFractalCoralMound(spec, ramp, seed, out);
}

// -----------------------------------------------------------------------------
// 3. Multi-Scale Fractal Architectural Strata Cliff (Hyper-Real Alien Geology!)
// -----------------------------------------------------------------------------
void generateStrataWall(
    const StrataWallSpec& spec,
    const ColorRamp& ramp,
    uint32_t worldSeed,
    std::vector<PrismInstance>& out
) {
    uint32_t seed = spec.seed ^ (worldSeed * 2246822519U);
    RNG rng(seed);

    Vec3 span = spec.p1 - spec.p0;
    Vec3 horizSpan = {span.x, 0.0f, span.z};
    float wallLen = length(horizSpan);
    if (wallLen < 1e-4f) return;

    // Keep architectural cliff walls strictly vertical so strata beds follow TRUE 3D perspective
    // (never floating tilted rectangles!) while p0.y -> p1.y smoothly shapes the cliff base/ridge!
    Vec3 dirU = horizSpan / wallLen;
    Vec3 dirV = {0.0f, 1.0f, 0.0f};
    Vec3 dirN = spec.hasNormalOverride ? spec.normalOverride : normalize(cross(dirU, dirV));
    if (dirN.z < 0.0f && !spec.hasNormalOverride) dirN = -dirN;
    dirU = normalize(cross(dirV, dirN));

    // Subtle geological bedding tilt along the vertical wall face
    Vec3 bedU = normalize(dirU + dirV * spec.baseSlopeY);
    Vec3 bedV = normalize(cross(dirN, bedU));
    if (bedV.y < 0.0f) bedV = -bedV;

    float hStart = spec.height;
    float hEnd   = (spec.heightEnd > 0.0f) ? spec.heightEnd : spec.height;
    float hMax   = std::max(hStart, hEnd);

    int slabs = std::max(24, spec.slabCount);
    int segs  = std::max(24, spec.segments);
    float slabH = hMax / static_cast<float>(slabs);
    float segW  = wallLen / static_cast<float>(segs);

    // Precompute razor-sharp sedimentary rhythm + bold protruding architectural cornice shelves
    std::vector<float> layerOut(slabs);
    std::vector<float> layerThick(slabs);
    std::vector<float> layerTone(slabs);
    std::vector<bool>  isCornice(slabs, false);

    for (int j = 0; j < slabs; ++j) {
        float vNorm = static_cast<float>(j) / static_cast<float>(slabs - 1);
        float bedMacro = fbm3D(0.0f, vNorm * 14.0f, 0.4f, 3, seed + 11);
        float bedFine  = fbm3D(0.0f, vNorm * 48.0f, 1.9f, 2, seed + 29);
        float razorSlit = std::sin(vNorm * 210.0f + bedMacro * 5.0f);

        // Single iconic protruding sunlit architectural cornice near the lower-mid transition
        // (matching the crisp glowing pink diagonal ledge on crop1 without turning the wall into pink stripes!)
        bool cornice = (std::fabs(vNorm - 0.16f) < 0.032f);
        float corniceBoost = cornice ? (spec.corniceStrength * rng.range(0.85f, 1.15f)) : 0.0f;
        isCornice[j] = cornice;

        layerOut[j]   = bedMacro * spec.strataContrast + bedFine * 0.24f + razorSlit * 0.15f + corniceBoost;
        // Overlap vertically (> 1.15x slabH) so the cliff is 100% SOLID rock with ZERO Venetian-blind air gaps!
        layerThick[j] = slabH * (cornice ? rng.range(1.30f, 1.65f) : rng.range(1.15f, 1.45f));
        layerTone[j]  = clampf(0.14f + bedMacro * 0.18f + bedFine * 0.12f + corniceBoost * 1.10f + razorSlit * 0.08f, 0.02f, 0.99f);
    }

    // Pass A: Solid Multi-Octave Fractured Horizontal Laminations (deep dark volcanic strata + glowing cornice ridges)
    for (int j = 0; j < slabs; ++j) {
        float vNorm = (static_cast<float>(j) + 0.5f) / static_cast<float>(slabs);
        float yLocal = (vNorm - 0.5f) * hMax;

        for (int i = 0; i < segs; ++i) {
            float uNorm = (static_cast<float>(i) + 0.5f) / static_cast<float>(segs);

            float localHFrac = lerpf(hStart, hEnd, uNorm) / hMax;
            float topCrag1 = ridged3D(uNorm * 3.2f * spec.noiseScale, 0.5f, 1.1f, 4, seed + 41);
            float topCrag2 = ridged3D(uNorm * 10.5f * spec.noiseScale, 1.7f, 2.3f, 2, seed + 61);
            float topMask = localHFrac - (1.0f - (0.72f * topCrag1 + 0.28f * topCrag2)) * spec.topCragAmp * localHFrac;
            float botMask = (ridged3D(uNorm * 4.0f * spec.noiseScale, 2.3f, 0.4f, 3, seed + 73) - 0.30f) * spec.bottomCragAmp;
            if (vNorm > topMask || vNorm < botMask) continue;

            // Domain-warped 2D fractal architectural crag relief (Mandelbox-like stepped bastions & deep alcoves!)
            float wx = fbm3D(uNorm * 4.2f * spec.noiseScale, vNorm * 4.2f * spec.noiseScale, 0.8f, 2, seed + 83);
            float crag = ridged3D(
                (uNorm * 3.6f + wx * 0.38f) * spec.noiseScale,
                (vNorm * 3.0f + wx * 0.28f) * spec.noiseScale,
                0.2f, 4, seed + 109
            );
            float microStep = ridged3D(uNorm * 16.0f * spec.noiseScale, vNorm * 14.0f * spec.noiseScale, 3.1f, 3, seed + 193);
            float terrace = std::floor(crag * 7.0f) / 7.0f;
            float relief = (lerpf(crag, terrace, 0.52f) + (microStep - 0.5f) * 0.32f) * spec.reliefDepth;

            float overhang = std::sin(vNorm * PI) * spec.overhangAmp;
            float depthOut = 0.28f + relief + overhang + layerOut[j] * spec.reliefDepth + rng.signedUniform() * 0.025f;
            if (depthOut < 0.08f) depthOut = 0.08f;

            Vec3 basePos = lerp(spec.p0, spec.p1, uNorm) + dirV * yLocal;
            Vec3 center  = basePos + dirN * (depthOut * 0.5f);

            // Keep recessed cliff body deep velvety dark plum; ONLY protruding ledges/cornices rise into rose-pink!
            float protrudeBias = clampf((depthOut - 0.52f) * 0.90f, -0.24f, 0.45f);
            float tone = clampf(layerTone[j] * 0.40f + crag * 0.24f + microStep * 0.14f + protrudeBias + rng.signedUniform() * 0.04f, 0.02f, 1.0f);
            Vec3 col = ramp.sample(tone);

            PrismInstance p;
            p.center = center;
            p.axisX = bedU;
            p.axisY = bedV;
            p.axisZ = dirN;
            p.halfExt = {segW * 0.72f * rng.range(0.90f, 1.18f), layerThick[j] * 0.56f, depthOut * 0.52f};
            p.colorBase = col * 0.24f;
            p.colorTip  = col * (isCornice[j] ? 1.28f : 1.04f);
            p.sssColor  = ramp.subsurfaceColor;
            p.cavityBase = clampf(0.05f + crag * 0.20f, 0.03f, 0.48f);
            p.cavityTip  = clampf(0.32f + crag * 0.52f + (isCornice[j] ? 0.16f : 0.0f), 0.14f, 1.0f);
            p.subsurface = ramp.subsurface;
            p.roughness  = clampf(ramp.roughness + rng.signedUniform() * 0.08f, 0.30f, 0.94f);
            p.castsShadow = spec.castsShadow;
            out.push_back(p);

            // Pass B: Surreal Fractal Citadel Micro-Encrustations (dense alien mineral spires,
            // cubic cantilevered ruins & crystalline stalagmite clusters crowning the ridge & prow!)
            bool onCrest = (vNorm > topMask - 0.28f && crag > 0.36f);
            bool onCornice = (isCornice[j] && microStep > 0.38f);
            bool onOutcrop = (crag > 0.62f && microStep > 0.56f);
            if (spec.microEncrust && ((onCornice && rng.uniform() < 0.78f) ||
                (onCrest && rng.uniform() < 0.85f) || (onOutcrop && rng.uniform() < 0.62f))) {
                int shards = (onCrest || onOutcrop) ? 5 : 3;
                Vec3 ledgeFront = basePos + dirN * (depthOut * 0.88f);
                for (int k = 0; k < shards; ++k) {
                    float shH = slabH * rng.range(4.0f, 18.0f);
                    float shW = segW * rng.range(0.26f, 0.66f);
                    float shD = shW * rng.range(1.0f, 2.2f);
                    Vec3 off = bedU * rng.signedUniform() * segW * 0.65f
                             + bedV * (shH * rng.range(0.15f, 0.45f))
                             + dirN * rng.range(-0.02f, 0.18f);

                    float shardTone = clampf(tone + (onCrest ? 0.18f : 0.10f) + rng.range(0.0f, 0.24f), 0.08f, 1.0f);
                    Vec3 scol = ramp.sample(shardTone);

                    PrismInstance sp;
                    sp.center = ledgeFront + off;
                    sp.axisX = dirU;
                    sp.axisY = dirN;
                    sp.axisZ = dirV; // strictly vertical hyper-real crystalline mineral towers!
                    sp.halfExt = {shW * 0.58f, shD * 0.58f, shH * 0.52f};
                    sp.colorBase = scol * 0.25f;
                    sp.colorTip  = scol * 1.28f;
                    sp.sssColor  = ramp.subsurfaceColor;
                    sp.cavityBase = 0.14f;
                    sp.cavityTip  = 0.96f;
                    sp.subsurface = ramp.subsurface * 1.15f;
                    sp.roughness  = 0.46f;
                    sp.castsShadow = false;
                    out.push_back(sp);
                }
            }
        }
    }
}

// -----------------------------------------------------------------------------
// 4. Multi-Scale Fractal Basalt Organ-Pipe Curtain (3 Nested Scales!)
// -----------------------------------------------------------------------------
void generateBasaltCurtain(
    const BasaltCurtainSpec& spec,
    const ColorRamp& ramp,
    uint32_t worldSeed,
    std::vector<PrismInstance>& out
) {
    uint32_t seed = spec.seed ^ (worldSeed * 3266489917U);
    RNG rng(seed);

    Vec3 span = spec.p1 - spec.p0;
    float spanLen = length(span);
    if (spanLen < 1e-4f) return;

    Vec3 dirU = span / spanLen;
    Vec3 dirUp = {0.0f, 1.0f, 0.0f};
    Vec3 dirN = normalize(cross(dirU, dirUp));
    if (dirN.z < 0.0f) dirN = -dirN;
    dirU = normalize(cross(dirUp, dirN));

    // 2 passes: Pass 0 = Meso structural basalt columns; Pass 1 = Ultra-fine razor micro-splinters in front!
    for (int scalePass = 0; scalePass < 2; ++scalePass) {
        bool isMicro = (scalePass == 1);
        float colW = isMicro ? (spec.columnWidth * 0.52f) : spec.columnWidth;
        int colsAlong = std::max(24, static_cast<int>(spanLen / std::max(0.008f, colW * (isMicro ? 0.95f : 0.78f))));
        int layers = isMicro ? std::max(4, spec.depthLayers / 2) : std::max(1, spec.depthLayers);

        for (int ly = 0; ly < layers; ++ly) {
            float lyFrac = (layers == 1) ? 0.5f : (static_cast<float>(ly) / static_cast<float>(layers - 1));
            float zOff = isMicro
                ? lerpf(0.05f, 0.62f, lyFrac) * spec.depthSpan
                : (lyFrac - 0.5f) * spec.depthSpan;

            for (int i = 0; i < colsAlong; ++i) {
                float uNorm = (static_cast<float>(i) + rng.range(0.12f, 0.88f)) / static_cast<float>(colsAlong);

                // Bold vertical buttress canyons + sharp organ-pipe terracing
                float buttress = ridged3D(uNorm * 3.4f * spec.noiseScale, lyFrac * 2.0f, 0.7f, 4, seed + 53);
                float midFlute = ridged3D(uNorm * 12.0f * spec.noiseScale, lyFrac * 5.5f, 1.4f, 3, seed + 107);
                float finePipe = fbm3D(uNorm * 28.0f * spec.noiseScale, lyFrac * 12.0f, 2.3f, 2, seed + 181);

                // Sloped cliff top hugs the exact diagonal p0.y -> p1.y underside of the horizontal strata cliff!
                // Front layers (lyFrac -> 1) step cleanly DOWNWARD like Giant's Causeway / Mandelbox stepped
                // vertical crystal buttresses so every stepped pillar top catches crisp rose-pink skylight!
                Vec3 base = spec.p0 + (spec.p1 - spec.p0) * uNorm;
                float stepDown = lerpf(0.14f, -0.52f, std::pow(lyFrac, 0.85f));
                float localTopRef = base.y + spec.topY;
                float localBotRef = spec.baseY;
                float spanY = std::max(0.5f, localTopRef - localBotRef);
                float top = localTopRef
                    + (buttress - 0.45f) * spec.heightNoiseAmp
                    + (midFlute - 0.48f) * spec.heightNoiseAmp * 0.42f
                    + finePipe * spec.heightNoiseAmp * 0.22f
                    + stepDown * spanY
                    + rng.signedUniform() * (isMicro ? 0.14f : 0.07f);

                float bot = localBotRef - rng.range(0.0f, 0.24f);
                float totalH = top - bot;
                if (totalH < 0.10f) continue;

                // Dramatic 3D terraced buttress protrusion -> bulbous vertical crystal piers & deep shadowed gorges!
                float jut = (buttress - 0.32f) * spec.depthSpan * 0.95f
                          + (midFlute - 0.45f) * spec.depthSpan * 0.32f
                          + rng.signedUniform() * colW * 0.45f;

                // Split each tall column into 2-4 fractured jointed crystalline segments (surreal geological detail!)
                int joints = isMicro ? 2 : std::clamp(static_cast<int>(totalH * 1.4f), 2, 4);

                for (int jt = 0; jt < joints; ++jt) {
                    float jf0 = static_cast<float>(jt) / static_cast<float>(joints);
                    float jf1 = static_cast<float>(jt + 1) / static_cast<float>(joints);
                    float y0 = lerpf(bot, top, jf0);
                    float y1 = lerpf(bot, top, jf1) - rng.range(0.002f, 0.012f);
                    float h = y1 - y0;
                    if (h < 0.05f) continue;

                    // Stepped micro-offset at each horizontal fracture joint!
                    float jointStep = (static_cast<float>(joints - 1 - jt) * 0.042f) + rng.signedUniform() * 0.025f;
                    Vec3 center = Vec3(base.x, (y0 + y1) * 0.5f, base.z) + dirN * (zOff + jut + jointStep);

                    float wHalf = colW * 0.68f * rng.range(0.78f, 1.28f);
                    float dHalf = colW * 0.85f * rng.range(0.82f, 1.40f);

                    // Protruding front buttress piers & chiseled pillar tops catch warm rose-mauve light;
                    // recessed vertical gorges drop into deep volcanic obsidian-plum!
                    float heightFactor = lerpf(0.55f, 1.12f, jf1);
                    float frontBoost = lyFrac * 0.22f;
                    float tone = clampf((0.08f + buttress * 0.48f + midFlute * 0.26f + finePipe * 0.14f + frontBoost) * heightFactor + (isMicro ? 0.10f : 0.0f), 0.02f, 0.98f);
                    Vec3 col = ramp.sample(tone);

                    PrismInstance p;
                    p.center = center;
                    p.axisX = dirU;
                    p.axisY = dirN;
                    p.axisZ = dirUp;
                    p.halfExt = {wHalf, dHalf, h * 0.52f};
                    p.colorBase = col * 0.24f;
                    p.colorTip  = col * (isMicro ? 1.22f : 1.12f);
                    p.sssColor  = ramp.subsurfaceColor;
                    p.cavityBase = clampf(0.08f + buttress * 0.24f, 0.04f, 0.52f);
                    p.cavityTip  = clampf(0.36f + buttress * 0.56f + lyFrac * 0.12f, 0.18f, 1.0f);
                    p.subsurface = ramp.subsurface;
                    p.roughness  = clampf(ramp.roughness + rng.signedUniform() * 0.09f, 0.30f, 0.94f);
                    out.push_back(p);
                }
            }
        }
    }
}

// -----------------------------------------------------------------------------
// 5. Recursive 3-Scale Architectural Slate Voxel Terrace (Mandelbox-Style!)
// -----------------------------------------------------------------------------
void generateVoxelShelf(
    const VoxelShelfSpec& spec,
    const ColorRamp& ramp,
    uint32_t worldSeed,
    std::vector<PrismInstance>& out
) {
    uint32_t seed = spec.seed ^ (worldSeed * 668265263U);
    RNG rng(seed);

    Vec3 span = spec.p1 - spec.p0;
    float spanLen = length(span);
    if (spanLen < 1e-4f) return;

    Vec3 dirU = span / spanLen;
    Vec3 dirUp = {0.0f, 1.0f, 0.0f};
    Vec3 dirN = normalize(cross(dirU, dirUp));
    if (dirN.z < 0.0f) dirN = -dirN;
    dirU = normalize(cross(dirUp, dirN));

    float tr = spec.tiltDeg * DEG2RAD;
    float pr = spec.pitchDeg * DEG2RAD;
    Vec3 blockU = normalize(dirU * std::cos(tr) + dirUp * std::sin(tr));
    Vec3 blockV = normalize(dirUp * std::cos(tr) - dirU * std::sin(tr));
    Vec3 blockN = normalize(dirN * std::cos(pr) + blockV * std::sin(pr));
    blockV = normalize(cross(blockN, blockU));

    // Fine stepped slate plate grid
    float stepX = std::max(0.016f, spec.voxelSize.x * 0.58f);
    float stepZ = std::max(0.016f, spec.voxelSize.z * 0.62f);
    float stepY = std::max(0.009f, spec.voxelSize.y * 0.78f);

    int nx = std::max(8, static_cast<int>(spanLen / stepX));
    int nz = std::max(4, static_cast<int>(spec.depthSpan / stepZ));

    for (int ix = 0; ix < nx; ++ix) {
        float ux = (static_cast<float>(ix) + 0.5f) / static_cast<float>(nx);
        for (int iz = 0; iz < nz; ++iz) {
            float uz = (static_cast<float>(iz) + 0.5f) / static_cast<float>(nz);

            float edgeFalloff = 0.62f + 0.38f * std::sin(ux * PI);
            float macroRidge = ridged3D(ux * 3.0f * spec.noiseScale, uz * 2.5f * spec.noiseScale, 0.5f, 4, seed + 17);
            float detailBlock = ridged3D(ux * 11.0f * spec.noiseScale, uz * 9.0f * spec.noiseScale, 1.8f, 2, seed + 79);
            float quantized = std::floor((macroRidge * 0.78f + detailBlock * 0.22f) * 10.0f) / 10.0f;
            float hFrac = lerpf(macroRidge, quantized, 0.68f) * edgeFalloff;
            int stackCount = static_cast<int>(std::floor((hFrac * spec.height) / stepY));
            if (stackCount <= 0) continue;

            // Emit solid dark bedrock pillar underneath so the terrace never floats over a black void!
            int startK = std::max(0, stackCount - 9);
            {
                Vec3 baseFoot = spec.p0 + (spec.p1 - spec.p0) * ux + dirN * ((uz - 0.5f) * spec.depthSpan);
                float fillTop = static_cast<float>(startK) * stepY;
                float fillBot = -2.2f;
                float fillH = std::max(0.15f, fillTop - fillBot);
                PrismInstance fp;
                fp.center = baseFoot + dirUp * ((fillTop + fillBot) * 0.5f);
                fp.axisX = blockU;
                fp.axisY = blockN;
                fp.axisZ = blockV;
                fp.halfExt = {spec.voxelSize.x * 0.62f, spec.voxelSize.z * 0.62f, fillH * 0.52f};
                Vec3 fcol = ramp.sample(0.12f);
                fp.colorBase = fcol * 0.40f;
                fp.colorTip  = fcol * 0.85f;
                fp.sssColor  = ramp.subsurfaceColor;
                fp.cavityBase = 0.08f;
                fp.cavityTip  = 0.28f;
                fp.subsurface = ramp.subsurface;
                fp.roughness  = 0.78f;
                out.push_back(fp);
            }
            for (int k = startK; k < stackCount; ++k) {
                if (rng.uniform() > spec.density) continue;
                float kFrac = static_cast<float>(k) / std::max(1.0f, static_cast<float>(stackCount));
                bool isTopPlate = (k == stackCount - 1);

                Vec3 pos = spec.p0 + (spec.p1 - spec.p0) * ux
                    + dirN * ((uz - 0.5f) * spec.depthSpan)
                    + dirUp * (static_cast<float>(k) * stepY);

                float lenJit = rng.range(0.55f, 1.35f);
                float depJit = rng.range(0.65f, 1.25f);
                float tone = clampf(0.10f + kFrac * 0.44f + macroRidge * 0.28f + (isTopPlate ? 0.16f : 0.0f) + rng.signedUniform() * 0.06f, 0.02f, 0.96f);
                Vec3 col = ramp.sample(tone);

                PrismInstance p;
                p.center = pos;
                p.axisX = blockU;
                p.axisY = blockN;
                p.axisZ = blockV;
                p.halfExt = {
                    spec.voxelSize.x * 0.50f * lenJit,
                    spec.voxelSize.z * 0.50f * depJit,
                    spec.voxelSize.y * 0.42f * rng.range(0.75f, 1.15f)
                };
                p.colorBase = col * 0.45f;
                p.colorTip  = col * (isTopPlate ? 1.24f : 1.10f);
                p.sssColor  = ramp.subsurfaceColor;
                p.cavityBase = clampf(0.12f + kFrac * 0.34f, 0.06f, 0.72f);
                p.cavityTip  = clampf(0.32f + kFrac * 0.56f, 0.18f, 0.98f);
                p.subsurface = ramp.subsurface;
                p.roughness  = clampf(ramp.roughness + rng.signedUniform() * 0.08f, 0.28f, 0.90f);
                out.push_back(p);

                // Micro-scale architectural cubic detail blocks along exposed stair crests!
                if (isTopPlate && detailBlock > 0.54f && rng.uniform() < 0.55f) {
                    int minis = rng.uniform() < 0.5f ? 2 : 1;
                    for (int m = 0; m < minis; ++m) {
                        PrismInstance mp = p;
                        mp.center = pos + blockU * rng.signedUniform() * spec.voxelSize.x * 0.45f
                                        + blockN * rng.signedUniform() * spec.voxelSize.z * 0.40f
                                        + blockV * (spec.voxelSize.y * rng.range(0.6f, 1.4f));
                        mp.halfExt = {
                            spec.voxelSize.x * rng.range(0.16f, 0.34f),
                            spec.voxelSize.z * rng.range(0.18f, 0.36f),
                            spec.voxelSize.y * rng.range(0.32f, 0.65f)
                        };
                        Vec3 mcol = ramp.sample(clampf(tone + 0.14f, 0.1f, 1.0f));
                        mp.colorBase = mcol * 0.55f;
                        mp.colorTip  = mcol * 1.28f;
                        out.push_back(mp);
                    }
                }
            }
        }
    }
}

void buildWorldGeometry(const WorldSpec& world, std::vector<PrismInstance>& outPrisms) {
    outPrisms.clear();
    outPrisms.reserve(1500000);

    for (const auto& sw : world.strataWalls) {
        generateStrataWall(sw, resolveRamp(world, sw.palette), world.seed, outPrisms);
    }
    for (const auto& bc : world.basaltCurtains) {
        generateBasaltCurtain(bc, resolveRamp(world, bc.palette), world.seed, outPrisms);
    }
    for (const auto& vs : world.voxelShelves) {
        generateVoxelShelf(vs, resolveRamp(world, vs.palette), world.seed, outPrisms);
    }
    for (const auto& bl : world.blooms) {
        generateRadialPrismBloom(bl, resolveRamp(world, bl.palette), world.seed, outPrisms);
    }
}

} // namespace ray

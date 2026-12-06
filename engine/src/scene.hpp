#pragma once

#include "json.hpp"
#include "math.hpp"
#include <map>
#include <string>
#include <vector>

namespace ray {

struct ColorStop {
    float t = 0.0f;
    Vec3 color; // linear RGB
};

struct ColorRamp {
    std::vector<ColorStop> stops;
    float subsurface = 0.0f;
    float roughness = 0.55f;
    Vec3 subsurfaceColor = {0.7f, 0.05f, 0.12f};

    Vec3 sample(float t) const {
        if (stops.empty()) return {0.5f, 0.2f, 0.3f};
        if (t <= stops.front().t) return stops.front().color;
        if (t >= stops.back().t) return stops.back().color;
        for (size_t i = 0; i + 1 < stops.size(); ++i) {
            if (t >= stops[i].t && t <= stops[i + 1].t) {
                float span = stops[i + 1].t - stops[i].t;
                float u = (span > 1e-6f) ? ((t - stops[i].t) / span) : 0.0f;
                return lerp(stops[i].color, stops[i + 1].color, u);
            }
        }
        return stops.back().color;
    }
};

struct CameraSpec {
    Vec3 position = {0.0f, 0.0f, 12.0f};
    Vec3 target = {0.0f, 0.0f, 0.0f};
    Vec3 up = {0.0f, 1.0f, 0.0f};
    float fovYDeg = 36.0f;
    float zNear = 0.5f;
    float zFar = 60.0f;
};

struct LightingSpec {
    Vec3 keyDir = normalize(Vec3(-0.62f, 0.55f, 0.56f));
    Vec3 keyColor = {1.0f, 0.78f, 0.84f};
    float keyIntensity = 2.6f;

    Vec3 fillDir = normalize(Vec3(0.55f, 0.65f, 0.35f));
    Vec3 fillColor = {0.32f, 0.38f, 0.68f};
    float fillIntensity = 0.55f;

    Vec3 skyColor = {0.14f, 0.11f, 0.28f};
    Vec3 groundColor = {0.05f, 0.015f, 0.07f};
    float ambientIntensity = 0.65f;

    Vec3 rimColor = {1.0f, 0.70f, 0.78f};
    float rimIntensity = 0.55f;

    Vec3 fogColor = {0.025f, 0.008f, 0.042f};
    float fogStart = 14.5f;
    float fogDensity = 0.075f;

    Vec3 bgTop = {0.012f, 0.004f, 0.024f};
    Vec3 bgBottom = {0.005f, 0.002f, 0.014f};

    float exposure = 1.15f;
    float contrast = 1.08f;
    float saturation = 1.12f;
    float aoStrength = 0.88f;
    float shadowStrength = 0.78f;
};

struct RadialBloomSpec {
    std::string id;
    uint32_t seed = 1;
    bool useScreenPos = false;
    Vec3 position = {0, 0, 0};     // world pos OR (screenU, screenV, worldZ)
    Vec3 aim = {0.0f, 0.15f, 1.0f};
    float radius = 1.5f;
    Vec2 scaleXY = {1.0f, 1.0f};
    float cupDepth = 0.45f;
    int tierCount = 5;
    int subLayers = 4;
    float density = 1.0f;          // scales prism count
    float needleWidth = 0.024f;
    float needleThickness = 0.020f;
    float lobeFreq = 5.0f;
    float lobeAmp = 0.18f;
    float subLobeFreq = 19.0f;
    float subLobeAmp = 0.10f;
    float ribFreq = 72.0f;
    float ribAmp = 0.07f;
    float tipJitter = 0.075f;
    float arcStartDeg = 0.0f;
    float arcEndDeg = 360.0f;
    float minPolarDeg = 12.0f;
    float maxPolarDeg = 88.0f;
    float cavityRadius = 0.18f;
    float cavityDarkness = 0.92f;
    float innerBoost = 0.0f;       // optional glowing core boost
    std::string palette = "hero_crimson";
    bool hasSideTint = false;
    Vec3 sideTintColor = {0.5f, 0.55f, 0.8f};
    Vec3 sideTintDir = {1.0f, 0.0f, 0.0f};
    float sideTintStrength = 0.0f;
    bool bushMode = false;         // denser nodular coral mound (for dark indigo ridges)
};

struct StrataWallSpec {
    std::string id;
    uint32_t seed = 100;
    Vec3 p0 = {-4, 0, -4};
    Vec3 p1 = {0, 0, -4};
    float height = 2.5f;
    float heightEnd = -1.0f;       // optional tapered/sloped cliff height at p1 (<0 means same as height)
    float baseSlopeY = 0.0f;       // vertical tilt of strata lines along wall
    Vec3 normalOverride = {0, 0, 0};
    bool hasNormalOverride = false;
    int slabCount = 70;
    int segments = 90;
    float reliefDepth = 0.65f;
    float strataContrast = 0.35f;
    float overhangAmp = 0.35f;
    float topCragAmp = 0.35f;
    float bottomCragAmp = 0.2f;
    float noiseScale = 1.2f;
    bool castsShadow = true;
    bool microEncrust = true;      // adds surreal fractal micro-spires & crystalline ledges
    float corniceStrength = 0.55f; // protruding sunlit architectural cornice bands
    std::string palette = "basalt_plum";
};

struct BasaltCurtainSpec {
    std::string id;
    uint32_t seed = 200;
    Vec3 p0 = {-4, -1, -2};
    Vec3 p1 = {0, -1, -2};
    float baseY = -2.2f;
    float topY = 0.6f;
    int depthLayers = 8;
    float depthSpan = 0.9f;
    float columnWidth = 0.036f;
    float heightNoiseAmp = 0.65f;
    float noiseScale = 1.4f;
    std::string palette = "basalt_columns";
};

struct VoxelShelfSpec {
    std::string id;
    uint32_t seed = 300;
    Vec3 p0 = {-2, -2.5f, 3.0f};
    Vec3 p1 = {4, -2.2f, 3.0f};
    float depthSpan = 1.6f;
    float height = 1.0f;
    Vec3 voxelSize = {0.14f, 0.036f, 0.085f};
    float tiltDeg = 8.0f;
    float pitchDeg = 6.0f;
    float noiseScale = 1.1f;
    float density = 0.85f;
    std::string palette = "slate_voxel";
};

struct CitadelSpec {
    std::string id;
    uint32_t seed = 150;
    Vec3 prowPos = {-3.5f, 1.0f, -1.0f}; // exact 3D position of the sharp 90-deg prow corner at cornice level
    float yawDeg = 38.0f;                // rotation around Y (right face recedes back-right, left face recedes back-left)
    float widthRight = 3.2f;             // extent along right face (+localX)
    float widthLeft = 2.6f;              // extent along left face (-localZ)
    float upperHeight = 1.45f;           // horizontal strata ziggurat height above cornice
    float lowerDepth = 2.4f;             // vertical basalt organ-pipe column cliff height below cornice
    float corniceYOffset = 0.0f;         // local Y of glowing architectural cornice ledge
    float slopeRight = -0.30f;           // natural ridge slope along right face
    float slopeLeft = 0.08f;             // natural ridge slope along left face
    float strataFreq = 32.0f;            // horizontal micro-lamination density
    float columnScale = 0.042f;          // vertical micro-column grid cell size
    float encrustStrength = 0.45f;       // surreal fractal mineral encrustations on upper ledges
    bool hasLeftWing = true;             // secondary left promontory creating the shadowed recessed alcove
    Vec3 leftWingOffset = {-1.8f, 0.35f, -0.45f};
    Vec3 leftWingSize = {2.2f, 1.5f, 1.4f};
    bool castsShadow = true;
    std::string strataPalette = "basalt_plum_lit";
    std::string columnPalette = "basalt_columns_lit";
};

struct WorldSpec {
    std::string name;
    std::string version = "1.0";
    int defaultWidth = 1024;
    int defaultHeight = 571;
    uint32_t seed = 42;
    CameraSpec camera;
    LightingSpec lighting;
    std::map<std::string, ColorRamp> palettes;
    std::vector<CitadelSpec> citadels;
    std::vector<StrataWallSpec> strataWalls;
    std::vector<BasaltCurtainSpec> basaltCurtains;
    std::vector<VoxelShelfSpec> voxelShelves;
    std::vector<RadialBloomSpec> blooms;
};

namespace detail {
inline Vec3 parseVec3(const json::Value& v, const Vec3& def = {0, 0, 0}) {
    if (!v.isArray() || v.aval.size() < 3) return def;
    return {
        static_cast<float>(v.aval[0].nval),
        static_cast<float>(v.aval[1].nval),
        static_cast<float>(v.aval[2].nval)
    };
}

inline Vec2 parseVec2(const json::Value& v, const Vec2& def = {1, 1}) {
    if (!v.isArray() || v.aval.size() < 2) return def;
    return {
        static_cast<float>(v.aval[0].nval),
        static_cast<float>(v.aval[1].nval)
    };
}

inline Vec3 parseColor(const json::Value& v, const Vec3& def = {0.5f, 0.2f, 0.3f}) {
    if (v.isString()) return hexToLinear(v.sval);
    if (v.isArray() && v.aval.size() >= 3) return srgbToLinear(parseVec3(v));
    return def;
}

inline Vec3 unprojectScreenPos(const CameraSpec& cam, float aspect, float u, float v, float worldZ) {
    // Camera looks roughly along -Z from cam.position toward cam.target.
    // Compute exact ray through screen (u in [0,1] left->right, v in [0,1] top->bottom)
    // and intersect with plane z = worldZ.
    Vec3 forward = normalize(cam.target - cam.position);
    Vec3 right = normalize(cross(forward, cam.up));
    Vec3 up = cross(right, forward);

    float tanHalfY = std::tan(cam.fovYDeg * 0.5f * DEG2RAD);
    float tanHalfX = tanHalfY * aspect;

    float ndcX = u * 2.0f - 1.0f;
    float ndcY = 1.0f - v * 2.0f;

    Vec3 rayDir = normalize(forward + right * (ndcX * tanHalfX) + up * (ndcY * tanHalfY));
    if (std::fabs(rayDir.z) < 1e-5f) return {0.0f, 0.0f, worldZ};
    float t = (worldZ - cam.position.z) / rayDir.z;
    return cam.position + rayDir * t;
}
} // namespace detail

inline WorldSpec loadWorldSpec(const std::string& path) {
    json::Value root = json::parseFile(path);
    WorldSpec w;
    w.name = root.str("name", "unnamed");
    w.version = root.str("version", "1.0");
    w.defaultWidth = root.integer("width", 1024);
    w.defaultHeight = root.integer("height", 571);
    w.seed = static_cast<uint32_t>(root.integer("seed", 42));

    if (root.has("camera")) {
        const auto& c = root.at("camera");
        if (c.has("position")) w.camera.position = detail::parseVec3(c.at("position"), w.camera.position);
        if (c.has("target"))   w.camera.target   = detail::parseVec3(c.at("target"),   w.camera.target);
        if (c.has("up"))       w.camera.up       = detail::parseVec3(c.at("up"),       w.camera.up);
        w.camera.fovYDeg = c.num("fovYDeg", w.camera.fovYDeg);
        w.camera.zNear   = c.num("zNear",   w.camera.zNear);
        w.camera.zFar    = c.num("zFar",    w.camera.zFar);
    }

    float aspect = static_cast<float>(w.defaultWidth) / static_cast<float>(w.defaultHeight);

    if (root.has("lighting")) {
        const auto& l = root.at("lighting");
        if (l.has("keyDir"))      w.lighting.keyDir      = normalize(detail::parseVec3(l.at("keyDir"), w.lighting.keyDir));
        if (l.has("keyColor"))    w.lighting.keyColor    = detail::parseColor(l.at("keyColor"), w.lighting.keyColor);
        w.lighting.keyIntensity = l.num("keyIntensity", w.lighting.keyIntensity);

        if (l.has("fillDir"))     w.lighting.fillDir     = normalize(detail::parseVec3(l.at("fillDir"), w.lighting.fillDir));
        if (l.has("fillColor"))   w.lighting.fillColor   = detail::parseColor(l.at("fillColor"), w.lighting.fillColor);
        w.lighting.fillIntensity = l.num("fillIntensity", w.lighting.fillIntensity);

        if (l.has("skyColor"))    w.lighting.skyColor    = detail::parseColor(l.at("skyColor"), w.lighting.skyColor);
        if (l.has("groundColor")) w.lighting.groundColor = detail::parseColor(l.at("groundColor"), w.lighting.groundColor);
        w.lighting.ambientIntensity = l.num("ambientIntensity", w.lighting.ambientIntensity);

        if (l.has("rimColor"))    w.lighting.rimColor    = detail::parseColor(l.at("rimColor"), w.lighting.rimColor);
        w.lighting.rimIntensity = l.num("rimIntensity", w.lighting.rimIntensity);

        if (l.has("fogColor"))    w.lighting.fogColor    = detail::parseColor(l.at("fogColor"), w.lighting.fogColor);
        w.lighting.fogStart   = l.num("fogStart",   w.lighting.fogStart);
        w.lighting.fogDensity = l.num("fogDensity", w.lighting.fogDensity);

        if (l.has("bgTop"))       w.lighting.bgTop       = detail::parseColor(l.at("bgTop"), w.lighting.bgTop);
        if (l.has("bgBottom"))    w.lighting.bgBottom    = detail::parseColor(l.at("bgBottom"), w.lighting.bgBottom);

        w.lighting.exposure       = l.num("exposure",       w.lighting.exposure);
        w.lighting.contrast       = l.num("contrast",       w.lighting.contrast);
        w.lighting.saturation     = l.num("saturation",     w.lighting.saturation);
        w.lighting.aoStrength     = l.num("aoStrength",     w.lighting.aoStrength);
        w.lighting.shadowStrength = l.num("shadowStrength", w.lighting.shadowStrength);
    }

    if (root.has("palettes")) {
        const auto& pals = root.at("palettes");
        for (const auto& [name, pv] : pals.oval) {
            ColorRamp ramp;
            ramp.subsurface = pv.num("subsurface", 0.0f);
            ramp.roughness  = pv.num("roughness", 0.55f);
            if (pv.has("subsurfaceColor")) {
                ramp.subsurfaceColor = detail::parseColor(pv.at("subsurfaceColor"), ramp.subsurfaceColor);
            }
            if (pv.has("stops") && pv.at("stops").isArray()) {
                for (const auto& sv : pv.at("stops").aval) {
                    ColorStop st;
                    st.t = sv.num("t", 0.0f);
                    st.color = detail::parseColor(sv.at("color"));
                    ramp.stops.push_back(st);
                }
            }
            w.palettes[name] = ramp;
        }
    }

    auto resolvePoint = [&](const json::Value& obj, const std::string& key, const std::string& screenKey, const Vec3& def) -> Vec3 {
        if (obj.has(screenKey)) {
            Vec3 sv = detail::parseVec3(obj.at(screenKey));
            return detail::unprojectScreenPos(w.camera, aspect, sv.x, sv.y, sv.z);
        }
        if (obj.has(key)) return detail::parseVec3(obj.at(key), def);
        return def;
    };

    if (root.has("citadels") && root.at("citadels").isArray()) {
        uint32_t idx = 0;
        for (const auto& v : root.at("citadels").aval) {
            CitadelSpec c;
            c.id = v.str("id", "citadel_" + std::to_string(idx));
            c.seed = static_cast<uint32_t>(v.integer("seed", static_cast<int>(150 + idx * 29)));
            c.prowPos = resolvePoint(v, "prowPos", "screenProw", c.prowPos);
            c.yawDeg = v.num("yawDeg", c.yawDeg);
            c.widthRight = v.num("widthRight", c.widthRight);
            c.widthLeft = v.num("widthLeft", c.widthLeft);
            c.upperHeight = v.num("upperHeight", c.upperHeight);
            c.lowerDepth = v.num("lowerDepth", c.lowerDepth);
            c.corniceYOffset = v.num("corniceYOffset", c.corniceYOffset);
            c.slopeRight = v.num("slopeRight", c.slopeRight);
            c.slopeLeft = v.num("slopeLeft", c.slopeLeft);
            c.strataFreq = v.num("strataFreq", c.strataFreq);
            c.columnScale = v.num("columnScale", c.columnScale);
            c.encrustStrength = v.num("encrustStrength", c.encrustStrength);
            c.hasLeftWing = v.boolean("hasLeftWing", true);
            if (v.has("leftWingOffset")) c.leftWingOffset = detail::parseVec3(v.at("leftWingOffset"), c.leftWingOffset);
            if (v.has("leftWingSize")) c.leftWingSize = detail::parseVec3(v.at("leftWingSize"), c.leftWingSize);
            c.castsShadow = v.boolean("castsShadow", true);
            c.strataPalette = v.str("strataPalette", c.strataPalette);
            c.columnPalette = v.str("columnPalette", c.columnPalette);
            w.citadels.push_back(c);
            ++idx;
        }
    }

    if (root.has("strataWalls") && root.at("strataWalls").isArray()) {
        uint32_t idx = 0;
        for (const auto& v : root.at("strataWalls").aval) {
            StrataWallSpec s;
            s.id = v.str("id", "strata_" + std::to_string(idx));
            s.seed = static_cast<uint32_t>(v.integer("seed", static_cast<int>(100 + idx * 17)));
            s.p0 = resolvePoint(v, "p0", "screenP0", s.p0);
            s.p1 = resolvePoint(v, "p1", "screenP1", s.p1);
            s.height = v.num("height", s.height);
            s.heightEnd = v.num("heightEnd", -1.0f);
            s.baseSlopeY = v.num("baseSlopeY", s.baseSlopeY);
            if (v.has("normal")) {
                s.normalOverride = normalize(detail::parseVec3(v.at("normal")));
                s.hasNormalOverride = true;
            }
            s.slabCount = v.integer("slabCount", s.slabCount);
            s.segments = v.integer("segments", s.segments);
            s.reliefDepth = v.num("reliefDepth", s.reliefDepth);
            s.strataContrast = v.num("strataContrast", s.strataContrast);
            s.overhangAmp = v.num("overhangAmp", s.overhangAmp);
            s.topCragAmp = v.num("topCragAmp", s.topCragAmp);
            s.bottomCragAmp = v.num("bottomCragAmp", s.bottomCragAmp);
            s.noiseScale = v.num("noiseScale", s.noiseScale);
            s.castsShadow = v.boolean("castsShadow", true);
            s.microEncrust = v.boolean("microEncrust", true);
            s.corniceStrength = v.num("corniceStrength", 0.55f);
            s.palette = v.str("palette", s.palette);
            w.strataWalls.push_back(s);
            ++idx;
        }
    }

    if (root.has("basaltCurtains") && root.at("basaltCurtains").isArray()) {
        uint32_t idx = 0;
        for (const auto& v : root.at("basaltCurtains").aval) {
            BasaltCurtainSpec b;
            b.id = v.str("id", "basalt_" + std::to_string(idx));
            b.seed = static_cast<uint32_t>(v.integer("seed", static_cast<int>(200 + idx * 19)));
            b.p0 = resolvePoint(v, "p0", "screenP0", b.p0);
            b.p1 = resolvePoint(v, "p1", "screenP1", b.p1);
            b.baseY = v.num("baseY", b.baseY);
            b.topY = v.num("topY", b.topY);
            b.depthLayers = v.integer("depthLayers", b.depthLayers);
            b.depthSpan = v.num("depthSpan", b.depthSpan);
            b.columnWidth = v.num("columnWidth", b.columnWidth);
            b.heightNoiseAmp = v.num("heightNoiseAmp", b.heightNoiseAmp);
            b.noiseScale = v.num("noiseScale", b.noiseScale);
            b.palette = v.str("palette", b.palette);
            w.basaltCurtains.push_back(b);
            ++idx;
        }
    }

    if (root.has("voxelShelves") && root.at("voxelShelves").isArray()) {
        uint32_t idx = 0;
        for (const auto& v : root.at("voxelShelves").aval) {
            VoxelShelfSpec s;
            s.id = v.str("id", "voxel_" + std::to_string(idx));
            s.seed = static_cast<uint32_t>(v.integer("seed", static_cast<int>(300 + idx * 23)));
            s.p0 = resolvePoint(v, "p0", "screenP0", s.p0);
            s.p1 = resolvePoint(v, "p1", "screenP1", s.p1);
            s.depthSpan = v.num("depthSpan", s.depthSpan);
            s.height = v.num("height", s.height);
            if (v.has("voxelSize")) s.voxelSize = detail::parseVec3(v.at("voxelSize"), s.voxelSize);
            s.tiltDeg = v.num("tiltDeg", s.tiltDeg);
            s.pitchDeg = v.num("pitchDeg", s.pitchDeg);
            s.noiseScale = v.num("noiseScale", s.noiseScale);
            s.density = v.num("density", s.density);
            s.palette = v.str("palette", s.palette);
            w.voxelShelves.push_back(s);
            ++idx;
        }
    }

    if (root.has("blooms") && root.at("blooms").isArray()) {
        uint32_t idx = 0;
        for (const auto& v : root.at("blooms").aval) {
            RadialBloomSpec b;
            b.id = v.str("id", "bloom_" + std::to_string(idx));
            b.seed = static_cast<uint32_t>(v.integer("seed", static_cast<int>(500 + idx * 31)));
            if (v.has("screenPos")) {
                Vec3 sv = detail::parseVec3(v.at("screenPos"));
                b.position = detail::unprojectScreenPos(w.camera, aspect, sv.x, sv.y, sv.z);
                b.useScreenPos = true;
            } else if (v.has("position")) {
                b.position = detail::parseVec3(v.at("position"));
            }
            if (v.has("aim")) b.aim = normalize(detail::parseVec3(v.at("aim"), b.aim));
            b.radius = v.num("radius", b.radius);
            if (v.has("scaleXY")) b.scaleXY = detail::parseVec2(v.at("scaleXY"), b.scaleXY);
            b.cupDepth = v.num("cupDepth", b.cupDepth);
            b.tierCount = v.integer("tierCount", b.tierCount);
            b.subLayers = v.integer("subLayers", b.subLayers);
            b.density = v.num("density", b.density);
            b.needleWidth = v.num("needleWidth", b.needleWidth);
            b.needleThickness = v.num("needleThickness", b.needleThickness);
            b.lobeFreq = v.num("lobeFreq", b.lobeFreq);
            b.lobeAmp = v.num("lobeAmp", b.lobeAmp);
            b.subLobeFreq = v.num("subLobeFreq", b.subLobeFreq);
            b.subLobeAmp = v.num("subLobeAmp", b.subLobeAmp);
            b.ribFreq = v.num("ribFreq", b.ribFreq);
            b.ribAmp = v.num("ribAmp", b.ribAmp);
            b.tipJitter = v.num("tipJitter", b.tipJitter);
            b.arcStartDeg = v.num("arcStartDeg", b.arcStartDeg);
            b.arcEndDeg = v.num("arcEndDeg", b.arcEndDeg);
            b.minPolarDeg = v.num("minPolarDeg", b.minPolarDeg);
            b.maxPolarDeg = v.num("maxPolarDeg", b.maxPolarDeg);
            b.cavityRadius = v.num("cavityRadius", b.cavityRadius);
            b.cavityDarkness = v.num("cavityDarkness", b.cavityDarkness);
            b.innerBoost = v.num("innerBoost", b.innerBoost);
            b.palette = v.str("palette", b.palette);
            if (v.has("sideTintColor")) {
                b.hasSideTint = true;
                b.sideTintColor = detail::parseColor(v.at("sideTintColor"));
                if (v.has("sideTintDir")) b.sideTintDir = normalize(detail::parseVec3(v.at("sideTintDir"), b.sideTintDir));
                b.sideTintStrength = v.num("sideTintStrength", 0.55f);
            }
            b.bushMode = v.boolean("bushMode", false);
            w.blooms.push_back(b);
            ++idx;
        }
    }

    return w;
}

} // namespace ray

#pragma once

#include "math.hpp"
#include "scene.hpp"
#include <vector>

namespace ray {

// Compact 3D oriented micro-prism (box/rod/slab) primitive.
// Every procedural motif emits arrays of PrismInstance, enabling
// unified 3D occlusion, shadow casting, multi-scale AO, and world stitching.
struct PrismInstance {
    Vec3 center;
    Vec3 axisX;    // unit local X
    Vec3 axisY;    // unit local Y
    Vec3 axisZ;    // unit local Z (often primary extrusion axis)
    Vec3 halfExt;  // half-extents along local X, Y, Z
    Vec3 colorBase; // linear albedo at prism root (-Z)
    Vec3 colorTip;  // linear albedo at prism tip (+Z)
    Vec3 sssColor;  // subsurface scatter tint
    float cavityBase = 0.0f; // 0 = dark crevice, 1 = fully exposed
    float cavityTip  = 1.0f;
    float subsurface = 0.0f;
    float roughness  = 0.55f;
    float emissive   = 0.0f;
    bool castsShadow = true;
};

void buildWorldGeometry(const WorldSpec& world, std::vector<PrismInstance>& outPrisms);

void generateRadialPrismBloom(
    const RadialBloomSpec& spec,
    const ColorRamp& ramp,
    uint32_t worldSeed,
    std::vector<PrismInstance>& out
);

void generateStrataWall(
    const StrataWallSpec& spec,
    const ColorRamp& ramp,
    uint32_t worldSeed,
    std::vector<PrismInstance>& out
);

void generateBasaltCurtain(
    const BasaltCurtainSpec& spec,
    const ColorRamp& ramp,
    uint32_t worldSeed,
    std::vector<PrismInstance>& out
);

void generateVoxelShelf(
    const VoxelShelfSpec& spec,
    const ColorRamp& ramp,
    uint32_t worldSeed,
    std::vector<PrismInstance>& out
);

} // namespace ray

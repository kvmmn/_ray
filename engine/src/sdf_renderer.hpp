#pragma once

#include "renderer.hpp"
#include "scene.hpp"

namespace ray {

// Continuous 3D Signed Distance Field (SDF) Raymarcher with:
// - Tile + per-ray bounding volume acceleration
// - Seamless 3D architectural fractal citadels (90-deg strata corners + solid vertical basalt columns)
// - Solid zero-gap radial fluted chrysanthemum coral fans with concentric ruffled tiers
// - Ridged multifractal dark-indigo coral mountains
// - Solid stepped twilight-slate voxel terraces
// - Raytraced soft shadows + 6-step 3D volumetric SDF ambient occlusion + adaptive SSAA
RenderResult renderWorldSDF(
    const WorldSpec& world,
    const RenderOptions& opts
);

} // namespace ray

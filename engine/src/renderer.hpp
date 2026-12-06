#pragma once

#include "geometry.hpp"
#include "scene.hpp"
#include <cstdint>
#include <vector>

namespace ray {

struct RenderOptions {
    int width = 1024;
    int height = 571;
    int ssaa = 2;             // 1 or 2 (renders at width*ssaa x height*ssaa then downsamples)
    int shadowMapSize = 2048; // 0 to disable shadows
    int threads = 0;          // 0 = auto hardware_concurrency
};

struct RenderResult {
    int width = 0;
    int height = 0;
    std::vector<uint8_t> rgb; // width * height * 3 sRGB
};

RenderResult renderWorld(
    const WorldSpec& world,
    const std::vector<PrismInstance>& prisms,
    const RenderOptions& opts
);

} // namespace ray

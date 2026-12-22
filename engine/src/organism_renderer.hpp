#pragma once

#include "math.hpp"
#include "png_reader.hpp"
#include <cstdint>
#include <string>
#include <vector>

namespace ray {

struct BodyParams {
    float vitality = 0.65f;
    float warmth = 0.55f;
    float tension = 0.25f;
    float curiosity = 0.60f;
    float coherence = 0.72f;
    float hue = 28.0f;
    float scale = 1.0f;
};

struct ProgramParams {
    float proliferation = 0.40f;
    float stress = 0.25f;
    float motility = 0.50f;
    float metabolism = 0.60f;
    float apoptosis = 0.12f;
    float differentiation = 0.58f;
};

struct NcaGrid {
    int rows = 0;
    int cols = 0;
    int channels = 0;
    std::vector<float> data;

    bool valid() const {
        return rows >= 2 && cols >= 2 && channels >= 1 &&
               static_cast<int>(data.size()) >= rows * cols * channels;
    }
};

struct SignalPoint {
    float x = 0.5f;
    float y = 0.5f;
    std::string kind = "calm_region";
    float strength = 0.6f;
};

struct TrailPoint {
    float x = 0.5f;
    float y = 0.5f;
    float weight = 0.5f;
};

struct OrganismSpec {
    uint32_t seed = 42;
    float time = 0.0f;
    Vec2 pos = {0.5f, 0.5f};
    float radius = 0.17f;
    Vec2 vel = {0.0f, 0.0f};
    BodyParams body;
    ProgramParams programs;
    NcaGrid ncaGrid;
    std::vector<SignalPoint> signals;
    std::vector<TrailPoint> trail;
};

struct OrganismRenderOptions {
    int width = 0;   // 0 = use world width
    int height = 0;  // 0 = use world height
    int threads = 0; // 0 = auto (hardware_concurrency)
};

OrganismSpec loadOrganismSpec(const std::string& jsonPath);

// Renders Ray physically inside the supplied image-world.
// Returns tightly packed 8-bit RGB buffer (width * height * 3).
std::vector<uint8_t> renderOrganism(
    const ImageRGBA& world,
    const OrganismSpec& spec,
    const OrganismRenderOptions& opts,
    int& outWidth,
    int& outHeight
);

} // namespace ray

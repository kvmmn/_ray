#include "geometry.hpp"
#include "png_writer.hpp"
#include "renderer.hpp"
#include "scene.hpp"
#include "sdf_renderer.hpp"
#include <cstdlib>
#include <iostream>
#include <string>

static void printUsage(const char* prog) {
    std::cerr << "Usage: " << prog << " --scene <world.json> --out <output.png> "
              << "[--mode sdf|prism] [--width W] [--height H] [--ssaa 1|2|4] [--shadow 2048] [--seed N] [--threads T]\n";
}

int main(int argc, char** argv) {
    std::string scenePath;
    std::string outPath;
    std::string mode = "sdf";
    int widthOverride = 0;
    int heightOverride = 0;
    int ssaa = 2;
    int shadowSize = 2048;
    int threads = 0;
    bool hasSeedOverride = false;
    uint32_t seedOverride = 42;

    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        auto nextArg = [&]() -> std::string {
            if (i + 1 >= argc) {
                throw std::runtime_error("Missing value for " + arg);
            }
            return argv[++i];
        };
        if (arg == "--scene" || arg == "-s") scenePath = nextArg();
        else if (arg == "--out" || arg == "-o") outPath = nextArg();
        else if (arg == "--mode" || arg == "-m") mode = nextArg();
        else if (arg == "--width" || arg == "-w") widthOverride = std::atoi(nextArg().c_str());
        else if (arg == "--height" || arg == "-h") heightOverride = std::atoi(nextArg().c_str());
        else if (arg == "--ssaa") ssaa = std::atoi(nextArg().c_str());
        else if (arg == "--shadow") shadowSize = std::atoi(nextArg().c_str());
        else if (arg == "--threads") threads = std::atoi(nextArg().c_str());
        else if (arg == "--seed") {
            seedOverride = static_cast<uint32_t>(std::strtoul(nextArg().c_str(), nullptr, 10));
            hasSeedOverride = true;
        } else if (arg == "--help") {
            printUsage(argv[0]);
            return 0;
        } else {
            std::cerr << "Unknown argument: " << arg << "\n";
            printUsage(argv[0]);
            return 1;
        }
    }

    if (scenePath.empty() || outPath.empty()) {
        printUsage(argv[0]);
        return 1;
    }

    try {
        ray::WorldSpec world = ray::loadWorldSpec(scenePath);
        if (hasSeedOverride) world.seed = seedOverride;

        ray::RenderOptions opts;
        opts.width = widthOverride > 0 ? widthOverride : world.defaultWidth;
        opts.height = heightOverride > 0 ? heightOverride : world.defaultHeight;
        opts.ssaa = ssaa;
        opts.shadowMapSize = shadowSize;
        opts.threads = threads;

        ray::RenderResult img;
        if (mode == "prism") {
            std::vector<ray::PrismInstance> prisms;
            ray::buildWorldGeometry(world, prisms);
            img = ray::renderWorld(world, prisms, opts);
        } else {
            img = ray::renderWorldSDF(world, opts);
        }

        ray::writePNG(outPath, img.width, img.height, img.rgb);
        std::cout << "[ray-render] Wrote " << outPath << " (" << img.width << "x" << img.height << ", mode=" << mode << ")\n";
        return 0;
    } catch (const std::exception& ex) {
        std::cerr << "[ray-render] Error: " << ex.what() << "\n";
        return 1;
    }
}

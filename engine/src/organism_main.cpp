#include "organism_renderer.hpp"
#include "png_reader.hpp"
#include "png_writer.hpp"

#include <chrono>
#include <cstdlib>
#include <iostream>
#include <string>

static void printUsage(const char* prog) {
    std::cerr << "Usage: " << prog
              << " --world <surface.png> --spec <spec.json> --out <out.png> [--width W] [--height H] [--threads N]\n";
}

int main(int argc, char** argv) {
    std::string worldPath;
    std::string specPath;
    std::string outPath;
    int width = 0;
    int height = 0;
    int threads = 0;

    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        if (arg == "--world" && i + 1 < argc) {
            worldPath = argv[++i];
        } else if (arg == "--spec" && i + 1 < argc) {
            specPath = argv[++i];
        } else if (arg == "--out" && i + 1 < argc) {
            outPath = argv[++i];
        } else if (arg == "--width" && i + 1 < argc) {
            width = std::atoi(argv[++i]);
        } else if (arg == "--height" && i + 1 < argc) {
            height = std::atoi(argv[++i]);
        } else if (arg == "--threads" && i + 1 < argc) {
            threads = std::atoi(argv[++i]);
        } else if (arg == "--help" || arg == "-h") {
            printUsage(argv[0]);
            return 0;
        } else {
            std::cerr << "Unknown or incomplete argument: " << arg << "\n";
            printUsage(argv[0]);
            return 1;
        }
    }

    if (worldPath.empty() || specPath.empty() || outPath.empty()) {
        printUsage(argv[0]);
        return 1;
    }

    try {
        auto t0 = std::chrono::steady_clock::now();
        ray::ImageRGBA world = ray::readPNG(worldPath);
        ray::OrganismSpec spec = ray::loadOrganismSpec(specPath);

        ray::OrganismRenderOptions opts;
        opts.width = width;
        opts.height = height;
        opts.threads = threads;

        int outW = 0;
        int outH = 0;
        std::vector<uint8_t> rgb = ray::renderOrganism(world, spec, opts, outW, outH);
        ray::writePNG(outPath, outW, outH, rgb);

        auto t1 = std::chrono::steady_clock::now();
        double ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
        std::cout << "Rendered " << outW << "x" << outH << " -> " << outPath
                  << " (" << static_cast<int>(ms + 0.5) << " ms)\n";
        return 0;
    } catch (const std::exception& e) {
        std::cerr << "Error: " << e.what() << "\n";
        return 1;
    }
}

#pragma once

#include <cstdint>
#include <cstdio>
#include <stdexcept>
#include <string>
#include <vector>
#include <zlib.h>

namespace ray {

inline void writeBE32(std::vector<uint8_t>& out, uint32_t v) {
    out.push_back(static_cast<uint8_t>((v >> 24) & 0xFF));
    out.push_back(static_cast<uint8_t>((v >> 16) & 0xFF));
    out.push_back(static_cast<uint8_t>((v >> 8) & 0xFF));
    out.push_back(static_cast<uint8_t>(v & 0xFF));
}

inline void writeChunk(std::vector<uint8_t>& out, const char type[4], const uint8_t* data, size_t len) {
    writeBE32(out, static_cast<uint32_t>(len));
    size_t start = out.size();
    out.insert(out.end(), type, type + 4);
    if (len > 0) out.insert(out.end(), data, data + len);
    uLong crc = crc32(0L, Z_NULL, 0);
    crc = crc32(crc, out.data() + start, static_cast<uInt>(4 + len));
    writeBE32(out, static_cast<uint32_t>(crc));
}

inline void writePNG(const std::string& path, int width, int height, const std::vector<uint8_t>& rgb) {
    if (static_cast<int>(rgb.size()) != width * height * 3) {
        throw std::runtime_error("writePNG: invalid RGB buffer size");
    }

    // Prepare filtered scanlines (filter type 1: Sub for better compression)
    std::vector<uint8_t> raw;
    raw.reserve(static_cast<size_t>(height) * (1 + width * 3));
    for (int y = 0; y < height; ++y) {
        raw.push_back(1); // Sub filter
        const uint8_t* row = rgb.data() + static_cast<size_t>(y) * width * 3;
        for (int x = 0; x < width * 3; ++x) {
            uint8_t left = (x >= 3) ? row[x - 3] : 0;
            raw.push_back(static_cast<uint8_t>(row[x] - left));
        }
    }

    uLongf compBound = compressBound(static_cast<uLong>(raw.size()));
    std::vector<uint8_t> compressed(compBound);
    int zres = compress2(compressed.data(), &compBound, raw.data(), static_cast<uLong>(raw.size()), Z_DEFAULT_COMPRESSION);
    if (zres != Z_OK) {
        throw std::runtime_error("writePNG: zlib compress2 failed");
    }
    compressed.resize(compBound);

    std::vector<uint8_t> png;
    png.reserve(compressed.size() + 128);
    const uint8_t sig[8] = {137, 80, 78, 71, 13, 10, 26, 10};
    png.insert(png.end(), sig, sig + 8);

    std::vector<uint8_t> ihdr;
    writeBE32(ihdr, static_cast<uint32_t>(width));
    writeBE32(ihdr, static_cast<uint32_t>(height));
    ihdr.push_back(8); // bit depth
    ihdr.push_back(2); // color type: RGB
    ihdr.push_back(0); // compression
    ihdr.push_back(0); // filter
    ihdr.push_back(0); // interlace
    writeChunk(png, "IHDR", ihdr.data(), ihdr.size());
    writeChunk(png, "IDAT", compressed.data(), compressed.size());
    writeChunk(png, "IEND", nullptr, 0);

    FILE* fp = std::fopen(path.c_str(), "wb");
    if (!fp) throw std::runtime_error("Cannot open output PNG path: " + path);
    std::fwrite(png.data(), 1, png.size(), fp);
    std::fclose(fp);
}

} // namespace ray

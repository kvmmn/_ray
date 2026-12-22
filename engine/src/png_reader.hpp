#pragma once

#include <cstdint>
#include <cstdio>
#include <cstring>
#include <stdexcept>
#include <string>
#include <vector>
#include <zlib.h>

namespace ray {

struct ImageRGBA {
    int width = 0;
    int height = 0;
    std::vector<uint8_t> rgba; // width * height * 4, row-major top-to-bottom
};

inline uint32_t readBE32(const uint8_t* p) {
    return (static_cast<uint32_t>(p[0]) << 24) |
           (static_cast<uint32_t>(p[1]) << 16) |
           (static_cast<uint32_t>(p[2]) << 8) |
           static_cast<uint32_t>(p[3]);
}

inline uint8_t paethPredictor(uint8_t a, uint8_t b, uint8_t c) {
    int ia = static_cast<int>(a);
    int ib = static_cast<int>(b);
    int ic = static_cast<int>(c);
    int p = ia + ib - ic;
    int pa = std::abs(p - ia);
    int pb = std::abs(p - ib);
    int pc = std::abs(p - ic);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
}

inline ImageRGBA readPNG(const std::string& path) {
    FILE* fp = std::fopen(path.c_str(), "rb");
    if (!fp) {
        throw std::runtime_error("readPNG: cannot open file: " + path);
    }

    std::fseek(fp, 0, SEEK_END);
    long fileSize = std::ftell(fp);
    std::fseek(fp, 0, SEEK_SET);
    if (fileSize < 8) {
        std::fclose(fp);
        throw std::runtime_error("readPNG: file too small: " + path);
    }

    std::vector<uint8_t> buf(static_cast<size_t>(fileSize));
    size_t got = std::fread(buf.data(), 1, buf.size(), fp);
    std::fclose(fp);
    if (got != buf.size()) {
        throw std::runtime_error("readPNG: failed to read file: " + path);
    }

    const uint8_t sig[8] = {137, 80, 78, 71, 13, 10, 26, 10};
    if (std::memcmp(buf.data(), sig, 8) != 0) {
        throw std::runtime_error("readPNG: invalid PNG signature: " + path);
    }

    int width = 0;
    int height = 0;
    uint8_t bitDepth = 0;
    uint8_t colorType = 0;
    uint8_t compression = 0;
    uint8_t filterMethod = 0;
    uint8_t interlace = 0;
    bool gotIHDR = false;
    std::vector<uint8_t> idat;

    size_t off = 8;
    while (off + 8 <= buf.size()) {
        uint32_t len = readBE32(buf.data() + off);
        const char* type = reinterpret_cast<const char*>(buf.data() + off + 4);
        off += 8;
        if (off + len + 4 > buf.size()) {
            throw std::runtime_error("readPNG: truncated chunk in " + path);
        }
        const uint8_t* data = buf.data() + off;

        if (std::memcmp(type, "IHDR", 4) == 0) {
            if (len != 13) throw std::runtime_error("readPNG: invalid IHDR length");
            width = static_cast<int>(readBE32(data));
            height = static_cast<int>(readBE32(data + 4));
            bitDepth = data[8];
            colorType = data[9];
            compression = data[10];
            filterMethod = data[11];
            interlace = data[12];
            gotIHDR = true;
        } else if (std::memcmp(type, "IDAT", 4) == 0) {
            idat.insert(idat.end(), data, data + len);
        } else if (std::memcmp(type, "IEND", 4) == 0) {
            break;
        }
        off += len + 4; // skip CRC
    }

    if (!gotIHDR || width <= 0 || height <= 0) {
        throw std::runtime_error("readPNG: missing or invalid IHDR in " + path);
    }
    if (bitDepth != 8) {
        throw std::runtime_error("readPNG: only 8-bit PNGs are supported (got " + std::to_string(bitDepth) + ")");
    }
    if (compression != 0 || filterMethod != 0 || interlace != 0) {
        throw std::runtime_error("readPNG: unsupported compression/filter/interlace method");
    }

    int channels = 0;
    switch (colorType) {
        case 0: channels = 1; break; // Grayscale
        case 2: channels = 3; break; // RGB
        case 4: channels = 2; break; // Grayscale + Alpha
        case 6: channels = 4; break; // RGBA
        default:
            throw std::runtime_error("readPNG: unsupported color type " + std::to_string(colorType));
    }

    const size_t rowBytes = static_cast<size_t>(width) * static_cast<size_t>(channels);
    const size_t expectedRaw = static_cast<size_t>(height) * (1 + rowBytes);
    std::vector<uint8_t> raw(expectedRaw);

    z_stream zs{};
    zs.next_in = idat.data();
    zs.avail_in = static_cast<uInt>(idat.size());
    zs.next_out = raw.data();
    zs.avail_out = static_cast<uInt>(raw.size());

    if (inflateInit(&zs) != Z_OK) {
        throw std::runtime_error("readPNG: zlib inflateInit failed");
    }

    // Handle buffers larger than uInt max cleanly
    size_t inPos = 0;
    size_t outPos = 0;
    int ret = Z_OK;
    while (ret == Z_OK) {
        if (zs.avail_in == 0 && inPos < idat.size()) {
            size_t chunk = std::min(idat.size() - inPos, static_cast<size_t>(1u << 30));
            zs.next_in = idat.data() + inPos;
            zs.avail_in = static_cast<uInt>(chunk);
            inPos += chunk;
        } else if (inPos == 0 && zs.avail_in == idat.size()) {
            inPos = idat.size();
        }
        if (zs.avail_out == 0 && outPos < raw.size()) {
            size_t chunk = std::min(raw.size() - outPos, static_cast<size_t>(1u << 30));
            zs.next_out = raw.data() + outPos;
            zs.avail_out = static_cast<uInt>(chunk);
            outPos += chunk;
        } else if (outPos == 0 && zs.avail_out == raw.size()) {
            outPos = raw.size();
        }
        ret = inflate(&zs, Z_NO_FLUSH);
        if (ret == Z_OK && zs.avail_in == 0 && inPos >= idat.size() && zs.avail_out > 0) {
            break;
        }
    }
    uLong totalOut = zs.total_out;
    inflateEnd(&zs);

    if (ret != Z_STREAM_END || totalOut != expectedRaw) {
        throw std::runtime_error("readPNG: zlib inflate failed or size mismatch in " + path);
    }

    // Unfilter scanlines (types 0..4)
    std::vector<uint8_t> decoded(static_cast<size_t>(height) * rowBytes);
    const size_t bpp = static_cast<size_t>(channels);
    for (int y = 0; y < height; ++y) {
        const uint8_t* src = raw.data() + static_cast<size_t>(y) * (1 + rowBytes);
        uint8_t* dst = decoded.data() + static_cast<size_t>(y) * rowBytes;
        const uint8_t* prev = (y > 0) ? (decoded.data() + static_cast<size_t>(y - 1) * rowBytes) : nullptr;
        uint8_t filter = src[0];
        const uint8_t* line = src + 1;

        for (size_t x = 0; x < rowBytes; ++x) {
            uint8_t a = (x >= bpp) ? dst[x - bpp] : 0;
            uint8_t b = prev ? prev[x] : 0;
            uint8_t c = (prev && x >= bpp) ? prev[x - bpp] : 0;
            uint8_t v = line[x];
            switch (filter) {
                case 0: dst[x] = v; break;
                case 1: dst[x] = static_cast<uint8_t>(v + a); break;
                case 2: dst[x] = static_cast<uint8_t>(v + b); break;
                case 3: dst[x] = static_cast<uint8_t>(v + ((static_cast<int>(a) + static_cast<int>(b)) >> 1)); break;
                case 4: dst[x] = static_cast<uint8_t>(v + paethPredictor(a, b, c)); break;
                default:
                    throw std::runtime_error("readPNG: invalid scanline filter type " + std::to_string(filter));
            }
        }
    }

    ImageRGBA img;
    img.width = width;
    img.height = height;
    img.rgba.resize(static_cast<size_t>(width) * static_cast<size_t>(height) * 4);

    for (size_t i = 0, n = static_cast<size_t>(width) * static_cast<size_t>(height); i < n; ++i) {
        uint8_t* out = img.rgba.data() + i * 4;
        const uint8_t* in = decoded.data() + i * channels;
        if (colorType == 2) {
            out[0] = in[0]; out[1] = in[1]; out[2] = in[2]; out[3] = 255;
        } else if (colorType == 6) {
            out[0] = in[0]; out[1] = in[1]; out[2] = in[2]; out[3] = in[3];
        } else if (colorType == 0) {
            out[0] = in[0]; out[1] = in[0]; out[2] = in[0]; out[3] = 255;
        } else { // colorType == 4
            out[0] = in[0]; out[1] = in[0]; out[2] = in[0]; out[3] = in[1];
        }
    }
    return img;
}

} // namespace ray

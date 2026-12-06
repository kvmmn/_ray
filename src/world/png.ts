import { inflateSync } from "node:zlib";
import type { DecodedPng } from "./types";

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const MAX_PIXELS = 64_000_000;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const chunk of chunks) total += chunk.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function samplesPerPixel(colorType: number): number {
  switch (colorType) {
    case 0:
      return 1; // Grayscale
    case 2:
      return 3; // Truecolor RGB
    case 3:
      return 1; // Indexed palette
    case 4:
      return 2; // Grayscale + Alpha
    case 6:
      return 4; // Truecolor RGBA
    default:
      throw new Error(`Unsupported PNG color type: ${colorType}`);
  }
}

/**
 * Decode an 8-bit non-interlaced PNG buffer into a flat RGBA Uint8Array.
 * Supports grayscale (0), RGB (2), indexed/PLTE (3), grayscale+alpha (4),
 * RGBA (6), optional tRNS transparency, and all 5 PNG scanline filters.
 */
export function decodePng(bytes: Uint8Array): DecodedPng {
  if (bytes.length < PNG_SIGNATURE.length + 12) {
    throw new Error(`Invalid PNG: buffer too short (${bytes.length} bytes)`);
  }

  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) {
      throw new Error("Invalid PNG: signature mismatch");
    }
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = PNG_SIGNATURE.length;

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let seenIhdr = false;
  let seenIend = false;
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idatChunks: Uint8Array[] = [];

  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) {
      throw new Error(`Invalid PNG: truncated chunk header at byte ${offset}`);
    }

    const length = view.getUint32(offset, false);
    const typeOffset = offset + 4;
    const dataOffset = offset + 8;
    const crcOffset = dataOffset + length;

    if (crcOffset + 4 > bytes.length) {
      throw new Error(`Invalid PNG: truncated chunk data at byte ${offset}`);
    }

    const type = String.fromCharCode(
      bytes[typeOffset],
      bytes[typeOffset + 1],
      bytes[typeOffset + 2],
      bytes[typeOffset + 3],
    );

    const expectedCrc = view.getUint32(crcOffset, false);
    const actualCrc = crc32(bytes.subarray(typeOffset, crcOffset));
    if (expectedCrc !== actualCrc) {
      throw new Error(
        `Invalid PNG: CRC mismatch in ${type} chunk (expected 0x${expectedCrc.toString(16)}, got 0x${actualCrc.toString(16)})`,
      );
    }

    const chunkData = bytes.subarray(dataOffset, crcOffset);

    if (!seenIhdr) {
      if (type !== "IHDR") {
        throw new Error(`Invalid PNG: first chunk must be IHDR, got ${type}`);
      }
      if (length !== 13) {
        throw new Error(`Invalid PNG: IHDR length must be 13, got ${length}`);
      }
      const ihdrView = new DataView(
        chunkData.buffer,
        chunkData.byteOffset,
        chunkData.byteLength,
      );
      width = ihdrView.getUint32(0, false);
      height = ihdrView.getUint32(4, false);
      bitDepth = chunkData[8];
      colorType = chunkData[9];
      const compressionMethod = chunkData[10];
      const filterMethod = chunkData[11];
      const interlaceMethod = chunkData[12];

      if (width === 0 || height === 0) {
        throw new Error(`Invalid PNG: non-positive dimensions ${width}x${height}`);
      }
      if (width * height > MAX_PIXELS) {
        throw new Error(`Invalid PNG: dimensions ${width}x${height} exceed safe limit`);
      }
      if (bitDepth !== 8) {
        throw new Error(`Unsupported PNG bit depth: ${bitDepth} (expected 8)`);
      }
      if (compressionMethod !== 0) {
        throw new Error(`Unsupported PNG compression method: ${compressionMethod}`);
      }
      if (filterMethod !== 0) {
        throw new Error(`Unsupported PNG filter method: ${filterMethod}`);
      }
      if (interlaceMethod !== 0) {
        throw new Error(`Unsupported PNG interlace method: ${interlaceMethod} (expected 0)`);
      }

      // Validate colorType early
      samplesPerPixel(colorType);
      seenIhdr = true;
    } else if (type === "IHDR") {
      throw new Error("Invalid PNG: duplicate IHDR chunk");
    } else if (type === "PLTE") {
      if (length === 0 || length % 3 !== 0) {
        throw new Error(`Invalid PNG: PLTE length ${length} must be a positive multiple of 3`);
      }
      palette = chunkData;
    } else if (type === "tRNS") {
      trns = chunkData;
    } else if (type === "IDAT") {
      idatChunks.push(chunkData);
    } else if (type === "IEND") {
      if (length !== 0) {
        throw new Error(`Invalid PNG: IEND length must be 0, got ${length}`);
      }
      seenIend = true;
      break;
    }

    offset = crcOffset + 4;
  }

  if (!seenIhdr) {
    throw new Error("Invalid PNG: missing IHDR chunk");
  }
  if (!seenIend) {
    throw new Error("Invalid PNG: missing IEND chunk");
  }
  if (idatChunks.length === 0) {
    throw new Error("Invalid PNG: missing IDAT chunk");
  }
  if (colorType === 3 && palette === null) {
    throw new Error("Invalid PNG: indexed color image missing PLTE chunk");
  }

  const compressed = concatBytes(idatChunks);
  let inflated: Uint8Array;
  try {
    inflated = inflateSync(compressed);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid PNG: failed to decompress IDAT stream (${detail})`);
  }

  const bpp = samplesPerPixel(colorType);
  const stride = width * bpp;
  const expectedLength = height * (1 + stride);
  if (inflated.length !== expectedLength) {
    throw new Error(
      `Invalid PNG: decompressed byte length ${inflated.length} does not match expected ${expectedLength} for ${width}x${height}`,
    );
  }

  // Unfilter scanlines
  const reconstructed = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const rawRowStart = y * (1 + stride);
    const filterType = inflated[rawRowStart];
    const rowStart = y * stride;
    const prevRowStart = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const rawByte = inflated[rawRowStart + 1 + x];
      const a = x >= bpp ? reconstructed[rowStart + x - bpp] : 0;
      const b = y > 0 ? reconstructed[prevRowStart + x] : 0;
      const c = x >= bpp && y > 0 ? reconstructed[prevRowStart + x - bpp] : 0;

      let value: number;
      switch (filterType) {
        case 0: // None
          value = rawByte;
          break;
        case 1: // Sub
          value = (rawByte + a) & 0xff;
          break;
        case 2: // Up
          value = (rawByte + b) & 0xff;
          break;
        case 3: // Average
          value = (rawByte + ((a + b) >>> 1)) & 0xff;
          break;
        case 4: // Paeth
          value = (rawByte + paethPredictor(a, b, c)) & 0xff;
          break;
        default:
          throw new Error(`Invalid PNG: unsupported scanline filter type ${filterType} on row ${y}`);
      }
      reconstructed[rowStart + x] = value;
    }
  }

  // Convert reconstructed pixels to RGBA
  const rgba = new Uint8Array(width * height * 4);
  const pixelCount = width * height;

  if (colorType === 6) {
    rgba.set(reconstructed);
  } else if (colorType === 2) {
    const hasKeyColor = trns !== null && trns.length >= 6;
    const keyR = hasKeyColor ? trns![1] : -1;
    const keyG = hasKeyColor ? trns![3] : -1;
    const keyB = hasKeyColor ? trns![5] : -1;
    for (let i = 0; i < pixelCount; i++) {
      const src = i * 3;
      const dst = i * 4;
      const r = reconstructed[src];
      const g = reconstructed[src + 1];
      const b = reconstructed[src + 2];
      rgba[dst] = r;
      rgba[dst + 1] = g;
      rgba[dst + 2] = b;
      rgba[dst + 3] = hasKeyColor && r === keyR && g === keyG && b === keyB ? 0 : 255;
    }
  } else if (colorType === 0) {
    const hasKeyGray = trns !== null && trns.length >= 2;
    const keyGray = hasKeyGray ? trns![1] : -1;
    for (let i = 0; i < pixelCount; i++) {
      const gray = reconstructed[i];
      const dst = i * 4;
      rgba[dst] = gray;
      rgba[dst + 1] = gray;
      rgba[dst + 2] = gray;
      rgba[dst + 3] = hasKeyGray && gray === keyGray ? 0 : 255;
    }
  } else if (colorType === 4) {
    for (let i = 0; i < pixelCount; i++) {
      const src = i * 2;
      const dst = i * 4;
      const gray = reconstructed[src];
      rgba[dst] = gray;
      rgba[dst + 1] = gray;
      rgba[dst + 2] = gray;
      rgba[dst + 3] = reconstructed[src + 1];
    }
  } else if (colorType === 3) {
    const pal = palette!;
    const paletteEntries = pal.length / 3;
    for (let i = 0; i < pixelCount; i++) {
      const idx = reconstructed[i];
      if (idx >= paletteEntries) {
        throw new Error(`Invalid PNG: palette index ${idx} out of range (${paletteEntries} entries)`);
      }
      const dst = i * 4;
      rgba[dst] = pal[idx * 3];
      rgba[dst + 1] = pal[idx * 3 + 1];
      rgba[dst + 2] = pal[idx * 3 + 2];
      rgba[dst + 3] = trns !== null && idx < trns.length ? trns[idx] : 255;
    }
  }

  return {
    width,
    height,
    channels: 4,
    bitDepth,
    colorType,
    data: rgba,
  };
}

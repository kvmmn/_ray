import { deflateSync } from "node:zlib";

export const PNG_SIGNATURE = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

export type PngMeta = {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  compressionMethod: number;
  filterMethod: number;
  interlaceMethod: number;
  chunkTypes: string[];
};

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

function crc32(bytes: Uint8Array, start = 0, end = bytes.length): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeUint32BE(target: Uint8Array, offset: number, value: number): void {
  target[offset] = (value >>> 24) & 0xff;
  target[offset + 1] = (value >>> 16) & 0xff;
  target[offset + 2] = (value >>> 8) & 0xff;
  target[offset + 3] = value & 0xff;
}

function readUint32BE(source: Uint8Array, offset: number): number {
  return (
    ((source[offset] << 24) |
      (source[offset + 1] << 16) |
      (source[offset + 2] << 8) |
      source[offset + 3]) >>>
    0
  );
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  if (type.length !== 4) {
    throw new Error(`Invalid PNG chunk type: ${type}`);
  }
  const chunk = new Uint8Array(12 + data.length);
  writeUint32BE(chunk, 0, data.length);
  chunk[4] = type.charCodeAt(0);
  chunk[5] = type.charCodeAt(1);
  chunk[6] = type.charCodeAt(2);
  chunk[7] = type.charCodeAt(3);
  chunk.set(data, 8);
  const crc = crc32(chunk, 4, 8 + data.length);
  writeUint32BE(chunk, 8 + data.length, crc);
  return chunk;
}

/**
 * Pure, deterministic 8-bit RGBA PNG encoder backed by Node's built-in zlib.
 */
export function encodePng(
  width: number,
  height: number,
  rgba: Uint8Array,
): Uint8Array {
  if (!Number.isInteger(width) || width <= 0) {
    throw new RangeError(`Invalid PNG width: ${width}`);
  }
  if (!Number.isInteger(height) || height <= 0) {
    throw new RangeError(`Invalid PNG height: ${height}`);
  }
  const expectedLength = width * height * 4;
  if (rgba.length !== expectedLength) {
    throw new RangeError(
      `RGBA buffer length mismatch: expected ${expectedLength}, got ${rgba.length}`,
    );
  }

  // IHDR: 13 bytes — 8-bit truecolour with alpha (colorType = 6)
  const ihdrData = new Uint8Array(13);
  writeUint32BE(ihdrData, 0, width);
  writeUint32BE(ihdrData, 4, height);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // RGBA
  ihdrData[10] = 0; // deflate compression
  ihdrData[11] = 0; // adaptive filter method 0
  ihdrData[12] = 0; // no interlace

  // Scanlines: prepend filter byte 0 (None) to each row
  const rowBytes = width * 4;
  const raw = new Uint8Array(height * (1 + rowBytes));
  for (let y = 0; y < height; y++) {
    const destOffset = y * (1 + rowBytes);
    raw[destOffset] = 0;
    raw.set(rgba.subarray(y * rowBytes, (y + 1) * rowBytes), destOffset + 1);
  }

  const compressed = deflateSync(raw, { level: 6 });

  const ihdr = makeChunk("IHDR", ihdrData);
  const idat = makeChunk("IDAT", compressed);
  const iend = makeChunk("IEND", new Uint8Array(0));

  const out = new Uint8Array(
    PNG_SIGNATURE.length + ihdr.length + idat.length + iend.length,
  );
  let offset = 0;
  out.set(PNG_SIGNATURE, offset);
  offset += PNG_SIGNATURE.length;
  out.set(ihdr, offset);
  offset += ihdr.length;
  out.set(idat, offset);
  offset += idat.length;
  out.set(iend, offset);

  return out;
}

/**
 * Validates PNG signature, chunk framing, and IEEE CRC32 checksums, returning
 * parsed IHDR metadata and the sequence of chunk types.
 */
export function decodePngMeta(bytes: Uint8Array): PngMeta {
  if (bytes.length < PNG_SIGNATURE.length + 12) {
    throw new Error("PNG buffer too short");
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) {
      throw new Error("Invalid PNG signature");
    }
  }

  const chunkTypes: string[] = [];
  let offset = PNG_SIGNATURE.length;
  let meta: Omit<PngMeta, "chunkTypes"> | null = null;

  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) {
      throw new Error("Truncated PNG chunk header");
    }
    const length = readUint32BE(bytes, offset);
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > bytes.length) {
      throw new Error("Truncated PNG chunk payload");
    }

    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    const expectedCrc = readUint32BE(bytes, offset + 8 + length);
    const actualCrc = crc32(bytes, offset + 4, offset + 8 + length);
    if (expectedCrc !== actualCrc) {
      throw new Error(`CRC mismatch in ${type} chunk`);
    }

    chunkTypes.push(type);

    if (type === "IHDR") {
      if (length !== 13) {
        throw new Error(`Invalid IHDR length: ${length}`);
      }
      const dataStart = offset + 8;
      meta = {
        width: readUint32BE(bytes, dataStart),
        height: readUint32BE(bytes, dataStart + 4),
        bitDepth: bytes[dataStart + 8],
        colorType: bytes[dataStart + 9],
        compressionMethod: bytes[dataStart + 10],
        filterMethod: bytes[dataStart + 11],
        interlaceMethod: bytes[dataStart + 12],
      };
    }

    offset = chunkEnd;
    if (type === "IEND") break;
  }

  if (!meta) {
    throw new Error("Missing IHDR chunk");
  }
  if (!chunkTypes.includes("IDAT")) {
    throw new Error("Missing IDAT chunk");
  }
  if (chunkTypes[chunkTypes.length - 1] !== "IEND") {
    throw new Error("Missing IEND chunk");
  }

  return { ...meta, chunkTypes };
}

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import {
  decodePng,
  listWorlds,
  loadWorld,
  validateManifest,
  validateMedium,
  WorldValidationError,
} from "./index";

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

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

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}

function concatUint8(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/** Minimal test PNG encoder supporting colorTypes 0, 2, 3, 4, 6 and all 5 filters. */
function encodeTestPng(opts: {
  width: number;
  height: number;
  colorType: 0 | 2 | 3 | 4 | 6;
  rawPixels: Uint8Array;
  rowFilters?: number[];
  palette?: Uint8Array;
  trns?: Uint8Array;
  splitIdat?: boolean;
}): Uint8Array {
  const { width, height, colorType, rawPixels, rowFilters, palette, trns, splitIdat } = opts;
  const bppMap: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const bpp = bppMap[colorType];
  const stride = width * bpp;

  const scanlines = new Uint8Array(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const filter = rowFilters ? rowFilters[y % rowFilters.length] : 0;
    const outRow = y * (1 + stride);
    scanlines[outRow] = filter;
    const rowStart = y * stride;
    const prevRowStart = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const cur = rawPixels[rowStart + x];
      const a = x >= bpp ? rawPixels[rowStart + x - bpp] : 0;
      const b = y > 0 ? rawPixels[prevRowStart + x] : 0;
      const c = x >= bpp && y > 0 ? rawPixels[prevRowStart + x - bpp] : 0;

      let encoded: number;
      if (filter === 0) encoded = cur;
      else if (filter === 1) encoded = (cur - a) & 0xff;
      else if (filter === 2) encoded = (cur - b) & 0xff;
      else if (filter === 3) encoded = (cur - ((a + b) >>> 1)) & 0xff;
      else encoded = (cur - paeth(a, b, c)) & 0xff;

      scanlines[outRow + 1 + x] = encoded;
    }
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = deflateSync(scanlines);
  const chunks: Uint8Array[] = [PNG_SIGNATURE, makeChunk("IHDR", ihdr)];
  if (palette) chunks.push(makeChunk("PLTE", palette));
  if (trns) chunks.push(makeChunk("tRNS", trns));

  if (splitIdat && compressed.length > 4) {
    const mid = Math.floor(compressed.length / 2);
    chunks.push(makeChunk("IDAT", compressed.subarray(0, mid)));
    chunks.push(makeChunk("IDAT", compressed.subarray(mid)));
  } else {
    chunks.push(makeChunk("IDAT", compressed));
  }

  chunks.push(makeChunk("IEND", new Uint8Array(0)));
  return concatUint8(chunks);
}

function getPixel(
  data: Uint8Array,
  width: number,
  x: number,
  y: number,
): [number, number, number, number] {
  const idx = (y * width + x) * 4;
  return [data[idx], data[idx + 1], data[idx + 2], data[idx + 3]];
}

const tempDirs: string[] = [];

function makeTempDir(prefix = "ray-world-test-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createSampleMedium(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "calm-shore",
    title: "Calm Shore",
    artist: "Kawe",
    kind: "image",
    addedAt: "2026-12-06",
    status: "queued",
    rules: {
      auto: true,
      overrides: {},
    },
    ...overrides,
  };
}

function createTinyRgbaPng(): Uint8Array {
  // 2x2 RGBA image
  const pixels = new Uint8Array([
    10, 20, 30, 255, 40, 50, 60, 200,
    70, 80, 90, 128, 100, 110, 120, 255,
  ]);
  return encodeTestPng({ width: 2, height: 2, colorType: 6, rawPixels: pixels });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("listWorlds", () => {
  it("finds crimson-reef and pale-shelf in the repository worlds directory", () => {
    const worlds = listWorlds();
    expect(worlds).toContain("crimson-reef");
    expect(worlds).toContain("pale-shelf");
    expect(worlds).not.toContain("README.md");
  });

  it("lists sorted world IDs from a custom directory and skips folders without medium.json", () => {
    const root = makeTempDir();
    mkdirSync(join(root, "zeta-basin"));
    writeFileSync(join(root, "zeta-basin", "medium.json"), JSON.stringify(createSampleMedium({ id: "zeta-basin" })));
    mkdirSync(join(root, "amber-shelf"));
    writeFileSync(join(root, "amber-shelf", "medium.json"), JSON.stringify(createSampleMedium({ id: "amber-shelf" })));
    mkdirSync(join(root, "empty-folder"));
    writeFileSync(join(root, "notes.txt"), "ignore me");

    expect(listWorlds(root)).toEqual(["amber-shelf", "zeta-basin"]);
  });

  it("throws a clear error when worldsDir does not exist", () => {
    const missing = join(makeTempDir(), "does-not-exist");
    expect(() => listWorlds(missing)).toThrow(/Worlds directory not found/i);
  });
});

describe("loadWorld (crimson-reef)", () => {
  it("loads crimson-reef by ID, decodes surface.png accurately, and validates manifest.json", () => {
    const world = loadWorld("crimson-reef");

    expect(world.id).toBe("crimson-reef");
    expect(world.dir).toBe(resolve("worlds", "crimson-reef"));

    // medium.json
    expect(world.medium).toEqual({
      id: "crimson-reef",
      title: "Crimson Reef — The Tectonic Bloom",
      artist: "Kawe",
      kind: "model",
      addedAt: "2026-11-19",
      status: "queued",
      rules: {
        auto: true,
        overrides: {},
      },
    });

    // surface.png
    expect(world.surface.width).toBe(1024);
    expect(world.surface.height).toBe(571);
    expect(world.surface.channels).toBe(4);
    expect(world.surface.data).toBeInstanceOf(Uint8Array);
    expect(world.surface.data.length).toBe(1024 * 571 * 4);
    expect(world.surface.byteLength).toBe(1423190);

    // Spot-check decoded pixels against reference image values
    expect(getPixel(world.surface.data, 1024, 0, 0)).toEqual([92, 8, 53, 255]);
    expect(getPixel(world.surface.data, 1024, 1023, 0)).toEqual([11, 5, 32, 255]);
    expect(getPixel(world.surface.data, 1024, 0, 570)).toEqual([102, 7, 46, 255]);
    expect(getPixel(world.surface.data, 1024, 1023, 570)).toEqual([202, 102, 145, 255]);
    expect(getPixel(world.surface.data, 1024, 512, 285)).toEqual([45, 6, 18, 255]);
    expect(getPixel(world.surface.data, 1024, 824, 320)).toEqual([0, 0, 0, 255]);

    // manifest.json
    expect(world.manifest).not.toBeNull();
    const manifest = world.manifest!;
    expect(manifest.id).toBe("crimson-reef");
    expect(manifest.title).toBe("Crimson Reef — The Tectonic Bloom");
    expect(manifest.version).toBe("3.0.0");
    expect(manifest.seed).toBe(42);
    expect(manifest.width).toBe(1024);
    expect(manifest.height).toBe(571);
    expect(manifest.forces).toEqual({
      vitality: 0.72,
      warmth: 0.64,
      tension: 0.76,
      erosion: 0.68,
      coherence: 0.78,
    });
    expect(Object.keys(manifest.seams).sort()).toEqual(["east", "foreground", "horizon", "west"]);
    expect(Object.keys(manifest.palettes).length).toBeGreaterThanOrEqual(10);
    expect(manifest.entities.length).toBeGreaterThanOrEqual(20);
    expect(manifest.entities[0].id).toBe("left_architectural_citadel");
  });

  it("loads crimson-reef by direct directory path", () => {
    const directDir = resolve("worlds", "crimson-reef");
    const world = loadWorld(directDir);
    expect(world.id).toBe("crimson-reef");
    expect(world.surface.width).toBe(1024);
    expect(world.surface.height).toBe(571);
    expect(world.manifest?.id).toBe("crimson-reef");
  });
});

describe("loadWorld (image-kind without manifest.json)", () => {
  it("loads an image world with manifest: null", () => {
    const root = makeTempDir();
    const worldDir = join(root, "calm-shore");
    mkdirSync(worldDir);
    writeFileSync(
      join(worldDir, "medium.json"),
      JSON.stringify(createSampleMedium({ source: "gallery", original: "original.png" })),
    );
    writeFileSync(join(worldDir, "surface.png"), createTinyRgbaPng());

    const loaded = loadWorld("calm-shore", { worldsDir: root });

    expect(loaded.id).toBe("calm-shore");
    expect(loaded.medium.kind).toBe("image");
    expect(loaded.medium.source).toBe("gallery");
    expect(loaded.medium.original).toBe("original.png");
    expect(loaded.manifest).toBeNull();
    expect(loaded.surface.width).toBe(2);
    expect(loaded.surface.height).toBe(2);
    expect(loaded.surface.channels).toBe(4);
    expect(Array.from(loaded.surface.data)).toEqual([
      10, 20, 30, 255, 40, 50, 60, 200,
      70, 80, 90, 128, 100, 110, 120, 255,
    ]);
  });
});

describe("decodePng", () => {
  it("accurately decodes all 5 PNG scanline filters (None, Sub, Up, Average, Paeth) and split IDAT chunks", () => {
    const width = 6;
    const height = 5;
    const rawRgb = new Uint8Array(width * height * 3);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 3;
        rawRgb[i] = (x * 41 + y * 29 + 17) & 0xff;
        rawRgb[i + 1] = (x * 19 + y * 53 + 91) & 0xff;
        rawRgb[i + 2] = (x * 67 + y * 13 + 203) & 0xff;
      }
    }

    const encoded = encodeTestPng({
      width,
      height,
      colorType: 2,
      rawPixels: rawRgb,
      rowFilters: [0, 1, 2, 3, 4],
      splitIdat: true,
    });

    const decoded = decodePng(encoded);
    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);
    expect(decoded.channels).toBe(4);
    expect(decoded.data.length).toBe(width * height * 4);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const src = (y * width + x) * 3;
        expect(getPixel(decoded.data, width, x, y)).toEqual([
          rawRgb[src],
          rawRgb[src + 1],
          rawRgb[src + 2],
          255,
        ]);
      }
    }
  });

  it("decodes grayscale (0), grayscale+alpha (4), and indexed PLTE+tRNS (3) PNGs", () => {
    // Grayscale (colorType 0)
    const grayPng = encodeTestPng({
      width: 2,
      height: 1,
      colorType: 0,
      rawPixels: new Uint8Array([32, 220]),
      rowFilters: [1],
    });
    const decodedGray = decodePng(grayPng);
    expect(Array.from(decodedGray.data)).toEqual([32, 32, 32, 255, 220, 220, 220, 255]);

    // Grayscale + Alpha (colorType 4)
    const grayAlphaPng = encodeTestPng({
      width: 2,
      height: 1,
      colorType: 4,
      rawPixels: new Uint8Array([50, 128, 200, 255]),
      rowFilters: [4],
    });
    const decodedGrayAlpha = decodePng(grayAlphaPng);
    expect(Array.from(decodedGrayAlpha.data)).toEqual([50, 50, 50, 128, 200, 200, 200, 255]);

    // Indexed with PLTE + tRNS (colorType 3)
    const palette = new Uint8Array([255, 0, 0, 0, 255, 128]);
    const trns = new Uint8Array([64]);
    const indexedPng = encodeTestPng({
      width: 2,
      height: 1,
      colorType: 3,
      rawPixels: new Uint8Array([0, 1]),
      palette,
      trns,
    });
    const decodedIndexed = decodePng(indexedPng);
    expect(Array.from(decodedIndexed.data)).toEqual([255, 0, 0, 64, 0, 255, 128, 255]);
  });

  it("rejects corrupted signature, bad CRC, and truncated data", () => {
    expect(() => decodePng(new Uint8Array([1, 2, 3]))).toThrow(/buffer too short/i);
    expect(() => decodePng(new Uint8Array(32))).toThrow(/signature mismatch/i);

    const valid = createTinyRgbaPng();
    const badCrc = new Uint8Array(valid);
    badCrc[badCrc.length - 1] ^= 0xff;
    expect(() => decodePng(badCrc)).toThrow(/CRC mismatch/i);

    const truncated = valid.subarray(0, valid.length - 10);
    expect(() => decodePng(truncated)).toThrow(/truncated|missing IEND/i);
  });
});

describe("validation errors", () => {
  it("throws when world directory is missing", () => {
    const root = makeTempDir();
    expect(() => loadWorld("missing-world", { worldsDir: root })).toThrow(
      /World directory not found/i,
    );
  });

  it("throws when medium.json is missing", () => {
    const root = makeTempDir();
    const dir = join(root, "no-medium");
    mkdirSync(dir);
    writeFileSync(join(dir, "surface.png"), createTinyRgbaPng());

    expect(() => loadWorld("no-medium", { worldsDir: root })).toThrow(/Missing medium\.json/i);
  });

  it("throws when surface.png is missing", () => {
    const root = makeTempDir();
    const dir = join(root, "no-surface");
    mkdirSync(dir);
    writeFileSync(join(dir, "medium.json"), JSON.stringify(createSampleMedium({ id: "no-surface" })));

    expect(() => loadWorld("no-surface", { worldsDir: root })).toThrow(/Missing surface\.png/i);
  });

  it("throws when medium.kind is invalid", () => {
    expect(() => validateMedium(createSampleMedium({ kind: "video" }))).toThrow(
      WorldValidationError,
    );
    expect(() => validateMedium(createSampleMedium({ kind: "video" }))).toThrow(
      /medium\.kind must be "model" or "image"/i,
    );
  });

  it("throws when required medium.json fields are missing or mistyped", () => {
    const missingTitle = createSampleMedium();
    delete missingTitle.title;
    expect(() => validateMedium(missingTitle)).toThrow(/medium\.title/i);

    expect(() => validateMedium(createSampleMedium({ status: "archived" }))).toThrow(
      /medium\.status/i,
    );
    expect(() =>
      validateMedium(createSampleMedium({ rules: { auto: "yes", overrides: {} } })),
    ).toThrow(/medium\.rules\.auto/i);
    expect(() =>
      validateMedium(createSampleMedium({ rules: { auto: true, overrides: [] } })),
    ).toThrow(/medium\.rules\.overrides/i);
  });

  it("throws when requested world ID does not match medium.id", () => {
    const root = makeTempDir();
    const dir = join(root, "folder-a");
    mkdirSync(dir);
    writeFileSync(join(dir, "medium.json"), JSON.stringify(createSampleMedium({ id: "folder-b" })));
    writeFileSync(join(dir, "surface.png"), createTinyRgbaPng());

    expect(() => loadWorld("folder-a", { worldsDir: root })).toThrow(/World id mismatch/i);
  });

  it("throws when surface.png contains corrupted bytes", () => {
    const root = makeTempDir();
    const dir = join(root, "broken-png");
    mkdirSync(dir);
    writeFileSync(join(dir, "medium.json"), JSON.stringify(createSampleMedium({ id: "broken-png" })));
    writeFileSync(join(dir, "surface.png"), new Uint8Array([0x00, 0x01, 0x02, 0x03, 0x04]));

    expect(() => loadWorld("broken-png", { worldsDir: root })).toThrow(
      /Failed to decode surface\.png/i,
    );
  });

  it("throws when a model world is missing manifest.json", () => {
    const root = makeTempDir();
    const dir = join(root, "missing-manifest");
    mkdirSync(dir);
    writeFileSync(
      join(dir, "medium.json"),
      JSON.stringify(createSampleMedium({ id: "missing-manifest", kind: "model" })),
    );
    writeFileSync(join(dir, "surface.png"), createTinyRgbaPng());

    expect(() => loadWorld("missing-manifest", { worldsDir: root })).toThrow(
      /missing required manifest\.json/i,
    );
  });

  it("throws when manifest.json is malformed or fails schema validation", () => {
    const root = makeTempDir();
    const dir = join(root, "bad-manifest");
    mkdirSync(dir);
    writeFileSync(
      join(dir, "medium.json"),
      JSON.stringify(createSampleMedium({ id: "bad-manifest", kind: "model" })),
    );
    writeFileSync(join(dir, "surface.png"), createTinyRgbaPng());
    writeFileSync(join(dir, "manifest.json"), "{ invalid json");

    expect(() => loadWorld("bad-manifest", { worldsDir: root })).toThrow(
      /Invalid JSON in manifest\.json/i,
    );

    // Valid JSON, invalid forces range
    const loadedRef = loadWorld("crimson-reef");
    const badForces = {
      ...loadedRef.manifest!,
      forces: { ...loadedRef.manifest!.forces, vitality: 1.5 },
    };
    expect(() => validateManifest(badForces)).toThrow(/manifest\.forces\.vitality/i);

    // Valid JSON, mismatched manifest.id
    writeFileSync(
      join(dir, "manifest.json"),
      JSON.stringify({ ...loadedRef.manifest!, id: "other-world" }),
    );
    expect(() => loadWorld("bad-manifest", { worldsDir: root })).toThrow(/Manifest id mismatch/i);
  });
});

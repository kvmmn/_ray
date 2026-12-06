import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { decodePngMeta, encodePng, PNG_SIGNATURE } from "./png";
import {
  DEFAULT_SNAPSHOT_HEIGHT,
  DEFAULT_SNAPSHOT_WIDTH,
  renderFrame,
  renderSnapshotPng,
} from "./snapshot";
import { generateSnapshot, parseSnapshotArgs } from "./snapshot-cli";
import { createSelfState, step } from "./step";

function pixelLuminance(rgba: Uint8Array, width: number, x: number, y: number): number {
  const idx = (y * width + x) * 4;
  return 0.2126 * rgba[idx] + 0.7152 * rgba[idx + 1] + 0.0722 * rgba[idx + 2];
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

describe("png (pure deterministic PNG encoder)", () => {
  it("encodes valid 8-bit RGBA PNG with signature, IHDR, IDAT, IEND and valid CRCs", () => {
    const rgba = new Uint8Array([
      255, 0, 0, 255,
      0, 255, 0, 255,
      0, 0, 255, 255,
      255, 255, 255, 255,
    ]);
    const png = encodePng(2, 2, rgba);

    for (let i = 0; i < PNG_SIGNATURE.length; i++) {
      expect(png[i]).toBe(PNG_SIGNATURE[i]);
    }

    const meta = decodePngMeta(png);
    expect(meta.width).toBe(2);
    expect(meta.height).toBe(2);
    expect(meta.bitDepth).toBe(8);
    expect(meta.colorType).toBe(6);
    expect(meta.compressionMethod).toBe(0);
    expect(meta.filterMethod).toBe(0);
    expect(meta.interlaceMethod).toBe(0);
    expect(meta.chunkTypes).toEqual(["IHDR", "IDAT", "IEND"]);
  });

  it("rejects invalid dimensions, mismatched buffer lengths, and corrupted CRCs", () => {
    expect(() => encodePng(0, 4, new Uint8Array(0))).toThrow(RangeError);
    expect(() => encodePng(4, -1, new Uint8Array(0))).toThrow(RangeError);
    expect(() => encodePng(2, 2, new Uint8Array(4))).toThrow(RangeError);

    const valid = encodePng(1, 1, new Uint8Array([10, 20, 30, 255]));
    const corrupted = new Uint8Array(valid);
    corrupted[corrupted.length - 1] ^= 0xff;
    expect(() => decodePngMeta(corrupted)).toThrow(/CRC mismatch/);

    const badSig = new Uint8Array(valid);
    badSig[0] = 0x00;
    expect(() => decodePngMeta(badSig)).toThrow(/Invalid PNG signature/);
  });
});

describe("snapshot (headless Ray PNG renderer)", () => {
  it("runs in Node without window or document", () => {
    expect(typeof window).toBe("undefined");
    expect(typeof document).toBe("undefined");
  });

  it("produces a valid PNG with default 512x512 dimensions and does not mutate SelfState", () => {
    const state = createSelfState({ seed: "default-size" });
    const png = renderSnapshotPng(state);
    const meta = decodePngMeta(png);

    expect(meta.width).toBe(DEFAULT_SNAPSHOT_WIDTH);
    expect(meta.height).toBe(DEFAULT_SNAPSHOT_HEIGHT);
    expect(meta.bitDepth).toBe(8);
    expect(meta.colorType).toBe(6);
    expect(meta.chunkTypes).toEqual(["IHDR", "IDAT", "IEND"]);
    // Field dimensions remain unmutated
    expect(state.field.width).toBe(1);
    expect(state.field.height).toBe(1);
  });

  it("renders a non-blank frame with dark corners and a bright luminous Ray at (body.x, body.y)", () => {
    const width = 160;
    const height = 160;
    const state = createSelfState({ width, height, seed: "luminance-check" });
    for (let i = 0; i < 10; i++) step(state, 1 / 60);

    const rgba = renderFrame(state, { width, height });
    expect(rgba.length).toBe(width * height * 4);

    // Corner pixels should stay in the deep night backdrop
    const topLeft = pixelLuminance(rgba, width, 0, 0);
    const bottomLeft = pixelLuminance(rgba, width, 0, height - 1);
    expect(topLeft).toBeLessThan(25);
    expect(bottomLeft).toBeLessThan(25);

    // Ray center should be brightly illuminated
    const cx = Math.min(width - 1, Math.max(0, Math.round(state.body.x * width)));
    const cy = Math.min(height - 1, Math.max(0, Math.round(state.body.y * height)));
    const centerLum = pixelLuminance(rgba, width, cx, cy);
    expect(centerLum).toBeGreaterThan(150);
    expect(centerLum).toBeGreaterThan(topLeft + 120);

    // Nonzero luminance variance across the whole frame
    let sum = 0;
    let sumSq = 0;
    const total = width * height;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const lum = pixelLuminance(rgba, width, x, y);
        sum += lum;
        sumSq += lum * lum;
      }
    }
    const mean = sum / total;
    const variance = sumSq / total - mean * mean;
    expect(variance).toBeGreaterThan(100);
  });

  it("is 100% deterministic across repeated calls and identical seeded states", () => {
    const makeState = () => {
      const s = createSelfState({ width: 128, height: 128, seed: 20261206 });
      for (let i = 0; i < 30; i++) step(s, 1 / 60);
      return s;
    };

    const stateA = makeState();
    const stateB = makeState();

    const png1 = renderSnapshotPng(stateA, { width: 128, height: 128 });
    const png2 = renderSnapshotPng(stateA, { width: 128, height: 128 });
    const png3 = renderSnapshotPng(stateB, { width: 128, height: 128 });

    expect(bytesEqual(png1, png2)).toBe(true);
    expect(bytesEqual(png1, png3)).toBe(true);
  });

  it("visually reflects stepping forward, hue changes, scale changes, and echo attachment", () => {
    const opts = { width: 128, height: 128 };
    const baseState = createSelfState({ ...opts, seed: "visual-delta" });
    const pngInitial = renderSnapshotPng(baseState, opts);

    // Stepping forward changes rendered bytes
    const steppedState = createSelfState({ ...opts, seed: "visual-delta" });
    for (let i = 0; i < 20; i++) step(steppedState, 1 / 60);
    const pngStepped = renderSnapshotPng(steppedState, opts);
    expect(bytesEqual(pngInitial, pngStepped)).toBe(false);

    // Hue shift changes rendered bytes and shifts color balance at center
    const hueState = createSelfState({ ...opts, seed: "visual-delta" });
    hueState.body.hue = (hueState.body.hue + 180) % 360;
    const pngHue = renderSnapshotPng(hueState, opts);
    expect(bytesEqual(pngInitial, pngHue)).toBe(false);

    // Scale change alters rendered bytes
    const scaledState = createSelfState({ ...opts, seed: "visual-delta" });
    scaledState.body.scale = 1.45;
    const pngScaled = renderSnapshotPng(scaledState, opts);
    expect(bytesEqual(pngInitial, pngScaled)).toBe(false);

    // Attaching echo tendency adds echo rings and changes rendered bytes
    const echoState = createSelfState({ ...opts, seed: "visual-delta" });
    echoState.membrane.attach({ id: "echo", attachedAt: 0 });
    const pngEcho = renderSnapshotPng(echoState, opts);
    expect(bytesEqual(pngInitial, pngEcho)).toBe(false);
  });
});

describe("snapshot CLI", () => {
  it("parses CLI flags cleanly and rejects invalid options", () => {
    const defaults = parseSnapshotArgs([]);
    expect(defaults.outPath).toBe("snapshot.png");
    expect(defaults.width).toBe(512);
    expect(defaults.height).toBe(512);
    expect(defaults.steps).toBe(30);
    expect(defaults.seed).toBe("ray");
    expect(defaults.help).toBe(false);

    const parsed = parseSnapshotArgs([
      "-o",
      "out/frame.png",
      "--width=256",
      "--height",
      "192",
      "--steps",
      "15",
      "--dt=0.02",
      "--seed",
      "42",
    ]);
    expect(parsed).toEqual({
      outPath: "out/frame.png",
      width: 256,
      height: 192,
      steps: 15,
      dt: 0.02,
      seed: 42,
      help: false,
    });

    expect(() => parseSnapshotArgs(["--width", "0"])).toThrow(/positive integer/);
    expect(() => parseSnapshotArgs(["--unknown"])).toThrow(/Unknown option/);
  });

  it("generates a deterministic snapshot buffer via generateSnapshot()", () => {
    const a = generateSnapshot({
      outPath: "ignored.png",
      width: 96,
      height: 96,
      steps: 12,
      dt: 1 / 60,
      seed: "cli-test",
    });
    const b = generateSnapshot({
      outPath: "ignored.png",
      width: 96,
      height: 96,
      steps: 12,
      dt: 1 / 60,
      seed: "cli-test",
    });

    const meta = decodePngMeta(a.png);
    expect(meta.width).toBe(96);
    expect(meta.height).toBe(96);
    expect(bytesEqual(a.png, b.png)).toBe(true);
  });

  it("writes a valid PNG file end-to-end when invoked through scripts/snapshot.mjs", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "ray-snapshot-test-"));
    const outFile = join(tempDir, "ray-frame.png");
    try {
      execFileSync(
        "node",
        [
          "scripts/snapshot.mjs",
          "-o",
          outFile,
          "--width",
          "128",
          "--height",
          "96",
          "--steps",
          "10",
          "--seed",
          "smoke",
        ],
        { encoding: "utf8" },
      );

      const bytes = readFileSync(outFile);
      expect(bytes.length).toBeGreaterThan(100);
      const meta = decodePngMeta(bytes);
      expect(meta.width).toBe(128);
      expect(meta.height).toBe(96);
      expect(meta.bitDepth).toBe(8);
      expect(meta.colorType).toBe(6);
      expect(meta.chunkTypes).toEqual(["IHDR", "IDAT", "IEND"]);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

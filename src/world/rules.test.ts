import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { SIGNAL_KINDS } from "../agents/types";
import { deflateSync } from "node:zlib";
import { loadWorld } from "./loader";
import {
  applyRuleOverrides,
  buildMediumRules,
  rulesFromForces,
  rulesFromSurface,
} from "./rules";
import type { WorldForces } from "./types";

const tempDirs: string[] = [];

function makeTempDir(prefix = "ray-rules-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

/** Minimal valid 2×2 RGBA PNG (color type 6). */
function encodeTinyPng(pixels: Uint8Array): Uint8Array {
  const width = 2;
  const height = 2;
  const raw = new Uint8Array((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0;
    raw.set(pixels.subarray(y * 8, y * 8 + 8), y * (width * 4 + 1) + 1);
  }

  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  const crc = (type: string, data: Uint8Array): number => {
    let c = 0xffffffff;
    for (let i = 0; i < type.length; i += 1) {
      c = crcTable[(c ^ type.charCodeAt(i)) & 0xff]! ^ (c >>> 8);
    }
    for (let i = 0; i < data.length; i += 1) {
      c = crcTable[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };

  const chunk = (type: string, data: Uint8Array): Uint8Array => {
    const out = new Uint8Array(12 + data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    view.setUint32(8 + data.length, crc(type, data));
    return out;
  };

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const signature = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
  const parts = [
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", new Uint8Array()),
  ];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

describe("medium rules (P3-4)", () => {
  it("maps crimson-reef forces to MediumRules deterministically", () => {
    const world = loadWorld("crimson-reef");
    const a = buildMediumRules(world);
    const b = buildMediumRules(world);

    expect(Object.keys(a).sort()).toEqual([...SIGNAL_KINDS].sort());
    expect(a).toEqual(b);
    expect(a.sharp_edge?.name).toBe("tectonic_edge");
    expect(a.sharp_edge?.intensity).toBe(world.manifest!.forces.tension);
    expect(a.color_warmth?.intensity).toBe(world.manifest!.forces.warmth);
    expect(a.calm_region?.intensity).toBe(world.manifest!.forces.coherence);
    expect(a.texture?.intensity).toBe(world.manifest!.forces.erosion);

    for (const kind of SIGNAL_KINDS) {
      const p = a[kind]!;
      expect(p.intensity).toBeGreaterThanOrEqual(0);
      expect(p.intensity).toBeLessThanOrEqual(1);
    }
  });

  it("rulesFromForces is a pure function of WorldForces", () => {
    const forces: WorldForces = {
      vitality: 0.2,
      warmth: 0.4,
      tension: 0.9,
      erosion: 0.3,
      coherence: 0.1,
    };
    expect(rulesFromForces(forces).sharp_edge?.intensity).toBe(0.9);
    expect(rulesFromForces(forces).contrast?.intensity).toBeGreaterThan(0.5);
  });

  it("builds rules from an image Medium without manifest", () => {
    const root = makeTempDir();
    const id = "warm-grain";
    const dir = join(root, id);
    mkdirSync(dir);
    writeFileSync(
      join(dir, "medium.json"),
      JSON.stringify({
        id,
        title: "Warm Grain",
        artist: "Kawe",
        kind: "image",
        addedAt: "2026-12-06",
        status: "queued",
        rules: { auto: true, overrides: {} },
      }),
    );
    // Warm reddish pixels
    const pixels = Uint8Array.of(
      220, 40, 20, 255, 200, 50, 30, 255,
      210, 45, 25, 255, 190, 60, 40, 255,
    );
    writeFileSync(join(dir, "surface.png"), encodeTinyPng(pixels));

    const world = loadWorld(id, { worldsDir: root });
    expect(world.manifest).toBeNull();
    const rules = buildMediumRules(world, { gridSize: 8 });
    expect(rules.color_warmth?.intensity).toBeGreaterThan(0.3);
    expect(rulesFromSurface(world.surface, { gridSize: 8 })).toEqual(rules);
  });

  it("applies Kawe overrides on top of auto rules", () => {
    const world = loadWorld("crimson-reef");
    world.medium.rules.overrides = {
      sharp_edge: { intensity: 0.11, name: "kawe_edge" },
      note_for_later: { ignored: true },
    };
    const rules = buildMediumRules(world);
    expect(rules.sharp_edge).toEqual({ name: "kawe_edge", intensity: 0.11 });
    // Untouched kinds keep auto values
    expect(rules.color_warmth?.intensity).toBe(world.manifest!.forces.warmth);
  });

  it("auto:false returns only overrides", () => {
    const world = loadWorld("crimson-reef");
    world.medium.rules.auto = false;
    world.medium.rules.overrides = {
      calm_region: { name: "manual_calm", intensity: 0.42 },
    };
    const rules = buildMediumRules(world);
    expect(Object.keys(rules)).toEqual(["calm_region"]);
    expect(rules.calm_region).toEqual({
      name: "manual_calm",
      intensity: 0.42,
    });
  });

  it("applyRuleOverrides rejects bad intensity types", () => {
    expect(() =>
      applyRuleOverrides(
        {},
        { sharp_edge: { intensity: "hot" } },
      ),
    ).toThrow(/intensity must be a finite number/i);
  });
});

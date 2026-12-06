import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { encodePng } from "../../self/png";
import { loadWorld } from "../../world/loader";
import { SIGNAL_KINDS } from "../types";
import {
  downsampleSurface,
  renderSignalMapPreview,
  surveyWorld,
} from "./classic";

const PREVIEW_PATH = resolve(
  "worlds",
  "crimson-reef",
  "signal-map-preview.png",
);

describe("classic Surveyor (P3-2)", () => {
  it("exposes the six canonical SignalKinds", () => {
    expect([...SIGNAL_KINDS]).toEqual([
      "sharp_edge",
      "color_warmth",
      "calm_region",
      "contrast",
      "texture",
      "heterogeneity",
    ]);
  });

  it("downsamples crimson-reef into a compact analysis grid", () => {
    const world = loadWorld("crimson-reef");
    const grid = downsampleSurface(world.surface, 96);

    expect(grid.width).toBeGreaterThanOrEqual(8);
    expect(grid.height).toBeGreaterThanOrEqual(8);
    expect(grid.width).toBeLessThanOrEqual(96);
    expect(grid.height).toBeLessThanOrEqual(96);
    expect(grid.data).toHaveLength(grid.width * grid.height * 4);

    // Grid stores normalized floats.
    for (let i = 0; i < grid.data.length; i++) {
      expect(grid.data[i]).toBeGreaterThanOrEqual(0);
      expect(grid.data[i]).toBeLessThanOrEqual(1);
    }
  });

  it("builds a SignalMap covering every kind for crimson-reef", () => {
    const world = loadWorld("crimson-reef");
    const map = surveyWorld(world, { gridSize: 96, maxPerKind: 6 });

    expect(map.mediumId).toBe("crimson-reef");
    expect(map.width).toBe(world.surface.width);
    expect(map.height).toBe(world.surface.height);
    expect(map.signals.length).toBeGreaterThan(0);

    const kinds = new Set(map.signals.map((s) => s.kind));
    for (const kind of SIGNAL_KINDS) {
      expect(kinds.has(kind)).toBe(true);
    }

    for (const signal of map.signals) {
      expect(signal.x).toBeGreaterThanOrEqual(0);
      expect(signal.x).toBeLessThanOrEqual(1);
      expect(signal.y).toBeGreaterThanOrEqual(0);
      expect(signal.y).toBeLessThanOrEqual(1);
      expect(signal.strength).toBeGreaterThanOrEqual(0);
      expect(signal.strength).toBeLessThanOrEqual(1);
      expect(signal.novelty).toBeGreaterThanOrEqual(0);
      expect(signal.novelty).toBeLessThanOrEqual(1);
      expect(signal.confidence).toBeGreaterThanOrEqual(0);
      expect(signal.confidence).toBeLessThanOrEqual(1);
    }

    // Deterministic: same Medium + options => identical SignalMap.
    const again = surveyWorld(world, { gridSize: 96, maxPerKind: 6 });
    expect(again).toEqual(map);
  });

  it("writes a SignalMap preview PNG for crimson-reef", () => {
    const world = loadWorld("crimson-reef");
    const map = surveyWorld(world, { gridSize: 96, maxPerKind: 5 });
    const rgba = renderSignalMapPreview(world.surface, map);
    expect(rgba).toHaveLength(world.surface.data.length);
    expect(rgba).not.toEqual(world.surface.data);

    const png = encodePng(world.surface.width, world.surface.height, rgba);
    expect(png[0]).toBe(0x89);
    expect(png[1]).toBe(0x50);
    expect(png[2]).toBe(0x4e);
    expect(png[3]).toBe(0x47);

    mkdirSync(resolve("worlds", "crimson-reef"), { recursive: true });
    writeFileSync(PREVIEW_PATH, png);
    expect(png.byteLength).toBeGreaterThan(1000);
  });
});

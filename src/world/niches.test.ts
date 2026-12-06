import { describe, expect, it } from "vitest";
import { SIGNAL_KINDS } from "../agents/types";
import { loadWorld } from "./loader";
import { partitionNiches } from "./niches";

describe("niche partition (P3-5)", () => {
  it("partitions crimson-reef into ≥2 in-bounds niches with full coverage", () => {
    const world = loadWorld("crimson-reef");
    const map = partitionNiches(world);

    expect(map.mediumId).toBe("crimson-reef");
    expect(map.cols).toBe(4);
    expect(map.rows).toBe(3);
    expect(map.niches.length).toBeGreaterThanOrEqual(2);
    expect(map.coverage).toBeGreaterThanOrEqual(0.999);

    for (const niche of map.niches) {
      expect(niche.x).toBeGreaterThanOrEqual(0);
      expect(niche.y).toBeGreaterThanOrEqual(0);
      expect(niche.width).toBeGreaterThan(0);
      expect(niche.height).toBeGreaterThan(0);
      expect(niche.x + niche.width).toBeLessThanOrEqual(1.000001);
      expect(niche.y + niche.height).toBeLessThanOrEqual(1.000001);
      expect(SIGNAL_KINDS.includes(niche.dominantSignal)).toBe(true);
      expect(Number.isFinite(niche.strength)).toBe(true);
      expect(niche.strength).toBeGreaterThanOrEqual(0);
      expect(niche.strength).toBeLessThanOrEqual(1);
      expect(niche.id.length).toBeGreaterThan(0);
      expect(niche.label.length).toBeGreaterThan(0);
    }
  });

  it("is deterministic for the same world and options", () => {
    const world = loadWorld("crimson-reef");
    const a = partitionNiches(world, { cols: 4, rows: 3 });
    const b = partitionNiches(world, { cols: 4, rows: 3 });
    expect(a).toEqual(b);
  });

  it("attaches seam hints when niches sit near named edges", () => {
    const world = loadWorld("crimson-reef");
    const map = partitionNiches(world);
    const hints = new Set(
      map.niches.map((n) => n.seamHint).filter((h): h is string => !!h),
    );
    // crimson-reef declares west/east/horizon/foreground seams
    expect(hints.size).toBeGreaterThanOrEqual(1);
  });

  it("rejects invalid grid sizes", () => {
    const world = loadWorld("crimson-reef");
    expect(() => partitionNiches(world, { cols: 1 })).toThrow(/cols/i);
    expect(() => partitionNiches(world, { rows: 1.5 })).toThrow(/rows/i);
  });
});

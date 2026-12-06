import { describe, expect, it } from "vitest";
import { SIGNAL_KINDS } from "../agents/types";
import { surveyWorld } from "../agents/surveyor/classic";
import { listWorlds, loadWorld } from "./loader";
import { partitionNiches } from "./niches";
import { buildMediumRules } from "./rules";

const COMMITTED_WORLDS = ["crimson-reef", "pale-shelf"] as const;

describe("committed worlds (P3-6)", () => {
  it("lists both crimson-reef and pale-shelf", () => {
    const ids = listWorlds();
    for (const id of COMMITTED_WORLDS) {
      expect(ids).toContain(id);
    }
  });

  it.each(COMMITTED_WORLDS)("loads %s with a valid surface", (id) => {
    const world = loadWorld(id);
    expect(world.id).toBe(id);
    expect(world.medium.id).toBe(id);
    expect(world.surface.width).toBeGreaterThan(0);
    expect(world.surface.height).toBeGreaterThan(0);
    expect(world.surface.data.length).toBe(
      world.surface.width * world.surface.height * 4,
    );
  });

  it("loads pale-shelf as image-kind without a manifest", () => {
    const world = loadWorld("pale-shelf");
    expect(world.medium.kind).toBe("image");
    expect(world.manifest).toBeNull();
    expect(world.surface.width).toBe(64);
    expect(world.surface.height).toBe(64);
  });

  it("keeps crimson-reef as model-kind with a manifest", () => {
    const world = loadWorld("crimson-reef");
    expect(world.medium.kind).toBe("model");
    expect(world.manifest).not.toBeNull();
    expect(world.manifest?.id).toBe("crimson-reef");
  });

  it.each(COMMITTED_WORLDS)("surveys %s across every SignalKind", (id) => {
    const world = loadWorld(id);
    const map = surveyWorld(world, { gridSize: 48, maxPerKind: 4 });
    expect(map.mediumId).toBe(id);
    expect(map.signals.length).toBeGreaterThan(0);
    const kinds = new Set(map.signals.map((s) => s.kind));
    for (const kind of SIGNAL_KINDS) {
      expect(kinds.has(kind)).toBe(true);
    }
  });

  it.each(COMMITTED_WORLDS)("builds MediumRules for %s", (id) => {
    const world = loadWorld(id);
    const rules = buildMediumRules(world);
    expect(Object.keys(rules).sort()).toEqual([...SIGNAL_KINDS].sort());
    for (const kind of SIGNAL_KINDS) {
      const p = rules[kind]!;
      expect(p.name.length).toBeGreaterThan(0);
      expect(p.intensity).toBeGreaterThanOrEqual(0);
      expect(p.intensity).toBeLessThanOrEqual(1);
    }
  });

  it.each(COMMITTED_WORLDS)("partitions %s into ≥2 niches", (id) => {
    const world = loadWorld(id);
    const map = partitionNiches(world, {
      cols: 4,
      rows: 3,
      survey: { gridSize: 48, maxPerKind: 4 },
    });
    expect(map.mediumId).toBe(id);
    expect(map.niches.length).toBeGreaterThanOrEqual(2);
    expect(map.coverage).toBeGreaterThanOrEqual(0.999);
  });
});

import { describe, expect, it } from "vitest";
import { createGenome, type Genome } from "../genome";
import { createMockEngine, MOCK_ENGINE_INFO } from "./mock";
import type { InteractionEngine, Perturbation } from "./types";

function sampleGenome(genes = ["ACTB", "GAPDH", "TP53", "MT-CO1", "HLA-A", "MKI67"]): Genome {
  return createGenome({
    inner: { genes },
    outer: {
      nca: new Float32Array([0.1, -0.2, 0.3, 0.4]),
      seed: new Uint8Array(16).fill(2),
      shape: [4, 4],
    },
  });
}

describe("mock InteractionEngine (P4-1)", () => {
  it("advertises a GPU-free mock engine", () => {
    expect(MOCK_ENGINE_INFO.requiresGpu).toBe(false);
    expect(MOCK_ENGINE_INFO.kind).toBe("mock");
    expect(MOCK_ENGINE_INFO.id).toBe("mock");
  });

  it("satisfies the InteractionEngine interface", async () => {
    const engine: InteractionEngine = createMockEngine();
    expect(engine.id).toBe("mock");

    const genome = sampleGenome();
    const perturbation: Perturbation = { name: "inflammatory_edge", intensity: 0.7 };
    const shifts = await engine.respond(genome, perturbation);

    expect(Array.isArray(shifts)).toBe(true);
    expect(shifts.length).toBeGreaterThan(0);
    expect(shifts.length).toBeLessThanOrEqual(5);

    const genes = new Set(genome.inner.genes);
    const ranks = new Set<number>();
    for (const shift of shifts) {
      expect(genes.has(shift.gene)).toBe(true);
      expect(shift.direction === 1 || shift.direction === -1).toBe(true);
      expect(Number.isInteger(shift.rank)).toBe(true);
      expect(shift.rank).toBeGreaterThan(0);
      expect(ranks.has(shift.rank)).toBe(false);
      ranks.add(shift.rank);
    }
  });

  it("is deterministic for the same genome and perturbation", async () => {
    const engine = createMockEngine();
    const genome = sampleGenome();
    const perturbation: Perturbation = { name: "calm_pool", intensity: 0.4 };

    const a = await engine.respond(genome, perturbation);
    const b = await engine.respond(genome, perturbation);
    expect(b).toEqual(a);
  });

  it("changes response when the perturbation name or intensity changes", async () => {
    const engine = createMockEngine();
    const genome = sampleGenome();

    const base = await engine.respond(genome, { name: "warmth", intensity: 0.5 });
    const renamed = await engine.respond(genome, { name: "tension", intensity: 0.5 });
    const stronger = await engine.respond(genome, { name: "warmth", intensity: 1 });

    expect(renamed).not.toEqual(base);
    expect(stronger.length).toBeGreaterThanOrEqual(base.length);
  });

  it("returns no shifts for zero intensity and does not mutate the genome", async () => {
    const engine = createMockEngine();
    const genome = sampleGenome();
    const before = genome.inner.genes.join(",");

    const shifts = await engine.respond(genome, { name: "noop", intensity: 0 });
    expect(shifts).toEqual([]);
    expect(genome.inner.genes.join(",")).toBe(before);
  });

  it("supports the rest of the system without GPU (end-to-end smoke)", async () => {
    const engine = createMockEngine({ maxShifts: 3 });
    const genome = sampleGenome(["A", "B", "C", "D", "E", "F", "G", "H"]);

    const batch = await Promise.all(
      [
        { name: "sharp_edge", intensity: 0.9 },
        { name: "calm_region", intensity: 0.2 },
        { name: "texture", intensity: 0.55 },
      ].map((p) => engine.respond(genome, p)),
    );

    expect(batch).toHaveLength(3);
    for (const shifts of batch) {
      expect(shifts.length).toBeGreaterThan(0);
      expect(shifts.length).toBeLessThanOrEqual(3);
    }
  });
});

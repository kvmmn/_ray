import { describe, expect, it } from "vitest";
import {
  genomeDistance,
  innerStrandDistance,
  isLargeGenomeChange,
  LARGE_GENOME_DISTANCE_THRESHOLD,
  outerStrandDistance,
} from "./distance";
import { createGenome, type Genome } from "./index";

function baseGenome(overrides?: {
  genes?: string[];
  nca?: number[];
  seed?: number[];
  shape?: [number, number];
}): Genome {
  return createGenome({
    inner: {
      genes: overrides?.genes ?? ["ACTB", "GAPDH", "TP53", "MT-CO1", "HLA-A"],
    },
    outer: {
      nca: new Float32Array(overrides?.nca ?? [0.1, 0.2, 0.3, 0.4, 0.5]),
      seed: Uint8Array.from(overrides?.seed ?? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]),
      shape: overrides?.shape ?? [4, 4],
    },
  });
}

describe("genome distance (P2-6)", () => {
  it("returns zero distance for identical genomes", () => {
    const a = baseGenome();
    const b = baseGenome();
    const d = genomeDistance(a, b);

    expect(d.inner).toBe(0);
    expect(d.outer).toBe(0);
    expect(d.combined).toBe(0);
    expect(d.large).toBe(false);
    expect(isLargeGenomeChange(a, b)).toBe(false);
  });

  it("measures inner rank displacement and exclusive-gene penalty", () => {
    const same = innerStrandDistance(
      { genes: ["A", "B", "C", "D"] },
      { genes: ["A", "B", "C", "D"] },
    );
    expect(same).toBe(0);

    const swapped = innerStrandDistance(
      { genes: ["A", "B", "C", "D"] },
      { genes: ["D", "C", "B", "A"] },
    );
    expect(swapped).toBeGreaterThan(0.4);
    expect(swapped).toBeLessThanOrEqual(1);

    const disjoint = innerStrandDistance(
      { genes: ["A", "B"] },
      { genes: ["X", "Y"] },
    );
    expect(disjoint).toBe(1);
  });

  it("measures outer NCA / seed / shape drift", () => {
    const a = baseGenome().outer;
    const identical = outerStrandDistance(a, {
      nca: new Float32Array(a.nca),
      seed: new Uint8Array(a.seed),
      shape: [a.shape[0], a.shape[1]],
    });
    expect(identical).toBe(0);

    const flipped = outerStrandDistance(a, {
      nca: new Float32Array(a.nca.map((v) => -v)),
      seed: new Uint8Array(a.seed.length).fill(255),
      shape: [8, 8],
    });
    expect(flipped).toBeGreaterThan(0.5);
    expect(flipped).toBeLessThanOrEqual(1);
  });

  it("flags a large combined change at the documented threshold", () => {
    expect(LARGE_GENOME_DISTANCE_THRESHOLD).toBe(0.25);

    const before = baseGenome();
    const after = baseGenome({
      genes: ["ZZZ", "YYY", "XXX", "WWW", "VVV"],
      nca: [-1, -1, -1, -1, -1],
      seed: new Array(16).fill(255),
      shape: [4, 4],
    });

    const d = genomeDistance(before, after);
    expect(d.combined).toBeGreaterThanOrEqual(LARGE_GENOME_DISTANCE_THRESHOLD);
    expect(d.large).toBe(true);
    expect(isLargeGenomeChange(before, after)).toBe(true);
  });

  it("does not mark tiny edits as large", () => {
    const before = baseGenome();
    const after = baseGenome({
      genes: ["ACTB", "GAPDH", "TP53", "HLA-A", "MT-CO1"], // mild reordering
      nca: [0.11, 0.2, 0.3, 0.4, 0.5],
    });

    const d = genomeDistance(before, after);
    expect(d.combined).toBeGreaterThan(0);
    expect(d.combined).toBeLessThan(LARGE_GENOME_DISTANCE_THRESHOLD);
    expect(d.large).toBe(false);
  });

  it("respects innerWeight when combining strands", () => {
    const before = baseGenome();
    const after = baseGenome({
      genes: ["ZZZ", "YYY", "XXX", "WWW", "VVV"], // large inner, tiny outer
    });

    const innerHeavy = genomeDistance(before, after, { innerWeight: 1 });
    const outerHeavy = genomeDistance(before, after, { innerWeight: 0 });

    expect(innerHeavy.combined).toBeCloseTo(innerHeavy.inner, 9);
    expect(outerHeavy.combined).toBeCloseTo(outerHeavy.outer, 9);
    expect(innerHeavy.combined).toBeGreaterThan(outerHeavy.combined);
  });
});

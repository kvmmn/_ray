import { describe, expect, it } from "vitest";
import { createRng } from "../self/rng";
import { createInitialOuterStrand } from "./nca-initial";
import {
  evaluateOuterGate,
  evolveOuter,
  measureOuterMorphology,
  mutateOuterStrand,
  scoreOuterFitness,
  selectOuterStrand,
} from "./nca-evolve";
import { formMae, outerStrandForm } from "./nca";
import { outerStrandDistance } from "./distance";

describe("outer strand evolution (P2-8)", () => {
  it("initial outer strand passes the empty/exploded gate", () => {
    const gate = evaluateOuterGate(createInitialOuterStrand());
    expect(gate.ok).toBe(true);
    expect(gate.reason).toBe("ok");
    expect(gate.aliveMass).toBeGreaterThan(0.05);
    expect(gate.aliveMass).toBeLessThan(0.82);
  });

  it("mutateOuterStrand is deterministic for a seeded rng and does not mutate input", () => {
    const parent = createInitialOuterStrand();
    const seedCopy = new Uint8Array(parent.seed);
    const ncaCopy = new Float32Array(parent.nca);

    const a = mutateOuterStrand(parent, createRng("mutate-a"));
    const b = mutateOuterStrand(parent, createRng("mutate-a"));
    const c = mutateOuterStrand(parent, createRng("mutate-b"));

    expect([...a.nca]).toEqual([...b.nca]);
    expect([...a.seed]).toEqual([...b.seed]);
    expect([...a.nca]).not.toEqual([...c.nca]);
    expect([...parent.seed]).toEqual([...seedCopy]);
    expect([...parent.nca]).toEqual([...ncaCopy]);
  });

  it("selectOuterStrand rejects empty/exploded and prefers farther gated children", () => {
    const parent = createInitialOuterStrand();
    const rng = createRng("select-batch");
    const candidates = Array.from({ length: 12 }, () =>
      mutateOuterStrand(parent, rng, {
        weightFraction: 0.25,
        weightNoise: 0.55,
        seedNudgeChance: 0.8,
      }),
    );

    // Force an empty candidate
    const empty = {
      nca: new Float32Array(parent.nca),
      seed: new Uint8Array(parent.seed.length), // all zeros
      shape: [parent.shape[0], parent.shape[1]] as [number, number],
    };
    // Force an exploded candidate
    const exploded = {
      nca: new Float32Array(parent.nca),
      seed: new Uint8Array(parent.seed.length).fill(255),
      shape: [parent.shape[0], parent.shape[1]] as [number, number],
    };

    const picked = selectOuterStrand([...candidates, empty, exploded], parent);
    expect(picked).not.toBeNull();
    expect(picked!.gate.ok).toBe(true);
    expect(evaluateOuterGate(empty).ok).toBe(false);
    expect(evaluateOuterGate(exploded).ok).toBe(false);
  });

  it(
    "evolveOuter changes form across generations while staying gated",
    () => {
    const parent = createInitialOuterStrand();
    const parentForm = outerStrandForm(parent);
    const result = evolveOuter(parent, createRng("evolve-ray-outer"), {
      generations: 10,
      population: 8,
      mutate: {
        weightFraction: 0.2,
        weightNoise: 0.45,
        seedNudgeChance: 0.7,
        seedNudgeRadius: 4,
      },
    });

    expect(result.gate.ok).toBe(true);
    expect(result.accepted).toBeGreaterThan(0);
    expect(result.formMaeFromStart).toBeGreaterThan(0.01);
    expect(result.distanceFromStart).toBeGreaterThan(0.001);

    const childForm = outerStrandForm(result.outer);
    expect(formMae(childForm, parentForm)).toBeGreaterThan(0.01);
    expect(outerStrandDistance(result.outer, parent)).toBeGreaterThan(0.001);

    // Same seed → same evolution
    const again = evolveOuter(parent, createRng("evolve-ray-outer"), {
      generations: 10,
      population: 8,
      mutate: {
        weightFraction: 0.2,
        weightNoise: 0.45,
        seedNudgeChance: 0.7,
        seedNudgeRadius: 4,
      },
    });
    expect([...again.outer.nca]).toEqual([...result.outer.nca]);
    expect([...again.outer.seed]).toEqual([...result.outer.seed]);
    },
    15_000,
  );

  it("measureOuterMorphology returns bounded descriptors", () => {
    const morph = measureOuterMorphology(createInitialOuterStrand());
    for (const value of [
      morph.aliveMass,
      morph.roughness,
      morph.compactness,
      morph.eccentricity,
      morph.internalVariance,
    ]) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    expect(morph.meanForm).toBeGreaterThan(0);
  });

  it("scoreOuterFitness returns -Infinity for failed gate and favors target match", () => {
    const parent = createInitialOuterStrand();
    const okGate = evaluateOuterGate(parent);
    const failGate = { ...okGate, ok: false, reason: "empty" as const };
    const morphA = {
      aliveMass: 0.4,
      meanForm: 0.45,
      roughness: 0.85,
      compactness: 0.25,
      eccentricity: 0.5,
      internalVariance: 0.4,
    };
    const morphB = {
      aliveMass: 0.4,
      meanForm: 0.45,
      roughness: 0.1,
      compactness: 0.9,
      eccentricity: 0.1,
      internalVariance: 0.4,
    };
    const stressed = { tension: 0.9, coherence: 0.2, noveltyWeight: 0 };
    expect(scoreOuterFitness(morphA, failGate, parent, parent, stressed)).toBe(
      -Infinity,
    );
    expect(scoreOuterFitness(morphA, okGate, parent, parent, stressed)).toBeGreaterThan(
      scoreOuterFitness(morphB, okGate, parent, parent, stressed),
    );
  });

  it(
    "target-coupled evolveOuter separates high-tension vs high-coherence morphologies",
    () => {
      const parent = createInitialOuterStrand();
      const mutate = {
        weightFraction: 0.22,
        weightNoise: 0.5,
        seedNudgeChance: 0.8,
        seedNudgeRadius: 4,
      };
      const stressed = evolveOuter(parent, createRng("evolve-target-couple"), {
        generations: 10,
        population: 10,
        mutate,
        target: {
          tension: 0.95,
          coherence: 0.15,
          curiosity: 0.85,
          noveltyWeight: 0.1,
        },
      });
      const calm = evolveOuter(parent, createRng("evolve-target-couple"), {
        generations: 10,
        population: 10,
        mutate,
        target: {
          tension: 0.05,
          coherence: 0.95,
          curiosity: 0.05,
          noveltyWeight: 0.1,
        },
      });

      expect(stressed.gate.ok).toBe(true);
      expect(calm.gate.ok).toBe(true);

      const stressedMorph = measureOuterMorphology(stressed.outer);
      const calmMorph = measureOuterMorphology(calm.outer);

      expect(stressedMorph.roughness).toBeGreaterThan(calmMorph.roughness);
      expect(calmMorph.compactness).toBeGreaterThan(stressedMorph.compactness);
    },
    15_000,
  );
});

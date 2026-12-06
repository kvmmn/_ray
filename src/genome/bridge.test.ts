import { describe, expect, it } from "vitest";
import { birthBody } from "../self/body";
import {
  BRIDGE_BODY_ERROR_BUDGET,
  bridgeBody,
  bridgeBodyErrorAgainstBirth,
  bridgedTraitKeys,
  DEFAULT_BRIDGE,
  PROGRAM_MARKER_GENES,
  programScores,
} from "./bridge";
import { createInitialInnerStrand } from "./initial-inner";
import { GENE_PROGRAMS, validateBridge } from "./types";
import { unknownGenes } from "./vocab";

describe("genome bridge (P2-4)", () => {
  it("DEFAULT_BRIDGE covers every gene program with valid unique traits", () => {
    const result = validateBridge(DEFAULT_BRIDGE);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    for (const program of GENE_PROGRAMS) {
      expect(DEFAULT_BRIDGE[program].length).toBeGreaterThan(0);
    }
  });

  it("program marker genes are all known to CellGemma", () => {
    for (const program of GENE_PROGRAMS) {
      expect(unknownGenes(PROGRAM_MARKER_GENES[program])).toEqual([]);
    }
  });

  it("programScores are in [0, 1] and do not mutate the strand", () => {
    const inner = createInitialInnerStrand();
    const before = [...inner.genes];
    const scores = programScores(inner);

    for (const program of GENE_PROGRAMS) {
      expect(scores[program]).toBeGreaterThanOrEqual(0);
      expect(scores[program]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(scores[program])).toBe(true);
    }
    expect(inner.genes).toEqual(before);

    // Metabolism / differentiation should dominate a quiescent stromal sentence;
    // apoptosis stays low.
    expect(scores.metabolism).toBeGreaterThan(scores.apoptosis);
    expect(scores.differentiation).toBeGreaterThan(scores.proliferation);
  });

  it("bridgeBody matches birthBody within the error budget for the initial strand", () => {
    const inner = createInitialInnerStrand();
    const traits = bridgeBody(inner);
    const birth = birthBody();

    for (const key of bridgedTraitKeys()) {
      expect(Math.abs(traits[key] - birth[key])).toBeLessThanOrEqual(
        BRIDGE_BODY_ERROR_BUDGET,
      );
      expect(traits[key]).toBeGreaterThanOrEqual(0);
      expect(traits[key]).toBeLessThanOrEqual(1);
    }

    expect(bridgeBodyErrorAgainstBirth(traits)).toBeLessThanOrEqual(
      BRIDGE_BODY_ERROR_BUDGET,
    );
  });

  it("moving top genes into apoptosis markers raises stress-like tension signal", () => {
    const base = createInitialInnerStrand();
    const baseScores = programScores(base);
    const baseBody = bridgeBody(base);

    const mutated = createInitialInnerStrand();
    // Promote apoptosis markers to the front of the sentence.
    const head = ["BAX", "CASP3", "TP53", "FAS", "BAK1"];
    mutated.genes = [
      ...head,
      ...mutated.genes.filter((g) => !head.includes(g)),
    ];

    const nextScores = programScores(mutated);
    const nextBody = bridgeBody(mutated);

    expect(nextScores.apoptosis).toBeGreaterThan(baseScores.apoptosis);
    expect(nextBody.tension).toBeGreaterThan(baseBody.tension);
  });

  it("rejects an invalid custom bridge", () => {
    expect(() =>
      bridgeBody(createInitialInnerStrand(), {
        ...DEFAULT_BRIDGE,
        // @ts-expect-error intentional invalid trait for runtime guard
        metabolism: ["not-a-trait"],
      }),
    ).toThrow(/Invalid bridge/);
  });
});

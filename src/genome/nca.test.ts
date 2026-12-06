import { describe, expect, it } from "vitest";
import { birthBody } from "../self/body";
import {
  createInitialOuterStrand,
  initialOuterForm,
  INITIAL_OUTER_STEPS,
} from "./nca-initial";
import { createInitialInnerStrand } from "./initial-inner";
import {
  NCA_CHANNELS,
  NCA_COLS,
  NCA_DEFAULT_STEPS,
  NCA_FORM_MAE_BUDGET,
  NCA_ROWS,
  NCA_STABILITY_EPS,
  createStabilizingWeights,
  formMae,
  meanAbsStateDelta,
  ncaRun,
  ncaStep,
  ncaWeightLength,
  outerStrandForm,
  paramsFromOuter,
  runOuterStrand,
  stateFromSeed,
} from "./nca";
import { createGenome, validateGenome } from "./types";

describe("outer strand NCA (P2-5)", () => {
  it("runs deterministically with finite values", () => {
    const outer = createInitialOuterStrand();
    const params = paramsFromOuter(outer);
    const a = stateFromSeed(outer.seed, params.rows, params.cols, params.channels);
    const b = stateFromSeed(outer.seed, params.rows, params.cols, params.channels);
    const stepA = ncaStep(a, params);
    const stepB = ncaStep(b, params);
    expect([...stepA]).toEqual([...stepB]);
    expect(stepA.every(Number.isFinite)).toBe(true);

    const run1 = ncaRun(a, params, 8);
    const run2 = ncaRun(a, params, 8);
    expect([...run1]).toEqual([...run2]);
    expect(a).not.toBe(stepA); // inputs not mutated
  });

  it("settles enough between step N and N+8", () => {
    const outer = createInitialOuterStrand();
    const params = paramsFromOuter(outer);
    const initial = stateFromSeed(
      outer.seed,
      params.rows,
      params.cols,
      params.channels,
    );
    const atN = ncaRun(initial, params, NCA_DEFAULT_STEPS);
    const atNK = ncaRun(atN, params, 8);
    expect(meanAbsStateDelta(atN, atNK)).toBeLessThanOrEqual(NCA_STABILITY_EPS);
    expect(atN.every(Number.isFinite)).toBe(true);
  });

  it("initial outer strand matches birthBody.form within MAE budget", () => {
    const birth = birthBody().form;
    const after = initialOuterForm(INITIAL_OUTER_STEPS);
    expect(after).toHaveLength(12);
    expect(formMae(after, birth)).toBeLessThanOrEqual(NCA_FORM_MAE_BUDGET);

    // Also expose via outerStrandForm helper
    expect(
      formMae(outerStrandForm(createInitialOuterStrand()), birth),
    ).toBeLessThanOrEqual(NCA_FORM_MAE_BUDGET);
  });

  it("packs a genome that validateGenome accepts", () => {
    const genome = createGenome({
      inner: createInitialInnerStrand(),
      outer: createInitialOuterStrand(),
    });
    const result = validateGenome(genome);
    expect(result.valid).toBe(true);
    expect(genome.outer.shape).toEqual([NCA_ROWS, NCA_COLS]);
    expect(genome.outer.seed.length).toBe(NCA_ROWS * NCA_COLS);
    expect(genome.outer.nca.length).toBe(ncaWeightLength(NCA_CHANNELS));
  });

  it("createStabilizingWeights has the expected length", () => {
    expect(createStabilizingWeights().length).toBe(ncaWeightLength(NCA_CHANNELS));
  });

  it("runOuterStrand matches ncaRun(stateFromSeed(...))", () => {
    const outer = createInitialOuterStrand();
    const params = paramsFromOuter(outer);
    const viaHelper = runOuterStrand(outer, 4);
    const viaParts = ncaRun(
      stateFromSeed(outer.seed, params.rows, params.cols, params.channels),
      params,
      4,
    );
    expect([...viaHelper]).toEqual([...viaParts]);
  });
});

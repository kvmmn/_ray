import type { Rng } from "../self/rng";
import { outerStrandDistance } from "./distance";
import {
  NCA_DEFAULT_STEPS,
  NCA_FORM_RADIUS_SCALE,
  formMae,
  outerStrandForm,
  runOuterStrand,
} from "./nca";
import type { OuterStrand } from "./types";

/**
 * Outer-strand mutation and selection (P2-8).
 *
 * Gate: “not empty, not exploding” after `NCA_DEFAULT_STEPS`.
 * Evolution prefers gated children that move away from the parent in
 * `outerStrandDistance` / form space. Fully deterministic given `rng`.
 */

export const OUTER_WEIGHT_CLIP = 3;
export const OUTER_EMPTY_ALIVE_MAX = 0.05;
export const OUTER_EMPTY_FORM_MAX = 0.12;
export const OUTER_EXPLODED_ALIVE_MIN = 0.82;
export const OUTER_EXPLODED_FORM_MIN = 0.88;

export type OuterGateReason = "ok" | "empty" | "exploded";

export type OuterGateResult = {
  ok: boolean;
  reason: OuterGateReason;
  aliveMass: number;
  meanForm: number;
  form: number[];
};

export type MutateOuterOptions = {
  /** Fraction of NCA weights touched each mutation (default 0.12). */
  weightFraction?: number;
  /** Max absolute noise added to a touched weight (default 0.35). */
  weightNoise?: number;
  /** Probability of applying a seed nudge (default 0.55). */
  seedNudgeChance?: number;
  /** Soft blob radius in cells for seed nudges (default 3). */
  seedNudgeRadius?: number;
};

export type EvolveOuterOptions = {
  generations?: number;
  population?: number;
  steps?: number;
  mutate?: MutateOuterOptions;
  /** Minimum form MAE vs the starting parent to count as a real change. */
  minFormMae?: number;
};

export type EvolveOuterResult = {
  outer: OuterStrand;
  generations: number;
  accepted: number;
  rejected: number;
  formMaeFromStart: number;
  distanceFromStart: number;
  gate: OuterGateResult;
};

function cloneOuter(outer: OuterStrand): OuterStrand {
  return {
    nca: new Float32Array(outer.nca),
    seed: new Uint8Array(outer.seed),
    shape: [outer.shape[0], outer.shape[1]],
  };
}

function clip(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Uniform in [-scale, scale) from rng in [0,1). */
function signedNoise(rng: Rng, scale: number): number {
  return (rng() * 2 - 1) * scale;
}

/**
 * Evaluate the empty / exploded gate on a settled outer strand.
 */
export function evaluateOuterGate(
  outer: OuterStrand,
  steps: number = NCA_DEFAULT_STEPS,
): OuterGateResult {
  const state = runOuterStrand(outer, steps);
  const channels = Math.max(1, Math.round(state.length / (outer.shape[0] * outer.shape[1])));
  let aliveSum = 0;
  const cells = outer.shape[0] * outer.shape[1];
  for (let cell = 0; cell < cells; cell += 1) {
    aliveSum += state[cell * channels]!;
  }
  const aliveMass = aliveSum / cells;
  const form = outerStrandForm(outer, steps);
  const meanForm = form.reduce((a, b) => a + b, 0) / form.length;

  if (aliveMass < OUTER_EMPTY_ALIVE_MAX || meanForm < OUTER_EMPTY_FORM_MAX) {
    return { ok: false, reason: "empty", aliveMass, meanForm, form };
  }
  if (
    aliveMass > OUTER_EXPLODED_ALIVE_MIN ||
    meanForm > OUTER_EXPLODED_FORM_MIN * NCA_FORM_RADIUS_SCALE
  ) {
    return { ok: false, reason: "exploded", aliveMass, meanForm, form };
  }
  return { ok: true, reason: "ok", aliveMass, meanForm, form };
}

/**
 * Mutate NCA weights and optionally nudge the seed blob. Does not mutate input.
 */
export function mutateOuterStrand(
  outer: OuterStrand,
  rng: Rng,
  options: MutateOuterOptions = {},
): OuterStrand {
  const weightFraction = options.weightFraction ?? 0.12;
  const weightNoise = options.weightNoise ?? 0.35;
  const seedNudgeChance = options.seedNudgeChance ?? 0.55;
  const seedNudgeRadius = options.seedNudgeRadius ?? 3;

  const next = cloneOuter(outer);
  const nWeights = next.nca.length;
  const touches = Math.max(1, Math.round(nWeights * weightFraction));
  for (let i = 0; i < touches; i += 1) {
    const at = Math.floor(rng() * nWeights) % nWeights;
    next.nca[at] = clip(
      next.nca[at]! + signedNoise(rng, weightNoise),
      -OUTER_WEIGHT_CLIP,
      OUTER_WEIGHT_CLIP,
    );
  }

  if (rng() < seedNudgeChance) {
    const [rows, cols] = next.shape;
    const cr = Math.floor(rng() * rows);
    const cc = Math.floor(rng() * cols);
    const delta = Math.round(signedNoise(rng, 90));
    const radius = Math.max(1, Math.round(seedNudgeRadius));
    for (let dr = -radius; dr <= radius; dr += 1) {
      for (let dc = -radius; dc <= radius; dc += 1) {
        if (dr * dr + dc * dc > radius * radius) continue;
        const r = cr + dr;
        const c = cc + dc;
        if (r < 0 || c < 0 || r >= rows || c >= cols) continue;
        const i = r * cols + c;
        next.seed[i] = clip(next.seed[i]! + delta, 0, 255);
      }
    }
  }

  return next;
}

/**
 * Pick the gated candidate farthest from `reference` in outer-strand distance.
 * Returns null if none pass the gate.
 */
export function selectOuterStrand(
  candidates: readonly OuterStrand[],
  reference: OuterStrand,
  steps: number = NCA_DEFAULT_STEPS,
): { outer: OuterStrand; gate: OuterGateResult; distance: number } | null {
  let best: { outer: OuterStrand; gate: OuterGateResult; distance: number } | null =
    null;

  for (const candidate of candidates) {
    const gate = evaluateOuterGate(candidate, steps);
    if (!gate.ok) continue;
    const distance = outerStrandDistance(candidate, reference);
    if (!best || distance > best.distance) {
      best = { outer: candidate, gate, distance };
    }
  }
  return best;
}

/**
 * Evolve an outer strand for `generations`, keeping only gated children.
 * If a generation finds no valid child, the current parent is kept.
 */
export function evolveOuter(
  parent: OuterStrand,
  rng: Rng,
  options: EvolveOuterOptions = {},
): EvolveOuterResult {
  const generations = options.generations ?? 8;
  const population = options.population ?? 6;
  const steps = options.steps ?? NCA_DEFAULT_STEPS;
  const mutateOpts = options.mutate ?? {};

  const start = cloneOuter(parent);
  const startForm = outerStrandForm(start, steps);
  let current = cloneOuter(parent);
  let accepted = 0;
  let rejected = 0;
  let lastGate = evaluateOuterGate(current, steps);

  for (let g = 0; g < generations; g += 1) {
    const candidates: OuterStrand[] = [];
    for (let i = 0; i < population; i += 1) {
      candidates.push(mutateOuterStrand(current, rng, mutateOpts));
    }

    let gated = 0;
    for (const candidate of candidates) {
      if (evaluateOuterGate(candidate, steps).ok) gated += 1;
      else rejected += 1;
    }

    const picked = selectOuterStrand(candidates, start, steps);
    if (!picked || gated === 0) {
      continue;
    }
    accepted += 1;
    current = picked.outer;
    lastGate = picked.gate;
  }

  const endForm = outerStrandForm(current, steps);
  return {
    outer: current,
    generations,
    accepted,
    rejected,
    formMaeFromStart: formMae(endForm, startForm),
    distanceFromStart: outerStrandDistance(current, start),
    gate: lastGate,
  };
}

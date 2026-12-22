import type { Rng } from "../self/rng";
import { outerStrandDistance } from "./distance";
import {
  NCA_DEFAULT_STEPS,
  NCA_FORM_RADIUS_SCALE,
  formMae,
  outerStrandForm,
  readoutForm,
  runOuterStrand,
} from "./nca";
import type { OuterStrand } from "./types";

/**
 * Outer-strand mutation and selection (P2-8, R3-3).
 *
 * Gate: “not empty, not exploding” after `NCA_DEFAULT_STEPS`.
 * When `target` is omitted, evolution prefers gated children that move away
 * from the parent in `outerStrandDistance`. When `target` is supplied,
 * selection optimizes morphological fitness toward the target plus a small
 * novelty term. Fully deterministic given `rng`.
 */

export const OUTER_WEIGHT_CLIP = 3;
export const OUTER_EMPTY_ALIVE_MAX = 0.05;
export const OUTER_EMPTY_FORM_MAX = 0.12;
export const OUTER_EXPLODED_ALIVE_MIN = 0.82;
export const OUTER_EXPLODED_FORM_MIN = 0.88;
export const DEFAULT_NOVELTY_WEIGHT = 0.25;

export type OuterGateReason = "ok" | "empty" | "exploded";

export type OuterGateResult = {
  ok: boolean;
  reason: OuterGateReason;
  aliveMass: number;
  meanForm: number;
  form: number[];
};

export type OuterMorphology = {
  /** Mean channel 0 across the grid in [0, 1]. */
  aliveMass: number;
  /** Mean of the 12 radial form bins. */
  meanForm: number;
  /** Normalized radial perimeter variation / jaggedness in [0, 1]. */
  roughness: number;
  /** Isoperimetric / circularity compactness proxy in [0, 1]. */
  compactness: number;
  /** Ratio of radial elongation (max - min) / max in [0, 1]. */
  eccentricity: number;
  /** Normalized activity/variance across channels 1..3 inside alive cells in [0, 1]. */
  internalVariance: number;
};

export type EvolveTarget = {
  vitality?: number; // [0, 1] -> aliveMass
  tension?: number; // [0, 1] -> roughness (spikes/jaggedness)
  coherence?: number; // [0, 1] -> compactness (symmetry/integrity)
  curiosity?: number; // [0, 1] -> eccentricity (directional reach)
  metabolism?: number; // [0, 1] -> internalVariance (organelle richness)
  /** Optional weight of novelty/distance term (default 0.25 when target is set). */
  noveltyWeight?: number;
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
  /** Optional morphological target coupling evolution to inner/world state. */
  target?: EvolveTarget;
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

function evaluateGateFromState(
  state: Float32Array,
  outer: OuterStrand,
): OuterGateResult {
  const [rows, cols] = outer.shape;
  const cells = rows * cols;
  const channels = Math.max(1, Math.round(state.length / cells));
  let aliveSum = 0;
  for (let cell = 0; cell < cells; cell += 1) {
    aliveSum += state[cell * channels]!;
  }
  const aliveMass = aliveSum / cells;
  const form = readoutForm(state, rows, cols, channels);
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

function measureMorphologyFromState(
  state: Float32Array,
  outer: OuterStrand,
  form: readonly number[],
): OuterMorphology {
  const [rows, cols] = outer.shape;
  const cells = rows * cols;
  const channels = Math.max(1, Math.round(state.length / cells));

  let aliveSum = 0;
  let aliveCount = 0;
  let perimeter = 0;

  const isAlive = (r: number, c: number): boolean => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return false;
    return state[(r * cols + c) * channels]! >= 0.5;
  };

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const aliveVal = state[(r * cols + c) * channels]!;
      aliveSum += aliveVal;
      if (aliveVal >= 0.5) {
        aliveCount += 1;
        if (!isAlive(r - 1, c)) perimeter += 1;
        if (!isAlive(r + 1, c)) perimeter += 1;
        if (!isAlive(r, c - 1)) perimeter += 1;
        if (!isAlive(r, c + 1)) perimeter += 1;
      }
    }
  }

  const aliveMass = clip(aliveSum / cells, 0, 1);
  const meanForm =
    form.length === 0 ? 0 : form.reduce((a, b) => a + b, 0) / form.length;

  let adjDiffSum = 0;
  let maxBin = 0;
  let minBin = form.length === 0 ? 0 : form[0]!;
  for (let i = 0; i < form.length; i += 1) {
    const cur = form[i]!;
    const next = form[(i + 1) % form.length]!;
    adjDiffSum += Math.abs(next - cur);
    if (cur > maxBin) maxBin = cur;
    if (cur < minBin) minBin = cur;
  }
  const meanAdjDiff = form.length === 0 ? 0 : adjDiffSum / form.length;
  // Scale adjacent radial jumps relative to mean radius so typical blobs span [0, 1].
  const roughness = clip((meanAdjDiff / Math.max(meanForm, 0.05)) * 2.5, 0, 1);

  // Discrete isoperimetric quotient on the 4-connected grid.
  const compactness =
    aliveCount === 0 || perimeter === 0
      ? 0
      : clip((4 * Math.PI * aliveCount) / (perimeter * perimeter), 0, 1);

  const eccentricity =
    maxBin <= 1e-6 ? 0 : clip((maxBin - minBin) / maxBin, 0, 1);

  let internalVariance = 0;
  if (aliveCount > 0 && channels > 1) {
    const extraChannels = channels - 1;
    let totalVar = 0;
    for (let ch = 1; ch < channels; ch += 1) {
      let sum = 0;
      let sumSq = 0;
      for (let cell = 0; cell < cells; cell += 1) {
        const base = cell * channels;
        if (state[base]! < 0.5) continue;
        const v = state[base + ch]!;
        sum += v;
        sumSq += v * v;
      }
      const mean = sum / aliveCount;
      const variance = Math.max(0, sumSq / aliveCount - mean * mean);
      totalVar += variance;
    }
    const meanStd = Math.sqrt(totalVar / extraChannels);
    internalVariance = clip(meanStd * 2.5, 0, 1);
  }

  return {
    aliveMass,
    meanForm,
    roughness,
    compactness,
    eccentricity,
    internalVariance,
  };
}

/** Measure morphological descriptors of a settled outer strand. */
export function measureOuterMorphology(
  outer: OuterStrand,
  steps: number = NCA_DEFAULT_STEPS,
): OuterMorphology {
  const [rows, cols] = outer.shape;
  const cells = rows * cols;
  const state = runOuterStrand(outer, steps);
  const channels = Math.max(1, Math.round(state.length / cells));
  const form = readoutForm(state, rows, cols, channels);
  return measureMorphologyFromState(state, outer, form);
}

/**
 * Score a candidate outer strand against an `EvolveTarget`.
 * Returns `-Infinity` if the candidate fails the empty/exploded gate.
 */
export function scoreOuterFitness(
  morph: OuterMorphology,
  gate: OuterGateResult,
  reference: OuterStrand,
  candidate: OuterStrand,
  target: EvolveTarget,
): number {
  if (!gate.ok) return -Infinity;

  const pairs: Array<[number, number]> = [];
  if (target.vitality !== undefined) {
    pairs.push([morph.aliveMass, clip(target.vitality, 0, 1)]);
  }
  if (target.tension !== undefined) {
    pairs.push([morph.roughness, clip(target.tension, 0, 1)]);
  }
  if (target.coherence !== undefined) {
    pairs.push([morph.compactness, clip(target.coherence, 0, 1)]);
  }
  if (target.curiosity !== undefined) {
    pairs.push([morph.eccentricity, clip(target.curiosity, 0, 1)]);
  }
  if (target.metabolism !== undefined) {
    pairs.push([morph.internalVariance, clip(target.metabolism, 0, 1)]);
  }

  const distance = outerStrandDistance(candidate, reference);
  if (pairs.length === 0) {
    return distance;
  }

  let matchSum = 0;
  for (const [actual, desired] of pairs) {
    matchSum += 1 - Math.abs(actual - desired);
  }
  const matchScore = matchSum / pairs.length;
  const noveltyWeight = clip(
    target.noveltyWeight ?? DEFAULT_NOVELTY_WEIGHT,
    0,
    1,
  );
  return (1 - noveltyWeight) * matchScore + noveltyWeight * distance;
}

/**
 * Evaluate the empty / exploded gate on a settled outer strand.
 */
export function evaluateOuterGate(
  outer: OuterStrand,
  steps: number = NCA_DEFAULT_STEPS,
): OuterGateResult {
  const state = runOuterStrand(outer, steps);
  return evaluateGateFromState(state, outer);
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
 * Pick the best gated candidate relative to `reference`.
 * Without `target`, maximizes `outerStrandDistance` (blind exploration).
 * With `target`, maximizes `scoreOuterFitness`.
 * Returns null if none pass the gate.
 */
export function selectOuterStrand(
  candidates: readonly OuterStrand[],
  reference: OuterStrand,
  steps: number = NCA_DEFAULT_STEPS,
  target?: EvolveTarget,
): { outer: OuterStrand; gate: OuterGateResult; distance: number } | null {
  let best: {
    outer: OuterStrand;
    gate: OuterGateResult;
    distance: number;
    score: number;
  } | null = null;

  for (const candidate of candidates) {
    const state = runOuterStrand(candidate, steps);
    const gate = evaluateGateFromState(state, candidate);
    if (!gate.ok) continue;
    const distance = outerStrandDistance(candidate, reference);
    const score = target
      ? scoreOuterFitness(
          measureMorphologyFromState(state, candidate, gate.form),
          gate,
          reference,
          candidate,
          target,
        )
      : distance;
    if (!best || score > best.score) {
      best = { outer: candidate, gate, distance, score };
    }
  }
  return best
    ? { outer: best.outer, gate: best.gate, distance: best.distance }
    : null;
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
  const target = options.target;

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

    let best: {
      outer: OuterStrand;
      gate: OuterGateResult;
      score: number;
    } | null = null;
    for (const candidate of candidates) {
      const state = runOuterStrand(candidate, steps);
      const gate = evaluateGateFromState(state, candidate);
      if (!gate.ok) {
        rejected += 1;
        continue;
      }
      const score = target
        ? scoreOuterFitness(
            measureMorphologyFromState(state, candidate, gate.form),
            gate,
            start,
            candidate,
            target,
          )
        : outerStrandDistance(candidate, start);
      if (!best || score > best.score) {
        best = { outer: candidate, gate, score };
      }
    }

    if (!best) {
      continue;
    }
    accepted += 1;
    current = best.outer;
    lastGate = best.gate;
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

import type { OuterStrand } from "./types";

/**
 * Tiny CPU neural cellular automaton for Ray’s outer strand (P2-5).
 *
 * Grid: rows×cols cells × CHANNELS floats.
 * Perception per channel: self, neighbor mean (4-connected), laplacian.
 * Update: dense linear map + tanh. Fully deterministic.
 */

export const NCA_ROWS = 32;
export const NCA_COLS = 32;
export const NCA_CHANNELS = 4;
export const NCA_DEFAULT_STEPS = 32;
export const NCA_FORM_BINS = 12;
/** Shared scale between seed paint and form readout (`form ≈ (r/maxR)*scale`). */
export const NCA_FORM_RADIUS_SCALE = 0.85;
/** MAE budget vs `birthBody().form` after `NCA_DEFAULT_STEPS`. */
export const NCA_FORM_MAE_BUDGET = 0.05;
/** Max mean abs cell change between step N and N+K for “stable enough”. */
export const NCA_STABILITY_EPS = 0.05;

export type NcaShape = readonly [number, number];

export type NcaParams = {
  rows: number;
  cols: number;
  channels: number;
  /** Length = channels * channels * 3 + channels (3 percepts × in→out + bias). */
  weights: Float32Array;
};

function assertPositiveInt(name: string, value: number): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
}

export function cellCount(rows: number, cols: number): number {
  return rows * cols;
}

export function stateLength(rows: number, cols: number, channels: number): number {
  return rows * cols * channels;
}

/** Expected weight vector length for a given channel count. */
export function ncaWeightLength(channels: number): number {
  return channels * channels * 3 + channels;
}

export function createEmptyState(
  rows: number,
  cols: number,
  channels: number,
): Float32Array {
  assertPositiveInt("rows", rows);
  assertPositiveInt("cols", cols);
  assertPositiveInt("channels", channels);
  return new Float32Array(stateLength(rows, cols, channels));
}

function idx(row: number, col: number, ch: number, cols: number, channels: number): number {
  return (row * cols + col) * channels + ch;
}

function neighborMean(
  state: Float32Array,
  row: number,
  col: number,
  ch: number,
  rows: number,
  cols: number,
  channels: number,
): number {
  let sum = 0;
  let count = 0;
  if (row > 0) {
    sum += state[idx(row - 1, col, ch, cols, channels)];
    count += 1;
  }
  if (row + 1 < rows) {
    sum += state[idx(row + 1, col, ch, cols, channels)];
    count += 1;
  }
  if (col > 0) {
    sum += state[idx(row, col - 1, ch, cols, channels)];
    count += 1;
  }
  if (col + 1 < cols) {
    sum += state[idx(row, col + 1, ch, cols, channels)];
    count += 1;
  }
  return count === 0 ? 0 : sum / count;
}

/**
 * One deterministic NCA step. Does not mutate `state`.
 */
export function ncaStep(state: Float32Array, params: NcaParams): Float32Array {
  const { rows, cols, channels, weights } = params;
  const expected = stateLength(rows, cols, channels);
  if (state.length !== expected) {
    throw new Error(
      `state length ${state.length} does not match rows*cols*channels (${expected})`,
    );
  }
  if (weights.length !== ncaWeightLength(channels)) {
    throw new Error(
      `weights length ${weights.length} does not match ncaWeightLength(${channels})=${ncaWeightLength(channels)}`,
    );
  }

  const next = new Float32Array(expected);
  const percepts = 3;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      for (let outCh = 0; outCh < channels; outCh += 1) {
        let acc = weights[channels * channels * percepts + outCh]; // bias
        for (let inCh = 0; inCh < channels; inCh += 1) {
          const self = state[idx(r, c, inCh, cols, channels)];
          const mean = neighborMean(state, r, c, inCh, rows, cols, channels);
          const lap = self - mean;
          const base = (outCh * channels + inCh) * percepts;
          acc +=
            weights[base] * self +
            weights[base + 1] * mean +
            weights[base + 2] * lap;
        }
        // Hard clip keeps seeded [0,1] alive mass from vanishing (tanh saturated poorly).
        next[idx(r, c, outCh, cols, channels)] = Math.max(
          -1,
          Math.min(1, acc),
        );
      }
    }
  }
  return next;
}

/** Run `steps` updates from an initial state (does not mutate the input). */
export function ncaRun(
  initial: Float32Array,
  params: NcaParams,
  steps: number,
): Float32Array {
  if (!Number.isInteger(steps) || steps < 0) {
    throw new Error("steps must be a non-negative integer");
  }
  let state = new Float32Array(initial);
  for (let i = 0; i < steps; i += 1) {
    state = new Float32Array(ncaStep(state, params));
  }
  return state;
}

/**
 * Paint a byte seed (one byte per cell, or channels bytes per cell) into float state.
 * Alive channel (0) gets seed/255; extra seed channels copy similarly when present.
 */
export function stateFromSeed(
  seed: Uint8Array,
  rows: number,
  cols: number,
  channels: number,
): Float32Array {
  const cells = cellCount(rows, cols);
  if (seed.length === 0 || seed.length % cells !== 0) {
    throw new Error(
      `seed length (${seed.length}) must be a positive multiple of cell count (${cells})`,
    );
  }
  const seedChannels = seed.length / cells;
  const state = createEmptyState(rows, cols, channels);
  for (let cell = 0; cell < cells; cell += 1) {
    for (let ch = 0; ch < channels; ch += 1) {
      const srcCh = Math.min(ch, seedChannels - 1);
      state[cell * channels + ch] = seed[cell * seedChannels + srcCh]! / 255;
    }
  }
  return state;
}

/** Bilinear sample of channel 0 at continuous grid coordinates. */
function sampleAlive(
  state: Float32Array,
  x: number,
  y: number,
  rows: number,
  cols: number,
  channels: number,
): number {
  const x0 = Math.max(0, Math.min(cols - 1, Math.floor(x)));
  const y0 = Math.max(0, Math.min(rows - 1, Math.floor(y)));
  const x1 = Math.max(0, Math.min(cols - 1, x0 + 1));
  const y1 = Math.max(0, Math.min(rows - 1, y0 + 1));
  const tx = Math.max(0, Math.min(1, x - x0));
  const ty = Math.max(0, Math.min(1, y - y0));
  const v00 = state[idx(y0, x0, 0, cols, channels)];
  const v10 = state[idx(y0, x1, 0, cols, channels)];
  const v01 = state[idx(y1, x0, 0, cols, channels)];
  const v11 = state[idx(y1, x1, 0, cols, channels)];
  const v0 = v00 * (1 - tx) + v10 * tx;
  const v1 = v01 * (1 - tx) + v11 * tx;
  return v0 * (1 - ty) + v1 * ty;
}

/**
 * Sample 12 radial bins: distance from center to the 0.5-crossing of channel 0,
 * normalized to the same numeric band as `birthBody().form`.
 * Angles match `birthBody()`: bin i → angle = i/12 · 2π.
 */
export function readoutForm(
  state: Float32Array,
  rows: number,
  cols: number,
  channels: number,
  bins: number = NCA_FORM_BINS,
): number[] {
  const expected = stateLength(rows, cols, channels);
  if (state.length !== expected) {
    throw new Error("state length mismatch in readoutForm");
  }

  const cx = (cols - 1) / 2;
  const cy = (rows - 1) / 2;
  const maxR = Math.min(cx, cy);
  const form: number[] = [];

  for (let b = 0; b < bins; b += 1) {
    const angle = (b / bins) * Math.PI * 2;
    let lo = 0;
    let hi = maxR;
    for (let iter = 0; iter < 32; iter += 1) {
      const mid = (lo + hi) / 2;
      const x = cx + Math.cos(angle) * mid;
      const y = cy + Math.sin(angle) * mid;
      const alive = sampleAlive(state, x, y, rows, cols, channels);
      if (alive >= 0.5) lo = mid;
      else hi = mid;
    }
    form.push((lo / maxR) * NCA_FORM_RADIUS_SCALE);
  }
  return form;
}

export function formMae(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || a.length === 0) {
    throw new Error("formMae requires equal non-empty lengths");
  }
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    sum += Math.abs(a[i]! - b[i]!);
  }
  return sum / a.length;
}

export function meanAbsStateDelta(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) {
    throw new Error("state length mismatch");
  }
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    sum += Math.abs(a[i]! - b[i]!);
  }
  return sum / a.length;
}

/**
 * Near-identity weights: preserve channel 0 with light diffusion; other channels
 * softly follow channel 0. Hand-tuned for stability on the 16×16 seed blob.
 */
export function createStabilizingWeights(channels: number = NCA_CHANNELS): Float32Array {
  const percepts = 3;
  const weights = new Float32Array(ncaWeightLength(channels));
  for (let outCh = 0; outCh < channels; outCh += 1) {
    for (let inCh = 0; inCh < channels; inCh += 1) {
      const base = (outCh * channels + inCh) * percepts;
      if (outCh === 0 && inCh === 0) {
        // alive ← convex blend of self and neighbors (sum≈1, bias 0)
        weights[base] = 0.94;
        weights[base + 1] = 0.06;
        weights[base + 2] = 0;
      } else if (outCh === inCh) {
        weights[base] = 0.97;
        weights[base + 1] = 0.03;
        weights[base + 2] = 0;
      } else if (inCh === 0) {
        weights[base] = 0.05;
        weights[base + 1] = 0;
        weights[base + 2] = 0;
      }
    }
    weights[channels * channels * percepts + outCh] = 0;
  }
  return weights;
}

/** Pack params + seed into an `OuterStrand` value. */
export function toOuterStrand(
  seed: Uint8Array,
  weights: Float32Array,
  shape: NcaShape = [NCA_ROWS, NCA_COLS],
): OuterStrand {
  return {
    nca: new Float32Array(weights),
    seed: new Uint8Array(seed),
    shape: [shape[0], shape[1]],
  };
}

export function paramsFromOuter(outer: OuterStrand): NcaParams {
  const [rows, cols] = outer.shape;
  return {
    rows,
    cols,
    channels: NCA_CHANNELS,
    weights: outer.nca,
  };
}

/** Run the outer strand’s NCA and return the float state after `steps`. */
export function runOuterStrand(
  outer: OuterStrand,
  steps: number = NCA_DEFAULT_STEPS,
): Float32Array {
  const params = paramsFromOuter(outer);
  if (params.weights.length !== ncaWeightLength(params.channels)) {
    throw new Error(
      `outer.nca length ${params.weights.length} incompatible with ${params.channels} channels`,
    );
  }
  const initial = stateFromSeed(
    outer.seed,
    params.rows,
    params.cols,
    params.channels,
  );
  return ncaRun(initial, params, steps);
}

/** Form harmonics after running the outer strand. */
export function outerStrandForm(
  outer: OuterStrand,
  steps: number = NCA_DEFAULT_STEPS,
): number[] {
  const params = paramsFromOuter(outer);
  const state = runOuterStrand(outer, steps);
  return readoutForm(state, params.rows, params.cols, params.channels);
}

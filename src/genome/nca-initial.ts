import { birthBody } from "../self/body";
import {
  NCA_CHANNELS,
  NCA_COLS,
  NCA_DEFAULT_STEPS,
  NCA_FORM_RADIUS_SCALE,
  NCA_ROWS,
  createStabilizingWeights,
  outerStrandForm,
  toOuterStrand,
} from "./nca";
import type { OuterStrand } from "./types";

/**
 * Initial outer strand for “Ray today” (P2-5).
 * Seed paints `birthBody().form` onto a 32×32 grid; NCA weights are the
 * stabilizing near-identity pack so the contour stays close after
 * `NCA_DEFAULT_STEPS` updates.
 */

export const INITIAL_OUTER_STEPS = NCA_DEFAULT_STEPS;

function paintFormSeed(
  form: readonly number[],
  rows: number = NCA_ROWS,
  cols: number = NCA_COLS,
): Uint8Array {
  const seed = new Uint8Array(rows * cols);
  const cx = (cols - 1) / 2;
  const cy = (rows - 1) / 2;
  const maxR = Math.min(cx, cy);
  const bins = form.length;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const dx = c - cx;
      const dy = r - cy;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const turned = angle < 0 ? angle + Math.PI * 2 : angle;
      const binFloat = (turned / (Math.PI * 2)) * bins;
      const bin0 = Math.floor(binFloat) % bins;
      const bin1 = (bin0 + 1) % bins;
      const t = binFloat - Math.floor(binFloat);
      const formR = form[bin0]! * (1 - t) + form[bin1]! * t;
      // Inverse of readoutForm: form = (radiusCells / maxR) * NCA_FORM_RADIUS_SCALE
      const target = (formR / NCA_FORM_RADIUS_SCALE) * maxR;
      // Smoothstep edge so bilinear readout sees a clean 0.5 crossing on `target`.
      const delta = target - dist;
      const soft = 1 / (1 + Math.exp(-3.2 * delta));
      seed[r * cols + c] = Math.max(0, Math.min(255, Math.round(soft * 255)));
    }
  }
  return seed;
}

/** Build a fresh OuterStrand cloned from the curated initial parameters. */
export function createInitialOuterStrand(): OuterStrand {
  const form = birthBody().form;
  const seed = paintFormSeed(form);
  const weights = createStabilizingWeights(NCA_CHANNELS);
  return toOuterStrand(seed, weights, [NCA_ROWS, NCA_COLS]);
}

/**
 * Lazy snapshot of the initial outer strand (new typed-array copies each access
 * via `createInitialOuterStrand` — prefer that for mutation safety).
 */
export const INITIAL_OUTER_STRAND: OuterStrand = createInitialOuterStrand();

/** Form harmonics produced by running the initial outer strand. */
export function initialOuterForm(
  steps: number = INITIAL_OUTER_STEPS,
): number[] {
  return outerStrandForm(createInitialOuterStrand(), steps);
}

import { renderSnapshotPng } from "../snapshot";
import { createSelfState, step, type SelfState } from "../step";

export const GOLDEN_WIDTH = 256;
export const GOLDEN_HEIGHT = 256;
export const GOLDEN_DT = 1 / 60;
export const GOLDEN_SEED = "ray-golden-v0";

/**
 * Perceptual comparison thresholds matching tools/check_golden.py
 * and docs/architecture/07-quality.md.
 */
export const GOLDEN_THRESHOLDS = {
  maxMae: 1.0,
  minLayoutCorr: 0.999,
  minHistSim: 0.999,
} as const;

export type GoldenScenarioId = "birth" | "touched" | "echo";

export type GoldenScenario = {
  id: GoldenScenarioId;
  filename: `${GoldenScenarioId}.png`;
  description: string;
  width: number;
  height: number;
  seed: string;
  dt: number;
  steps: number;
  buildState: () => SelfState;
};

export type FrameComparison = {
  mae: number;
  rmse: number;
  layoutCorr: number;
  histSim: number;
  maxChannelDiff: number;
  exact: boolean;
};

type FrameDimensions = {
  width: number;
  height: number;
};

function runScenario(
  steps: number,
  onStep?: (state: SelfState, stepIndex: number) => void,
): SelfState {
  const state = createSelfState({
    width: GOLDEN_WIDTH,
    height: GOLDEN_HEIGHT,
    seed: GOLDEN_SEED,
  });

  for (let i = 0; i < steps; i++) {
    onStep?.(state, i);
    step(state, GOLDEN_DT);
  }

  return state;
}

export const GOLDEN_SCENARIOS: readonly GoldenScenario[] = [
  {
    id: "birth",
    filename: "birth.png",
    description: "Initial breathing state after 30 steps with no stimuli",
    width: GOLDEN_WIDTH,
    height: GOLDEN_HEIGHT,
    seed: GOLDEN_SEED,
    dt: GOLDEN_DT,
    steps: 30,
    buildState: () => runScenario(30),
  },
  {
    id: "touched",
    filename: "touched.png",
    description: "Ray after three gentle touches and field pressure over 90 steps",
    width: GOLDEN_WIDTH,
    height: GOLDEN_HEIGHT,
    seed: GOLDEN_SEED,
    dt: GOLDEN_DT,
    steps: 90,
    buildState: () =>
      runScenario(90, (state, i) => {
        if (i === 15) {
          state.field.pressure = { x: 0.46, y: 0.48, force: 0.45 };
          state.channel.send("touch", 0.5, { x: 0.46, y: 0.48 });
        } else if (i === 45) {
          state.field.pressure = { x: 0.48, y: 0.54, force: 0.45 };
          state.channel.send("touch", 0.45, { x: 0.48, y: 0.54 });
        } else if (i === 75) {
          state.field.pressure = { x: 0.52, y: 0.52, force: 0.4 };
          state.channel.send("touch", 0.4, { x: 0.52, y: 0.52 });
        }
      }),
  },
  {
    id: "echo",
    filename: "echo.png",
    description: "Ray after scheduled signals awaken the echo tendency over 180 steps",
    width: GOLDEN_WIDTH,
    height: GOLDEN_HEIGHT,
    seed: GOLDEN_SEED,
    dt: GOLDEN_DT,
    steps: 180,
    buildState: () =>
      runScenario(180, (state, i) => {
        if (i === 20) {
          state.channel.send("signal", 0.55, "first ripple across the stillness");
        } else if (i === 60) {
          state.channel.send("signal", 0.55, "warm light gathers along the edge");
        } else if (i === 100) {
          state.channel.send("signal", 0.55, "listen to the returning resonance");
        } else if (i === 140) {
          state.channel.send("signal", 0.55, "a quiet ring answers from within");
        }
      }),
  },
];

export function renderGoldenScenario(scenario: GoldenScenario): {
  state: SelfState;
  png: Uint8Array;
} {
  const state = scenario.buildState();
  const png = renderSnapshotPng(state, {
    width: scenario.width,
    height: scenario.height,
  });
  return { state, png };
}

function resolveDimensions(
  rgbaLength: number,
  dimensions?: FrameDimensions,
): FrameDimensions {
  if (rgbaLength === 0 || rgbaLength % 4 !== 0) {
    throw new RangeError(
      `Invalid RGBA buffer length: ${rgbaLength} (must be a positive multiple of 4)`,
    );
  }
  const pixelCount = rgbaLength / 4;
  if (dimensions) {
    if (
      !Number.isInteger(dimensions.width) ||
      !Number.isInteger(dimensions.height) ||
      dimensions.width <= 0 ||
      dimensions.height <= 0
    ) {
      throw new RangeError(
        `Invalid frame dimensions: ${dimensions.width}x${dimensions.height}`,
      );
    }
    if (dimensions.width * dimensions.height !== pixelCount) {
      throw new RangeError(
        `RGBA buffer pixel count (${pixelCount}) does not match ${dimensions.width}x${dimensions.height}`,
      );
    }
    return dimensions;
  }

  const side = Math.round(Math.sqrt(pixelCount));
  if (side * side === pixelCount) {
    return { width: side, height: side };
  }
  return { width: pixelCount, height: 1 };
}

/**
 * Downsamples an RGBA frame onto a coarse RGB grid using area averaging so
 * every pixel contributes to spatial layout correlation.
 */
function downsampleRgbGrid(
  rgba: Uint8Array,
  width: number,
  height: number,
  gridW: number,
  gridH: number,
): Float64Array {
  const out = new Float64Array(gridW * gridH * 3);

  for (let gy = 0; gy < gridH; gy++) {
    const y0 = Math.floor((gy * height) / gridH);
    const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * height) / gridH));

    for (let gx = 0; gx < gridW; gx++) {
      const x0 = Math.floor((gx * width) / gridW);
      const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * width) / gridW));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;

      for (let y = y0; y < y1; y++) {
        const row = y * width;
        for (let x = x0; x < x1; x++) {
          const idx = (row + x) * 4;
          sumR += rgba[idx];
          sumG += rgba[idx + 1];
          sumB += rgba[idx + 2];
          count++;
        }
      }

      const dst = (gy * gridW + gx) * 3;
      out[dst] = sumR / count;
      out[dst + 1] = sumG / count;
      out[dst + 2] = sumB / count;
    }
  }

  return out;
}

/**
 * Compares two 8-bit RGBA frames and computes pixel error (MAE, RMSE),
 * coarse spatial layout correlation, 16-bin RGB histogram cosine similarity,
 * and exact RGBA byte equality.
 */
export function compareFrames(
  actualRgba: Uint8Array,
  expectedRgba: Uint8Array,
  dimensions?: FrameDimensions,
): FrameComparison {
  if (actualRgba.length !== expectedRgba.length) {
    throw new RangeError(
      `Frame buffer length mismatch: actual=${actualRgba.length}, expected=${expectedRgba.length}`,
    );
  }

  const { width, height } = resolveDimensions(actualRgba.length, dimensions);
  const pixelCount = width * height;
  const rgbSamples = pixelCount * 3;

  let absSum = 0;
  let sqSum = 0;
  let maxChannelDiff = 0;

  const histBins = 16;
  const histActual = new Float64Array(histBins * 3);
  const histExpected = new Float64Array(histBins * 3);

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;

    const ar = actualRgba[idx];
    const ag = actualRgba[idx + 1];
    const ab = actualRgba[idx + 2];
    const aa = actualRgba[idx + 3];

    const er = expectedRgba[idx];
    const eg = expectedRgba[idx + 1];
    const eb = expectedRgba[idx + 2];
    const ea = expectedRgba[idx + 3];

    const dr = Math.abs(ar - er);
    const dg = Math.abs(ag - eg);
    const db = Math.abs(ab - eb);
    const da = Math.abs(aa - ea);

    absSum += dr + dg + db;
    sqSum += dr * dr + dg * dg + db * db;

    if (dr > maxChannelDiff) maxChannelDiff = dr;
    if (dg > maxChannelDiff) maxChannelDiff = dg;
    if (db > maxChannelDiff) maxChannelDiff = db;
    if (da > maxChannelDiff) maxChannelDiff = da;

    histActual[ar >> 4]++;
    histActual[histBins + (ag >> 4)]++;
    histActual[histBins * 2 + (ab >> 4)]++;

    histExpected[er >> 4]++;
    histExpected[histBins + (eg >> 4)]++;
    histExpected[histBins * 2 + (eb >> 4)]++;
  }

  const mae = absSum / rgbSamples;
  const rmse = Math.sqrt(sqSum / rgbSamples);

  // Histogram cosine similarity (16 bins per RGB channel)
  let histDot = 0;
  let histNormA = 0;
  let histNormE = 0;
  for (let i = 0; i < histActual.length; i++) {
    histDot += histActual[i] * histExpected[i];
    histNormA += histActual[i] * histActual[i];
    histNormE += histExpected[i] * histExpected[i];
  }
  const histSim =
    histDot / (Math.sqrt(histNormA) * Math.sqrt(histNormE) + 1e-12);

  // Coarse spatial layout correlation
  const gridW = Math.min(32, width);
  const gridH = Math.min(32, height);
  const gridActual = downsampleRgbGrid(actualRgba, width, height, gridW, gridH);
  const gridExpected = downsampleRgbGrid(
    expectedRgba,
    width,
    height,
    gridW,
    gridH,
  );

  let meanA = 0;
  let meanE = 0;
  for (let i = 0; i < gridActual.length; i++) {
    meanA += gridActual[i];
    meanE += gridExpected[i];
  }
  meanA /= gridActual.length;
  meanE /= gridExpected.length;

  let cov = 0;
  let varA = 0;
  let varE = 0;
  for (let i = 0; i < gridActual.length; i++) {
    const da = gridActual[i] - meanA;
    const de = gridExpected[i] - meanE;
    cov += da * de;
    varA += da * da;
    varE += de * de;
  }

  let layoutCorr: number;
  if (varA === 0 && varE === 0) {
    layoutCorr = maxChannelDiff === 0 ? 1 : 0;
  } else if (varA === 0 || varE === 0) {
    layoutCorr = 0;
  } else {
    layoutCorr = cov / (Math.sqrt(varA) * Math.sqrt(varE) + 1e-12);
  }

  return {
    mae,
    rmse,
    layoutCorr,
    histSim,
    maxChannelDiff,
    exact: maxChannelDiff === 0,
  };
}

export function passesGoldenThresholds(metrics: FrameComparison): boolean {
  return (
    metrics.mae < GOLDEN_THRESHOLDS.maxMae &&
    metrics.layoutCorr > GOLDEN_THRESHOLDS.minLayoutCorr &&
    metrics.histSim > GOLDEN_THRESHOLDS.minHistSim
  );
}

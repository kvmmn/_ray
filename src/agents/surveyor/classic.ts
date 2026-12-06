import type { LoadedWorld, WorldSurface } from "../../world/types";
import type { SignalKind, SignalMap, SignalMapEntry } from "../types";
import { SIGNAL_KINDS } from "../types";

export type SurveyOptions = {
  /** Analysis grid size (longer side). Smaller = faster. Default 128. */
  gridSize?: number;
  /** Maximum signals retained per kind. Default 8. */
  maxPerKind?: number;
  /** Absolute peak threshold in [0, 1] before a cell becomes a candidate. */
  minStrength?: number;
};

type Grid = {
  width: number;
  height: number;
  /** Packed float channels: R,G,B,L (luma), length = width*height*4. */
  data: Float32Array;
};

const DEFAULT_GRID = 128;
const DEFAULT_MAX_PER_KIND = 8;
const DEFAULT_MIN_STRENGTH = 0.18;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function luma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Downsample an RGBA surface into a compact float grid for classic filters. */
export function downsampleSurface(
  surface: WorldSurface,
  gridSize: number = DEFAULT_GRID,
): Grid {
  if (!Number.isInteger(gridSize) || gridSize < 8) {
    throw new RangeError(`gridSize must be an integer >= 8, got ${gridSize}`);
  }

  const scale = gridSize / Math.max(surface.width, surface.height);
  const width = Math.max(8, Math.round(surface.width * scale));
  const height = Math.max(8, Math.round(surface.height * scale));
  const data = new Float32Array(width * height * 4);

  for (let y = 0; y < height; y++) {
    const sy = Math.min(
      surface.height - 1,
      Math.floor((y + 0.5) * (surface.height / height)),
    );
    for (let x = 0; x < width; x++) {
      const sx = Math.min(
        surface.width - 1,
        Math.floor((x + 0.5) * (surface.width / width)),
      );
      const si = (sy * surface.width + sx) * 4;
      const r = surface.data[si]! / 255;
      const g = surface.data[si + 1]! / 255;
      const b = surface.data[si + 2]! / 255;
      const di = (y * width + x) * 4;
      data[di] = r;
      data[di + 1] = g;
      data[di + 2] = b;
      data[di + 3] = luma(r, g, b);
    }
  }

  return { width, height, data };
}

function meanStd(values: Float32Array): { mean: number; std: number } {
  let sum = 0;
  for (let i = 0; i < values.length; i++) sum += values[i]!;
  const mean = sum / values.length;
  let varSum = 0;
  for (let i = 0; i < values.length; i++) {
    const d = values[i]! - mean;
    varSum += d * d;
  }
  const std = Math.sqrt(varSum / values.length);
  return { mean, std };
}

function localStats(
  field: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
  radius: number,
): { mean: number; std: number } {
  let sum = 0;
  let count = 0;
  const x0 = Math.max(0, x - radius);
  const x1 = Math.min(width - 1, x + radius);
  const y0 = Math.max(0, y - radius);
  const y1 = Math.min(height - 1, y + radius);
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      sum += field[yy * width + xx]!;
      count += 1;
    }
  }
  const mean = sum / count;
  let varSum = 0;
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const d = field[yy * width + xx]! - mean;
      varSum += d * d;
    }
  }
  return { mean, std: Math.sqrt(varSum / count) };
}

function extractField(
  grid: Grid,
  picker: (r: number, g: number, b: number, l: number) => number,
): Float32Array {
  const out = new Float32Array(grid.width * grid.height);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    out[i] = picker(grid.data[p]!, grid.data[p + 1]!, grid.data[p + 2]!, grid.data[p + 3]!);
  }
  return out;
}

function sobelMagnitude(lumaField: Float32Array, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const tl = lumaField[i - width - 1]!;
      const tc = lumaField[i - width]!;
      const tr = lumaField[i - width + 1]!;
      const ml = lumaField[i - 1]!;
      const mr = lumaField[i + 1]!;
      const bl = lumaField[i + width - 1]!;
      const bc = lumaField[i + width]!;
      const br = lumaField[i + width + 1]!;
      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      out[i] = Math.hypot(gx, gy);
    }
  }
  return out;
}

function laplacianAbs(lumaField: Float32Array, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      out[i] = Math.abs(
        4 * lumaField[i]! -
          lumaField[i - 1]! -
          lumaField[i + 1]! -
          lumaField[i - width]! -
          lumaField[i + width]!,
      );
    }
  }
  return out;
}

function normalizeByRobustRange(field: Float32Array): Float32Array {
  const sorted = Float32Array.from(field).sort();
  const p5 = sorted[Math.floor(sorted.length * 0.05)]!;
  const p95 = sorted[Math.floor(sorted.length * 0.95)]!;
  const span = Math.max(1e-6, p95 - p5);
  const out = new Float32Array(field.length);
  for (let i = 0; i < field.length; i++) {
    out[i] = clamp01((field[i]! - p5) / span);
  }
  return out;
}

function collectPeaks(
  field: Float32Array,
  width: number,
  height: number,
  kind: SignalKind,
  opts: { maxPerKind: number; minStrength: number; globalMean: number; globalStd: number },
): SignalMapEntry[] {
  const candidates: SignalMapEntry[] = [];
  const radius = 2;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const value = field[i]!;
      if (value < opts.minStrength) continue;

      // Strict local maximum in a 3x3 neighborhood.
      let isPeak = true;
      for (let dy = -1; dy <= 1 && isPeak; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (field[(y + dy) * width + (x + dx)]! > value) {
            isPeak = false;
            break;
          }
        }
      }
      if (!isPeak) continue;

      const local = localStats(field, width, height, x, y, radius + 2);
      const novelty = clamp01(
        (value - opts.globalMean) / Math.max(1e-6, opts.globalStd * 2.5),
      );
      // Peaks that also stand out versus their neighborhood earn more confidence.
      const localLift = clamp01(
        (value - local.mean) / Math.max(1e-6, local.std * 2),
      );
      const confidence = clamp01(
        0.3 + 0.35 * value + 0.2 * novelty + 0.15 * localLift,
      );

      // Suppress near-duplicate peaks: keep strongest in local radius.
      let dominated = false;
      for (const existing of candidates) {
        const ex = Math.round(existing.x * (width - 1));
        const ey = Math.round(existing.y * (height - 1));
        if (Math.hypot(ex - x, ey - y) <= radius + 1) {
          if (existing.strength >= value) {
            dominated = true;
            break;
          }
        }
      }
      if (dominated) continue;

      candidates.push({
        kind,
        x: x / (width - 1),
        y: y / (height - 1),
        strength: clamp01(value),
        novelty,
        confidence,
      });
    }
  }

  candidates.sort((a, b) => b.strength * b.confidence - a.strength * a.confidence);
  return candidates.slice(0, opts.maxPerKind);
}

function responseForKind(grid: Grid, kind: SignalKind): Float32Array {
  const lumaField = extractField(grid, (_r, _g, _b, l) => l);
  const warmField = extractField(grid, (r, g, b) => clamp01(r - 0.5 * g - 0.5 * b + 0.25));
  const edges = normalizeByRobustRange(sobelMagnitude(lumaField, grid.width, grid.height));
  const lap = normalizeByRobustRange(laplacianAbs(lumaField, grid.width, grid.height));

  switch (kind) {
    case "sharp_edge":
      return edges;
    case "color_warmth":
      return normalizeByRobustRange(warmField);
    case "calm_region": {
      // Low edge + mid luma: quiet pools in the Medium.
      const calm = new Float32Array(grid.width * grid.height);
      for (let i = 0; i < calm.length; i++) {
        calm[i] = clamp01((1 - edges[i]!) * (1 - Math.abs(lumaField[i]! - 0.45) * 2));
      }
      return normalizeByRobustRange(calm);
    }
    case "contrast": {
      const contrast = new Float32Array(grid.width * grid.height);
      for (let y = 0; y < grid.height; y++) {
        for (let x = 0; x < grid.width; x++) {
          const { std } = localStats(lumaField, grid.width, grid.height, x, y, 3);
          contrast[y * grid.width + x] = std;
        }
      }
      return normalizeByRobustRange(contrast);
    }
    case "texture":
      return lap;
    case "heterogeneity": {
      const hetero = new Float32Array(grid.width * grid.height);
      for (let y = 0; y < grid.height; y++) {
        for (let x = 0; x < grid.width; x++) {
          const i = y * grid.width + x;
          const local = localStats(lumaField, grid.width, grid.height, x, y, 4);
          const warmLocal = localStats(warmField, grid.width, grid.height, x, y, 4);
          hetero[i] = local.std * 0.65 + warmLocal.std * 0.35;
        }
      }
      return normalizeByRobustRange(hetero);
    }
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

/**
 * Classic CPU Surveyor: build a SignalMap for a loaded Medium using
 * edge / color / local-statistics filters (no GPU, no paid services).
 */
export function surveyWorld(
  world: LoadedWorld,
  options: SurveyOptions = {},
): SignalMap {
  const gridSize = options.gridSize ?? DEFAULT_GRID;
  const maxPerKind = options.maxPerKind ?? DEFAULT_MAX_PER_KIND;
  const minStrength = options.minStrength ?? DEFAULT_MIN_STRENGTH;

  const grid = downsampleSurface(world.surface, gridSize);
  const signals: SignalMapEntry[] = [];

  for (const kind of SIGNAL_KINDS) {
    const field = responseForKind(grid, kind);
    const { mean, std } = meanStd(field);
    const peaks = collectPeaks(field, grid.width, grid.height, kind, {
      maxPerKind,
      minStrength,
      globalMean: mean,
      globalStd: Math.max(std, 1e-6),
    });
    signals.push(...peaks);
  }

  signals.sort((a, b) => b.strength * b.novelty - a.strength * a.novelty);

  return {
    mediumId: world.id,
    width: world.surface.width,
    height: world.surface.height,
    signals,
  };
}

/** Kind palette used when painting a SignalMap preview (RGBA 0..255). */
export const SIGNAL_KIND_COLORS: Record<SignalKind, readonly [number, number, number, number]> = {
  sharp_edge: [255, 80, 80, 220],
  color_warmth: [255, 160, 40, 220],
  calm_region: [80, 180, 255, 220],
  contrast: [220, 220, 80, 220],
  texture: [180, 100, 255, 220],
  heterogeneity: [80, 255, 160, 220],
};

/**
 * Composite a translucent SignalMap overlay onto a copy of the world surface.
 * Returns a new RGBA buffer (does not mutate the source).
 */
export function renderSignalMapPreview(
  surface: WorldSurface,
  signalMap: SignalMap,
  opts: { radius?: number } = {},
): Uint8Array {
  const radius = opts.radius ?? Math.max(4, Math.round(Math.min(surface.width, surface.height) / 80));
  const out = new Uint8Array(surface.data);

  for (const signal of signalMap.signals) {
    const cx = Math.round(clamp01(signal.x) * (surface.width - 1));
    const cy = Math.round(clamp01(signal.y) * (surface.height - 1));
    const [cr, cg, cb, ca] = SIGNAL_KIND_COLORS[signal.kind];
    const alpha = (ca / 255) * clamp01(0.35 + 0.65 * signal.strength);

    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const dist = Math.hypot(dx, dy);
        if (dist > radius) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= surface.width || y >= surface.height) continue;
        const ring = Math.abs(dist - radius * 0.65) < 0.9 ? 1 : dist < radius * 0.35 ? 0.85 : 0.35;
        const a = alpha * ring;
        const i = (y * surface.width + x) * 4;
        out[i] = Math.round(out[i]! * (1 - a) + cr * a);
        out[i + 1] = Math.round(out[i + 1]! * (1 - a) + cg * a);
        out[i + 2] = Math.round(out[i + 2]! * (1 - a) + cb * a);
      }
    }
  }

  return out;
}

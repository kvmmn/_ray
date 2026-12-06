import {
  SIGNAL_KINDS,
  type MediumRules,
  type Perturbation,
  type SignalKind,
} from "../agents/types";
import { downsampleSurface } from "../agents/surveyor/classic";
import type { LoadedWorld, WorldForces, WorldSurface } from "./types";

/**
 * Auto MediumRules from manifest forces or surface stats (P3-4).
 * Kawe’s `medium.rules.overrides` always win. Unknown override keys are ignored.
 */

export type BuildMediumRulesOptions = {
  /** Downsample size for image-stat path (default 64). */
  gridSize?: number;
};

const FORCE_PERTURBATION_NAMES: Record<SignalKind, string> = {
  sharp_edge: "tectonic_edge",
  color_warmth: "ember_warmth",
  calm_region: "coherent_pool",
  contrast: "strata_contrast",
  texture: "eroded_grain",
  heterogeneity: "vital_mosaic",
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function roundIntensity(value: number): number {
  return Math.round(clamp01(value) * 1000) / 1000;
}

function perturbation(name: string, intensity: number): Perturbation {
  return { name, intensity: roundIntensity(intensity) };
}

/** Map normalized WorldForces → MediumRules (model Mediums with a manifest). */
export function rulesFromForces(forces: WorldForces): MediumRules {
  return {
    sharp_edge: perturbation(
      FORCE_PERTURBATION_NAMES.sharp_edge,
      forces.tension,
    ),
    color_warmth: perturbation(
      FORCE_PERTURBATION_NAMES.color_warmth,
      forces.warmth,
    ),
    calm_region: perturbation(
      FORCE_PERTURBATION_NAMES.calm_region,
      forces.coherence,
    ),
    contrast: perturbation(
      FORCE_PERTURBATION_NAMES.contrast,
      0.55 * forces.tension + 0.45 * (1 - forces.coherence),
    ),
    texture: perturbation(
      FORCE_PERTURBATION_NAMES.texture,
      forces.erosion,
    ),
    heterogeneity: perturbation(
      FORCE_PERTURBATION_NAMES.heterogeneity,
      0.55 * forces.vitality + 0.45 * forces.erosion,
    ),
  };
}

function meanField(field: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < field.length; i += 1) sum += field[i]!;
  return field.length === 0 ? 0 : sum / field.length;
}

function sobelEdgeMean(luma: Float32Array, width: number, height: number): number {
  let sum = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const gx =
        -luma[i - width - 1]! +
        luma[i - width + 1]! -
        2 * luma[i - 1]! +
        2 * luma[i + 1]! -
        luma[i + width - 1]! +
        luma[i + width + 1]!;
      const gy =
        -luma[i - width - 1]! -
        2 * luma[i - width]! -
        luma[i - width + 1]! +
        luma[i + width - 1]! +
        2 * luma[i + width]! +
        luma[i + width + 1]!;
      sum += Math.hypot(gx, gy);
      count += 1;
    }
  }
  // Sobel magnitudes on [0,1] luma are typically small; compress into [0,1].
  return count === 0 ? 0 : clamp01(sum / count / 2);
}

/** Derive MediumRules from surface appearance (image Mediums / no forces). */
export function rulesFromSurface(
  surface: WorldSurface,
  options: BuildMediumRulesOptions = {},
): MediumRules {
  const grid = downsampleSurface(surface, options.gridSize ?? 64);
  const { width, height, data } = grid;
  const luma = new Float32Array(width * height);
  const warm = new Float32Array(width * height);
  let contrastAcc = 0;

  for (let i = 0; i < width * height; i += 1) {
    const r = data[i * 4]!;
    const g = data[i * 4 + 1]!;
    const b = data[i * 4 + 2]!;
    const l = data[i * 4 + 3]!;
    luma[i] = l;
    warm[i] = clamp01(r - 0.5 * g - 0.5 * b + 0.25);
    contrastAcc += Math.abs(l - 0.5);
  }

  const edge = sobelEdgeMean(luma, width, height);
  const warmth = meanField(warm);
  const contrast = clamp01((contrastAcc / (width * height)) * 2);
  const texture = edge;
  const calm = clamp01(1 - edge);
  const hetero = clamp01(0.5 * contrast + 0.5 * edge);
  const vitalityProxy = clamp01(0.35 + 0.65 * (0.5 * warmth + 0.5 * (1 - calm)));

  return {
    sharp_edge: perturbation(FORCE_PERTURBATION_NAMES.sharp_edge, edge),
    color_warmth: perturbation(FORCE_PERTURBATION_NAMES.color_warmth, warmth),
    calm_region: perturbation(FORCE_PERTURBATION_NAMES.calm_region, calm),
    contrast: perturbation(FORCE_PERTURBATION_NAMES.contrast, contrast),
    texture: perturbation(FORCE_PERTURBATION_NAMES.texture, texture),
    heterogeneity: perturbation(
      FORCE_PERTURBATION_NAMES.heterogeneity,
      clamp01(0.5 * vitalityProxy + 0.5 * hetero),
    ),
  };
}

function isSignalKind(value: string): value is SignalKind {
  return (SIGNAL_KINDS as readonly string[]).includes(value);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Merge Kawe overrides onto a base rule set.
 * Unknown keys are ignored (safe for forward-compatible notes in overrides).
 * Known SignalKind keys must be objects with optional `name` / `intensity`.
 */
export function applyRuleOverrides(
  base: MediumRules,
  overrides: Record<string, unknown>,
): MediumRules {
  const next: MediumRules = { ...base };

  for (const [key, raw] of Object.entries(overrides)) {
    if (!isSignalKind(key)) continue;
    if (!isPlainRecord(raw)) {
      throw new Error(
        `medium.rules.overrides.${key} must be an object with name/intensity`,
      );
    }

    const previous = next[key];
    const name =
      typeof raw.name === "string" && raw.name.trim().length > 0
        ? raw.name.trim()
        : previous?.name ?? FORCE_PERTURBATION_NAMES[key];

    let intensity = previous?.intensity ?? 0;
    if (raw.intensity !== undefined) {
      if (typeof raw.intensity !== "number" || !Number.isFinite(raw.intensity)) {
        throw new Error(
          `medium.rules.overrides.${key}.intensity must be a finite number`,
        );
      }
      intensity = raw.intensity;
    }

    next[key] = perturbation(name, intensity);
  }

  return next;
}

function autoRulesForWorld(
  world: LoadedWorld,
  options: BuildMediumRulesOptions,
): MediumRules {
  if (world.medium.kind === "model" && world.manifest?.forces) {
    return rulesFromForces(world.manifest.forces);
  }
  return rulesFromSurface(world.surface, options);
}

/**
 * Build MediumRules for a loaded world.
 * - `rules.auto === true` (default path): auto-fill from forces or surface, then overrides.
 * - `rules.auto === false`: only overrides (no auto fill).
 */
export function buildMediumRules(
  world: LoadedWorld,
  options: BuildMediumRulesOptions = {},
): MediumRules {
  const base = world.medium.rules.auto
    ? autoRulesForWorld(world, options)
    : {};
  return applyRuleOverrides(base, world.medium.rules.overrides);
}

/**
 * Novelty criterion inspired by NASA technosignature search (P3-3).
 *
 * Reference: NASA Technosignatures Workshop report (arXiv 1812.08681),
 * translated for Ray in docs/concept/04-perception.md and
 * docs/notes/novelty-criterion.md.
 *
 * Core idea: a cue is novel when it stands out from the Medium's own
 * baseline (natural background), is not Ray's own trace, and concentrates
 * unusual energy in one or more perceptual dimensions.
 */

export type NoveltyDimensions = {
  /** Spatial rarity vs the Medium baseline map, in [0, 1]. */
  spatial: number;
  /** Spectral / color anomaly vs baseline, in [0, 1]. */
  spectral: number;
  /** Intensity / power excess vs baseline, in [0, 1]. */
  power: number;
  /** Pattern / modulation regularity that is unnatural for the Medium, in [0, 1]. */
  modulation: number;
  /** Texture / fine-structure anomaly, in [0, 1]. */
  texture: number;
};

export type NoveltyInput = {
  dimensions: NoveltyDimensions;
  /**
   * Fraction of the cue explained by Ray's own prior traces (self-interference).
   * In [0, 1]; higher means less novel.
   */
  selfInterference?: number;
  /**
   * How well the cue matches the learned "natural background" of this Medium.
   * In [0, 1]; higher means more natural → less novel.
   */
  backgroundFit?: number;
};

export type NoveltyResult = {
  /** Combined novelty score in [0, 1]. */
  score: number;
  /** True when score >= NOVELTY_THRESHOLD. */
  isNovel: boolean;
  /** Per-dimension contributions after weighting. */
  contributions: NoveltyDimensions;
};

/** Default weights across technosignature-inspired search dimensions. */
export const NOVELTY_DIMENSION_WEIGHTS: NoveltyDimensions = {
  spatial: 0.2,
  spectral: 0.2,
  power: 0.25,
  modulation: 0.2,
  texture: 0.15,
};

/** Score at or above this value counts as a novel cue. */
export const NOVELTY_THRESHOLD = 0.45;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function clampDimensions(dims: NoveltyDimensions): NoveltyDimensions {
  return {
    spatial: clamp01(dims.spatial),
    spectral: clamp01(dims.spectral),
    power: clamp01(dims.power),
    modulation: clamp01(dims.modulation),
    texture: clamp01(dims.texture),
  };
}

/**
 * Combine multi-dimensional anomaly scores into a single novelty value,
 * then discount for background fit and self-interference.
 */
export function computeNovelty(input: NoveltyInput): NoveltyResult {
  const dims = clampDimensions(input.dimensions);
  const weights = NOVELTY_DIMENSION_WEIGHTS;

  const contributions: NoveltyDimensions = {
    spatial: dims.spatial * weights.spatial,
    spectral: dims.spectral * weights.spectral,
    power: dims.power * weights.power,
    modulation: dims.modulation * weights.modulation,
    texture: dims.texture * weights.texture,
  };

  const raw =
    contributions.spatial +
    contributions.spectral +
    contributions.power +
    contributions.modulation +
    contributions.texture;

  const backgroundFit = clamp01(input.backgroundFit ?? 0);
  const selfInterference = clamp01(input.selfInterference ?? 0);

  // Natural background and Ray's own traces are not technosignatures.
  const score = clamp01(raw * (1 - 0.7 * backgroundFit) * (1 - selfInterference));

  return {
    score,
    isNovel: score >= NOVELTY_THRESHOLD,
    contributions,
  };
}

/**
 * Convenience: novelty from a Surveyor peak's strength/novelty fields
 * when full dimension vectors are not yet available.
 */
export function noveltyFromSignalFields(fields: {
  strength: number;
  novelty: number;
  selfInterference?: number;
}): NoveltyResult {
  const strength = clamp01(fields.strength);
  const novelty = clamp01(fields.novelty);
  return computeNovelty({
    dimensions: {
      spatial: novelty,
      spectral: strength * 0.5 + novelty * 0.5,
      power: strength,
      modulation: novelty * 0.8,
      texture: strength * 0.4 + novelty * 0.6,
    },
    selfInterference: fields.selfInterference ?? 0,
    backgroundFit: 1 - novelty,
  });
}

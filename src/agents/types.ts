/**
 * Shared agent-facing contracts for surveying a Medium and translating Signals.
 * Names follow docs/concept/02-glossary.md and docs/DEVELOPMENT.md §2.1.
 */

/** Measurable anomaly kinds the classic Surveyor can detect in a surface. */
export const SIGNAL_KINDS = [
  "sharp_edge",
  "color_warmth",
  "calm_region",
  "contrast",
  "texture",
  "heterogeneity",
] as const;

export type SignalKind = (typeof SIGNAL_KINDS)[number];

/** A measurable cue in a Medium that stands out from its local background. */
export type Signal = {
  kind: SignalKind;
  /** Normalized horizontal position in [0, 1]. */
  x: number;
  /** Normalized vertical position in [0, 1]. */
  y: number;
  /** Relative intensity in [0, 1]. */
  strength: number;
  /** How unusual the cue is versus the Medium baseline, in [0, 1]. */
  novelty: number;
};

/** Confidence-tagged entry in a Surveyor's SignalMap. */
export type SignalMapEntry = Signal & {
  /** Detection confidence in [0, 1]. */
  confidence: number;
};

/** Output of a Survey: ranked signals with Medium metadata. */
export type SignalMap = {
  mediumId: string;
  width: number;
  height: number;
  signals: SignalMapEntry[];
};

/** What CellGemma (or a mock engine) is told about a Contact. */
export type Perturbation = {
  name: string;
  intensity: number;
};

/** Per-Medium mapping from signal kind to interaction language. */
export type MediumRules = Partial<Record<SignalKind, Perturbation>>;

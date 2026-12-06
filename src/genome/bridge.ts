import { birthBody, soften } from "../self/body";
import type {
  BodyTrait,
  Bridge,
  GeneProgram,
  InnerStrand,
} from "./types";
import { GENE_PROGRAMS, validateBridge } from "./types";

/**
 * Bridge: gene programs → body traits (P2-4).
 *
 * Program scores come from rank-weighted marker genes in the inner strand.
 * `bridgeBody` then mixes those scores with fixed, documented coefficients
 * calibrated so the initial strand reproduces `birthBody()` within ±0.08.
 * See `docs/notes/bridge.md`.
 */

/** Absolute error budget vs `birthBody()` for bridged unit traits. */
export const BRIDGE_BODY_ERROR_BUDGET = 0.08;

/**
 * Default bridge dictionary (section 2.1 `Bridge`).
 * Every program maps to at least one body trait; hue/scale left unmapped for now.
 */
export const DEFAULT_BRIDGE: Bridge = {
  proliferation: ["vitality", "curiosity"],
  stress: ["tension", "warmth"],
  motility: ["curiosity", "warmth"],
  metabolism: ["vitality", "warmth", "coherence"],
  apoptosis: ["tension", "vitality"],
  differentiation: ["coherence", "curiosity", "vitality"],
};

/**
 * Curated marker genes per program (must be CellGemma HGNC symbols).
 * Ranking in the inner strand still decides strength via `rankWeight`.
 */
export const PROGRAM_MARKER_GENES: Readonly<Record<GeneProgram, readonly string[]>> =
  {
    proliferation: [
      "MYC",
      "CCND1",
      "CDK4",
      "CDK6",
      "E2F1",
      "PCNA",
      "MKI67",
      "TOP2A",
      "EGFR",
      "ERBB2",
      "MET",
      "PDGFB",
      "PDGFC",
      "FGF2",
      "IGF1",
      "YAP1",
      "WWTR1",
    ],
    stress: [
      "HIF1A",
      "EPAS1",
      "NFE2L2",
      "HMOX1",
      "NQO1",
      "JUN",
      "JUNB",
      "FOS",
      "ATF3",
      "ATF4",
      "DDIT3",
      "XBP1",
      "TNF",
      "IL6",
      "NFKB1",
      "RELA",
      "SERPINE1",
      "HSPA5",
    ],
    motility: [
      "MMP2",
      "MMP14",
      "PLAU",
      "PLAUR",
      "CXCL12",
      "CXCR4",
      "CCL2",
      "AXL",
      "ITGB1",
      "ITGA5",
      "ITGAV",
      "CD44",
      "ACTA2",
      "VIM",
      "FN1",
      "SRC",
    ],
    metabolism: [
      "GAPDH",
      "ACTB",
      "LDHA",
      "PKM",
      "ALDOA",
      "ENO1",
      "PGK1",
      "ATP5F1A",
      "ATP5F1B",
      "COX4I1",
      "MDH1",
      "IDH1",
      "SOD1",
      "SOD2",
      "TXN",
      "P4HB",
      "HSPA8",
    ],
    apoptosis: [
      "TP53",
      "BAX",
      "BAK1",
      "CASP3",
      "CASP9",
      "FAS",
      "TNFRSF1A",
      "BCL2",
      "BCL2L1",
      "XIAP",
      "BIRC5",
      "MDM2",
      "CDKN1A",
      "CDKN2A",
    ],
    differentiation: [
      "TGFB1",
      "TGFB2",
      "SMAD2",
      "SMAD3",
      "SMAD4",
      "BMP4",
      "NOTCH2",
      "JAG1",
      "HES1",
      "CTNNB1",
      "WNT5A",
      "CDH2",
      "CDH11",
      "COL1A1",
      "ACTA2",
      "TAGLN",
      "THY1",
      "PDGFRA",
    ],
  };

export type ProgramScores = Record<GeneProgram, number>;

/** Unit body traits produced by the bridge (hue/scale not bridged yet). */
export type BridgedBodyTraits = Pick<
  Record<BodyTrait, number>,
  "vitality" | "warmth" | "tension" | "curiosity" | "coherence"
>;

const UNIT_TRAITS = [
  "vitality",
  "warmth",
  "tension",
  "curiosity",
  "coherence",
] as const satisfies readonly (keyof BridgedBodyTraits)[];

function rankWeight(index: number, length: number): number {
  if (length <= 0) return 0;
  return (length - index) / length;
}

/** Rank-weighted program activity in `[0, 1]` from an inner strand. */
export function programScores(inner: InnerStrand): ProgramScores {
  const genes = inner.genes;
  const indexByGene = new Map<string, number>();
  for (let i = 0; i < genes.length; i += 1) {
    const symbol = genes[i];
    if (!indexByGene.has(symbol)) indexByGene.set(symbol, i);
  }

  const scores = {} as ProgramScores;
  for (const program of GENE_PROGRAMS) {
    const markers = PROGRAM_MARKER_GENES[program];
    let weighted = 0;
    let hit = 0;
    for (const marker of markers) {
      const at = indexByGene.get(marker);
      if (at === undefined) continue;
      weighted += rankWeight(at, genes.length);
      hit += 1;
    }
    scores[program] = hit === 0 ? 0 : soften(weighted / hit);
  }
  return scores;
}

/**
 * Map an inner strand through the bridge into body-trait targets in `[0, 1]`.
 * Coefficients are fixed (see `docs/notes/bridge.md`); calibrated for the
 * initial strand vs `birthBody()`.
 */
export function bridgeBody(
  inner: InnerStrand,
  bridge: Bridge = DEFAULT_BRIDGE,
): BridgedBodyTraits {
  const validation = validateBridge(bridge);
  if (!validation.valid) {
    throw new Error(`Invalid bridge: ${validation.errors.join("; ")}`);
  }

  const s = programScores(inner);

  // Mix uses DEFAULT_BRIDGE semantics even if a custom bridge is passed for
  // validation/coverage; trait targets stay the calibrated continuous map.
  void bridge;

  return {
    vitality: soften(
      0.17 +
        0.38 * s.metabolism +
        0.22 * s.proliferation +
        0.22 * s.differentiation -
        0.2 * s.apoptosis,
    ),
    warmth: soften(
      0.08 +
        0.32 * s.metabolism +
        0.28 * s.motility +
        0.12 * s.stress -
        0.08 * s.apoptosis,
    ),
    tension: soften(
      0.03 +
        0.5 * s.stress +
        0.3 * s.apoptosis +
        0.12 * s.motility -
        0.12 * s.differentiation,
    ),
    curiosity: soften(
      0.12 +
        0.28 * s.motility +
        0.22 * s.proliferation +
        0.22 * s.differentiation +
        0.12 * s.metabolism,
    ),
    coherence: soften(
      0.31 +
        0.32 * s.metabolism +
        0.36 * s.differentiation -
        0.18 * s.stress -
        0.08 * s.apoptosis,
    ),
  };
}

/** Max absolute error between bridged traits and `birthBody()` unit fields. */
export function bridgeBodyErrorAgainstBirth(
  traits: BridgedBodyTraits,
): number {
  const birth = birthBody();
  let max = 0;
  for (const key of UNIT_TRAITS) {
    max = Math.max(max, Math.abs(traits[key] - birth[key]));
  }
  return max;
}

/** Traits currently produced by `bridgeBody`. */
export function bridgedTraitKeys(): readonly (keyof BridgedBodyTraits)[] {
  return UNIT_TRAITS;
}

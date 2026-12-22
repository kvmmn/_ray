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

/**
 * Pathway-level HGNC gene-family patterns (R3-1).
 * Complements `PROGRAM_MARKER_GENES` so real CellGemma Stage-1 gene outputs
 * map cleanly onto programs without double-counting within the same program.
 */
export const PROGRAM_FAMILY_PATTERNS: Readonly<Record<GeneProgram, RegExp>> = {
  proliferation:
    /^(RPL|RPS|EIF|CDK|CCN|MCM|PCNA|MKI67|TOP2A|MYC|E2F|AURK|BUB|CDC|PLK|EGFR|ERBB2|MET|PDGF|FGF|IGF1|YAP1|WWTR1)/,
  stress:
    /^(HSP|DNAJ|MT1|MT2A|ATF|DDIT|XBP1|FOS|JUN|NFKB|RELA|HIF1A|EPAS1|NFE2L2|HMOX|NQO1|SOD|GPX|TXN|PRDX|GADD45|ISG|IFIT|IFI|MX1|STAT1|TNF|IL6|CCL|CXCL|SERPINE1)/,
  motility:
    /^(ACTB|ACTG|ACTA|MYH|MYL|TUB|TMSB|ARPC|CFL|PFN|VIM|FN1|ITG|MMP|PLAU|CD44|RHO|RAC|CDC42|ROCK|SRC|PTK2|AXL|CXCR4)/,
  metabolism:
    /^(MT-|NDUF|COX|ATP5|UQCR|SDH|GAPDH|LDHA|PKM|ALDO|ENO|PGK|HK|PFK|IDH|MDH|CS$|OGDH|SLC2A|P4HB)/,
  apoptosis:
    /^(CASP|BAX|BAK|BID|BBC3|PMAIP1|TP53|FAS|TNFRSF|BCL2|MCL1|XIAP|BIRC|MDM2|CDKN1A|CDKN2A|APAF1|CYCS|AIFM)/,
  differentiation:
    /^(COL|LAMA|LAMB|LAMC|FBN|ELN|LOX|TGFB|SMAD|BMP|WNT|NOTCH|JAG|HES|CDH|CTNNB|TAGLN|THY1|PDGFRA|POSTN|DCN|LUM|SPARC|BGN)/,
};

const MARKER_SETS: Readonly<Record<GeneProgram, ReadonlySet<string>>> = {
  proliferation: new Set(PROGRAM_MARKER_GENES.proliferation),
  stress: new Set(PROGRAM_MARKER_GENES.stress),
  motility: new Set(PROGRAM_MARKER_GENES.motility),
  metabolism: new Set(PROGRAM_MARKER_GENES.metabolism),
  apoptosis: new Set(PROGRAM_MARKER_GENES.apoptosis),
  differentiation: new Set(PROGRAM_MARKER_GENES.differentiation),
};

export type ProgramScores = Record<GeneProgram, number>;

export type Stage1BridgeCoverage = {
  matched: number;
  total: number;
  ratio: number;
  matchedGenes: string[];
  unmatchedGenes: string[];
  byProgram: Record<GeneProgram, string[]>;
};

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

/** Return every gene program matched by an HGNC symbol (exact marker or family). */
export function geneProgramsForSymbol(symbol: string): GeneProgram[] {
  const normalized = symbol.trim().toUpperCase();
  if (!normalized) return [];

  const matched: GeneProgram[] = [];
  for (const program of GENE_PROGRAMS) {
    if (
      MARKER_SETS[program].has(normalized) ||
      PROGRAM_FAMILY_PATTERNS[program].test(normalized)
    ) {
      matched.push(program);
    }
  }
  return matched;
}

/** Measure how well a list of HGNC symbols (e.g. Stage-1 output) maps through the bridge. */
export function stage1BridgeCoverage(
  genes: readonly string[],
): Stage1BridgeCoverage {
  const matchedGenes: string[] = [];
  const unmatchedGenes: string[] = [];
  const byProgram: Record<GeneProgram, string[]> = {
    proliferation: [],
    stress: [],
    motility: [],
    metabolism: [],
    apoptosis: [],
    differentiation: [],
  };

  for (const raw of genes) {
    const symbol = raw.trim().toUpperCase();
    const programs = geneProgramsForSymbol(symbol);
    if (programs.length === 0) {
      unmatchedGenes.push(symbol);
      continue;
    }
    matchedGenes.push(symbol);
    for (const program of programs) {
      byProgram[program].push(symbol);
    }
  }

  const total = genes.length;
  const matched = matchedGenes.length;
  return {
    matched,
    total,
    ratio: total === 0 ? 0 : matched / total,
    matchedGenes,
    unmatchedGenes,
    byProgram,
  };
}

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

  const weighted = {
    proliferation: 0,
    stress: 0,
    motility: 0,
    metabolism: 0,
    apoptosis: 0,
    differentiation: 0,
  };
  const hits = {
    proliferation: 0,
    stress: 0,
    motility: 0,
    metabolism: 0,
    apoptosis: 0,
    differentiation: 0,
  };

  for (const [symbol, at] of indexByGene) {
    const weight = rankWeight(at, genes.length);
    for (const program of GENE_PROGRAMS) {
      if (
        MARKER_SETS[program].has(symbol) ||
        PROGRAM_FAMILY_PATTERNS[program].test(symbol)
      ) {
        weighted[program] += weight;
        hits[program] += 1;
      }
    }
  }

  const scores = {} as ProgramScores;
  for (const program of GENE_PROGRAMS) {
    const hit = hits[program];
    scores[program] = hit === 0 ? 0 : soften(weighted[program] / hit);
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

import type { Genome, InnerStrand } from "../genome/types";
import { cloneGenome } from "../genome/types";
import { isKnownGene } from "../genome/vocab";
import type { GeneShift } from "./types";

/** Recommended upper/lower gene-count bounds for Ray's inner strand. */
export const INNER_STRAND_MAX_GENES = 200;
export const INNER_STRAND_MIN_GENES = 100;

export type ParseGeneShiftsOptions = {
  /** Drop genes not in CellGemma vocab (default true). */
  requireKnown?: boolean;
};

export type ApplyGeneShiftsOptions = {
  /** Max genes to keep after apply (default: no trim). */
  maxGenes?: number;
};

const GENE_TOKEN = /^[A-Z][A-Z0-9-]*$/;

/** Extract Stage-1 model text from a Space JSON string or plain text. */
export function extractStage1Text(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed) as { text?: unknown; error?: unknown };
      if (typeof obj.error === "string" && obj.error.length > 0) {
        throw new Error(`Space error: ${obj.error}`);
      }
      if (typeof obj.text === "string") return obj.text;
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("Space error:")) throw err;
      // fall through — treat as plain text
    }
  }
  return trimmed;
}

/**
 * Parse CellGemma Stage-1 `+/-GENE` output into ranked GeneShift[].
 * First mention wins; unknown/junk tokens skipped when requireKnown.
 */
export function parseGeneShifts(
  raw: string,
  options: ParseGeneShiftsOptions = {},
): GeneShift[] {
  const requireKnown = options.requireKnown ?? true;
  const text = extractStage1Text(raw);
  const shifts: GeneShift[] = [];
  const seen = new Set<string>();

  for (const token of text.split(/\s+/)) {
    if (!token) continue;
    const sign = token[0];
    if (sign !== "+" && sign !== "-") continue;
    const gene = token.slice(1).toUpperCase();
    if (!GENE_TOKEN.test(gene)) continue;
    if (seen.has(gene)) continue;
    if (requireKnown && !isKnownGene(gene)) continue;
    seen.add(gene);
    shifts.push({
      gene,
      direction: sign === "+" ? 1 : -1,
      rank: shifts.length + 1,
    });
  }
  return shifts;
}

/**
 * Apply GeneShift[] to an inner strand (pure).
 *
 * Rule: remove all shifted genes from the current order, then rebuild as
 *   [up-regulated in rank order] + [untouched in original order] + [down-regulated in rank order].
 * Up-shifts for genes absent from the strand are inserted (new DEG).
 * Down-shifts for absent genes are ignored.
 */
export function applyGeneShiftsToInner(
  inner: InnerStrand,
  shifts: readonly GeneShift[],
  options: ApplyGeneShiftsOptions = {},
): InnerStrand {
  const ups = shifts
    .filter((s) => s.direction === 1)
    .slice()
    .sort((a, b) => a.rank - b.rank);
  const downs = shifts
    .filter((s) => s.direction === -1)
    .slice()
    .sort((a, b) => a.rank - b.rank);

  const upGenes = uniqueGenes(ups.map((s) => s.gene));
  const downGenes = uniqueGenes(downs.map((s) => s.gene));
  const upSet = new Set(upGenes);
  const downSet = new Set(downGenes);

  const remaining = inner.genes.filter(
    (g) => !upSet.has(g) && !downSet.has(g),
  );
  // Only demote genes that already lived on the strand (or were also up — up wins via removal).
  const present = new Set(inner.genes);
  const downPresent = downGenes.filter((g) => present.has(g) && !upSet.has(g));

  let genes = [...upGenes, ...remaining, ...downPresent];
  if (options.maxGenes !== undefined) {
    if (!Number.isInteger(options.maxGenes) || options.maxGenes < 1) {
      throw new RangeError(`maxGenes must be a positive integer`);
    }
    genes = genes.slice(0, options.maxGenes);
  }
  if (genes.length === 0) {
    // Never return an empty strand — keep original if shifts wiped everything.
    return { genes: [...inner.genes] };
  }
  return { genes };
}

/** Apply shifts to a full genome; outer/epigenome/bridge cloned unchanged. */
export function applyGeneShiftsToGenome(
  genome: Genome,
  shifts: readonly GeneShift[],
  options: ApplyGeneShiftsOptions = {},
): Genome {
  const next = cloneGenome(genome);
  next.inner = applyGeneShiftsToInner(genome.inner, shifts, options);
  return next;
}

function uniqueGenes(genes: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const g of genes) {
    if (seen.has(g)) continue;
    seen.add(g);
    out.push(g);
  }
  return out;
}

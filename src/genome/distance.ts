import type { Genome, InnerStrand, OuterStrand } from "./types";

/**
 * Genome distance metrics (P2-6).
 *
 * Inner strand: normalized mean absolute rank displacement of shared genes,
 * plus a Jaccard-style penalty for genes present in only one strand.
 *
 * Outer strand: blend of cosine distance on NCA parameters and Hamming-like
 * distance on the seed pattern (normalized).
 *
 * Combined: weighted mean of the two strand distances (default 0.5 / 0.5).
 *
 * A change is "large" when the combined distance meets or exceeds
 * LARGE_GENOME_DISTANCE_THRESHOLD (see docs/notes/genome-distance.md).
 */

export const LARGE_GENOME_DISTANCE_THRESHOLD = 0.25;

export type StrandDistance = {
  inner: number;
  outer: number;
};

export type GenomeDistance = StrandDistance & {
  combined: number;
  large: boolean;
};

export type GenomeDistanceOptions = {
  /** Weight of the inner-strand term in the combined score (default 0.5). */
  innerWeight?: number;
  /** Override the "large change" threshold (default LARGE_GENOME_DISTANCE_THRESHOLD). */
  largeThreshold?: number;
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 1;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/** Build gene → 0-based rank map (first occurrence wins). */
function rankMap(genes: readonly string[]): Map<string, number> {
  const ranks = new Map<string, number>();
  for (let i = 0; i < genes.length; i++) {
    const gene = genes[i]!;
    if (!ranks.has(gene)) ranks.set(gene, i);
  }
  return ranks;
}

/**
 * Inner-strand distance in [0, 1].
 * Shared genes contribute |Δrank| / maxLen; exclusive genes contribute full penalty.
 */
export function innerStrandDistance(a: InnerStrand, b: InnerStrand): number {
  const genesA = a.genes;
  const genesB = b.genes;
  if (genesA.length === 0 && genesB.length === 0) return 0;
  if (genesA.length === 0 || genesB.length === 0) return 1;

  const ranksA = rankMap(genesA);
  const ranksB = rankMap(genesB);
  const union = new Set<string>([...ranksA.keys(), ...ranksB.keys()]);
  const maxLen = Math.max(genesA.length, genesB.length);

  let total = 0;
  for (const gene of union) {
    const ra = ranksA.get(gene);
    const rb = ranksB.get(gene);
    if (ra === undefined || rb === undefined) {
      total += 1;
    } else {
      total += Math.abs(ra - rb) / maxLen;
    }
  }

  return clamp01(total / union.size);
}

function cosineDistance(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return a.length === b.length ? 0 : 1;

  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    const av = a[i]!;
    const bv = b[i]!;
    dot += av * bv;
    na += av * av;
    nb += bv * bv;
  }

  // Penalize length mismatch.
  const lengthPenalty = Math.abs(a.length - b.length) / Math.max(a.length, b.length, 1);

  if (na === 0 && nb === 0) return clamp01(lengthPenalty);
  if (na === 0 || nb === 0) return 1;

  const cosine = dot / (Math.sqrt(na) * Math.sqrt(nb));
  const cosineDist = clamp01(1 - cosine);
  return clamp01(0.85 * cosineDist + 0.15 * lengthPenalty);
}

function seedDistance(a: Uint8Array, b: Uint8Array): number {
  const n = Math.max(a.length, b.length);
  if (n === 0) return 0;
  let diff = 0;
  for (let i = 0; i < n; i++) {
    const av = i < a.length ? a[i]! : 0;
    const bv = i < b.length ? b[i]! : 0;
    diff += Math.abs(av - bv) / 255;
  }
  return clamp01(diff / n);
}

function shapeDistance(a: [number, number], b: [number, number]): number {
  const da = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
  const scale = Math.max(a[0] + a[1], b[0] + b[1], 1);
  return clamp01(da / scale);
}

/**
 * Outer-strand distance in [0, 1]:
 * 0.7 * NCA cosine distance + 0.2 * seed distance + 0.1 * shape distance.
 */
export function outerStrandDistance(a: OuterStrand, b: OuterStrand): number {
  const nca = cosineDistance(a.nca, b.nca);
  const seed = seedDistance(a.seed, b.seed);
  const shape = shapeDistance(a.shape, b.shape);
  return clamp01(0.7 * nca + 0.2 * seed + 0.1 * shape);
}

/** Combined genome distance with a large-change flag. */
export function genomeDistance(
  a: Genome,
  b: Genome,
  options: GenomeDistanceOptions = {},
): GenomeDistance {
  const innerWeight = options.innerWeight ?? 0.5;
  if (!(innerWeight >= 0 && innerWeight <= 1)) {
    throw new RangeError(`innerWeight must be in [0, 1], got ${innerWeight}`);
  }
  const outerWeight = 1 - innerWeight;
  const largeThreshold = options.largeThreshold ?? LARGE_GENOME_DISTANCE_THRESHOLD;

  const inner = innerStrandDistance(a.inner, b.inner);
  const outer = outerStrandDistance(a.outer, b.outer);
  const combined = clamp01(innerWeight * inner + outerWeight * outer);

  return {
    inner,
    outer,
    combined,
    large: combined >= largeThreshold,
  };
}

/** True when the combined genome distance marks a large change. */
export function isLargeGenomeChange(
  a: Genome,
  b: Genome,
  options: GenomeDistanceOptions = {},
): boolean {
  return genomeDistance(a, b, options).large;
}

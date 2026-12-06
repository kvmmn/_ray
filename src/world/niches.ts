import { SIGNAL_KINDS, type SignalKind } from "../agents/types";
import { surveyWorld, type SurveyOptions } from "../agents/surveyor/classic";
import type { LoadedWorld } from "./types";

/**
 * Niche partition of a Medium (P3-5).
 *
 * Classic CPU path: survey signals, score a coarse tile grid, merge adjacent
 * tiles that share the same dominant SignalKind. Deterministic and fast.
 * Labels are place-like (not biological).
 */

export type Niche = {
  /** Stable id: `niche-{kind}-{index}` within this map. */
  id: string;
  /** Short place-like label derived from the dominant signal. */
  label: string;
  /** Normalized top-left x in [0, 1]. */
  x: number;
  /** Normalized top-left y in [0, 1]. */
  y: number;
  /** Normalized width in (0, 1]. */
  width: number;
  /** Normalized height in (0, 1]. */
  height: number;
  dominantSignal: SignalKind;
  /** Mean peak strength of signals that voted for this niche, in [0, 1]. */
  strength: number;
  /** Optional seam hint from the manifest when the niche center falls near a named edge. */
  seamHint?: string;
};

export type NicheMap = {
  mediumId: string;
  cols: number;
  rows: number;
  niches: Niche[];
  /** Fraction of the unit square covered by niche bboxes (after merge, ≈ 1). */
  coverage: number;
};

export type PartitionNichesOptions = {
  /** Tile columns across the Medium (default 4). */
  cols?: number;
  /** Tile rows down the Medium (default 3). */
  rows?: number;
  /** Forwarded to `surveyWorld`. */
  survey?: SurveyOptions;
};

const KIND_LABELS: Record<SignalKind, string> = {
  sharp_edge: "edge-ridge",
  color_warmth: "warm-field",
  calm_region: "calm-pool",
  contrast: "contrast-shelf",
  texture: "grain-terrace",
  heterogeneity: "mixed-hollow",
};

type Tile = {
  col: number;
  row: number;
  dominantSignal: SignalKind;
  strength: number;
};

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function assertGridSize(name: string, value: number): void {
  if (!Number.isInteger(value) || value < 2) {
    throw new RangeError(`${name} must be an integer >= 2, got ${value}`);
  }
}

function tileBounds(
  col: number,
  row: number,
  cols: number,
  rows: number,
): { x: number; y: number; width: number; height: number } {
  return {
    x: col / cols,
    y: row / rows,
    width: 1 / cols,
    height: 1 / rows,
  };
}

function scoreTiles(
  world: LoadedWorld,
  cols: number,
  rows: number,
  survey: SurveyOptions | undefined,
): Tile[] {
  const map = surveyWorld(world, survey);
  const tiles: Tile[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const { x, y, width, height } = tileBounds(col, row, cols, rows);
      const scores = Object.fromEntries(
        SIGNAL_KINDS.map((k) => [k, { sum: 0, n: 0 }]),
      ) as Record<SignalKind, { sum: number; n: number }>;

      for (const signal of map.signals) {
        if (
          signal.x < x ||
          signal.x >= x + width ||
          signal.y < y ||
          signal.y >= y + height
        ) {
          continue;
        }
        const bucket = scores[signal.kind]!;
        bucket.sum += signal.strength * (0.5 + 0.5 * signal.novelty);
        bucket.n += 1;
      }

      let bestKind: SignalKind = "calm_region";
      let bestScore = -1;
      for (const kind of SIGNAL_KINDS) {
        const bucket = scores[kind]!;
        const score = bucket.n === 0 ? 0 : bucket.sum / bucket.n;
        // Tie-break on SIGNAL_KINDS order for determinism.
        if (score > bestScore) {
          bestScore = score;
          bestKind = kind;
        }
      }

      tiles.push({
        col,
        row,
        dominantSignal: bestKind,
        strength: clamp01(bestScore <= 0 ? 0.05 : bestScore),
      });
    }
  }

  return tiles;
}

function mergeTiles(tiles: Tile[], cols: number, rows: number): Niche[] {
  const index = (col: number, row: number) => row * cols + col;
  const visited = new Uint8Array(tiles.length);
  const groups: {
    kind: SignalKind;
    strengthSum: number;
    count: number;
    minC: number;
    maxC: number;
    minR: number;
    maxR: number;
  }[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const start = index(col, row);
      if (visited[start]) continue;
      const seed = tiles[start]!;
      const stack = [{ col, row }];
      visited[start] = 1;

      let minC = col;
      let maxC = col;
      let minR = row;
      let maxR = row;
      let strengthSum = seed.strength;
      let count = 1;

      while (stack.length > 0) {
        const cur = stack.pop()!;
        const neighbors = [
          { col: cur.col + 1, row: cur.row },
          { col: cur.col - 1, row: cur.row },
          { col: cur.col, row: cur.row + 1 },
          { col: cur.col, row: cur.row - 1 },
        ];
        for (const n of neighbors) {
          if (n.col < 0 || n.row < 0 || n.col >= cols || n.row >= rows) continue;
          const ni = index(n.col, n.row);
          if (visited[ni]) continue;
          const tile = tiles[ni]!;
          if (tile.dominantSignal !== seed.dominantSignal) continue;
          visited[ni] = 1;
          stack.push(n);
          minC = Math.min(minC, n.col);
          maxC = Math.max(maxC, n.col);
          minR = Math.min(minR, n.row);
          maxR = Math.max(maxR, n.row);
          strengthSum += tile.strength;
          count += 1;
        }
      }

      groups.push({
        kind: seed.dominantSignal,
        strengthSum,
        count,
        minC,
        maxC,
        minR,
        maxR,
      });
    }
  }

  // Stable order: top-to-bottom, left-to-right by bbox origin.
  groups.sort((a, b) => a.minR - b.minR || a.minC - b.minC || a.kind.localeCompare(b.kind));

  const kindCounts: Partial<Record<SignalKind, number>> = {};
  return groups.map((g) => {
    const n = (kindCounts[g.kind] ?? 0) + 1;
    kindCounts[g.kind] = n;
    return {
      id: `niche-${g.kind}-${n}`,
      label: KIND_LABELS[g.kind],
      x: g.minC / cols,
      y: g.minR / rows,
      width: (g.maxC - g.minC + 1) / cols,
      height: (g.maxR - g.minR + 1) / rows,
      dominantSignal: g.kind,
      strength: clamp01(g.strengthSum / g.count),
    };
  });
}

function attachSeamHints(world: LoadedWorld, niches: Niche[]): void {
  const seams = world.manifest?.seams;
  if (!seams) return;

  for (const niche of niches) {
    const cx = niche.x + niche.width / 2;
    const cy = niche.y + niche.height / 2;
    // Named edges from the manifest — poetic place hints, not biology.
    if (cx < 0.35 && seams.west) niche.seamHint = "west";
    else if (cx > 0.65 && seams.east) niche.seamHint = "east";
    else if (cy < 0.35 && seams.horizon) niche.seamHint = "horizon";
    else if (cy > 0.65 && seams.foreground) niche.seamHint = "foreground";
  }
}

function coverageOf(niches: readonly Niche[]): number {
  // Exact coverage for a partition of the unit square into non-overlapping bboxes.
  let area = 0;
  for (const niche of niches) {
    area += niche.width * niche.height;
  }
  return Math.round(area * 1000) / 1000;
}

/**
 * Partition a loaded Medium into niches.
 * Guarantees ≥1 niche; on real surveyed surfaces typically many after merge.
 */
export function partitionNiches(
  world: LoadedWorld,
  options: PartitionNichesOptions = {},
): NicheMap {
  const cols = options.cols ?? 4;
  const rows = options.rows ?? 3;
  assertGridSize("cols", cols);
  assertGridSize("rows", rows);

  const tiles = scoreTiles(world, cols, rows, options.survey);
  let niches = mergeTiles(tiles, cols, rows);

  // Safety: if merging collapsed everything to one niche, split left/right.
  if (niches.length < 2) {
    niches = [
      {
        id: "niche-split-west-1",
        label: "west-half",
        x: 0,
        y: 0,
        width: 0.5,
        height: 1,
        dominantSignal: niches[0]?.dominantSignal ?? "calm_region",
        strength: niches[0]?.strength ?? 0.05,
      },
      {
        id: "niche-split-east-1",
        label: "east-half",
        x: 0.5,
        y: 0,
        width: 0.5,
        height: 1,
        dominantSignal: niches[0]?.dominantSignal ?? "calm_region",
        strength: niches[0]?.strength ?? 0.05,
      },
    ];
  }

  attachSeamHints(world, niches);

  return {
    mediumId: world.id,
    cols,
    rows,
    niches,
    coverage: coverageOf(niches),
  };
}

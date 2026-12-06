import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { InnerStrand } from "./types";

/**
 * Initial inner strand for “Ray today” (P2-3).
 *
 * Proposed baseline: quiescent / lightly active dermal stromal fibroblast-like
 * profile. Ranking and rationale: `docs/notes/initial-inner-strand.md`.
 * Every gene is validated against the CellGemma vocabulary at test time.
 */

export type InitialCellProfile = {
  /** Stable id for the proposed cell baseline (Q-06 proposal). */
  id: "quiescent-dermal-stromal-fibroblast";
  /** Short English label. */
  label: string;
  /** Human-readable summary of why this matches birthBody(). */
  rationale: string;
  /** Public references used while curating the ranked sentence. */
  references: readonly string[];
  /** Inclusive gene-count band required by the Phase 2 contract. */
  geneCountBand: readonly [number, number];
};

export const INITIAL_CELL_PROFILE: InitialCellProfile = {
  id: "quiescent-dermal-stromal-fibroblast",
  label: "Quiescent dermal stromal fibroblast-like",
  rationale:
    "Matches Ray-today’s soft, warm, low-tension body: strong ECM/stromal identity and housekeeping metabolism ranked high; stress, motility, and proliferation/apoptosis present but lower so the cell is alive without exploding.",
  references: [
    "https://www.proteinatlas.org/humanproteome/single+cell+type/fibroblasts",
    "https://panglaodb.se/markers.html?cell_type=%27Fibroblasts%27",
    "https://www.cellmarker.database.ac.cn/",
  ],
  geneCountBand: [100, 200],
};

const GENES_PATH = resolve("src", "genome", "initial-inner.genes.txt");

let cachedGenes: readonly string[] | null = null;

function loadInitialGenes(): readonly string[] {
  if (cachedGenes) return cachedGenes;
  const text = readFileSync(GENES_PATH, "utf8");
  const genes = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  cachedGenes = Object.freeze(genes);
  return cachedGenes;
}

/** Ranked cell sentence used as Ray’s starting InnerStrand (index 0 = strongest). */
export const INITIAL_INNER_STRAND: InnerStrand = {
  get genes() {
    return [...loadInitialGenes()];
  },
};

/** Deep-copied initial inner strand safe to mutate. */
export function createInitialInnerStrand(): InnerStrand {
  return { genes: [...loadInitialGenes()] };
}

/** Frozen view of the curated gene list (same order as the strand). */
export function getInitialInnerGenes(): readonly string[] {
  return loadInitialGenes();
}

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * CellGemma gene vocabulary (P2-2).
 *
 * Source: `google/cellgemma-e4b` tokenizer `added_tokens` (HGNC uppercase
 * protein-coding gene symbols). See `vocab.meta.json` and
 * `docs/notes/cellgemma-vocab.md`.
 */

export type GeneVocabMeta = {
  source: string;
  modelCard: string;
  modelCardAlt?: string;
  extractedFrom: string;
  reportedGeneCount: number;
  extractedGeneCount: number;
  vocabularySize: number;
  notes: string;
};

const GENES_PATH = resolve("src", "genome", "vocab.genes.txt");
const META_PATH = resolve("src", "genome", "vocab.meta.json");

let cachedGenes: readonly string[] | null = null;
let cachedSet: ReadonlySet<string> | null = null;
let cachedMeta: GeneVocabMeta | null = null;

function loadGenes(): readonly string[] {
  if (cachedGenes) return cachedGenes;
  const text = readFileSync(GENES_PATH, "utf8");
  const genes = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  cachedGenes = Object.freeze(genes);
  cachedSet = new Set(genes);
  return cachedGenes;
}

function loadMeta(): GeneVocabMeta {
  if (cachedMeta) return cachedMeta;
  cachedMeta = JSON.parse(readFileSync(META_PATH, "utf8")) as GeneVocabMeta;
  return cachedMeta;
}

/** Full ordered gene vocabulary known to CellGemma. */
export function getGeneVocabulary(): readonly string[] {
  return loadGenes();
}

/** Metadata describing how the vocabulary was sourced. */
export function getGeneVocabularyMeta(): GeneVocabMeta {
  return loadMeta();
}

/** Number of gene symbols in the vocabulary. */
export function geneVocabularySize(): number {
  return loadGenes().length;
}

/** True if the symbol is a CellGemma-known gene (exact HGNC match). */
export function isKnownGene(symbol: string): boolean {
  if (cachedSet === null) loadGenes();
  return cachedSet!.has(symbol);
}

/**
 * Validate that every gene in a cell sentence is in the CellGemma vocabulary.
 * Returns unknown symbols (empty array means all known).
 */
export function unknownGenes(genes: readonly string[]): string[] {
  if (cachedSet === null) loadGenes();
  const set = cachedSet!;
  const unknown: string[] = [];
  for (const gene of genes) {
    if (!set.has(gene)) unknown.push(gene);
  }
  return unknown;
}

import { describe, expect, it } from "vitest";
import {
  geneVocabularySize,
  getGeneVocabulary,
  getGeneVocabularyMeta,
  isKnownGene,
  unknownGenes,
} from "./vocab";

describe("CellGemma gene vocabulary (P2-2)", () => {
  it("loads a large HGNC gene list sourced from the model card / tokenizer", () => {
    const meta = getGeneVocabularyMeta();
    expect(meta.modelCard).toContain("cellgemma-e4b");
    expect(meta.source).toContain("cellgemma-e4b");
    expect(meta.reportedGeneCount).toBeGreaterThan(19000);

    const genes = getGeneVocabulary();
    expect(genes.length).toBe(meta.extractedGeneCount);
    expect(geneVocabularySize()).toBeGreaterThan(19000);
    expect(geneVocabularySize()).toBeLessThan(21000);

    // No duplicates, all uppercase HGNC-like symbols.
    expect(new Set(genes).size).toBe(genes.length);
    for (const gene of genes.slice(0, 200)) {
      expect(gene).toMatch(/^[A-Z][A-Z0-9-]*$/);
    }
  });

  it("recognizes known genes and rejects unknowns", () => {
    expect(isKnownGene("TP53")).toBe(true);
    expect(isKnownGene("GAPDH")).toBe(true);
    expect(isKnownGene("ACTB")).toBe(true);
    expect(isKnownGene("not-a-gene")).toBe(false);
    expect(isKnownGene("tp53")).toBe(false); // vocab is uppercase HGNC

    expect(unknownGenes(["ACTB", "FAKEGENE", "TP53"])).toEqual(["FAKEGENE"]);
    expect(unknownGenes(["ACTB", "GAPDH"])).toEqual([]);
  });
});

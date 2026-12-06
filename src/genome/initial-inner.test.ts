import { describe, expect, it } from "vitest";
import {
  createInitialInnerStrand,
  getInitialInnerGenes,
  INITIAL_CELL_PROFILE,
  INITIAL_INNER_STRAND,
} from "./initial-inner";
import { unknownGenes } from "./vocab";

describe("initial inner strand (P2-3)", () => {
  it("exposes a stable cell-profile proposal for Q-06", () => {
    expect(INITIAL_CELL_PROFILE.id).toBe(
      "quiescent-dermal-stromal-fibroblast",
    );
    expect(INITIAL_CELL_PROFILE.label.length).toBeGreaterThan(0);
    expect(INITIAL_CELL_PROFILE.rationale.length).toBeGreaterThan(0);
    expect(INITIAL_CELL_PROFILE.references.length).toBeGreaterThan(0);
    expect(INITIAL_CELL_PROFILE.geneCountBand).toEqual([100, 200]);
  });

  it("has 100–200 unique ranked genes, all known to CellGemma", () => {
    const genes = getInitialInnerGenes();
    const [min, max] = INITIAL_CELL_PROFILE.geneCountBand;

    expect(genes.length).toBeGreaterThanOrEqual(min);
    expect(genes.length).toBeLessThanOrEqual(max);
    expect(new Set(genes).size).toBe(genes.length);
    expect(unknownGenes(genes)).toEqual([]);

    // Top ranks should keep stromal identity markers first.
    expect(genes[0]).toBe("VIM");
    expect(genes.slice(0, 4)).toEqual(["VIM", "THY1", "PDGFRA", "COL1A1"]);
  });

  it("INITIAL_INNER_STRAND and createInitialInnerStrand deep-copy safely", () => {
    const a = INITIAL_INNER_STRAND.genes;
    const b = createInitialInnerStrand();
    const c = createInitialInnerStrand();

    expect(a).toEqual(getInitialInnerGenes());
    expect(b.genes).toEqual(a);
    expect(c.genes).toEqual(a);
    expect(b.genes).not.toBe(a);
    expect(c.genes).not.toBe(b.genes);

    b.genes[0] = "NOT_A_REAL_MUTATION";
    expect(createInitialInnerStrand().genes[0]).toBe("VIM");
    expect(getInitialInnerGenes()[0]).toBe("VIM");
  });
});

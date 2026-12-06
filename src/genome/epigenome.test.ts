import { describe, expect, it } from "vitest";
import {
  addMediumMark,
  applyEndOfTurnMarks,
  cloneEpigenome,
  DEFAULT_MARK_WEIGHT,
  findMark,
  markAllPrograms,
  programSensitivity,
} from "./epigenome";
import { createGenome, GENE_PROGRAMS, type Genome } from "./index";

function sampleGenome(): Genome {
  return createGenome({
    inner: { genes: ["ACTB", "GAPDH", "TP53", "MT-CO1"] },
    outer: {
      nca: new Float32Array([0.2, -0.1, 0.4]),
      seed: new Uint8Array(9).fill(3),
      shape: [3, 3],
    },
    epigenome: { marks: [] },
  });
}

describe("epigenome marks (P2-7)", () => {
  it("adds a Medium mark at end of turn without rewriting strands", () => {
    const genome = sampleGenome();
    const beforeInner = [...genome.inner.genes];
    const beforeNca = Array.from(genome.outer.nca);

    const next = applyEndOfTurnMarks(genome, "crimson-reef", [
      { program: "stress", weight: 0.4 },
      { program: "motility", weight: -0.2 },
    ]);

    expect(next.inner.genes).toEqual(beforeInner);
    expect(Array.from(next.outer.nca)).toEqual(beforeNca);
    expect(genome.epigenome.marks).toHaveLength(0); // original untouched

    expect(findMark(next.epigenome, "crimson-reef", "stress")?.weight).toBe(0.4);
    expect(programSensitivity(next.epigenome, "crimson-reef", "motility")).toBe(
      -0.2,
    );
    expect(programSensitivity(next.epigenome, "crimson-reef", "metabolism")).toBe(
      0,
    );
  });

  it("merges repeated marks on the same medium+program by summing weights", () => {
    let epi = cloneEpigenome({ marks: [] });
    epi = addMediumMark(epi, {
      mediumId: "crimson-reef",
      program: "stress",
      weight: 0.3,
    });
    epi = addMediumMark(epi, {
      mediumId: "crimson-reef",
      program: "stress",
      weight: 0.4,
    });

    expect(epi.marks).toHaveLength(1);
    expect(epi.marks[0]).toEqual({
      mediumId: "crimson-reef",
      program: "stress",
      weight: 0.7,
    });
  });

  it("clamps accumulated weights to [-1, 1]", () => {
    let epi = addMediumMark(
      { marks: [] },
      { mediumId: "reef", program: "apoptosis", weight: 0.8 },
    );
    epi = addMediumMark(epi, {
      mediumId: "reef",
      program: "apoptosis",
      weight: 0.9,
    });
    expect(findMark(epi, "reef", "apoptosis")?.weight).toBe(1);

    // Delta below -1 is clamped before merge; keep adding until floor.
    epi = addMediumMark(epi, {
      mediumId: "reef",
      program: "apoptosis",
      weight: -3,
    });
    expect(findMark(epi, "reef", "apoptosis")?.weight).toBe(0);

    epi = addMediumMark(
      { marks: [] },
      { mediumId: "reef", program: "apoptosis", weight: -0.8 },
    );
    epi = addMediumMark(epi, {
      mediumId: "reef",
      program: "apoptosis",
      weight: -0.9,
    });
    expect(findMark(epi, "reef", "apoptosis")?.weight).toBe(-1);
  });

  it("defaults weight when omitted", () => {
    const epi = addMediumMark(
      { marks: [] },
      { mediumId: "reef", program: "proliferation" },
    );
    expect(epi.marks[0]?.weight).toBe(DEFAULT_MARK_WEIGHT);
  });

  it("can mark all gene programs for a Medium", () => {
    const epi = markAllPrograms({ marks: [] }, "crimson-reef", 0.1);
    expect(epi.marks).toHaveLength(GENE_PROGRAMS.length);
    for (const program of GENE_PROGRAMS) {
      expect(programSensitivity(epi, "crimson-reef", program)).toBe(0.1);
    }
  });

  it("rejects blank medium ids", () => {
    expect(() =>
      addMediumMark({ marks: [] }, { mediumId: "  ", program: "stress" }),
    ).toThrow(/mediumId/);
  });
});

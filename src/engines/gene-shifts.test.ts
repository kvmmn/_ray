import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createGenome, isKnownGene } from "../genome";
import {
  applyGeneShiftsToGenome,
  applyGeneShiftsToInner,
  extractStage1Text,
  INNER_STRAND_MAX_GENES,
  INNER_STRAND_MIN_GENES,
  parseGeneShifts,
} from "./gene-shifts";

const FIXTURE_TXT = resolve("src/engines/fixtures/stage1-sample.txt");
const FIXTURE_JSON = resolve("src/engines/fixtures/stage1-sample.json");

describe("parseGeneShifts (P4-6)", () => {
  it("parses plain +/-GENE text with vocab filter", () => {
    const shifts = parseGeneShifts("+ACTB -NOTAREALGENEXYZ +GAPDH garbage +ACTB");
    expect(shifts.map((s) => s.gene)).toEqual(["ACTB", "GAPDH"]);
    expect(shifts[0]).toEqual({ gene: "ACTB", direction: 1, rank: 1 });
    expect(shifts[1]).toEqual({ gene: "GAPDH", direction: 1, rank: 2 });
    // NOTAREALGENEXYZ dropped when requireKnown
    expect(isKnownGene("ACTB")).toBe(true);
  });

  it("extracts text from Space JSON payloads", () => {
    expect(extractStage1Text('{"text":"+ACTB -GAPDH"}')).toBe("+ACTB -GAPDH");
    expect(() => extractStage1Text('{"error":"genes required"}')).toThrow(
      /genes required/,
    );
  });

  it("parses saved Stage-1 fixtures", () => {
    const txt = readFileSync(FIXTURE_TXT, "utf8");
    const fromTxt = parseGeneShifts(txt);
    expect(fromTxt.length).toBeGreaterThan(5);
    expect(fromTxt.every((s) => isKnownGene(s.gene))).toBe(true);
    expect(fromTxt[0]?.direction).toBe(1);

    const json = readFileSync(FIXTURE_JSON, "utf8");
    const fromJson = parseGeneShifts(json);
    expect(fromJson.map((s) => `${s.direction === 1 ? "+" : "-"}${s.gene}`)).toEqual([
      "+ACTB",
      "-GAPDH",
      "+TP53",
      "-HSPA1A",
      "+COL1A1",
    ]);
  });
});

describe("applyGeneShifts (P4-6)", () => {
  it("rebuilds order as ups + remaining + downs without mutating input", () => {
    const inner = {
      genes: ["VIM", "ACTB", "GAPDH", "TP53", "COL1A1", "FN1"],
    };
    const shifts = parseGeneShifts("+TP53 -VIM +COL1A1", { requireKnown: true });
    const next = applyGeneShiftsToInner(inner, shifts);
    expect(inner.genes).toEqual([
      "VIM",
      "ACTB",
      "GAPDH",
      "TP53",
      "COL1A1",
      "FN1",
    ]);
    expect(next.genes).toEqual([
      "TP53",
      "COL1A1",
      "ACTB",
      "GAPDH",
      "FN1",
      "VIM",
    ]);
  });

  it("inserts new up-regulated genes and ignores absent downs", () => {
    const inner = { genes: ["VIM", "ACTB", "GAPDH"] };
    const shifts = parseGeneShifts("+MYC -HSPA1A", { requireKnown: true });
    expect(shifts.some((s) => s.gene === "MYC")).toBe(true);
    const next = applyGeneShiftsToInner(inner, shifts);
    expect(next.genes[0]).toBe("MYC");
    expect(next.genes).toContain("VIM");
    expect(next.genes).not.toContain("HSPA1A");
  });

  it("applies to a cloned genome deterministically", () => {
    const genome = createGenome({
      inner: { genes: ["VIM", "ACTB", "GAPDH", "TP53", "COL1A1"] },
      outer: {
        nca: new Float32Array([0.1, 0.2, 0.3, 0.4]),
        seed: new Uint8Array(16).fill(7),
        shape: [4, 4],
      },
    });
    const shifts = parseGeneShifts(readFileSync(FIXTURE_JSON, "utf8"));
    const a = applyGeneShiftsToGenome(genome, shifts);
    const b = applyGeneShiftsToGenome(genome, shifts);
    expect(a.inner).toEqual(b.inner);
    expect(a.inner.genes).not.toEqual(genome.inner.genes);
    expect(a.outer.nca).not.toBe(genome.outer.nca);
    expect([...a.outer.nca]).toEqual([...genome.outer.nca]);
  });

  it("caps inner strand length at INNER_STRAND_MAX_GENES while inserting new ups at top", () => {
    expect(INNER_STRAND_MAX_GENES).toBe(200);
    expect(INNER_STRAND_MIN_GENES).toBe(100);

    const baseGenes = [
      "VIM",
      ...Array.from({ length: INNER_STRAND_MAX_GENES - 1 }, (_, i) => `G${i}`),
    ];
    const shifts = parseGeneShifts("+MYC +GAPDH +ACTB -VIM", { requireKnown: true });
    const uncapped = applyGeneShiftsToInner({ genes: baseGenes }, shifts);
    const capped = applyGeneShiftsToInner(
      { genes: baseGenes },
      shifts,
      { maxGenes: INNER_STRAND_MAX_GENES },
    );

    expect(uncapped.genes.length).toBe(INNER_STRAND_MAX_GENES + 3);
    expect(uncapped.genes[uncapped.genes.length - 1]).toBe("VIM");
    expect(capped.genes.length).toBe(INNER_STRAND_MAX_GENES);
    expect(capped.genes.slice(0, 3)).toEqual(["MYC", "GAPDH", "ACTB"]);
    expect(capped.genes).not.toContain("VIM");
  });
});

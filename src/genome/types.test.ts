import { describe, expect, it } from "vitest";
import { birthBody } from "../self/body";
import {
  assertValidGenome,
  BODY_TRAITS,
  cloneGenome,
  createGenome,
  DEFAULT_GENOME_VERSION,
  GENE_PROGRAMS,
  isBodyTrait,
  isGeneProgram,
  validateBridge,
  validateGenome,
  type BodyTrait,
  type Bridge,
  type Epigenome,
  type GeneProgram,
  type Genome,
  type InnerStrand,
  type OuterStrand,
} from "./index";

function makeValidGenome(): Genome {
  const inner: InnerStrand = {
    genes: ["ACTB", "GAPDH", "TP53", "MT-CO1", "HLA-A", "MKI67", "HSPA1A"],
  };
  const outer: OuterStrand = {
    nca: new Float32Array([0.1, -0.25, 0.5, 0.0, 1.25]),
    seed: new Uint8Array(16).fill(1),
    shape: [4, 4],
  };
  const epigenome: Epigenome = {
    marks: [
      { mediumId: "crimson-reef", program: "stress", weight: 0.4 },
      { mediumId: "crimson-reef", program: "motility", weight: -0.15 },
    ],
  };

  return createGenome({
    inner,
    outer,
    epigenome,
    version: 1,
  });
}

describe("genome constants and type guards", () => {
  it("exposes all six canonical gene programs", () => {
    expect(GENE_PROGRAMS).toEqual([
      "proliferation",
      "stress",
      "motility",
      "metabolism",
      "apoptosis",
      "differentiation",
    ]);
    expect(GENE_PROGRAMS).toHaveLength(6);

    for (const program of GENE_PROGRAMS) {
      expect(isGeneProgram(program)).toBe(true);
    }
    expect(isGeneProgram("unknown")).toBe(false);
    expect(isGeneProgram("")).toBe(false);
    expect(isGeneProgram(42)).toBe(false);
    expect(isGeneProgram(null)).toBe(false);
  });

  it("maps BodyTrait strictly to numeric trait keys on Body", () => {
    const body = birthBody();

    expect(BODY_TRAITS).toEqual([
      "vitality",
      "warmth",
      "tension",
      "curiosity",
      "coherence",
      "hue",
      "scale",
    ]);

    for (const trait of BODY_TRAITS) {
      expect(isBodyTrait(trait)).toBe(true);
      expect(typeof body[trait]).toBe("number");
      expect(Number.isFinite(body[trait])).toBe(true);
    }

    expect(isBodyTrait("age")).toBe(false);
    expect(isBodyTrait("form")).toBe(false);
    expect(isBodyTrait("x")).toBe(false);
    expect(isBodyTrait("vx")).toBe(false);
    expect(isBodyTrait(null)).toBe(false);
  });
});

describe("createGenome and cloneGenome", () => {
  it("constructs a valid Genome matching section 2.1 contracts", () => {
    const genome = makeValidGenome();

    expect(genome.inner.genes).toEqual([
      "ACTB",
      "GAPDH",
      "TP53",
      "MT-CO1",
      "HLA-A",
      "MKI67",
      "HSPA1A",
    ]);
    expect(genome.outer.nca).toBeInstanceOf(Float32Array);
    expect(genome.outer.seed).toBeInstanceOf(Uint8Array);
    expect(genome.outer.shape).toEqual([4, 4]);
    expect(genome.epigenome.marks).toHaveLength(2);
    expect(genome.version).toBe(1);
    expect(validateGenome(genome)).toEqual({ valid: true, errors: [] });
  });

  it("defaults epigenome to empty marks and version to DEFAULT_GENOME_VERSION", () => {
    const genome = createGenome({
      inner: { genes: ["ACTB", "RPL13"] },
      outer: {
        nca: new Float32Array([0.2, -0.1]),
        seed: new Uint8Array(8),
        shape: [2, 2],
      },
    });

    expect(genome.epigenome.marks).toEqual([]);
    expect(genome.version).toBe(DEFAULT_GENOME_VERSION);
    expect(validateGenome(genome).valid).toBe(true);
  });

  it("defensively copies inputs in createGenome so caller mutations do not leak", () => {
    const genes = ["ACTB", "TP53"];
    const nca = new Float32Array([0.5, -0.5]);
    const seed = new Uint8Array([1, 2, 3, 4]);
    const shape: [number, number] = [2, 2];
    const marks = [
      { mediumId: "crimson-reef", program: "stress" as GeneProgram, weight: 0.2 },
    ];

    const genome = createGenome({
      inner: { genes },
      outer: { nca, seed, shape },
      epigenome: { marks },
    });

    genes.push("MYC");
    nca[0] = 99;
    seed[0] = 255;
    shape[0] = 99;
    marks[0].weight = -10;
    marks.push({ mediumId: "other", program: "apoptosis", weight: 1 });

    expect(genome.inner.genes).toEqual(["ACTB", "TP53"]);
    expect(genome.outer.nca[0]).toBe(0.5);
    expect(genome.outer.seed[0]).toBe(1);
    expect(genome.outer.shape).toEqual([2, 2]);
    expect(genome.epigenome.marks).toEqual([
      { mediumId: "crimson-reef", program: "stress", weight: 0.2 },
    ]);
  });

  it("deep-clones a Genome so mutating the clone does not affect the original", () => {
    const original = makeValidGenome();
    const cloned = cloneGenome(original);

    expect(cloned).toEqual(original);
    expect(cloned).not.toBe(original);
    expect(cloned.inner).not.toBe(original.inner);
    expect(cloned.inner.genes).not.toBe(original.inner.genes);
    expect(cloned.outer).not.toBe(original.outer);
    expect(cloned.outer.nca).not.toBe(original.outer.nca);
    expect(cloned.outer.nca.buffer).not.toBe(original.outer.nca.buffer);
    expect(cloned.outer.seed).not.toBe(original.outer.seed);
    expect(cloned.outer.seed.buffer).not.toBe(original.outer.seed.buffer);
    expect(cloned.outer.shape).not.toBe(original.outer.shape);
    expect(cloned.epigenome).not.toBe(original.epigenome);
    expect(cloned.epigenome.marks).not.toBe(original.epigenome.marks);
    expect(cloned.epigenome.marks[0]).not.toBe(original.epigenome.marks[0]);

    cloned.inner.genes[0] = "MYC";
    cloned.inner.genes.push("BCL2");
    cloned.outer.nca[0] = -42;
    cloned.outer.seed[0] = 200;
    cloned.outer.shape[0] = 8;
    cloned.epigenome.marks[0].weight = 9.5;
    cloned.epigenome.marks.push({
      mediumId: "second-world",
      program: "differentiation",
      weight: 0.7,
    });
    cloned.version = 2;

    expect(original.inner.genes).toEqual([
      "ACTB",
      "GAPDH",
      "TP53",
      "MT-CO1",
      "HLA-A",
      "MKI67",
      "HSPA1A",
    ]);
    expect(original.outer.nca[0]).toBeCloseTo(0.1);
    expect(original.outer.seed[0]).toBe(1);
    expect(original.outer.shape).toEqual([4, 4]);
    expect(original.epigenome.marks).toEqual([
      { mediumId: "crimson-reef", program: "stress", weight: 0.4 },
      { mediumId: "crimson-reef", program: "motility", weight: -0.15 },
    ]);
    expect(original.version).toBe(1);
  });

  it("throws from createGenome when inputs violate invariants", () => {
    expect(() =>
      createGenome({
        inner: { genes: [] },
        outer: {
          nca: new Float32Array([0.1]),
          seed: new Uint8Array(4),
          shape: [2, 2],
        },
      }),
    ).toThrow(/Invalid genome/);
  });
});

describe("validateGenome", () => {
  it("accepts single-channel and multi-channel outer seeds and version 0", () => {
    const singleChannel = makeValidGenome();
    singleChannel.version = 0;
    expect(validateGenome(singleChannel)).toEqual({ valid: true, errors: [] });

    const multiChannel = cloneGenome(singleChannel);
    multiChannel.outer.seed = new Uint8Array(4 * 4 * 4);
    expect(validateGenome(multiChannel)).toEqual({ valid: true, errors: [] });

    expect(() => assertValidGenome(multiChannel)).not.toThrow();
  });

  it("rejects non-object roots", () => {
    expect(validateGenome(null).valid).toBe(false);
    expect(validateGenome(undefined).valid).toBe(false);
    expect(validateGenome([]).valid).toBe(false);
    expect(validateGenome("genome").valid).toBe(false);
  });

  it("rejects negative, fractional, NaN, and infinite versions", () => {
    for (const badVersion of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const genome = makeValidGenome();
      genome.version = badVersion;
      const result = validateGenome(genome);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes("version"))).toBe(true);
    }
  });

  it("rejects empty, duplicate, or malformed inner.genes", () => {
    const empty = makeValidGenome();
    empty.inner.genes = [];
    expect(validateGenome(empty).valid).toBe(false);

    const dup = makeValidGenome();
    dup.inner.genes = ["ACTB", "TP53", "ACTB"];
    const dupResult = validateGenome(dup);
    expect(dupResult.valid).toBe(false);
    expect(dupResult.errors.some((e) => e.includes("duplicates"))).toBe(true);

    for (const badGene of ["", "   ", " TP53", "TP 53", "ACTB\n"]) {
      const malformed = makeValidGenome();
      malformed.inner.genes = ["GAPDH", badGene];
      expect(validateGenome(malformed).valid).toBe(false);
    }
  });

  it("rejects NaN, Infinity, -Infinity, empty, or non-Float32Array outer.nca", () => {
    for (const badValue of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      const genome = makeValidGenome();
      genome.outer.nca[2] = badValue;
      const result = validateGenome(genome);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes("outer.nca"))).toBe(true);
    }

    const emptyNca = makeValidGenome();
    emptyNca.outer.nca = new Float32Array(0);
    expect(validateGenome(emptyNca).valid).toBe(false);

    const wrongType = makeValidGenome() as unknown as {
      outer: { nca: number[] };
    };
    wrongType.outer.nca = [0.1, 0.2];
    expect(validateGenome(wrongType).valid).toBe(false);
  });

  it("rejects non-positive, non-integer, or malformed outer.shape and mismatched outer.seed", () => {
    for (const badShape of [
      [0, 4],
      [4, 0],
      [-2, 4],
      [2.5, 4],
      [Number.NaN, 4],
    ] as [number, number][]) {
      const genome = makeValidGenome();
      genome.outer.shape = badShape;
      const result = validateGenome(genome);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes("outer.shape"))).toBe(true);
    }

    const undersizedSeed = makeValidGenome();
    undersizedSeed.outer.seed = new Uint8Array(15);
    expect(validateGenome(undersizedSeed).valid).toBe(false);

    const misalignedSeed = makeValidGenome();
    misalignedSeed.outer.seed = new Uint8Array(17);
    expect(validateGenome(misalignedSeed).valid).toBe(false);

    const emptySeed = makeValidGenome();
    emptySeed.outer.seed = new Uint8Array(0);
    expect(validateGenome(emptySeed).valid).toBe(false);
  });

  it("rejects invalid epigenome marks (empty mediumId, invalid program, non-finite weight)", () => {
    for (const badMediumId of ["", "   ", " crimson-reef "]) {
      const genome = makeValidGenome();
      genome.epigenome.marks = [
        { mediumId: badMediumId, program: "stress", weight: 0.5 },
      ];
      const result = validateGenome(genome);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes("mediumId"))).toBe(true);
    }

    const badProgram = makeValidGenome();
    badProgram.epigenome.marks = [
      {
        mediumId: "crimson-reef",
        program: "inflammation" as GeneProgram,
        weight: 0.3,
      },
    ];
    const programResult = validateGenome(badProgram);
    expect(programResult.valid).toBe(false);
    expect(programResult.errors.some((e) => e.includes("program"))).toBe(true);

    for (const badWeight of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      const genome = makeValidGenome();
      genome.epigenome.marks = [
        { mediumId: "crimson-reef", program: "metabolism", weight: badWeight },
      ];
      const result = validateGenome(genome);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.includes("weight"))).toBe(true);
    }
  });
});

describe("Bridge contract and validateBridge", () => {
  it("accepts a complete Bridge covering all six GenePrograms", () => {
    const bridge: Bridge = {
      proliferation: ["vitality", "scale"],
      stress: ["tension", "hue"],
      motility: ["curiosity"],
      metabolism: ["vitality", "warmth"],
      apoptosis: ["coherence"],
      differentiation: ["coherence", "hue"],
    };

    expect(validateBridge(bridge)).toEqual({ valid: true, errors: [] });
  });

  it("rejects bridges with missing programs, unknown programs, invalid traits, or duplicate traits", () => {
    const missingProgram = {
      proliferation: ["vitality"],
    };
    expect(validateBridge(missingProgram).valid).toBe(false);

    const invalidTrait: Bridge = {
      proliferation: ["vitality"],
      stress: ["tension"],
      motility: ["curiosity"],
      metabolism: ["warmth"],
      apoptosis: ["coherence"],
      differentiation: ["not-a-trait" as BodyTrait],
    };
    expect(validateBridge(invalidTrait).valid).toBe(false);

    const duplicateTrait: Bridge = {
      proliferation: ["vitality", "vitality"],
      stress: ["tension"],
      motility: ["curiosity"],
      metabolism: ["warmth"],
      apoptosis: ["coherence"],
      differentiation: ["hue"],
    };
    expect(validateBridge(duplicateTrait).valid).toBe(false);

    const extraProgram = {
      proliferation: ["vitality"],
      stress: ["tension"],
      motility: ["curiosity"],
      metabolism: ["warmth"],
      apoptosis: ["coherence"],
      differentiation: ["hue"],
      unknownProgram: ["scale"],
    };
    expect(validateBridge(extraProgram).valid).toBe(false);
  });
});

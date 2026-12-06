import type { Body } from "../self/types";

/** Canonical gene programs bridged between Ray's inner strand and body traits. */
export const GENE_PROGRAMS = [
  "proliferation",
  "stress",
  "motility",
  "metabolism",
  "apoptosis",
  "differentiation",
] as const;

export type GeneProgram = (typeof GENE_PROGRAMS)[number];

/** Numeric traits on Ray's Body that gene programs can influence through the Bridge. */
export const BODY_TRAITS = [
  "vitality",
  "warmth",
  "tension",
  "curiosity",
  "coherence",
  "hue",
  "scale",
] as const satisfies readonly Exclude<
  keyof Body,
  "age" | "x" | "y" | "vx" | "vy" | "form"
>[];

export type BodyTrait = (typeof BODY_TRAITS)[number];

/** Cell sentence: ranked list of real gene symbols (typically 100-200 genes). */
export type InnerStrand = {
  genes: string[];
};

/** Small neural cellular automaton parameters and seed pattern for body morphogenesis. */
export type OuterStrand = {
  nca: Float32Array;
  seed: Uint8Array;
  shape: [number, number];
};

/** Dictionary mapping each gene program to the body traits it influences. */
export type Bridge = Record<GeneProgram, BodyTrait[]>;

/** Sensitivity mark left by a medium on a specific gene program. */
export type EpigeneticMark = {
  mediumId: string;
  program: GeneProgram;
  weight: number;
};

/** Accumulated habits left across mediums without altering underlying genes. */
export type Epigenome = {
  marks: EpigeneticMark[];
};

/** Two-strand genome combining inner gene sentence, outer NCA parameters, and epigenome. */
export type Genome = {
  inner: InnerStrand;
  outer: OuterStrand;
  epigenome: Epigenome;
  version: number;
};

export const DEFAULT_GENOME_VERSION = 1 as const;

export type CreateGenomeInput = {
  inner: InnerStrand;
  outer: OuterStrand;
  epigenome?: Epigenome;
  version?: number;
};

export type GenomeValidationResult = {
  valid: boolean;
  errors: string[];
};

const GENE_PROGRAM_SET: ReadonlySet<string> = new Set(GENE_PROGRAMS);
const BODY_TRAIT_SET: ReadonlySet<string> = new Set(BODY_TRAITS);

export function isGeneProgram(value: unknown): value is GeneProgram {
  return typeof value === "string" && GENE_PROGRAM_SET.has(value);
}

export function isBodyTrait(value: unknown): value is BodyTrait {
  return typeof value === "string" && BODY_TRAIT_SET.has(value);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidGeneSymbol(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.trim() === value &&
    !/\s/.test(value)
  );
}

/** Validate structural invariants of a Genome without throwing. */
export function validateGenome(genome: unknown): GenomeValidationResult {
  const errors: string[] = [];

  if (!isPlainRecord(genome)) {
    return { valid: false, errors: ["genome must be an object"] };
  }

  // version
  if (
    typeof genome.version !== "number" ||
    !Number.isInteger(genome.version) ||
    genome.version < 0
  ) {
    errors.push("version must be a non-negative integer");
  }

  // inner strand
  if (!isPlainRecord(genome.inner)) {
    errors.push("inner must be an object");
  } else if (!Array.isArray(genome.inner.genes)) {
    errors.push("inner.genes must be an array");
  } else if (genome.inner.genes.length === 0) {
    errors.push("inner.genes must be non-empty");
  } else {
    const seen = new Set<string>();
    for (let i = 0; i < genome.inner.genes.length; i += 1) {
      const gene = genome.inner.genes[i];
      if (!isValidGeneSymbol(gene)) {
        errors.push(
          `inner.genes[${i}] must be a non-empty gene symbol without whitespace`,
        );
      } else if (seen.has(gene)) {
        errors.push(`inner.genes[${i}] duplicates gene "${gene}"`);
      } else {
        seen.add(gene);
      }
    }
  }

  // outer strand
  if (!isPlainRecord(genome.outer)) {
    errors.push("outer must be an object");
  } else {
    const { nca, seed, shape } = genome.outer;

    if (!(nca instanceof Float32Array)) {
      errors.push("outer.nca must be a Float32Array");
    } else if (nca.length === 0) {
      errors.push("outer.nca must be non-empty");
    } else {
      for (let i = 0; i < nca.length; i += 1) {
        if (!Number.isFinite(nca[i])) {
          errors.push(`outer.nca[${i}] must be a finite number`);
          break;
        }
      }
    }

    let cellCount: number | null = null;
    if (!Array.isArray(shape) || shape.length !== 2) {
      errors.push("outer.shape must be a [rows, cols] tuple");
    } else {
      const [rows, cols] = shape;
      const rowsValid =
        typeof rows === "number" && Number.isInteger(rows) && rows > 0;
      const colsValid =
        typeof cols === "number" && Number.isInteger(cols) && cols > 0;

      if (!rowsValid) {
        errors.push("outer.shape[0] (rows) must be a positive integer");
      }
      if (!colsValid) {
        errors.push("outer.shape[1] (cols) must be a positive integer");
      }
      if (rowsValid && colsValid) {
        const product = rows * cols;
        if (!Number.isSafeInteger(product)) {
          errors.push("outer.shape cell count exceeds safe integer range");
        } else {
          cellCount = product;
        }
      }
    }

    if (!(seed instanceof Uint8Array)) {
      errors.push("outer.seed must be a Uint8Array");
    } else if (seed.length === 0) {
      errors.push("outer.seed must be non-empty");
    } else if (
      cellCount !== null &&
      (seed.length < cellCount || seed.length % cellCount !== 0)
    ) {
      errors.push(
        `outer.seed length (${seed.length}) must be a positive multiple of shape cell count (${cellCount})`,
      );
    }
  }

  // epigenome
  if (!isPlainRecord(genome.epigenome)) {
    errors.push("epigenome must be an object");
  } else if (!Array.isArray(genome.epigenome.marks)) {
    errors.push("epigenome.marks must be an array");
  } else {
    for (let i = 0; i < genome.epigenome.marks.length; i += 1) {
      const mark = genome.epigenome.marks[i];
      if (!isPlainRecord(mark)) {
        errors.push(`epigenome.marks[${i}] must be an object`);
        continue;
      }

      if (
        typeof mark.mediumId !== "string" ||
        mark.mediumId.trim().length === 0 ||
        mark.mediumId !== mark.mediumId.trim()
      ) {
        errors.push(
          `epigenome.marks[${i}].mediumId must be a non-empty trimmed string`,
        );
      }

      if (!isGeneProgram(mark.program)) {
        errors.push(
          `epigenome.marks[${i}].program must be a valid GeneProgram`,
        );
      }

      if (typeof mark.weight !== "number" || !Number.isFinite(mark.weight)) {
        errors.push(`epigenome.marks[${i}].weight must be a finite number`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/** Throw an Error if the value does not satisfy all Genome structural invariants. */
export function assertValidGenome(genome: unknown): asserts genome is Genome {
  const result = validateGenome(genome);
  if (!result.valid) {
    throw new Error(`Invalid genome: ${result.errors.join("; ")}`);
  }
}

/** Validate that a Bridge covers every GeneProgram with unique valid BodyTraits. */
export function validateBridge(bridge: unknown): GenomeValidationResult {
  const errors: string[] = [];

  if (!isPlainRecord(bridge)) {
    return { valid: false, errors: ["bridge must be an object"] };
  }

  for (const key of Object.keys(bridge)) {
    if (!isGeneProgram(key)) {
      errors.push(`bridge contains unknown gene program "${key}"`);
    }
  }

  for (const program of GENE_PROGRAMS) {
    const traits = bridge[program];
    if (!Array.isArray(traits)) {
      errors.push(`bridge.${program} must be an array of BodyTrait`);
      continue;
    }

    const seen = new Set<string>();
    for (let i = 0; i < traits.length; i += 1) {
      const trait = traits[i];
      if (!isBodyTrait(trait)) {
        errors.push(`bridge.${program}[${i}] must be a valid BodyTrait`);
      } else if (seen.has(trait)) {
        errors.push(`bridge.${program}[${i}] duplicates trait "${trait}"`);
      } else {
        seen.add(trait);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/** Deep-copy a Genome, detaching all arrays, typed arrays, and mark records. */
export function cloneGenome(genome: Genome): Genome {
  return {
    inner: {
      genes: [...genome.inner.genes],
    },
    outer: {
      nca: new Float32Array(genome.outer.nca),
      seed: new Uint8Array(genome.outer.seed),
      shape: [genome.outer.shape[0], genome.outer.shape[1]],
    },
    epigenome: {
      marks: genome.epigenome.marks.map((mark) => ({
        mediumId: mark.mediumId,
        program: mark.program,
        weight: mark.weight,
      })),
    },
    version: genome.version,
  };
}

/** Construct a validated, defensively copied Genome. */
export function createGenome(input: CreateGenomeInput): Genome {
  const genome: Genome = {
    inner: {
      genes: [...input.inner.genes],
    },
    outer: {
      nca: new Float32Array(input.outer.nca),
      seed: new Uint8Array(input.outer.seed),
      shape: [input.outer.shape[0], input.outer.shape[1]],
    },
    epigenome: {
      marks: (input.epigenome?.marks ?? []).map((mark) => ({
        mediumId: mark.mediumId,
        program: mark.program,
        weight: mark.weight,
      })),
    },
    version: input.version ?? DEFAULT_GENOME_VERSION,
  };

  assertValidGenome(genome);
  return genome;
}

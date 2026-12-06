import {
  GENE_PROGRAMS,
  isGeneProgram,
  type EpigeneticMark,
  type Epigenome,
  type GeneProgram,
  type Genome,
} from "./types";

/**
 * Epigenome helpers (P2-7).
 *
 * At the end of a Turn, the Medium leaves sensitivity marks on gene programs
 * without rewriting the underlying inner/outer strands.
 */

export const DEFAULT_MARK_WEIGHT = 0.25;
export const MARK_WEIGHT_MIN = -1;
export const MARK_WEIGHT_MAX = 1;

export type AddMediumMarkInput = {
  mediumId: string;
  program: GeneProgram;
  /** Sensitivity delta in [-1, 1]. Defaults to DEFAULT_MARK_WEIGHT. */
  weight?: number;
};

export type EndOfTurnMark = {
  program: GeneProgram;
  weight: number;
};

function assertMediumId(mediumId: string): string {
  if (typeof mediumId !== "string" || mediumId.trim().length === 0) {
    throw new Error("mediumId must be a non-empty string");
  }
  if (mediumId !== mediumId.trim()) {
    throw new Error("mediumId must not have leading or trailing whitespace");
  }
  return mediumId;
}

function clampWeight(weight: number): number {
  if (!Number.isFinite(weight)) {
    throw new Error(`mark weight must be a finite number, got ${weight}`);
  }
  if (weight < MARK_WEIGHT_MIN) return MARK_WEIGHT_MIN;
  if (weight > MARK_WEIGHT_MAX) return MARK_WEIGHT_MAX;
  return weight;
}

/** Clone an epigenome (marks only). */
export function cloneEpigenome(epigenome: Epigenome): Epigenome {
  return {
    marks: epigenome.marks.map((mark) => ({
      mediumId: mark.mediumId,
      program: mark.program,
      weight: mark.weight,
    })),
  };
}

/** Find a mark for a medium + program pair, if any. */
export function findMark(
  epigenome: Epigenome,
  mediumId: string,
  program: GeneProgram,
): EpigeneticMark | undefined {
  return epigenome.marks.find(
    (mark) => mark.mediumId === mediumId && mark.program === program,
  );
}

/**
 * Add or accumulate a Medium sensitivity mark.
 * Same (mediumId, program) pairs merge by summing weights (clamped to [-1, 1]).
 * Returns a new Epigenome; the input is not mutated.
 */
export function addMediumMark(
  epigenome: Epigenome,
  input: AddMediumMarkInput,
): Epigenome {
  const mediumId = assertMediumId(input.mediumId);
  if (!isGeneProgram(input.program)) {
    throw new Error(`Invalid gene program: ${String(input.program)}`);
  }

  const delta = clampWeight(input.weight ?? DEFAULT_MARK_WEIGHT);
  const next = cloneEpigenome(epigenome);
  const existing = next.marks.findIndex(
    (mark) => mark.mediumId === mediumId && mark.program === input.program,
  );

  if (existing >= 0) {
    const current = next.marks[existing]!;
    next.marks[existing] = {
      mediumId,
      program: input.program,
      weight: clampWeight(current.weight + delta),
    };
  } else {
    next.marks.push({
      mediumId,
      program: input.program,
      weight: delta,
    });
  }

  return next;
}

/**
 * Apply end-of-turn Medium marks onto a Genome's epigenome.
 * Leaves inner/outer strands untouched. Returns a new Genome.
 */
export function applyEndOfTurnMarks(
  genome: Genome,
  mediumId: string,
  marks: readonly EndOfTurnMark[],
): Genome {
  assertMediumId(mediumId);

  let epigenome = cloneEpigenome(genome.epigenome);
  for (const mark of marks) {
    epigenome = addMediumMark(epigenome, {
      mediumId,
      program: mark.program,
      weight: mark.weight,
    });
  }

  return {
    inner: genome.inner,
    outer: genome.outer,
    epigenome,
    version: genome.version,
  };
}

/**
 * Convenience: mark every canonical gene program with the same weight
 * for a Medium (useful when a Turn had broad effects).
 */
export function markAllPrograms(
  epigenome: Epigenome,
  mediumId: string,
  weight: number = DEFAULT_MARK_WEIGHT,
): Epigenome {
  let next = epigenome;
  for (const program of GENE_PROGRAMS) {
    next = addMediumMark(next, { mediumId, program, weight });
  }
  return next;
}

/** Effective sensitivity for a program in a Medium (0 if unmarked). */
export function programSensitivity(
  epigenome: Epigenome,
  mediumId: string,
  program: GeneProgram,
): number {
  return findMark(epigenome, mediumId, program)?.weight ?? 0;
}

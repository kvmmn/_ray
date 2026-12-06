import type { GeneProgram, Genome } from "../genome/types";

/**
 * Interaction engine contracts (docs/DEVELOPMENT.md §2.1).
 * Engines are swappable: mock (tests), cellgemma (GPU), nca (body).
 */

/** What an InteractionEngine is told about a Contact. */
export type Perturbation = {
  name: string;
  intensity: number;
};

/** Ranked gene adjustment produced by an InteractionEngine. */
export type GeneShift = {
  gene: string;
  direction: 1 | -1;
  rank: number;
};

/** Optional structured body-side hint some engines may also return. */
export type ProgramHint = {
  program: GeneProgram;
  direction: 1 | -1;
  amount: number;
};

export type InteractionResponse = {
  shifts: GeneShift[];
  hints?: ProgramHint[];
};

/**
 * Swappable engine that answers: genome + perturbation → gene shifts.
 * Implementations must be side-effect free with respect to the caller's genome.
 */
export interface InteractionEngine {
  readonly id: string;
  respond(genome: Genome, perturbation: Perturbation): Promise<GeneShift[]>;
}

export type InteractionEngineInfo = {
  id: string;
  kind: "mock" | "cellgemma" | "nca" | string;
  requiresGpu: boolean;
};

import type { SignalKind } from "../agents/types";
import type { GeneProgram, Genome } from "../genome/types";
import type { Body } from "../self/types";

/** Decaying self-trace site used for NASA self-interference novelty tracking. */
export type VisitedSite = {
  x: number;
  y: number;
  kind: SignalKind;
  weight: number;
};

/**
 * One stay inside a Medium (docs/DEVELOPMENT.md §2.1).
 * `checkpointId` points at the pre-entry checkpoint saved on disk (or in memory for tests).
 */
export type Turn = {
  mediumId: string;
  enteredAt: string;
  checkpointId: string;
  day: number;
  novelty: number[];
  /** Optional decaying self-trace sites visited during this Turn. */
  visited?: VisitedSite[];
  /** Optional entry program scores baseline for end-of-turn epigenome marks. */
  entryProgramScores?: Record<GeneProgram, number>;
};

/**
 * Living thread state for Ray’s daily graph (docs/DEVELOPMENT.md §2.1).
 * Contract changes need a line in `docs/decisions.md`.
 */
export type LifeState = {
  body: Body;
  genome: Genome;
  turn: Turn | null;
  queue: string[];
  deaths: number;
};

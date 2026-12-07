import type { Genome } from "../genome/types";
import type { Body } from "../self/types";

/**
 * One stay inside a Medium (docs/DEVELOPMENT.md §2.1).
 * `checkpointId` will later point at a LangGraph checkpoint (P5-2+).
 */
export type Turn = {
  mediumId: string;
  enteredAt: string;
  checkpointId: string;
  day: number;
  novelty: number[];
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

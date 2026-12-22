import { NOVELTY_THRESHOLD } from "../agents/novelty";
import type { LifeState, Turn } from "./types";

/** Max calendar days of a Turn inside one Medium (architecture: one week). */
export const TURN_MAX_DAYS = 7;

/** Need this many recent novelty samples before stagnation can fire. */
export const NOVELTY_STAGNATION_WINDOW = 3;

export type TurnLeaveReason = "week_cap" | "novelty_stagnant";

export type TurnGuideResult = {
  turn: Turn | null;
  queue: string[];
  /** What the guide decided this beat. */
  action: "stay" | "leave" | "idle";
  leaveReason?: TurnLeaveReason;
};

export type TurnGuideOptions = {
  maxDays?: number;
  stagnationWindow?: number;
  /** Novelty score treated as "still learning" (default: P3-3 threshold). */
  noveltyThreshold?: number;
};

/**
 * True when the last `window` novelty scores are all below the learning threshold.
 * Not enough history → not stagnant yet (give the Medium a chance).
 */
export function isNoveltyStagnant(
  series: readonly number[],
  options: {
    window?: number;
    threshold?: number;
  } = {},
): boolean {
  const window = options.window ?? NOVELTY_STAGNATION_WINDOW;
  const threshold = options.threshold ?? NOVELTY_THRESHOLD;
  if (!Number.isInteger(window) || window < 1) {
    throw new RangeError(`window must be a positive integer, got ${window}`);
  }
  if (series.length < window) return false;
  const recent = series.slice(-window);
  return recent.every((s) => Number.isFinite(s) && s < threshold);
}

function cloneTurn(turn: Turn): Turn {
  const next: Turn = {
    ...turn,
    novelty: [...turn.novelty],
  };
  if (turn.visited !== undefined) {
    next.visited = turn.visited.map((v) => ({ ...v }));
  }
  if (turn.entryProgramScores !== undefined) {
    next.entryProgramScores = { ...turn.entryProgramScores };
  }
  return next;
}

/** Advance a Turn's calendar day by 1 (called once per daily wake, never per beat). */
export function advanceTurnDay(turn: Turn): Turn {
  const next = cloneTurn(turn);
  next.day = turn.day + 1;
  return next;
}

/** Append one novelty sample (Surveyor/Translator later; tests inject directly). */
export function appendTurnNovelty(turn: Turn, score: number): Turn {
  const clamped = Number.isFinite(score)
    ? Math.min(1, Math.max(0, score))
    : 0;
  const next = cloneTurn(turn);
  next.novelty = [...turn.novelty, clamped];
  return next;
}

/**
 * Pure TurnGuide policy (P5-4 / R1-1).
 *
 * - No turn → idle (orchestrator opens Turns).
 * - `day >= maxDays` → leave (week cap).
 * - Stagnant novelty series → leave.
 * - Else stay WITHOUT incrementing `turn.day` (calendar day advances once per daily wake).
 *
 * On leave: drop the current medium from the queue head if it matches,
 * then append it at the end (return-to-previous later via queue).
 */
export function decideTurnGuide(
  state: Pick<LifeState, "turn" | "queue">,
  options: TurnGuideOptions = {},
): TurnGuideResult {
  const maxDays = options.maxDays ?? TURN_MAX_DAYS;
  const stagnationWindow =
    options.stagnationWindow ?? NOVELTY_STAGNATION_WINDOW;
  const noveltyThreshold = options.noveltyThreshold ?? NOVELTY_THRESHOLD;
  const queue = [...state.queue];

  if (!state.turn) {
    return { turn: null, queue, action: "idle" };
  }

  const turn = cloneTurn(state.turn);

  if (turn.day >= maxDays) {
    return leave(turn, queue, "week_cap");
  }

  if (
    isNoveltyStagnant(turn.novelty, {
      window: stagnationWindow,
      threshold: noveltyThreshold,
    })
  ) {
    return leave(turn, queue, "novelty_stagnant");
  }

  return {
    turn,
    queue,
    action: "stay",
  };
}

function leave(
  turn: Turn,
  queue: string[],
  reason: TurnLeaveReason,
): TurnGuideResult {
  const leftId = turn.mediumId;
  let nextQueue = [...queue];
  if (nextQueue[0] === leftId) {
    nextQueue = nextQueue.slice(1);
  } else {
    nextQueue = nextQueue.filter((id) => id !== leftId);
  }
  // Return-to-previous hook: medium goes to the back of the queue.
  nextQueue.push(leftId);
  return {
    turn: null,
    queue: nextQueue,
    action: "leave",
    leaveReason: reason,
  };
}

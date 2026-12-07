import { birthBody } from "../self/body";
import type { Body } from "../self/types";
import type { EntryCheckpointStore } from "./entry-checkpoints";
import { cloneLifeState } from "./state";
import type { LifeState } from "./types";

export type DeathCause = "vitality" | "coherence";

export type DeathKeeperResult = {
  /** True when a death was detected this beat. */
  died: boolean;
  cause?: DeathCause;
  /** How rollback was performed. */
  rollback: "entry_checkpoint" | "soft_revive" | "none";
  state: LifeState;
};

/** Death when vitality or coherence has collapsed. */
export function isDead(body: Body): boolean {
  return body.vitality <= 0 || body.coherence <= 0;
}

export function deathCause(body: Body): DeathCause | undefined {
  if (body.vitality <= 0) return "vitality";
  if (body.coherence <= 0) return "coherence";
  return undefined;
}

/**
 * Pure DeathKeeper policy (P5-5).
 *
 * On death:
 * - Prefer restore body/genome/queue/turn from the Turn entry checkpoint
 *   (state before Medium entry). Ray forgets the dying body/genome.
 * - Always increment `deaths` (archive remembers; Ray does not).
 * - Fallback without a stored entry: soft-revive vitality/coherence from
 *   `birthBody()` defaults; keep genome/queue/turn otherwise.
 */
export function applyDeathKeeper(
  state: LifeState,
  store?: EntryCheckpointStore | null,
): DeathKeeperResult {
  if (!isDead(state.body)) {
    return { died: false, rollback: "none", state: cloneLifeState(state) };
  }

  const cause = deathCause(state.body)!;
  const deaths = state.deaths + 1;
  const entryId = state.turn?.checkpointId;
  const entry = entryId && store ? store.load(entryId) : null;

  if (entry) {
    // Rollback to pre-entry LifeState; Ray forgets death contents.
    const restored = cloneLifeState(entry);
    restored.deaths = deaths;
    // Stay out of the Medium until orchestrator re-enters (forgetting the stay).
    restored.turn = null;
    return {
      died: true,
      cause,
      rollback: "entry_checkpoint",
      state: restored,
    };
  }

  // Soft revive — documented fallback when no entry snapshot exists.
  const birth = birthBody();
  const revived = cloneLifeState(state);
  revived.deaths = deaths;
  revived.body = {
    ...revived.body,
    vitality: birth.vitality,
    coherence: birth.coherence,
  };
  revived.turn = null;
  return {
    died: true,
    cause,
    rollback: "soft_revive",
    state: revived,
  };
}

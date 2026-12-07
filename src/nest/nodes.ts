import { applyGeneShiftsToGenome } from "../engines/gene-shifts";
import { createMockEngine } from "../engines/mock";
import type { Perturbation } from "../engines/types";
import { createSelfState, step } from "../self/step";
import type { Body } from "../self/types";
import { applyDeathKeeper } from "./death-keeper";
import type { EntryCheckpointStore } from "./entry-checkpoints";
import type { LifeGraphState } from "./graph";
import { cloneLifeState } from "./state";
import { decideTurnGuide } from "./turn-guide";
import type { Turn } from "./types";

const HEARTBEAT_DT = 1 / 30;

/** Stable artistic-proxy perturbation from the current Turn (translator stub). */
export function perturbationFromTurn(turn: Turn | null): Perturbation {
  if (!turn) return { name: "stillness", intensity: 0 };
  // Intensity fixed for P5-3 determinism; real Translator lands later.
  return {
    name: `medium:${turn.mediumId}`,
    intensity: 0.65,
  };
}

/**
 * Orchestrator: open a Turn from the queue head when Ray has none.
 * When an entry store is provided, snapshot pre-entry LifeState for DeathKeeper.
 */
export function createOrchestratorNode(store?: EntryCheckpointStore | null) {
  return function orchestratorNode(
    state: LifeGraphState,
  ): Partial<LifeGraphState> {
    if (state.turn) return {};
    const head = state.queue[0];
    if (!head) return {};

    const checkpointId = store
      ? store.save(cloneLifeState({ ...state, turn: null }))
      : "turn-enter";

    const turn: Turn = {
      mediumId: head,
      enteredAt: "1970-01-01T00:00:00.000Z",
      checkpointId,
      day: 1,
      novelty: [],
    };
    return { turn };
  };
}

/** Default orchestrator without an entry store (empty / unit graphs). */
export const orchestratorNode = createOrchestratorNode(null);

/** DeathKeeper graph node — rolls back on vitality/coherence collapse. */
export function createDeathKeeperNode(store?: EntryCheckpointStore | null) {
  return function deathKeeperNode(
    state: LifeGraphState,
  ): Partial<LifeGraphState> {
    const result = applyDeathKeeper(state, store ?? null);
    if (!result.died) return {};
    const next = result.state;
    return {
      body: next.body,
      genome: next.genome,
      turn: next.turn,
      queue: next.queue,
      deaths: next.deaths,
    };
  };
}

export const deathKeeperNode = createDeathKeeperNode(null);

/**
 * Turn guide (P5-4): stay / leave from novelty stagnation or week cap.
 * Novelty samples are read from `Turn.novelty` (inject in tests; Surveyor later).
 */
export function turnGuideNode(state: LifeGraphState): Partial<LifeGraphState> {
  const decision = decideTurnGuide(state);
  if (decision.action === "idle") return {};
  return {
    turn: decision.turn,
    queue: decision.queue,
  };
}

/** Surveyor stub — SignalMap not on LifeState yet; no-op. */
export function surveyorNode(_state: LifeGraphState): Partial<LifeGraphState> {
  return {};
}

/** Translator stub — perturbation derived in interaction from Turn. */
export function translatorNode(_state: LifeGraphState): Partial<LifeGraphState> {
  return {};
}

/**
 * Interaction: mock CellGemma → GeneShift[] → apply to inner strand.
 * No GPU / network.
 */
export async function interactionNode(
  state: LifeGraphState,
): Promise<Partial<LifeGraphState>> {
  const perturbation = perturbationFromTurn(state.turn);
  if (perturbation.intensity <= 0) return {};

  const engine = createMockEngine({ id: "heartbeat-mock" });
  const shifts = await engine.respond(state.genome, perturbation);
  if (shifts.length === 0) return {};

  const genome = applyGeneShiftsToGenome(state.genome, shifts);
  return { genome };
}

/**
 * Self: one seeded slow-clock step on Body (membrane tendencies).
 * Seed folds turn + deaths so repeats are deterministic.
 */
export function selfNode(state: LifeGraphState): Partial<LifeGraphState> {
  const seed = [
    "heartbeat",
    state.turn?.mediumId ?? "none",
    String(state.turn?.day ?? 0),
    String(state.deaths),
    state.genome.inner.genes.slice(0, 8).join(","),
  ].join("|");

  const body = advanceBodyOnce(state.body, seed);
  return { body };
}

function advanceBodyOnce(body: Body, seed: string): Body {
  const self = createSelfState({ seed });
  const b = self.body;
  b.age = body.age;
  b.vitality = body.vitality;
  b.warmth = body.warmth;
  b.tension = body.tension;
  b.curiosity = body.curiosity;
  b.coherence = body.coherence;
  b.hue = body.hue;
  b.scale = body.scale;
  b.x = body.x;
  b.y = body.y;
  b.vx = body.vx;
  b.vy = body.vy;
  b.form = [...body.form];

  step(self, HEARTBEAT_DT, self.rng!);
  return {
    ...self.body,
    form: [...self.body.form],
  };
}

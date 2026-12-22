import { applyGeneShiftsToGenome } from "../engines/gene-shifts";
import { GpuBudget, type QuietDayReason } from "../engines/gpu-budget";
import { createMockEngine } from "../engines/mock";
import {
  respondWithBudget,
  type BudgetedContactQuiet,
} from "../engines/respond-with-budget";
import type { InteractionEngine, Perturbation } from "../engines/types";
import { createSelfState, step } from "../self/step";
import type { Body } from "../self/types";
import {
  recordContactMetrics,
  type ContactMetrics,
} from "./contact-metrics";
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

export type OrchestratorNodeOptions = {
  /** Clock used for `Turn.enteredAt` ISO-8601 timestamps (defaults to `() => new Date()`). */
  now?: () => Date;
};

/**
 * Orchestrator: open a Turn from the queue head when Ray has none.
 * When an entry store is provided, snapshot pre-entry LifeState for DeathKeeper.
 */
export function createOrchestratorNode(
  store?: EntryCheckpointStore | null,
  options: OrchestratorNodeOptions = {},
) {
  const now = options.now ?? (() => new Date());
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
      enteredAt: now().toISOString(),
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

export type InteractionNodeOptions = {
  /** Default: deterministic mock (offline heartbeats). */
  engine?: InteractionEngine;
  /** Shared daily GPU budget; when omitted, a fresh uncapped budget is used. */
  budget?: GpuBudget;
  /** Extra Contact attempts after first failure (default 1). */
  retries?: number;
  /**
   * Force quiet day without calling the engine
   * (`true` → `space_error`, or an explicit QuietDayReason).
   */
  forceQuiet?: boolean | QuietDayReason;
  /** Observer hook when inner Contact is skipped (P6-6). */
  onQuiet?: (quiet: BudgetedContactQuiet, mediumId: string | null) => void;
  /** Observer hook for every Contact / quiet attempt (P9-2 metrics). */
  onContact?: (metrics: ContactMetrics) => void;
};

function resolveForceQuiet(
  force: boolean | QuietDayReason | undefined,
): QuietDayReason | null {
  if (force === undefined || force === false) return null;
  if (force === true) return "space_error";
  return force;
}

/** Env override: RAY_FORCE_QUIET=1|quota|space_error|config|timeout */
export function forceQuietFromEnv(
  env: Record<string, string | undefined> = process.env,
): QuietDayReason | null {
  const raw = env.RAY_FORCE_QUIET?.trim().toLowerCase();
  if (!raw) return null;
  if (raw === "1" || raw === "true" || raw === "yes") return "space_error";
  if (
    raw === "quota" ||
    raw === "space_error" ||
    raw === "config" ||
    raw === "timeout"
  ) {
    return raw;
  }
  return "space_error";
}

function budgetSnapshot(budget: GpuBudget): ContactMetrics["budget"] {
  const snap = budget.toSnapshot();
  return {
    dayKey: snap.dayKey,
    spentSec: snap.spentSec,
    remainingSec: Math.max(0, snap.capSec - snap.spentSec),
    capSec: snap.capSec,
  };
}

async function emitContactMetrics(
  options: InteractionNodeOptions,
  metrics: ContactMetrics,
): Promise<void> {
  options.onContact?.(metrics);
  await recordContactMetrics(metrics);
}

/**
 * Interaction: budgeted CellGemma (or mock) → GeneShift[] → inner strand.
 * On quiet day: no GeneShift; outer/self still run downstream.
 * Emits Contact metrics for Langfuse (P9-2) on every attempt.
 */
export function createInteractionNode(options: InteractionNodeOptions = {}) {
  const engine = options.engine ?? createMockEngine({ id: "heartbeat-mock" });
  const retries = options.retries ?? 1;

  return async function interactionNode(
    state: LifeGraphState,
  ): Promise<Partial<LifeGraphState>> {
    const perturbation = perturbationFromTurn(state.turn);
    if (perturbation.intensity <= 0) return {};

    const mediumId = state.turn?.mediumId ?? null;
    const forced =
      resolveForceQuiet(options.forceQuiet) ?? forceQuietFromEnv();
    if (forced) {
      const quiet: BudgetedContactQuiet = {
        ok: false,
        quiet: forced,
        detail: "forced quiet day",
        attempts: 0,
        spentSec: 0,
      };
      options.onQuiet?.(quiet, mediumId);
      await emitContactMetrics(options, {
        mediumId,
        wallMs: 0,
        spentSec: 0,
        attempts: 0,
        ok: false,
        quiet: forced,
        detail: quiet.detail,
      });
      return {};
    }

    const budget =
      options.budget ??
      new GpuBudget({
        // Offline mock path: effectively unlimited so gene shifts still apply.
        capSec: 1_000_000,
        reserveSec: 60,
      });

    const t0 = Date.now();
    const result = await respondWithBudget(
      engine,
      state.genome,
      perturbation,
      budget,
      { retries },
    );
    const wallMs = Math.max(0, Date.now() - t0);
    const budgetMeta = budgetSnapshot(budget);

    if (!result.ok) {
      options.onQuiet?.(result, mediumId);
      await emitContactMetrics(options, {
        mediumId,
        wallMs,
        spentSec: result.spentSec,
        attempts: result.attempts,
        ok: false,
        quiet: result.quiet,
        detail: result.detail,
        budget: budgetMeta,
      });
      return {};
    }

    await emitContactMetrics(options, {
      mediumId,
      wallMs,
      spentSec: result.spentSec,
      attempts: result.attempts,
      ok: true,
      budget: budgetMeta,
    });

    if (result.shifts.length === 0) return {};

    const genome = applyGeneShiftsToGenome(state.genome, result.shifts, {
      maxGenes: 200,
    });
    return { genome };
  };
}

/** Default interaction node (mock engine, unlimited budget). */
export const interactionNode = createInteractionNode();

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

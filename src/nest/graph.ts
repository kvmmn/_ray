import {
  Annotation,
  END,
  START,
  StateGraph,
  type BaseCheckpointSaver,
} from "@langchain/langgraph";
import type { Genome } from "../genome/types";
import type { Body } from "../self/types";
import type { GpuBudget, QuietDayReason } from "../engines/gpu-budget";
import type { InteractionEngine } from "../engines/types";
import type { EntryCheckpointStore } from "./entry-checkpoints";
import { hydrateLifeState } from "./hydrate";
import { lifeThreadConfig } from "./checkpointer";
import { createLifeState } from "./state";
import type { LifeState, Turn } from "./types";

/** Last-write-wins channel helpers for LifeState fields. */
function replace<T>(left: T, right: T | undefined): T {
  return right === undefined ? left : right;
}

/**
 * LangGraph annotation matching `LifeState` (§2.1).
 * Reducers are replace-style; nodes return partial updates.
 */
export const LifeStateAnnotation = Annotation.Root({
  body: Annotation<Body>({
    reducer: replace,
    default: () => createLifeState().body,
  }),
  genome: Annotation<Genome>({
    reducer: replace,
    default: () => createLifeState().genome,
  }),
  turn: Annotation<Turn | null>({
    reducer: replace,
    default: () => null,
  }),
  queue: Annotation<string[]>({
    reducer: replace,
    default: () => [],
  }),
  deaths: Annotation<number>({
    reducer: replace,
    default: () => 0,
  }),
});

export type LifeGraphState = typeof LifeStateAnnotation.State;

/** No-op nest node — proves the empty life graph compiles and runs (P5-1). */
export function nestIdentity(_state: LifeGraphState): Partial<LifeGraphState> {
  return {};
}

export type CreateLifeGraphOptions = {
  /** When set, each node writes a SQLite (or other) checkpoint. */
  checkpointer?: BaseCheckpointSaver;
  /**
   * Pre-Medium-entry snapshots for DeathKeeper rollback (P5-5).
   * Heartbeat graphs create a memory store when omitted.
   */
  entryStore?: EntryCheckpointStore;
  /** Budgeted Contact / quiet-day wiring (P6-6). */
  interaction?: {
    engine?: InteractionEngine;
    budget?: GpuBudget;
    retries?: number;
    forceQuiet?: boolean | QuietDayReason;
  };
  /** Filled by heartbeat when Contact falls back to quiet day. */
  quietSink?: Array<{
    reason: QuietDayReason;
    mediumId: string | null;
    detail?: string;
    attempts?: number;
  }>;
};

/** Empty nest graph from P5-1 (identity only). Prefer `createHeartbeatGraph` for life. */
export function createEmptyLifeGraph(options: CreateLifeGraphOptions = {}) {
  const builder = new StateGraph(LifeStateAnnotation)
    .addNode("nest", nestIdentity)
    .addEdge(START, "nest")
    .addEdge("nest", END);
  return options.checkpointer
    ? builder.compile({ checkpointer: options.checkpointer })
    : builder.compile();
}

export type EmptyLifeGraph = ReturnType<typeof createEmptyLifeGraph>;

function toLifeState(result: LifeGraphState): LifeState {
  return hydrateLifeState(result);
}

/** Invoke the empty graph once with a LifeState seed. */
export async function runEmptyLifeGraph(
  seed: LifeState = createLifeState(),
  options: CreateLifeGraphOptions & { threadId?: string } = {},
): Promise<LifeState> {
  const graph = createEmptyLifeGraph(options);
  const result = options.threadId
    ? await graph.invoke(seed, lifeThreadConfig(options.threadId))
    : await graph.invoke(seed);
  return toLifeState(result);
}

/** Load the latest checkpointed LifeState for a thread (P5-2). */
export async function loadLifeThread(
  checkpointer: BaseCheckpointSaver,
  threadId: string,
): Promise<LifeState | null> {
  const graph = createEmptyLifeGraph({ checkpointer });
  const snap = await graph.getState(lifeThreadConfig(threadId));
  if (!snap.values || Object.keys(snap.values).length === 0) return null;
  return hydrateLifeState(snap.values);
}

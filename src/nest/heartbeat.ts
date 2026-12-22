import type { Callbacks } from "@langchain/core/callbacks/manager";
import { END, START, StateGraph } from "@langchain/langgraph";
import type { JsonlArchivist } from "../archive/archivist";
import { lifeThreadConfig } from "./checkpointer";
import { MemoryEntryCheckpointStore } from "./entry-checkpoints";
import {
  LifeStateAnnotation,
  type CreateLifeGraphOptions,
  type LifeGraphState,
} from "./graph";
import { hydrateLifeState } from "./hydrate";
import { createDayTraceCallbacks } from "./langfuse";
import {
  createDeathKeeperNode,
  createInteractionNode,
  createOrchestratorNode,
  selfNode,
  surveyorNode,
  translatorNode,
  turnGuideNode,
} from "./nodes";
import { cloneLifeState, createLifeState } from "./state";
import type { LifeState } from "./types";

export type CreateHeartbeatGraphOptions = CreateLifeGraphOptions & {
  /** Clock used for `Turn.enteredAt` ISO-8601 timestamps (defaults to `() => new Date()`). */
  now?: () => Date;
};

/**
 * Full mock heartbeat (P5-3…P5-5 / P6-6):
 * START → orchestrator → turn_guide → surveyor → translator → interaction → self → death_keeper → END
 */
export function createHeartbeatGraph(
  options: CreateHeartbeatGraphOptions = {},
) {
  const entryStore =
    options.entryStore ?? new MemoryEntryCheckpointStore();
  const orchestrator = createOrchestratorNode(entryStore, { now: options.now });
  const deathKeeper = createDeathKeeperNode(entryStore);
  const quietSink = options.quietSink ?? [];

  const interaction = createInteractionNode({
    engine: options.interaction?.engine,
    budget: options.interaction?.budget,
    retries: options.interaction?.retries,
    forceQuiet: options.interaction?.forceQuiet,
    onQuiet: (quiet, mediumId) => {
      quietSink.push({
        reason: quiet.quiet,
        mediumId,
        detail: quiet.detail,
        attempts: quiet.attempts,
      });
    },
  });

  const builder = new StateGraph(LifeStateAnnotation)
    .addNode("orchestrator", orchestrator)
    .addNode("turn_guide", turnGuideNode)
    .addNode("surveyor", surveyorNode)
    .addNode("translator", translatorNode)
    .addNode("interaction", interaction)
    .addNode("self", selfNode)
    .addNode("death_keeper", deathKeeper)
    .addEdge(START, "orchestrator")
    .addEdge("orchestrator", "turn_guide")
    .addEdge("turn_guide", "surveyor")
    .addEdge("surveyor", "translator")
    .addEdge("translator", "interaction")
    .addEdge("interaction", "self")
    .addEdge("self", "death_keeper")
    .addEdge("death_keeper", END);

  return options.checkpointer
    ? builder.compile({ checkpointer: options.checkpointer })
    : builder.compile();
}

export type HeartbeatGraph = ReturnType<typeof createHeartbeatGraph>;

export type QuietDayNote = {
  reason: import("../engines/gpu-budget").QuietDayReason;
  mediumId: string | null;
  detail?: string;
  attempts?: number;
};

export type RunHeartbeatOptions = CreateHeartbeatGraphOptions & {
  threadId?: string;
  /** When set, append JSONL facts for this beat (P5-6). */
  archivist?: JsonlArchivist;
  /** Collect quiet-day notes from this beat (also used internally). */
  quietSink?: QuietDayNote[];
  /** Extra LangChain callbacks (tests / callers). */
  callbacks?: Callbacks;
  /**
   * Langfuse tracing for this beat (P9-1).
   * `false` disables; `true`/omit follows env; object sets session/tags.
   */
  langfuse?: boolean | { sessionId?: string; tags?: string[] };
};

/** One deterministic mock heartbeat advancing genome + body. */
export async function runHeartbeat(
  seed: LifeState = createLifeState(),
  options: RunHeartbeatOptions = {},
): Promise<LifeState> {
  const before = cloneLifeState(seed);
  const quietSink: QuietDayNote[] = options.quietSink ?? [];
  const graph = createHeartbeatGraph({ ...options, quietSink });

  const langfuseOpt =
    options.langfuse === false
      ? { enabled: false as const }
      : options.langfuse === true
        ? { enabled: true as const }
        : options.langfuse === undefined
          ? {}
          : { enabled: true as const, ...options.langfuse };

  const { callbacks } = await createDayTraceCallbacks({
    ...langfuseOpt,
    sessionId:
      (typeof options.langfuse === "object" && options.langfuse.sessionId) ||
      options.threadId ||
      "ray-beat",
    callbacks: options.callbacks,
  });

  const config =
    options.threadId || callbacks.length > 0
      ? {
          ...(options.threadId ? lifeThreadConfig(options.threadId) : {}),
          ...(callbacks.length > 0 ? { callbacks } : {}),
        }
      : undefined;

  const result: LifeGraphState = config
    ? await graph.invoke(seed, config)
    : await graph.invoke(seed);
  const after = hydrateLifeState(result);
  options.archivist?.recordHeartbeat(before, after);
  for (const note of quietSink) {
    options.archivist?.recordQuietDay(note);
  }
  return after;
}

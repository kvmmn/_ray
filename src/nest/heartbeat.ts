import { END, START, StateGraph } from "@langchain/langgraph";
import { lifeThreadConfig } from "./checkpointer";
import { MemoryEntryCheckpointStore } from "./entry-checkpoints";
import {
  LifeStateAnnotation,
  type CreateLifeGraphOptions,
  type LifeGraphState,
} from "./graph";
import { hydrateLifeState } from "./hydrate";
import {
  createDeathKeeperNode,
  createOrchestratorNode,
  interactionNode,
  selfNode,
  surveyorNode,
  translatorNode,
  turnGuideNode,
} from "./nodes";
import { createLifeState } from "./state";
import type { LifeState } from "./types";

/**
 * Full mock heartbeat (P5-3…P5-5):
 * START → orchestrator → turn_guide → surveyor → translator → interaction → self → death_keeper → END
 */
export function createHeartbeatGraph(options: CreateLifeGraphOptions = {}) {
  const entryStore =
    options.entryStore ?? new MemoryEntryCheckpointStore();
  const orchestrator = createOrchestratorNode(entryStore);
  const deathKeeper = createDeathKeeperNode(entryStore);

  const builder = new StateGraph(LifeStateAnnotation)
    .addNode("orchestrator", orchestrator)
    .addNode("turn_guide", turnGuideNode)
    .addNode("surveyor", surveyorNode)
    .addNode("translator", translatorNode)
    .addNode("interaction", interactionNode)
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

/** One deterministic mock heartbeat advancing genome + body. */
export async function runHeartbeat(
  seed: LifeState = createLifeState(),
  options: CreateLifeGraphOptions & { threadId?: string } = {},
): Promise<LifeState> {
  const graph = createHeartbeatGraph(options);
  const result: LifeGraphState = options.threadId
    ? await graph.invoke(seed, lifeThreadConfig(options.threadId))
    : await graph.invoke(seed);
  return hydrateLifeState(result);
}

import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import type { Genome } from "../genome/types";
import type { Body } from "../self/types";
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

/** Build and compile the minimal life graph (START → nest → END). */
export function createLifeGraph() {
  return new StateGraph(LifeStateAnnotation)
    .addNode("nest", nestIdentity)
    .addEdge(START, "nest")
    .addEdge("nest", END)
    .compile();
}

export type LifeGraph = ReturnType<typeof createLifeGraph>;

/** Invoke the empty graph once with a LifeState seed. */
export async function runEmptyLifeGraph(
  seed: LifeState = createLifeState(),
): Promise<LifeState> {
  const graph = createLifeGraph();
  const result = await graph.invoke(seed);
  return {
    body: result.body,
    genome: result.genome,
    turn: result.turn,
    queue: result.queue,
    deaths: result.deaths,
  };
}

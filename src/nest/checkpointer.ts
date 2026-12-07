import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";

/**
 * Planned path on the `life` branch once P6-1 lands.
 * Tests should use a temp file instead.
 */
export const LIFE_CHECKPOINT_RELPATH = "state/life-checkpoints.sqlite";

/** Open a file-backed LangGraph SQLite checkpointer. */
export function openLifeCheckpointer(dbPath: string): SqliteSaver {
  if (!dbPath.trim()) {
    throw new RangeError("dbPath must be a non-empty SQLite path");
  }
  return SqliteSaver.fromConnString(dbPath);
}

/** RunnableConfig fragment for one Ray life thread. */
export function lifeThreadConfig(threadId: string): {
  configurable: { thread_id: string };
} {
  if (!threadId.trim()) {
    throw new RangeError("threadId must be non-empty");
  }
  return { configurable: { thread_id: threadId } };
}

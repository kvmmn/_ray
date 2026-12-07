import { cloneLifeState } from "./state";
import type { LifeState } from "./types";

/** Snapshot taken just before Ray enters a Medium (DeathKeeper rollback target). */
export type EntryCheckpointStore = {
  save(preEntry: LifeState): string;
  load(checkpointId: string): LifeState | null;
};

function newCheckpointId(): string {
  return `entry-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** In-memory store for one process / one graph run (P5-5). */
export class MemoryEntryCheckpointStore implements EntryCheckpointStore {
  private readonly map = new Map<string, LifeState>();

  save(preEntry: LifeState): string {
    const id = newCheckpointId();
    this.map.set(id, cloneLifeState(preEntry));
    return id;
  }

  load(checkpointId: string): LifeState | null {
    const snap = this.map.get(checkpointId);
    return snap ? cloneLifeState(snap) : null;
  }
}

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  cloneLifeState,
  lifeStateFromSnapshot,
  lifeStateToSnapshot,
  type LifeStateSnapshot,
} from "./state";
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

/**
 * Persistent JSON-backed store for pre-Medium-entry checkpoints across days (R1-1).
 * Reads/writes `{ [id]: LifeStateSnapshot }` to disk.
 */
export class FileEntryCheckpointStore implements EntryCheckpointStore {
  readonly filePath: string;

  constructor(filePath: string) {
    if (!filePath.trim()) {
      throw new RangeError("FileEntryCheckpointStore filePath must be non-empty");
    }
    this.filePath = filePath;
  }

  private readAll(): Record<string, LifeStateSnapshot> {
    if (!existsSync(this.filePath)) return {};
    const raw = readFileSync(this.filePath, "utf8").trim();
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new RangeError(
        `invalid entry checkpoints JSON in ${this.filePath}`,
      );
    }
    return parsed as Record<string, LifeStateSnapshot>;
  }

  private writeAll(map: Record<string, LifeStateSnapshot>): void {
    const dir = dirname(this.filePath);
    mkdirSync(dir, { recursive: true });
    writeFileSync(this.filePath, `${JSON.stringify(map, null, 2)}\n`);
  }

  save(preEntry: LifeState): string {
    const map = this.readAll();
    const id = newCheckpointId();
    map[id] = lifeStateToSnapshot(preEntry);
    this.writeAll(map);
    return id;
  }

  load(checkpointId: string): LifeState | null {
    const map = this.readAll();
    const snap = map[checkpointId];
    return snap ? lifeStateFromSnapshot(snap) : null;
  }
}

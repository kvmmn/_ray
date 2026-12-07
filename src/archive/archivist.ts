import { join } from "node:path";
import type { LifeState } from "../nest/types";
import {
  appendJsonl,
  emptyLineageIndex,
  foldLineage,
  readJsonl,
  readLineageIndex,
  writeLineageIndex,
} from "./jsonl";
import { eventsFromHeartbeatDiff } from "./record";
import type { QuietDayReason } from "../engines/gpu-budget";
import type { ArchiveEvent, LineageIndex, QuietDayArchiveEvent } from "./types";

export type JsonlArchivistOptions = {
  /** Directory that will hold `events.jsonl` + `lineage.json`. */
  dir: string;
  eventsFileName?: string;
  lineageFileName?: string;
};

/**
 * Append-only Archivist (P5-6): JSONL events + a small lineage index.
 */
export class JsonlArchivist {
  readonly eventsPath: string;
  readonly lineagePath: string;
  private lineage: LineageIndex;

  constructor(options: JsonlArchivistOptions) {
    const eventsName = options.eventsFileName ?? "events.jsonl";
    const lineageName = options.lineageFileName ?? "lineage.json";
    this.eventsPath = join(options.dir, eventsName);
    this.lineagePath = join(options.dir, lineageName);
    this.lineage =
      readLineageIndex(this.lineagePath) ?? emptyLineageIndex();
  }

  /** Append one event and refresh lineage. */
  append(event: ArchiveEvent): void {
    appendJsonl(this.eventsPath, event);
    this.lineage = foldLineage(this.lineage, event);
    writeLineageIndex(this.lineagePath, this.lineage);
  }

  /** Record a completed heartbeat by diffing LifeState. */
  recordHeartbeat(before: LifeState, after: LifeState): ArchiveEvent[] {
    const events = eventsFromHeartbeatDiff(before, after);
    for (const event of events) this.append(event);
    return events;
  }

  /** Record that inner Contact fell back to quiet day (P6-6). */
  recordQuietDay(input: {
    reason: QuietDayReason;
    mediumId?: string | null;
    detail?: string;
    attempts?: number;
  }): QuietDayArchiveEvent {
    const event: QuietDayArchiveEvent = {
      id: `quiet_day-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      at: new Date().toISOString(),
      kind: "quiet_day",
      reason: input.reason,
      mediumId: input.mediumId ?? null,
      ...(input.detail ? { detail: input.detail } : {}),
      ...(input.attempts !== undefined ? { attempts: input.attempts } : {}),
    };
    this.append(event);
    return event;
  }

  readEvents(): ArchiveEvent[] {
    return readJsonl(this.eventsPath);
  }

  getLineage(): LineageIndex {
    return { ...this.lineage, kinds: { ...this.lineage.kinds } };
  }
}

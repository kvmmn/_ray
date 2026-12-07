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
import type { ArchiveEvent, LineageIndex } from "./types";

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

  readEvents(): ArchiveEvent[] {
    return readJsonl(this.eventsPath);
  }

  getLineage(): LineageIndex {
    return { ...this.lineage, kinds: { ...this.lineage.kinds } };
  }
}

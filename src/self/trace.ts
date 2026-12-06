import type { TraceEntry } from "./types";

const MAX_TRACE = 48;

export function createTrace(now: () => number = () => performance.now()) {
  const entries: TraceEntry[] = [];
  const listeners = new Set<(entry: TraceEntry, all: TraceEntry[]) => void>();

  return {
    list(): TraceEntry[] {
      return entries;
    },
    push(note: string, source = "ray"): TraceEntry {
      const entry: TraceEntry = { at: now(), note, source };
      entries.unshift(entry);
      if (entries.length > MAX_TRACE) entries.length = MAX_TRACE;
      for (const listen of listeners) listen(entry, entries);
      return entry;
    },
    subscribe(listener: (entry: TraceEntry, all: TraceEntry[]) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type Trace = ReturnType<typeof createTrace>;

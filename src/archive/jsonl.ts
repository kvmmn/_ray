import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";
import type { ArchiveEvent, LineageIndex } from "./types";

export function ensureParentDir(filePath: string): void {
  const dir = dirname(filePath);
  if (dir && dir !== "." && !existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

export function appendJsonl(filePath: string, event: ArchiveEvent): void {
  ensureParentDir(filePath);
  appendFileSync(filePath, `${JSON.stringify(event)}\n`);
}

export function readJsonl(filePath: string): ArchiveEvent[] {
  if (!existsSync(filePath)) return [];
  const raw = readFileSync(filePath, "utf8");
  const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.map((line) => JSON.parse(line) as ArchiveEvent);
}

export function writeLineageIndex(filePath: string, index: LineageIndex): void {
  ensureParentDir(filePath);
  writeFileSync(filePath, `${JSON.stringify(index, null, 2)}\n`);
}

export function readLineageIndex(filePath: string): LineageIndex | null {
  if (!existsSync(filePath)) return null;
  return JSON.parse(readFileSync(filePath, "utf8")) as LineageIndex;
}

export function emptyLineageIndex(): LineageIndex {
  return {
    eventCount: 0,
    deaths: 0,
    lastEventId: null,
    kinds: {},
  };
}

export function foldLineage(
  index: LineageIndex,
  event: ArchiveEvent,
): LineageIndex {
  const kinds = { ...index.kinds };
  kinds[event.kind] = (kinds[event.kind] ?? 0) + 1;
  return {
    eventCount: index.eventCount + 1,
    deaths:
      event.kind === "death"
        ? Math.max(index.deaths, event.deaths)
        : index.deaths,
    lastEventId: event.id,
    kinds,
  };
}

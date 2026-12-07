import { existsSync } from "node:fs";
import { join } from "node:path";
import { readJsonl } from "../../archive/jsonl";
import type { ArchiveEvent } from "../../archive/types";
import {
  createGeminiObserverModel,
  resolveGeminiApiKey,
} from "./gemini";
import { createMockObserverModel } from "./mock";
import { observeDayFromEvents } from "./observer";
import type { ObserverModel } from "./types";

export type ObserverCliOptions = {
  date: string;
  archiveDir: string;
  outDir: string;
  mock: boolean;
  model?: string;
  help: boolean;
};

export const OBSERVER_USAGE = [
  "Usage: npm run observe-day -- [options]",
  "",
  "Write one Observer journal page from archive events (P7-1).",
  "",
  "Options:",
  "  --date <YYYY-MM-DD>     Day stamp (default: UTC today)",
  "  --archive-dir <path>    Dir with events.jsonl (required)",
  "  --out-dir <path>        Journal output dir (default: <archive>/../journal)",
  "  --mock                  Force mock model (CI / no key)",
  "  --model <id>            Gemini/Gemma model id (default: gemma-3-4b-it)",
  "  -h, --help              Show this help",
  "",
  "Live path needs GEMINI_API_KEY (never commit the value).",
].join("\n");

export function parseObserverArgs(argv: string[]): ObserverCliOptions {
  let date = new Date().toISOString().slice(0, 10);
  let archiveDir = "";
  let outDir = "";
  let mock = false;
  let model: string | undefined;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }
    if (arg === "--date") {
      const raw = argv[++i];
      if (!raw) throw new Error("--date requires YYYY-MM-DD");
      date = raw;
      continue;
    }
    if (arg === "--archive-dir") {
      const raw = argv[++i];
      if (!raw) throw new Error("--archive-dir requires a path");
      archiveDir = raw;
      continue;
    }
    if (arg === "--out-dir") {
      const raw = argv[++i];
      if (!raw) throw new Error("--out-dir requires a path");
      outDir = raw;
      continue;
    }
    if (arg === "--mock") {
      mock = true;
      continue;
    }
    if (arg === "--model") {
      const raw = argv[++i];
      if (!raw) throw new Error("--model requires an id");
      model = raw;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!help && !archiveDir.trim()) {
    throw new Error("--archive-dir is required");
  }

  return { date, archiveDir, outDir, mock, model, help };
}

function loadEvents(archiveDir: string): ArchiveEvent[] {
  const path = join(archiveDir, "events.jsonl");
  if (!existsSync(path)) {
    // Also accept a bare file path for fixtures.
    if (archiveDir.endsWith(".jsonl") && existsSync(archiveDir)) {
      return readJsonl(archiveDir);
    }
    return [];
  }
  return readJsonl(path);
}

export function pickObserverModel(options: {
  mock: boolean;
  model?: string;
}): ObserverModel {
  if (options.mock) return createMockObserverModel();
  const key = resolveGeminiApiKey();
  if (!key) {
    throw new Error(
      "GEMINI_API_KEY unset — pass --mock for offline, or set the secret",
    );
  }
  return createGeminiObserverModel({ apiKey: key, model: options.model });
}

export async function runObserverCli(options: ObserverCliOptions): Promise<{
  path: string;
  modelId: string;
  eventCount: number;
}> {
  const events = loadEvents(options.archiveDir);
  const outDir =
    options.outDir.trim() ||
    join(options.archiveDir, "..", "journal");
  const model = pickObserverModel({
    mock: options.mock,
    model: options.model,
  });
  const { page, path } = await observeDayFromEvents({
    date: options.date,
    events,
    model,
    outDir,
  });
  if (!path) throw new Error("observe-day failed to write page");
  return {
    path,
    modelId: page.modelId,
    eventCount: page.brief.eventCount,
  };
}

export function formatObserverSummary(result: {
  path: string;
  modelId: string;
  eventCount: number;
}): string {
  return (
    `observe-day ok path=${result.path} model=${result.modelId} ` +
    `events=${result.eventCount}`
  );
}

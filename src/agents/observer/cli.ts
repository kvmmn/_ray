import { existsSync } from "node:fs";
import { join } from "node:path";
import { readJsonl } from "../../archive/jsonl";
import type { ArchiveEvent } from "../../archive/types";
import { createAutoObserverModel } from "./auto";
import {
  createGeminiObserverModel,
  resolveGeminiApiKey,
} from "./gemini";
import { createMockObserverModel } from "./mock";
import {
  factCheckJournal,
  formatFactCheckReport,
} from "./factcheck";
import { observeDayFromEvents } from "./observer";
import type { ObserverModel } from "./types";

export type ObserverCliOptions = {
  date: string;
  archiveDir: string;
  outDir: string;
  mock: boolean;
  /** Force fact-only auto journal (P7-5). */
  auto: boolean;
  model?: string;
  /** After writing, verify facts against the archive (P7-2). */
  factcheck: boolean;
  help: boolean;
};

export const OBSERVER_USAGE = [
  "Usage: npm run observe-day -- [options]",
  "",
  "Write one Observer journal page from archive events (P7-1 / P7-5).",
  "",
  "Options:",
  "  --date <YYYY-MM-DD>     Day stamp (default: UTC today)",
  "  --archive-dir <path>    Dir with events.jsonl (required)",
  "  --out-dir <path>        Journal output dir (default: <archive>/../journal)",
  "  --mock                  Force mock model (CI)",
  "  --auto                  Force fact-only auto journal (no LLM)",
  "  --model <id>            Gemini/Gemma model id (default: gemma-3-4b-it)",
  "  --factcheck             Verify page numbers against archive (P7-2)",
  "  -h, --help              Show this help",
  "",
  "If GEMINI_API_KEY is unset and neither --mock nor a forced live path,",
  "the CLI falls back to --auto (P7-5).",
].join("\n");

export function parseObserverArgs(argv: string[]): ObserverCliOptions {
  let date = new Date().toISOString().slice(0, 10);
  let archiveDir = "";
  let outDir = "";
  let mock = false;
  let auto = false;
  let model: string | undefined;
  let factcheck = false;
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
    if (arg === "--auto") {
      auto = true;
      continue;
    }
    if (arg === "--model") {
      const raw = argv[++i];
      if (!raw) throw new Error("--model requires an id");
      model = raw;
      continue;
    }
    if (arg === "--factcheck") {
      factcheck = true;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!help && !archiveDir.trim()) {
    throw new Error("--archive-dir is required");
  }

  return { date, archiveDir, outDir, mock, auto, model, factcheck, help };
}

function loadEvents(archiveDir: string): ArchiveEvent[] {
  const path = join(archiveDir, "events.jsonl");
  if (!existsSync(path)) {
    if (archiveDir.endsWith(".jsonl") && existsSync(archiveDir)) {
      return readJsonl(archiveDir);
    }
    return [];
  }
  return readJsonl(path);
}

/**
 * Resolve Observer model: mock → auto → Gemini key → auto fallback.
 */
export function pickObserverModel(options: {
  mock: boolean;
  auto?: boolean;
  model?: string;
}): ObserverModel {
  if (options.mock) return createMockObserverModel();
  if (options.auto) return createAutoObserverModel();
  const key = resolveGeminiApiKey();
  if (!key) return createAutoObserverModel();
  return createGeminiObserverModel({ apiKey: key, model: options.model });
}

export async function runObserverCli(options: ObserverCliOptions): Promise<{
  path: string;
  techPath?: string;
  modelId: string;
  eventCount: number;
  factcheckOk?: boolean;
  factcheckSummary?: string;
}> {
  const events = loadEvents(options.archiveDir);
  const outDir =
    options.outDir.trim() ||
    join(options.archiveDir, "..", "journal");
  const model = pickObserverModel({
    mock: options.mock,
    auto: options.auto,
    model: options.model,
  });
  const { page, path, techPath } = await observeDayFromEvents({
    date: options.date,
    events,
    model,
    outDir,
  });
  if (!path) throw new Error("observe-day failed to write page");
  const result: {
    path: string;
    techPath?: string;
    modelId: string;
    eventCount: number;
    factcheckOk?: boolean;
    factcheckSummary?: string;
  } = {
    path,
    techPath,
    modelId: page.modelId,
    eventCount: page.brief.eventCount,
  };
  if (options.factcheck) {
    const report = factCheckJournal(page.markdown, page.brief);
    result.factcheckOk = report.ok;
    result.factcheckSummary = formatFactCheckReport(report);
    if (!report.ok) {
      throw new Error(result.factcheckSummary);
    }
  }
  return result;
}

export function formatObserverSummary(result: {
  path: string;
  techPath?: string;
  modelId: string;
  eventCount: number;
  factcheckSummary?: string;
}): string {
  const tech = result.techPath ? ` tech=${result.techPath}` : "";
  const base =
    `observe-day ok path=${result.path}${tech} model=${result.modelId} ` +
    `events=${result.eventCount}`;
  return result.factcheckSummary
    ? `${base}\n${result.factcheckSummary}`
    : base;
}

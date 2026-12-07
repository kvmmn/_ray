import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readJsonl } from "../../archive/jsonl";
import type { ArchiveEvent } from "../../archive/types";
import {
  factCheckJournalAgainstEvents,
  formatFactCheckReport,
  type FactCheckReport,
} from "./factcheck";

export type FactcheckCliOptions = {
  date: string;
  archiveDir: string;
  pagePath: string;
  help: boolean;
};

export const FACTCHECK_USAGE = [
  "Usage: npm run journal-factcheck -- [options]",
  "",
  "Verify journal Markdown numbers against archive events (P7-2).",
  "",
  "Options:",
  "  --date <YYYY-MM-DD>     Day stamp (required)",
  "  --archive-dir <path>    Dir with events.jsonl (required)",
  "  --page <path>           Journal markdown file (default: <archive>/../journal/<date>.md)",
  "  -h, --help              Show this help",
].join("\n");

export function parseFactcheckArgs(argv: string[]): FactcheckCliOptions {
  let date = "";
  let archiveDir = "";
  let pagePath = "";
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
    if (arg === "--page") {
      const raw = argv[++i];
      if (!raw) throw new Error("--page requires a path");
      pagePath = raw;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!help) {
    if (!date.trim()) throw new Error("--date is required");
    if (!archiveDir.trim()) throw new Error("--archive-dir is required");
  }

  return { date, archiveDir, pagePath, help };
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

export function runFactcheckCli(options: FactcheckCliOptions): FactCheckReport {
  const events = loadEvents(options.archiveDir);
  const page =
    options.pagePath.trim() ||
    join(options.archiveDir, "..", "journal", `${options.date}.md`);
  if (!existsSync(page)) {
    throw new Error(`Journal page not found: ${page}`);
  }
  const markdown = new TextDecoder("utf-8").decode(readFileSync(page));
  return factCheckJournalAgainstEvents(markdown, options.date, events);
}

export { formatFactCheckReport };

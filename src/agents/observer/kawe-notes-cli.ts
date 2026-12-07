import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  KAWE_NOTE_AUTHOR_DEFAULT,
  applyKaweNote,
  listKaweNotes,
  type ApplyKaweNoteMode,
} from "./kawe-notes";

export type KaweNotesCliOptions = {
  pagePath: string;
  body: string;
  bodyFile: string;
  author: string;
  at: string;
  mode: ApplyKaweNoteMode;
  dryRun: boolean;
  help: boolean;
};

export const KAWE_NOTES_USAGE = [
  "Usage: npm run kawe-note -- --page <journal.md> [options]",
  "",
  "Add Kawe’s tagged note under ## یادداشت کاوه (P7-4).",
  "",
  "Options:",
  "  --page <path>         Journal Markdown file (required)",
  "  --body <text>         Note text",
  "  --body-file <path>    Read note text from file",
  "  --author <name>       Default: کاوه",
  "  --at <ISO>            Timestamp (default: now UTC)",
  "  --replace             Replace section instead of append",
  "  --dry-run             Print result; do not write",
  "  -h, --help            Show this help",
].join("\n");

export function parseKaweNotesArgs(argv: string[]): KaweNotesCliOptions {
  let pagePath = "";
  let body = "";
  let bodyFile = "";
  let author = KAWE_NOTE_AUTHOR_DEFAULT;
  let at = new Date().toISOString();
  let mode: ApplyKaweNoteMode = "append";
  let dryRun = false;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }
    if (arg === "--page") {
      const raw = argv[++i];
      if (!raw) throw new Error("--page requires a path");
      pagePath = raw;
      continue;
    }
    if (arg === "--body") {
      const raw = argv[++i];
      if (raw === undefined) throw new Error("--body requires text");
      body = raw;
      continue;
    }
    if (arg === "--body-file") {
      const raw = argv[++i];
      if (!raw) throw new Error("--body-file requires a path");
      bodyFile = raw;
      continue;
    }
    if (arg === "--author") {
      const raw = argv[++i];
      if (!raw) throw new Error("--author requires a name");
      author = raw;
      continue;
    }
    if (arg === "--at") {
      const raw = argv[++i];
      if (!raw) throw new Error("--at requires an ISO timestamp");
      at = raw;
      continue;
    }
    if (arg === "--replace") {
      mode = "replace";
      continue;
    }
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!help) {
    if (!pagePath.trim()) throw new Error("--page is required");
    if (!body.trim() && !bodyFile.trim()) {
      throw new Error("--body or --body-file is required");
    }
  }

  return { pagePath, body, bodyFile, author, at, mode, dryRun, help };
}

export function runKaweNotesCli(options: KaweNotesCliOptions): {
  path: string;
  noteCount: number;
  markdown: string;
  dryRun: boolean;
} {
  if (!existsSync(options.pagePath)) {
    throw new Error(`Journal page not found: ${options.pagePath}`);
  }
  let body = options.body;
  if (options.bodyFile.trim()) {
    body = new TextDecoder("utf-8").decode(readFileSync(options.bodyFile));
  }
  const original = new TextDecoder("utf-8").decode(
    readFileSync(options.pagePath),
  );
  const markdown = applyKaweNote(
    original,
    { author: options.author, at: options.at, body },
    options.mode,
  );
  if (!options.dryRun) {
    writeFileSync(options.pagePath, markdown);
  }
  return {
    path: options.pagePath,
    noteCount: listKaweNotes(markdown).length,
    markdown,
    dryRun: options.dryRun,
  };
}

export function formatKaweNotesSummary(result: {
  path: string;
  noteCount: number;
  dryRun: boolean;
}): string {
  const mode = result.dryRun ? "dry-run" : "ok";
  return `kawe-note ${mode} path=${result.path} notes=${result.noteCount}`;
}

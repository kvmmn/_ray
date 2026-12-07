import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  KAWE_REACTION_AUTHOR_DEFAULT,
  appendKaweReaction,
  applyKaweReactionToSheet,
  normalizeKaweReaction,
  readKaweReactions,
  searchKaweReactions,
  type KaweReaction,
  type SearchKaweReactionsQuery,
} from "./kawe-reaction";
import { weekEndingOn } from "./weekly-sheet";

export type KaweReactionCliOptions = {
  mode: "add" | "search";
  storePath: string;
  sheetPath?: string;
  score?: number;
  note: string;
  noteFile: string;
  labels: string[];
  weekStart?: string;
  weekEnd: string;
  author: string;
  authorSet: boolean;
  at: string;
  embed: boolean;
  labelQuery: string[];
  minScore?: number;
  maxScore?: number;
  dryRun: boolean;
  help: boolean;
};

export const KAWE_REACTION_USAGE = [
  "Usage:",
  "  npm run kawe-react -- add --end <YYYY-MM-DD> --score <1-5> [options]",
  "  npm run kawe-react -- search [--label <tag>] [--min-score N] [options]",
  "",
  "Store Kawe’s weekly-sheet score + labels (P9-4). Append-only JSONL.",
  "",
  "add options:",
  "  --end <date>           Week end (UTC); start defaults to end−6",
  "  --start <date>         Week start",
  "  --score <1-5>          Required aesthetic score",
  "  --label <tag>          Repeatable searchable label",
  "  --note <text>          Optional note",
  "  --note-file <path>     Note from file",
  "  --sheet <path>         Weekly sheet Markdown to link / embed",
  "  --store <path>         reactions.jsonl (default: beside --sheet or ./reactions.jsonl)",
  "  --author <name>        Default: کاوه",
  "  --at <ISO>             Timestamp",
  "  --no-embed             Do not write a block into --sheet",
  "  --dry-run              Print; do not write",
  "",
  "search options:",
  "  --store <path>         reactions.jsonl (required unless default)",
  "  --label <tag>          Match labels (repeatable; AND)",
  "  --min-score / --max-score",
  "  --start / --end        Exact week match",
  "  --sheet <path>         Exact sheet path match",
  "  -h, --help",
].join("\n");

function takeValue(argv: string[], i: number, flag: string): [string, number] {
  const raw = argv[i + 1];
  if (raw === undefined) throw new Error(`${flag} requires a value`);
  return [raw, i + 1];
}

export function parseKaweReactionArgs(argv: string[]): KaweReactionCliOptions {
  let mode: "add" | "search" = "add";
  let storePath = "";
  let sheetPath: string | undefined;
  let score: number | undefined;
  let note = "";
  let noteFile = "";
  const labels: string[] = [];
  let weekStart: string | undefined;
  let weekEnd = "";
  let author = KAWE_REACTION_AUTHOR_DEFAULT;
  let authorSet = false;
  let at = new Date().toISOString();
  let embed = true;
  const labelQuery: string[] = [];
  let minScore: number | undefined;
  let maxScore: number | undefined;
  let dryRun = false;
  let help = false;

  if (argv[0] === "add" || argv[0] === "search") {
    mode = argv[0];
    argv = argv.slice(1);
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (arg === "--no-embed") {
      embed = false;
      continue;
    }
    if (arg === "--store") {
      [storePath, i] = takeValue(argv, i, arg);
      continue;
    }
    if (arg === "--sheet") {
      [sheetPath, i] = takeValue(argv, i, arg);
      continue;
    }
    if (arg === "--score") {
      const [raw, ni] = takeValue(argv, i, arg);
      i = ni;
      score = Number(raw);
      continue;
    }
    if (arg === "--note") {
      [note, i] = takeValue(argv, i, arg);
      continue;
    }
    if (arg === "--note-file") {
      [noteFile, i] = takeValue(argv, i, arg);
      continue;
    }
    if (arg === "--label") {
      const [raw, ni] = takeValue(argv, i, arg);
      i = ni;
      labels.push(raw);
      labelQuery.push(raw);
      continue;
    }
    if (arg === "--start") {
      [weekStart, i] = takeValue(argv, i, arg);
      continue;
    }
    if (arg === "--end") {
      [weekEnd, i] = takeValue(argv, i, arg);
      continue;
    }
    if (arg === "--author") {
      [author, i] = takeValue(argv, i, arg);
      authorSet = true;
      continue;
    }
    if (arg === "--at") {
      [at, i] = takeValue(argv, i, arg);
      continue;
    }
    if (arg === "--min-score") {
      const [raw, ni] = takeValue(argv, i, arg);
      i = ni;
      minScore = Number(raw);
      continue;
    }
    if (arg === "--max-score") {
      const [raw, ni] = takeValue(argv, i, arg);
      i = ni;
      maxScore = Number(raw);
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!help && mode === "add") {
    if (!weekEnd.trim()) throw new Error("--end is required for add");
    if (score === undefined) throw new Error("--score is required for add");
  }

  if (!storePath.trim()) {
    storePath = sheetPath
      ? sheetPath.replace(/[^/]+$/, "reactions.jsonl")
      : "reactions.jsonl";
  }

  return {
    mode,
    storePath,
    sheetPath,
    score,
    note,
    noteFile,
    labels,
    weekStart,
    weekEnd,
    author,
    authorSet,
    at,
    embed,
    labelQuery,
    minScore,
    maxScore,
    dryRun,
    help,
  };
}

export type KaweReactionCliResult =
  | {
      mode: "add";
      reaction: KaweReaction;
      storePath: string;
      sheetPath?: string;
      dryRun: boolean;
    }
  | {
      mode: "search";
      matches: KaweReaction[];
      storePath: string;
    };

export function runKaweReactionCli(
  options: KaweReactionCliOptions,
): KaweReactionCliResult {
  if (options.mode === "search") {
    const all = readKaweReactions(options.storePath);
    const query: SearchKaweReactionsQuery = {
      labels: options.labelQuery,
      minScore: options.minScore,
      maxScore: options.maxScore,
      weekStart: options.weekStart,
      weekEnd: options.weekEnd || undefined,
      sheet: options.sheetPath,
      author: options.authorSet ? options.author : undefined,
    };
    return {
      mode: "search",
      matches: searchKaweReactions(all, query),
      storePath: options.storePath,
    };
  }

  let note = options.note;
  if (options.noteFile.trim()) {
    note = readFileSync(options.noteFile, "utf8");
  }
  const range = options.weekStart
    ? { start: options.weekStart, end: options.weekEnd }
    : weekEndingOn(options.weekEnd);

  const input = {
    weekStart: range.start,
    weekEnd: range.end,
    score: options.score!,
    note,
    labels: options.labels,
    sheet: options.sheetPath,
    author: options.author,
    at: options.at,
  };

  if (options.dryRun) {
    return {
      mode: "add",
      reaction: normalizeKaweReaction(input),
      storePath: options.storePath,
      sheetPath: options.sheetPath,
      dryRun: true,
    };
  }

  const reaction = appendKaweReaction(options.storePath, input);

  if (options.embed && options.sheetPath) {
    if (!existsSync(options.sheetPath)) {
      throw new Error(`Sheet not found: ${options.sheetPath}`);
    }
    const original = readFileSync(options.sheetPath, "utf8");
    writeFileSync(
      options.sheetPath,
      applyKaweReactionToSheet(original, reaction),
    );
  }

  return {
    mode: "add",
    reaction,
    storePath: options.storePath,
    sheetPath: options.sheetPath,
    dryRun: false,
  };
}

export function formatKaweReactionSummary(result: KaweReactionCliResult): string {
  if (result.mode === "search") {
    return `kawe-react search store=${result.storePath} matches=${result.matches.length}`;
  }
  const r = result.reaction;
  return (
    `kawe-react add id=${r.id} score=${r.score} ` +
    `week=${r.weekStart}…${r.weekEnd} labels=${r.labels.join(",") || "-"} ` +
    `store=${result.storePath}${result.dryRun ? " dry-run" : ""}`
  );
}

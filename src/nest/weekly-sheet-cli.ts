import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  buildWeeklySheet,
  discoverMediaLinks,
  listDatesInclusive,
  loadGpuMetricsJsonl,
  loadJournalSnippets,
  loadWeeklyEvents,
  weekEndingOn,
  type WeeklySheet,
} from "./weekly-sheet";

export type WeeklySheetCliOptions = {
  start?: string;
  end: string;
  eventsPath: string;
  metricsPath?: string;
  journalDir?: string;
  framesDir?: string;
  outPath?: string;
  help: boolean;
};

export const WEEKLY_SHEET_USAGE = [
  "Usage: npm run weekly-sheet -- [options]",
  "",
  "Build Kawe's weekly contact sheet (Persian Markdown) from archive events.",
  "",
  "Options:",
  "  --end <YYYY-MM-DD>       Last day of the week (required unless --help)",
  "  --start <YYYY-MM-DD>     First day (default: end − 6 UTC days)",
  "  --events <path>          events.jsonl file or directory",
  "  --metrics <path>         optional contact-metrics JSONL (GPU seconds)",
  "  --journal-dir <path>     optional journal/*.md for snippets",
  "  --frames-dir <path>      optional frames for still/video links",
  "  --out <path>             write Markdown (default: stdout)",
  "  -h, --help               Show this help",
].join("\n");

export function parseWeeklySheetArgs(argv: string[]): WeeklySheetCliOptions {
  let start: string | undefined;
  let end: string | undefined;
  let eventsPath = "tmp/day";
  let metricsPath: string | undefined;
  let journalDir: string | undefined;
  let framesDir: string | undefined;
  let outPath: string | undefined;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }
    const next = () => {
      const v = argv[++i];
      if (!v) throw new Error(`${arg} requires a value`);
      return v;
    };
    if (arg === "--start") {
      start = next();
      continue;
    }
    if (arg === "--end") {
      end = next();
      continue;
    }
    if (arg === "--events") {
      eventsPath = next();
      continue;
    }
    if (arg === "--metrics") {
      metricsPath = next();
      continue;
    }
    if (arg === "--journal-dir") {
      journalDir = next();
      continue;
    }
    if (arg === "--frames-dir") {
      framesDir = next();
      continue;
    }
    if (arg === "--out") {
      outPath = next();
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!help && !end) {
    throw new Error("--end YYYY-MM-DD is required");
  }

  return {
    start,
    end: end ?? "1970-01-01",
    eventsPath,
    metricsPath,
    journalDir,
    framesDir,
    outPath,
    help,
  };
}

export async function runWeeklySheetCli(
  options: WeeklySheetCliOptions,
): Promise<WeeklySheet> {
  const range = options.start
    ? { start: options.start, end: options.end }
    : weekEndingOn(options.end);
  const dates = listDatesInclusive(range.start, range.end);
  const events = loadWeeklyEvents(options.eventsPath);
  const gpuByDay = options.metricsPath
    ? loadGpuMetricsJsonl(options.metricsPath)
    : undefined;
  const journalSnippets = options.journalDir
    ? loadJournalSnippets(options.journalDir, dates)
    : undefined;
  const mediaLinks = discoverMediaLinks(options.framesDir, dates);

  const sheet = buildWeeklySheet({
    start: range.start,
    end: range.end,
    events,
    gpuByDay,
    journalSnippets,
    mediaLinks,
  });

  if (options.outPath) {
    mkdirSync(dirname(options.outPath), { recursive: true });
    writeFileSync(options.outPath, sheet.markdown);
  }

  return sheet;
}

export function formatWeeklySheetSummary(sheet: WeeklySheet): string {
  const s = sheet.summary;
  return (
    `weekly-sheet ok ${s.start}…${s.end} days=${s.days} ` +
    `contacts=${s.contacts} quiet=${s.quietDays} deaths=${s.deaths} ` +
    `gpuSec=${s.gpuSpentSec}${s.gpuEstimated ? "~" : ""} ` +
    `mediums=${s.mediumIds.join(",") || "-"}`
  );
}

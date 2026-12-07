import { renderDailyFrame, type DailyFrameOptions } from "./daily-frame";

export type DailyFrameCliOptions = {
  mediumId?: string;
  archiveDir?: string;
  outDir: string;
  date?: string;
  useEngine: boolean;
  seed?: string;
  help: boolean;
};

export const DAILY_FRAME_USAGE = [
  "Usage: npm run daily-frame -- [options]",
  "",
  "Renders today's Medium + Ray still into frames/.",
  "",
  "Options:",
  "  --medium <id>         Medium id (default: from archive, else crimson-reef)",
  "  --archive-dir <path>  Day archive with events.jsonl",
  "  --out-dir <path>      Output frames directory (required)",
  "  --date <YYYY-MM-DD>   Stamp for dated PNG (default: UTC today)",
  "  --no-engine           Use committed surface.png only",
  "  --seed <value>        PRNG seed for Ray expression",
  "  -h, --help            Show this help",
].join("\n");

export function parseDailyFrameArgs(argv: string[]): DailyFrameCliOptions {
  let mediumId: string | undefined;
  let archiveDir: string | undefined;
  let outDir = "";
  let date: string | undefined;
  let useEngine = true;
  let seed: string | undefined;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }
    if (arg === "--medium") {
      const raw = argv[++i];
      if (!raw) throw new Error("--medium requires an id");
      mediumId = raw;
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
    if (arg === "--date") {
      const raw = argv[++i];
      if (!raw) throw new Error("--date requires YYYY-MM-DD");
      date = raw;
      continue;
    }
    if (arg === "--no-engine") {
      useEngine = false;
      continue;
    }
    if (arg === "--seed") {
      const raw = argv[++i];
      if (!raw) throw new Error("--seed requires a value");
      seed = raw;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!help && !outDir.trim()) {
    throw new Error("--out-dir is required");
  }

  return { mediumId, archiveDir, outDir, date, useEngine, seed, help };
}

export function runDailyFrameCli(
  options: DailyFrameCliOptions,
): ReturnType<typeof renderDailyFrame> {
  const opts: DailyFrameOptions = {
    mediumId: options.mediumId,
    archiveDir: options.archiveDir,
    outDir: options.outDir,
    date: options.date,
    useEngine: options.useEngine,
    seed: options.seed,
  };
  return renderDailyFrame(opts);
}

export function formatDailyFrameSummary(
  result: ReturnType<typeof renderDailyFrame>,
): string {
  return (
    `daily-frame ok medium=${result.mediumId} ` +
    `${result.width}x${result.height} engine=${result.usedEngine ? 1 : 0} ` +
    `bytes=${result.bytes} out=${result.datedPath}`
  );
}

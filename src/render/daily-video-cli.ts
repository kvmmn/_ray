import { renderDailyVideo, type DailyVideoOptions } from "./daily-video";

export type DailyVideoCliOptions = {
  mediumId?: string;
  archiveDir?: string;
  outDir: string;
  date?: string;
  useEngine: boolean;
  seed?: string;
  fps?: number;
  seconds?: number;
  help: boolean;
};

export const DAILY_VIDEO_USAGE = [
  "Usage: npm run daily-video -- [options]",
  "",
  "Renders a short Medium + Ray mp4 into frames/.",
  "",
  "Options:",
  "  --medium <id>         Medium id (default: from archive, else crimson-reef)",
  "  --archive-dir <path>  Day archive with events.jsonl",
  "  --out-dir <path>      Output frames directory (required)",
  "  --date <YYYY-MM-DD>   Stamp for dated mp4 (default: UTC today)",
  "  --fps <n>             Frames per second (default: 12)",
  "  --seconds <n>         Target duration (default: 4)",
  "  --no-engine           Use committed surface.png only",
  "  --seed <value>        PRNG seed for Ray expression",
  "  -h, --help            Show this help",
].join("\n");

export function parseDailyVideoArgs(argv: string[]): DailyVideoCliOptions {
  let mediumId: string | undefined;
  let archiveDir: string | undefined;
  let outDir = "";
  let date: string | undefined;
  let useEngine = true;
  let seed: string | undefined;
  let fps: number | undefined;
  let seconds: number | undefined;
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
    if (arg === "--fps") {
      const raw = argv[++i];
      if (!raw) throw new Error("--fps requires a value");
      fps = Number(raw);
      continue;
    }
    if (arg === "--seconds") {
      const raw = argv[++i];
      if (!raw) throw new Error("--seconds requires a value");
      seconds = Number(raw);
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

  return {
    mediumId,
    archiveDir,
    outDir,
    date,
    useEngine,
    seed,
    fps,
    seconds,
    help,
  };
}

export function runDailyVideoCli(
  options: DailyVideoCliOptions,
): ReturnType<typeof renderDailyVideo> {
  const opts: DailyVideoOptions = {
    mediumId: options.mediumId,
    archiveDir: options.archiveDir,
    outDir: options.outDir,
    date: options.date,
    useEngine: options.useEngine,
    seed: options.seed,
    fps: options.fps,
    seconds: options.seconds,
  };
  return renderDailyVideo(opts);
}

export function formatDailyVideoSummary(
  result: ReturnType<typeof renderDailyVideo>,
): string {
  return (
    `daily-video ok medium=${result.mediumId} ` +
    `${result.width}x${result.height} frames=${result.frameCount} ` +
    `fps=${result.fps} dur=${result.durationSeconds.toFixed(2)}s ` +
    `luma=${result.meanLuma.toFixed(1)} out=${result.datedPath}`
  );
}

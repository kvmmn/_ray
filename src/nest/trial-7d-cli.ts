import {
  TRIAL_DAYS,
  formatTrialSummary,
  runSevenDayTrial,
  type TrialReport,
} from "./trial-7d";

export type Trial7dCliOptions = {
  trialDir: string;
  beats: number;
  skipGates: boolean;
  help: boolean;
};

export const TRIAL_7D_USAGE = [
  "Usage: npm run trial-7d -- [options]",
  "",
  `Run ${TRIAL_DAYS} consecutive mock days on crimson-reef (P10-1).`,
  "No GPU/network secrets. Writes trial-report.json + trial-report.md.",
  "",
  "Options:",
  "  --trial-dir <path>   Output root (default: tmp/trial-7d)",
  "  --beats <n>          Heartbeats per day (default: 6)",
  "  --skip-gates         Skip body/genome quality gates",
  "  -h, --help           Show this help",
].join("\n");

export function parseTrial7dArgs(argv: string[]): Trial7dCliOptions {
  let trialDir = "tmp/trial-7d";
  let beats = 6;
  let skipGates = false;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }
    if (arg === "--skip-gates") {
      skipGates = true;
      continue;
    }
    if (arg === "--trial-dir") {
      const raw = argv[++i];
      if (!raw) throw new Error("--trial-dir requires a path");
      trialDir = raw;
      continue;
    }
    if (arg === "--beats") {
      const raw = argv[++i];
      if (raw === undefined) throw new Error("--beats requires a value");
      beats = Number(raw);
      if (!Number.isInteger(beats) || beats < 1) {
        throw new Error(`--beats must be a positive integer, got ${raw}`);
      }
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  return { trialDir, beats, skipGates, help };
}

export async function runTrial7dCli(
  options: Trial7dCliOptions,
): Promise<TrialReport> {
  return runSevenDayTrial({
    trialDir: options.trialDir,
    beatsPerDay: options.beats,
    runGates: !options.skipGates,
  });
}

export { formatTrialSummary };

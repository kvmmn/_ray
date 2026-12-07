import {
  loadLifeStateFile,
  runQualityGatesFromLifeState,
  unpublishDailyMedia,
  writeGateReport,
  type QualityGateReport,
} from "./quality-gates";

function resolvePath(path: string): string {
  // Paths are absolutized by scripts/quality-gates.mjs before call.
  return path;
}

export type QualityGatesCliOptions = {
  statePath: string;
  framesDir?: string;
  date?: string;
  reportPath?: string;
  unpublishOnFail: boolean;
  /** Exit 0 even when gates fail (Actions still commit journal marker). */
  allowFail: boolean;
  expectedVideoSeconds?: number;
  help: boolean;
};

export const QUALITY_GATES_USAGE = [
  "Usage: npm run quality-gates -- [options]",
  "",
  "Run daily quality gates on a LifeState snapshot + optional frames/.",
  "",
  "Options:",
  "  --state <path>           life-state.json from npm run day (required)",
  "  --frames-dir <path>      Directory with dated png/mp4",
  "  --date <YYYY-MM-DD>      Media stamp (default: UTC today)",
  "  --report <path>          Write JSON report (e.g. journal/DATE.gates.json)",
  "  --unpublish-on-fail      Delete dated/latest media when gates fail",
  "  --allow-fail             Exit 0 after a failed gate (for life.yml)",
  "  --video-seconds <n>      Expected mp4 duration (default: 4)",
  "  -h, --help               Show this help",
].join("\n");

export function parseQualityGatesArgs(argv: string[]): QualityGatesCliOptions {
  let statePath = "";
  let framesDir: string | undefined;
  let date: string | undefined;
  let reportPath: string | undefined;
  let unpublishOnFail = false;
  let allowFail = false;
  let expectedVideoSeconds: number | undefined;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }
    if (arg === "--state") {
      const raw = argv[++i];
      if (!raw) throw new Error("--state requires a path");
      statePath = raw;
      continue;
    }
    if (arg === "--frames-dir") {
      const raw = argv[++i];
      if (!raw) throw new Error("--frames-dir requires a path");
      framesDir = raw;
      continue;
    }
    if (arg === "--date") {
      const raw = argv[++i];
      if (!raw) throw new Error("--date requires YYYY-MM-DD");
      date = raw;
      continue;
    }
    if (arg === "--report") {
      const raw = argv[++i];
      if (!raw) throw new Error("--report requires a path");
      reportPath = raw;
      continue;
    }
    if (arg === "--unpublish-on-fail") {
      unpublishOnFail = true;
      continue;
    }
    if (arg === "--allow-fail") {
      allowFail = true;
      continue;
    }
    if (arg === "--video-seconds") {
      const raw = argv[++i];
      if (!raw) throw new Error("--video-seconds requires a value");
      expectedVideoSeconds = Number(raw);
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!help && !statePath.trim()) {
    throw new Error("--state is required");
  }

  return {
    statePath,
    framesDir,
    date,
    reportPath,
    unpublishOnFail,
    allowFail,
    expectedVideoSeconds,
    help,
  };
}

export function runQualityGatesCli(
  options: QualityGatesCliOptions,
): QualityGateReport {
  const state = loadLifeStateFile(resolvePath(options.statePath));
  const date = options.date ?? new Date().toISOString().slice(0, 10);
  const framesDir = options.framesDir
    ? resolvePath(options.framesDir)
    : undefined;

  let report = runQualityGatesFromLifeState(state, {
    framesDir,
    date,
    expectedVideoSeconds: options.expectedVideoSeconds,
  });

  if (!report.ok && options.unpublishOnFail && framesDir) {
    const unpublished = unpublishDailyMedia(framesDir, date);
    report = { ...report, unpublished };
  }

  if (options.reportPath) {
    writeGateReport(report, resolvePath(options.reportPath));
  }

  return report;
}

export function formatQualityGatesSummary(report: QualityGateReport): string {
  const failed = report.checks.filter((c) => !c.ok).map((c) => c.id);
  const warnings = report.checks
    .filter((c) => c.ok && c.warning)
    .map((c) => c.id);
  return (
    `quality-gates ${report.ok ? "ok" : "FAIL"} ` +
    `checks=${report.checks.length} ` +
    `failed=${failed.length ? failed.join(",") : "-"} ` +
    `warnings=${warnings.length ? warnings.join(",") : "-"} ` +
    `unpublished=${report.unpublished.length}`
  );
}

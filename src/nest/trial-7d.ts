import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_DAY_BEATS,
  formatDaySummary,
  runDay,
  type RunDayResult,
} from "./day";
import {
  runQualityGatesFromLifeState,
  type QualityGateReport,
} from "./quality-gates";
import type { LifeState } from "./types";

/** Formal birth trial length (P10-1). */
export const TRIAL_DAYS = 7;
/** Worlds for the trial — single Medium, crimson-reef. */
export const TRIAL_QUEUE = ["crimson-reef"] as const;
export const TRIAL_VERSION = "p10-1";

export type TrialDayResult = {
  day: number;
  ok: boolean;
  archiveDir: string;
  statePath: string;
  beats: number;
  deaths: number;
  events: number;
  mediumId: string | null;
  contacts: number;
  quiet: number;
  gpuSec: number;
  gatesOk: boolean;
  gateFailures: string[];
  summary: string;
  error?: string;
};

export type TrialReport = {
  version: typeof TRIAL_VERSION;
  ok: boolean;
  days: number;
  succeeded: number;
  failed: number;
  medium: string;
  trialDir: string;
  beatsPerDay: number;
  deaths: number;
  totalEvents: number;
  totalContacts: number;
  totalQuiet: number;
  totalGpuSec: number;
  results: TrialDayResult[];
  writtenAt: string;
};

export type RunSevenDayTrialOptions = {
  /** Root directory for the trial (creates days/day-01 … day-07). */
  trialDir: string;
  beatsPerDay?: number;
  /** Run body/genome quality gates each day (no frames required). Default true. */
  runGates?: boolean;
  /** Starting LifeState (tests). */
  seed?: LifeState;
  /** Fixed ISO timestamp for the report. */
  writtenAt?: string;
};

function dayDirName(day: number): string {
  return `day-${String(day).padStart(2, "0")}`;
}

/**
 * Seven consecutive mock days on crimson-reef (P10-1).
 * No network / GPU secrets. Archives + optional gates under trialDir.
 */
export async function runSevenDayTrial(
  options: RunSevenDayTrialOptions,
): Promise<TrialReport> {
  const beatsPerDay = options.beatsPerDay ?? DEFAULT_DAY_BEATS;
  const runGates = options.runGates !== false;
  if (!options.trialDir.trim()) {
    throw new RangeError("trialDir must be non-empty");
  }
  if (!Number.isInteger(beatsPerDay) || beatsPerDay < 1) {
    throw new RangeError(`beatsPerDay must be a positive integer, got ${beatsPerDay}`);
  }

  mkdirSync(options.trialDir, { recursive: true });
  const results: TrialDayResult[] = [];
  let state: LifeState | undefined = options.seed;
  let deaths = 0;
  let totalEvents = 0;
  let totalContacts = 0;
  let totalQuiet = 0;
  let totalGpuSec = 0;

  for (let day = 1; day <= TRIAL_DAYS; day += 1) {
    const archiveDir = join(options.trialDir, "days", dayDirName(day));
    const statePath = join(archiveDir, "life-state.json");
    mkdirSync(archiveDir, { recursive: true });

    let dayResult: RunDayResult | undefined;
    let gates: QualityGateReport | undefined;
    let error: string | undefined;

    try {
      dayResult = await runDay({
        beats: beatsPerDay,
        archiveDir,
        queue: [...TRIAL_QUEUE],
        seed: state,
        stateOutPath: statePath,
        langfuse: false,
        threadId: `ray-trial-day-${day}`,
      });
      state = dayResult.state;
      deaths = dayResult.deaths;
      totalEvents += dayResult.events;
      totalContacts += dayResult.contactSummary.contacts;
      totalQuiet += dayResult.contactSummary.quiet;
      totalGpuSec += dayResult.contactSummary.spentSec;

      if (runGates) {
        gates = runQualityGatesFromLifeState(dayResult.state, {
          // Trial mock path: body/genome only (frames come from life.yml later).
          geneCountBand: [1, 200],
        });
      }
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }

    const gateFailures =
      gates?.checks.filter((c) => !c.ok).map((c) => c.id) ?? [];
    const gatesOk = runGates ? Boolean(gates?.ok) : true;
    const ok = !error && Boolean(dayResult) && gatesOk;

    results.push({
      day,
      ok,
      archiveDir,
      statePath,
      beats: dayResult?.beats ?? 0,
      deaths: dayResult?.deaths ?? deaths,
      events: dayResult?.events ?? 0,
      mediumId: dayResult?.mediumId ?? null,
      contacts: dayResult?.contactSummary.contacts ?? 0,
      quiet: dayResult?.contactSummary.quiet ?? 0,
      gpuSec: dayResult?.contactSummary.spentSec ?? 0,
      gatesOk,
      gateFailures,
      summary: dayResult
        ? formatDaySummary(dayResult)
        : `day fail day=${day}`,
      error,
    });

    if (!ok) {
      // Stop early — consecutive success required; remaining days marked failed.
      for (let rest = day + 1; rest <= TRIAL_DAYS; rest += 1) {
        results.push({
          day: rest,
          ok: false,
          archiveDir: join(options.trialDir, "days", dayDirName(rest)),
          statePath: join(
            options.trialDir,
            "days",
            dayDirName(rest),
            "life-state.json",
          ),
          beats: 0,
          deaths,
          events: 0,
          mediumId: null,
          contacts: 0,
          quiet: 0,
          gpuSec: 0,
          gatesOk: false,
          gateFailures: [],
          summary: `day skipped after failure on day ${day}`,
          error: `skipped after day ${day} failure`,
        });
      }
      break;
    }
  }

  const succeeded = results.filter((r) => r.ok).length;
  const failed = TRIAL_DAYS - succeeded;
  const report: TrialReport = {
    version: TRIAL_VERSION,
    ok: succeeded === TRIAL_DAYS,
    days: TRIAL_DAYS,
    succeeded,
    failed,
    medium: TRIAL_QUEUE[0],
    trialDir: options.trialDir,
    beatsPerDay,
    deaths,
    totalEvents,
    totalContacts,
    totalQuiet,
    totalGpuSec,
    results,
    writtenAt: options.writtenAt ?? new Date().toISOString(),
  };

  writeTrialReport(options.trialDir, report);
  return report;
}

export function renderTrialReportMarkdown(report: TrialReport): string {
  const lines = [
    `<div dir="rtl">`,
    ``,
    `# آزمایش هفت‌روزه — \`${report.medium}\``,
    ``,
    `نسخه: \`${report.version}\` · نوشته‌شده: ${report.writtenAt}`,
    ``,
    `## خلاصه`,
    ``,
    `| | |`,
    `| --- | --- |`,
    `| نتیجه | ${report.ok ? "✅ ۷ از ۷" : `❌ ${report.succeeded}/${report.days}`} |`,
    `| دنیا | \`${report.medium}\` |`,
    `| ضربان / روز | ${report.beatsPerDay} |`,
    `| مرگ (نهایی) | ${report.deaths} |`,
    `| رخدادها | ${report.totalEvents} |`,
    `| تماس‌ها | ${report.totalContacts} |`,
    `| روز آرام | ${report.totalQuiet} |`,
    `| GPU-s (رزرو) | ${report.totalGpuSec} |`,
    `| مسیر | \`${report.trialDir}\` |`,
    ``,
    `## روزبه‌روز`,
    ``,
    `| روز | ok | تماس | آرام | مرگ | دروازه | خطا |`,
    `| --- | --- | --- | --- | --- | --- | --- |`,
  ];
  for (const row of report.results) {
    lines.push(
      `| ${row.day} | ${row.ok ? "✅" : "❌"} | ${row.contacts} | ${row.quiet} | ${row.deaths} | ${row.gatesOk ? "ok" : row.gateFailures.join(",") || "fail"} | ${row.error ?? "—"} |`,
    );
  }
  lines.push(``, `</div>`, ``);
  return lines.join("\n");
}

export function writeTrialReport(trialDir: string, report: TrialReport): void {
  mkdirSync(trialDir, { recursive: true });
  writeFileSync(join(trialDir, "trial-report.json"), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(trialDir, "trial-report.md"), renderTrialReportMarkdown(report));
}

export function formatTrialSummary(report: TrialReport): string {
  return (
    `trial-7d ${report.ok ? "ok" : "FAIL"} ` +
    `${report.succeeded}/${report.days} medium=${report.medium} ` +
    `deaths=${report.deaths} contacts=${report.totalContacts} ` +
    `events=${report.totalEvents} dir=${report.trialDir}`
  );
}

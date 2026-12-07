import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { eventsForDate, summarizeDay } from "../agents/observer/summarize";
import type { DayBrief } from "../agents/observer/types";
import { readJsonl } from "../archive/jsonl";
import type { ArchiveEvent } from "../archive/types";
import {
  GPU_CALL_RESERVE_SEC,
  type QuietDayReason,
} from "../engines/gpu-budget";

export const WEEKLY_SHEET_VERSION = "p9-3";

export type DayGpuMetrics = {
  date: string;
  spentSec: number;
  wallMs: number;
  contacts: number;
  quiet: number;
};

export type WeeklySheetInput = {
  /** Inclusive UTC start YYYY-MM-DD. */
  start: string;
  /** Inclusive UTC end YYYY-MM-DD. */
  end: string;
  events: ArchiveEvent[];
  /** Optional per-day GPU rollups (from contact-metrics export). */
  gpuByDay?: Record<string, DayGpuMetrics>;
  /** Optional journal snippets keyed by date (Persian prose). */
  journalSnippets?: Record<string, string>;
  /** Optional still/video relative paths keyed by date. */
  mediaLinks?: Record<string, { still?: string; video?: string }>;
  /** When the sheet was written (ISO); default now. */
  writtenAt?: string;
};

export type WeeklyDayRow = {
  brief: DayBrief;
  quietReasons: Partial<Record<QuietDayReason, number>>;
  gpuSpentSec: number;
  gpuWallMs: number;
  gpuEstimated: boolean;
  media?: { still?: string; video?: string };
  journalSnippet?: string;
};

export type WeeklySheetSummary = {
  start: string;
  end: string;
  days: number;
  eventCount: number;
  contacts: number;
  quietDays: number;
  deaths: number;
  geneShifts: number;
  heartbeats: number;
  mediumIds: string[];
  quietReasons: Partial<Record<QuietDayReason, number>>;
  gpuSpentSec: number;
  gpuWallMs: number;
  gpuEstimated: boolean;
};

export type WeeklySheet = {
  summary: WeeklySheetSummary;
  days: WeeklyDayRow[];
  markdown: string;
  version: typeof WEEKLY_SHEET_VERSION;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function assertDate(value: string, label: string): string {
  if (!DATE_RE.test(value)) {
    throw new RangeError(`${label} must be YYYY-MM-DD, got ${value}`);
  }
  return value;
}

/** List UTC calendar dates from start..end inclusive. */
export function listDatesInclusive(start: string, end: string): string[] {
  assertDate(start, "start");
  assertDate(end, "end");
  if (start > end) {
    throw new RangeError(`start ${start} is after end ${end}`);
  }
  const out: string[] = [];
  const cursor = new Date(`${start}T00:00:00.000Z`);
  const last = new Date(`${end}T00:00:00.000Z`);
  while (cursor.getTime() <= last.getTime()) {
    out.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return out;
}

/** Default: end day and the six UTC days before it (7 days). */
export function weekEndingOn(end: string): { start: string; end: string } {
  assertDate(end, "end");
  const endDate = new Date(`${end}T00:00:00.000Z`);
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - 6);
  return {
    start: startDate.toISOString().slice(0, 10),
    end,
  };
}

function quietReasonsForDay(
  events: ArchiveEvent[],
  date: string,
): Partial<Record<QuietDayReason, number>> {
  const counts: Partial<Record<QuietDayReason, number>> = {};
  for (const event of eventsForDate(events, date)) {
    if (event.kind !== "quiet_day") continue;
    counts[event.reason] = (counts[event.reason] ?? 0) + 1;
  }
  return counts;
}

function mergeQuiet(
  into: Partial<Record<QuietDayReason, number>>,
  from: Partial<Record<QuietDayReason, number>>,
): void {
  for (const [key, value] of Object.entries(from) as [
    QuietDayReason,
    number,
  ][]) {
    into[key] = (into[key] ?? 0) + value;
  }
}

/**
 * Build the weekly rollup + Persian Markdown sheet for Kawe (P9-3).
 * GPU seconds: use gpuByDay when present; otherwise estimate contacts × reserve.
 */
export function buildWeeklySheet(input: WeeklySheetInput): WeeklySheet {
  const dates = listDatesInclusive(input.start, input.end);
  const days: WeeklyDayRow[] = [];
  const quietReasons: Partial<Record<QuietDayReason, number>> = {};
  const mediumSet = new Set<string>();
  let eventCount = 0;
  let contacts = 0;
  let quietDays = 0;
  let deaths = 0;
  let geneShifts = 0;
  let heartbeats = 0;
  let gpuSpentSec = 0;
  let gpuWallMs = 0;
  let anyEstimated = false;

  for (const date of dates) {
    const brief = summarizeDay(date, input.events);
    const dayQuiet = quietReasonsForDay(input.events, date);
    mergeQuiet(quietReasons, dayQuiet);

    const gpu = input.gpuByDay?.[date];
    let daySpent: number;
    let dayWall: number;
    let estimated: boolean;
    if (gpu) {
      daySpent = gpu.spentSec;
      dayWall = gpu.wallMs;
      estimated = false;
    } else {
      daySpent = brief.contacts * GPU_CALL_RESERVE_SEC;
      dayWall = 0;
      estimated = brief.contacts > 0;
      if (estimated) anyEstimated = true;
    }

    eventCount += brief.eventCount;
    contacts += brief.contacts;
    quietDays += brief.quietDays;
    deaths = Math.max(deaths, brief.deaths);
    geneShifts += brief.geneShifts;
    heartbeats += brief.heartbeats;
    gpuSpentSec += daySpent;
    gpuWallMs += dayWall;
    for (const id of brief.mediumIds) mediumSet.add(id);

    days.push({
      brief,
      quietReasons: dayQuiet,
      gpuSpentSec: daySpent,
      gpuWallMs: dayWall,
      gpuEstimated: estimated,
      media: input.mediaLinks?.[date],
      journalSnippet: input.journalSnippets?.[date],
    });
  }

  const summary: WeeklySheetSummary = {
    start: input.start,
    end: input.end,
    days: dates.length,
    eventCount,
    contacts,
    quietDays,
    deaths,
    geneShifts,
    heartbeats,
    mediumIds: [...mediumSet].sort(),
    quietReasons,
    gpuSpentSec,
    gpuWallMs,
    gpuEstimated: anyEstimated,
  };

  const markdown = renderWeeklySheetMarkdown({
    summary,
    days,
    writtenAt: input.writtenAt ?? new Date().toISOString(),
  });

  return {
    summary,
    days,
    markdown,
    version: WEEKLY_SHEET_VERSION,
  };
}

function formatQuietReasons(
  reasons: Partial<Record<QuietDayReason, number>>,
): string {
  const parts = (
    Object.entries(reasons) as [QuietDayReason, number][]
  )
    .filter(([, n]) => n > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, n]) => `\`${k}\`×${n}`);
  return parts.length ? parts.join("، ") : "—";
}

export function renderWeeklySheetMarkdown(input: {
  summary: WeeklySheetSummary;
  days: WeeklyDayRow[];
  writtenAt: string;
}): string {
  const { summary, days, writtenAt } = input;
  const lines: string[] = [
    `<div dir="rtl">`,
    ``,
    `# برگه‌ی تماس هفتگی — ${summary.start} … ${summary.end}`,
    ``,
    `نسخه: \`${WEEKLY_SHEET_VERSION}\` · نوشته‌شده: ${writtenAt}`,
    ``,
    `## خلاصه هفته`,
    ``,
    `| شاخص | مقدار |`,
    `| --- | --- |`,
    `| روزها | ${summary.days} |`,
    `| رخدادها | ${summary.eventCount} |`,
    `| تماس (Contact) | ${summary.contacts} |`,
    `| روز آرام | ${summary.quietDays} |`,
    `| مرگ | ${summary.deaths} |`,
    `| جابه‌جایی ژن | ${summary.geneShifts} |`,
    `| ضربان | ${summary.heartbeats} |`,
    `| دنیاها | ${summary.mediumIds.map((m) => `\`${m}\``).join("، ") || "—"} |`,
    `| دلایل روز آرام | ${formatQuietReasons(summary.quietReasons)} |`,
    `| GPU رزرو (ثانیه) | ${summary.gpuSpentSec}${summary.gpuEstimated ? " *(تخمین از تماس×رزرو)*" : ""} |`,
    `| wall کلاینت (ms) | ${summary.gpuWallMs || "—"} |`,
    ``,
    `## روزبه‌روز`,
    ``,
    `| تاریخ | تماس | آرام | مرگ | GPU-s | دنیا |`,
    `| --- | --- | --- | --- | --- | --- |`,
  ];

  for (const row of days) {
    const mediaBits: string[] = [];
    if (row.media?.still) mediaBits.push(`[still](${row.media.still})`);
    if (row.media?.video) mediaBits.push(`[video](${row.media.video})`);
    const worlds =
      row.brief.mediumIds.map((m) => `\`${m}\``).join("، ") || "—";
    const gpuLabel = `${row.gpuSpentSec}${row.gpuEstimated ? "*" : ""}`;
    lines.push(
      `| ${row.brief.date} | ${row.brief.contacts} | ${row.brief.quietDays} | ${row.brief.deaths} | ${gpuLabel} | ${worlds}${mediaBits.length ? ` · ${mediaBits.join(" ")}` : ""} |`,
    );
  }

  lines.push(
    ``,
    `_\\* = تخمین (${GPU_CALL_RESERVE_SEC}s به ازای هر تماس) وقتی فایل متریک GPU نبود._`,
    ``,
    `## جمله‌های برگزیده از دفترچه`,
    ``,
  );

  const snippets = days.filter((d) => d.journalSnippet?.trim());
  if (snippets.length === 0) {
    lines.push(`_دفترچه‌ای برای این هفته خوانده نشد._`, ``);
  } else {
    for (const row of snippets) {
      lines.push(`### ${row.brief.date}`, ``, row.journalSnippet!.trim(), ``);
    }
  }

  lines.push(
    `## یادداشت برای کاوه`,
    ``,
    `امتیاز و برچسب: \`npm run kawe-react -- add --end <YYYY-MM-DD> --score <1-5> --label …\` (جزئیات: docs/notes/kawe-reaction.md).`,
    ``,
    `</div>`,
    ``,
  );

  return lines.join("\n");
}

/** Load archive events from a file or a directory of day folders / jsonl files. */
export function loadWeeklyEvents(path: string): ArchiveEvent[] {
  if (!existsSync(path)) {
    throw new Error(`events path not found: ${path}`);
  }
  // Single JSONL file
  if (path.endsWith(".jsonl")) {
    return readJsonl(path);
  }
  // Directory: events.jsonl at root, or per-day *.jsonl / */events.jsonl
  const rootFile = join(path, "events.jsonl");
  if (existsSync(rootFile)) {
    return readJsonl(rootFile);
  }
  const events: ArchiveEvent[] = [];
  for (const name of readdirSync(path).sort()) {
    const full = join(path, name);
    if (name.endsWith(".jsonl")) {
      events.push(...readJsonl(full));
      continue;
    }
    const nested = join(full, "events.jsonl");
    if (existsSync(nested)) {
      events.push(...readJsonl(nested));
    }
  }
  return events;
}

/**
 * Optional metrics JSONL lines:
 * `{ "at": "2026-12-07T…", "spentSec": 60, "wallMs": 12, "ok": true }`
 */
export function loadGpuMetricsJsonl(
  path: string,
): Record<string, DayGpuMetrics> {
  if (!existsSync(path)) return {};
  const raw = readFileSync(path, "utf8");
  const byDay: Record<string, DayGpuMetrics> = {};
  for (const line of raw.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const row = JSON.parse(line) as {
      at?: string;
      date?: string;
      spentSec?: number;
      wallMs?: number;
      ok?: boolean;
      quiet?: string;
    };
    const date = (row.date ?? row.at?.slice(0, 10) ?? "").trim();
    if (!DATE_RE.test(date)) continue;
    const cur = byDay[date] ?? {
      date,
      spentSec: 0,
      wallMs: 0,
      contacts: 0,
      quiet: 0,
    };
    cur.spentSec += Number(row.spentSec) || 0;
    cur.wallMs += Number(row.wallMs) || 0;
    if (row.ok) cur.contacts += 1;
    if (row.quiet) cur.quiet += 1;
    byDay[date] = cur;
  }
  return byDay;
}

/** Pull a short snippet from a journal markdown (خلاصه section if present). */
export function extractJournalSnippet(markdown: string): string {
  const match = markdown.match(
    /##\s*خلاصه\s*\n+([\s\S]*?)(?=\n##\s|\n#\s|$)/,
  );
  const body = (match?.[1] ?? markdown).trim();
  const firstPara = body.split(/\n\s*\n/)[0]?.trim() ?? "";
  return firstPara.slice(0, 280);
}

export function loadJournalSnippets(
  journalDir: string,
  dates: string[],
): Record<string, string> {
  if (!existsSync(journalDir)) return {};
  const out: Record<string, string> = {};
  for (const date of dates) {
    const file = join(journalDir, `${date}.md`);
    if (!existsSync(file)) continue;
    const snippet = extractJournalSnippet(readFileSync(file, "utf8"));
    if (snippet) out[date] = snippet;
  }
  return out;
}

export function discoverMediaLinks(
  framesDir: string | undefined,
  dates: string[],
): Record<string, { still?: string; video?: string }> {
  if (!framesDir || !existsSync(framesDir)) return {};
  const out: Record<string, { still?: string; video?: string }> = {};
  for (const date of dates) {
    const still = join(framesDir, `${date}.png`);
    const video = join(framesDir, `${date}.mp4`);
    const entry: { still?: string; video?: string } = {};
    if (existsSync(still)) entry.still = still;
    if (existsSync(video)) entry.video = video;
    if (entry.still || entry.video) out[date] = entry;
  }
  return out;
}

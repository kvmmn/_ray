import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  formatWeeklySheetSummary,
  parseWeeklySheetArgs,
  runWeeklySheetCli,
} from "./weekly-sheet-cli";
import {
  buildWeeklySheet,
  extractJournalSnippet,
  listDatesInclusive,
  loadGpuMetricsJsonl,
  loadWeeklyEvents,
  weekEndingOn,
  WEEKLY_SHEET_VERSION,
} from "./weekly-sheet";

const FIXTURE = resolve("docs/fixtures/weekly-sheet");

describe("weekly sheet (P9-3)", () => {
  it("lists seven days ending on a date", () => {
    expect(weekEndingOn("2026-12-07")).toEqual({
      start: "2026-12-01",
      end: "2026-12-07",
    });
    expect(listDatesInclusive("2026-12-01", "2026-12-07")).toHaveLength(7);
  });

  it("builds a Persian sheet from the fixture week", () => {
    const events = loadWeeklyEvents(resolve(FIXTURE, "events.jsonl"));
    const gpuByDay = loadGpuMetricsJsonl(resolve(FIXTURE, "metrics.jsonl"));
    const sheet = buildWeeklySheet({
      start: "2026-12-01",
      end: "2026-12-07",
      events,
      gpuByDay,
      journalSnippets: {
        "2026-12-01": extractJournalSnippet(
          readFileSync(resolve(FIXTURE, "journal/2026-12-01.md"), "utf8"),
        ),
        "2026-12-05": extractJournalSnippet(
          readFileSync(resolve(FIXTURE, "journal/2026-12-05.md"), "utf8"),
        ),
      },
      writtenAt: "2026-12-07T12:00:00.000Z",
    });

    expect(sheet.version).toBe(WEEKLY_SHEET_VERSION);
    expect(sheet.summary.contacts).toBe(7);
    expect(sheet.summary.quietDays).toBe(2);
    expect(sheet.summary.deaths).toBe(1);
    expect(sheet.summary.gpuSpentSec).toBe(420);
    expect(sheet.summary.gpuEstimated).toBe(false);
    expect(sheet.summary.mediumIds).toEqual(["crimson-reef", "pale-shelf"]);
    expect(sheet.summary.quietReasons.quota).toBe(1);
    expect(sheet.summary.quietReasons.space_error).toBe(1);

    expect(sheet.markdown).toContain("برگه‌ی تماس هفتگی");
    expect(sheet.markdown).toContain("dir=\"rtl\"");
    expect(sheet.markdown).toContain("صخره‌ی سرخ");
    expect(sheet.markdown).toContain("مرگ از افت سرزندگی");
    expect(sheet.markdown).toMatch(/GPU رزرو \(ثانیه\) \| 420/);
  });

  it("estimates GPU when metrics are missing", () => {
    const events = loadWeeklyEvents(resolve(FIXTURE, "events.jsonl"));
    const sheet = buildWeeklySheet({
      start: "2026-12-01",
      end: "2026-12-01",
      events,
      writtenAt: "2026-12-07T12:00:00.000Z",
    });
    expect(sheet.summary.contacts).toBe(1);
    expect(sheet.summary.gpuSpentSec).toBe(60);
    expect(sheet.summary.gpuEstimated).toBe(true);
    expect(sheet.markdown).toContain("تخمین");
  });

  it("matches the checked-in sample sheet fixture", async () => {
    const events = loadWeeklyEvents(resolve(FIXTURE, "events.jsonl"));
    const gpuByDay = loadGpuMetricsJsonl(resolve(FIXTURE, "metrics.jsonl"));
    const pinned = buildWeeklySheet({
      start: "2026-12-01",
      end: "2026-12-07",
      events,
      gpuByDay,
      journalSnippets: {
        "2026-12-01": extractJournalSnippet(
          readFileSync(resolve(FIXTURE, "journal/2026-12-01.md"), "utf8"),
        ),
        "2026-12-05": extractJournalSnippet(
          readFileSync(resolve(FIXTURE, "journal/2026-12-05.md"), "utf8"),
        ),
      },
      writtenAt: "2026-12-07T12:00:00.000Z",
    });
    const onDisk = readFileSync(resolve(FIXTURE, "sheet.md"), "utf8")
      // P9-4 may embed Kawe reaction blocks into the same fixture sheet.
      .replace(/<!--\s*kawe-reaction[\s\S]*?<!--\s*\/kawe-reaction\s*-->\n*/g, "")
      .replace(/\n{3,}/g, "\n\n");
    expect(onDisk).toBe(pinned.markdown);

    const sheet = await runWeeklySheetCli({
      start: "2026-12-01",
      end: "2026-12-07",
      eventsPath: resolve(FIXTURE, "events.jsonl"),
      metricsPath: resolve(FIXTURE, "metrics.jsonl"),
      journalDir: resolve(FIXTURE, "journal"),
      help: false,
    });
    expect(formatWeeklySheetSummary(sheet)).toMatch(
      /weekly-sheet ok 2026-12-01…2026-12-07/,
    );
    expect(sheet.summary.gpuSpentSec).toBe(420);
  });

  it("parses CLI args", () => {
    expect(
      parseWeeklySheetArgs([
        "--end",
        "2026-12-07",
        "--events",
        "docs/fixtures/weekly-sheet/events.jsonl",
        "--out",
        "out.md",
      ]),
    ).toMatchObject({
      end: "2026-12-07",
      eventsPath: "docs/fixtures/weekly-sheet/events.jsonl",
      outPath: "out.md",
      help: false,
    });
  });
});

import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ArchiveEvent } from "../../archive/types";
import {
  createMockObserverModel,
  factCheckJournal,
  observeDay,
  observeDayFromEvents,
} from "./index";
import {
  applyKaweNote,
  formatKaweNoteBlock,
  listKaweNotes,
} from "./kawe-notes";
import { runKaweNotesCli } from "./kawe-notes-cli";

const EVENTS: ArchiveEvent[] = [
  {
    id: "hb1",
    at: "2026-12-07T05:20:00.000Z",
    kind: "heartbeat",
    mediumId: "crimson-reef",
    day: 1,
    deaths: 0,
  },
  {
    id: "c1",
    at: "2026-12-07T05:21:00.000Z",
    kind: "contact",
    mediumId: "crimson-reef",
    perturbation: "edge",
    intensity: 0.3,
  },
];

describe("Kawe notes P7-4", () => {
  it("formats a tagged block", () => {
    const block = formatKaweNoteBlock({
      author: "کاوه",
      at: "2026-12-07T12:00:00.000Z",
      body: "امروز قرمزتر به نظر می‌رسید.",
    });
    expect(block).toContain('<!-- kawe-note author="کاوه"');
    expect(block).toContain("**کاوه**");
    expect(block).toContain("امروز قرمزتر");
  });

  it("replaces placeholder and leaves facts intact for factcheck", async () => {
    const page = await observeDay({
      date: "2026-12-07",
      events: EVENTS,
      model: createMockObserverModel(),
    });
    const updated = applyKaweNote(page.markdown, {
      author: "کاوه",
      at: "2026-12-07T12:00:00.000Z",
      body: "لبه‌ها تیزتر از دیروز.",
    });
    expect(updated).toContain("لبه‌ها تیزتر");
    expect(updated).not.toContain("P7-4 با برچسب");
    const report = factCheckJournal(updated, page.brief);
    expect(report.ok).toBe(true);
    expect(listKaweNotes(updated)).toHaveLength(1);
  });

  it("appends a second note", async () => {
    const page = await observeDay({
      date: "2026-12-07",
      events: EVENTS,
      model: createMockObserverModel(),
    });
    const once = applyKaweNote(page.markdown, {
      author: "کاوه",
      at: "2026-12-07T12:00:00.000Z",
      body: "اول.",
    });
    const twice = applyKaweNote(once, {
      author: "کاوه",
      at: "2026-12-07T18:00:00.000Z",
      body: "دوم.",
    });
    expect(listKaweNotes(twice)).toHaveLength(2);
  });

  it("CLI writes the note into a journal file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-kawe-"));
    const { path } = await observeDayFromEvents({
      date: "2026-12-07",
      events: EVENTS,
      model: createMockObserverModel(),
      outDir: dir,
      writeTechnical: false,
    });
    const result = runKaweNotesCli({
      pagePath: path!,
      body: "از ریپو اضافه شد.",
      bodyFile: "",
      author: "کاوه",
      at: "2026-12-07T15:00:00.000Z",
      mode: "append",
      dryRun: false,
      help: false,
    });
    expect(result.noteCount).toBe(1);
    const disk = new TextDecoder("utf-8").decode(readFileSync(path!));
    expect(disk).toContain("از ریپو اضافه شد");
  });
});

import { describe, expect, it } from "vitest";
import type { ArchiveEvent } from "../../archive/types";
import {
  createMockObserverModel,
  observeDay,
  summarizeDay,
} from "./index";
import {
  factCheckJournal,
  factCheckJournalAgainstEvents,
  formatFactCheckReport,
  parseJournalFacts,
} from "./factcheck";

const EVENTS: ArchiveEvent[] = [
  {
    id: "hb1",
    at: "2026-12-07T05:20:00.000Z",
    kind: "heartbeat",
    mediumId: "crimson-reef",
    day: 3,
    deaths: 2,
  },
  {
    id: "c1",
    at: "2026-12-07T05:21:00.000Z",
    kind: "contact",
    mediumId: "crimson-reef",
    perturbation: "edge-stress",
    intensity: 0.5,
  },
  {
    id: "c2",
    at: "2026-12-07T05:22:00.000Z",
    kind: "contact",
    mediumId: "crimson-reef",
    perturbation: "warmth",
    intensity: 0.2,
  },
  {
    id: "g1",
    at: "2026-12-07T05:23:00.000Z",
    kind: "gene_shift",
    genes: ["TP53"],
    previousHead: ["ACTB"],
  },
  {
    id: "d1",
    at: "2026-12-07T05:24:00.000Z",
    kind: "death",
    cause: "vitality",
    deaths: 2,
    rollback: "entry_checkpoint",
  },
];

describe("factCheckJournal", () => {
  it("passes a page generated from the same events", async () => {
    const page = await observeDay({
      date: "2026-12-07",
      events: EVENTS,
      model: createMockObserverModel(),
    });
    const report = factCheckJournal(page.markdown, page.brief);
    expect(report.ok).toBe(true);
    expect(formatFactCheckReport(report)).toMatch(/factcheck ok/);
  });

  it("fails when deaths is deliberately wrong", async () => {
    const page = await observeDay({
      date: "2026-12-07",
      events: EVENTS,
      model: createMockObserverModel(),
    });
    const corrupted = page.markdown.replace(
      /- deaths: 2/,
      "- deaths: 99",
    );
    expect(corrupted).toMatch(/deaths: 99/);
    const report = factCheckJournalAgainstEvents(
      corrupted,
      "2026-12-07",
      EVENTS,
    );
    expect(report.ok).toBe(false);
    expect(report.mismatches.some((m) => m.key === "deaths")).toBe(true);
    expect(formatFactCheckReport(report)).toMatch(/FAIL/);
  });

  it("fails when contacts is deliberately wrong", async () => {
    const brief = summarizeDay("2026-12-07", EVENTS);
    const page = await observeDay({
      date: "2026-12-07",
      events: EVENTS,
      model: createMockObserverModel(),
    });
    const corrupted = page.markdown.replace(
      /- contacts: 2/,
      "- contacts: 0",
    );
    const report = factCheckJournal(corrupted, brief);
    expect(report.ok).toBe(false);
    const hit = report.mismatches.find((m) => m.key === "contacts");
    expect(hit?.expected).toBe(2);
    expect(hit?.found).toBe(0);
  });

  it("fails when a required fact key is missing", () => {
    const brief = summarizeDay("2026-12-07", EVENTS);
    const thin = [
      "# دفترچه — 2026-12-07",
      "",
      "## اعداد (منبع رخداد)",
      "",
      "- eventCount: 5",
      "- heartbeats: 1",
      // contacts missing on purpose
      "- geneShifts: 1",
      "- deaths: 2",
      "- quietDays: 0",
      "- mediums: `crimson-reef`",
      "",
      "## شمارش kind",
      "",
      "- `heartbeat`: 1",
      "- `contact`: 2",
      "- `gene_shift`: 1",
      "- `death`: 1",
    ].join("\n");
    const report = factCheckJournal(thin, brief);
    expect(report.ok).toBe(false);
    expect(report.mismatches.some((m) => m.key === "contacts" && m.where === "missing")).toBe(
      true,
    );
  });
});

describe("parseJournalFacts", () => {
  it("reads fact and kind lines", () => {
    const parsed = parseJournalFacts(
      "- contacts: 3\n- `quiet_day`: 1\n- mediums: `a`, `b`\n",
    );
    expect(parsed.facts.contacts).toBe(3);
    expect(parsed.kinds.quiet_day).toBe(1);
    expect(parsed.mediumsRaw).toContain("`a`");
  });
});

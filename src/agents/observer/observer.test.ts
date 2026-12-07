import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ArchiveEvent } from "../../archive/types";
import {
  createGeminiObserverModel,
  createMockObserverModel,
  observeDay,
  observeDayFromEvents,
  summarizeDay,
} from "./index";

const FIXTURE_EVENTS: ArchiveEvent[] = [
  {
    id: "hb1",
    at: "2026-12-07T05:20:00.000Z",
    kind: "heartbeat",
    mediumId: "crimson-reef",
    day: 3,
    deaths: 1,
  },
  {
    id: "c1",
    at: "2026-12-07T05:21:00.000Z",
    kind: "contact",
    mediumId: "crimson-reef",
    perturbation: "edge-stress",
    intensity: 0.42,
  },
  {
    id: "g1",
    at: "2026-12-07T05:21:05.000Z",
    kind: "gene_shift",
    genes: ["TP53", "MYC", "EGFR"],
    previousHead: ["ACTB"],
  },
  {
    id: "q1",
    at: "2026-12-07T05:30:00.000Z",
    kind: "quiet_day",
    reason: "quota",
    mediumId: "crimson-reef",
    detail: "gpu exhausted",
    attempts: 2,
  },
  {
    id: "other-day",
    at: "2026-12-06T12:00:00.000Z",
    kind: "heartbeat",
    mediumId: "old",
    day: 2,
    deaths: 0,
  },
];

describe("summarizeDay", () => {
  it("rolls up only the requested UTC day", () => {
    const brief = summarizeDay("2026-12-07", FIXTURE_EVENTS);
    expect(brief.eventCount).toBe(4);
    expect(brief.contacts).toBe(1);
    expect(brief.geneShifts).toBe(1);
    expect(brief.quietDays).toBe(1);
    expect(brief.deaths).toBe(1);
    expect(brief.mediumIds).toContain("crimson-reef");
    expect(brief.mediumIds).not.toContain("old");
  });
});

describe("observeDay mock", () => {
  it("writes one Markdown journal page from fixture events", async () => {
    const page = await observeDay({
      date: "2026-12-07",
      events: FIXTURE_EVENTS,
      model: createMockObserverModel(),
    });
    expect(page.markdown).toMatch(/# دفترچه — 2026-12-07/);
    expect(page.markdown).toMatch(/contacts: 1/);
    expect(page.markdown).toMatch(/crimson-reef/);
    expect(page.markdown).toMatch(/روز آرام/);
    expect(page.modelId).toBe("mock-observer");
  });

  it("persists the page under outDir", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-observer-"));
    const { path } = await observeDayFromEvents({
      date: "2026-12-07",
      events: FIXTURE_EVENTS,
      model: createMockObserverModel(),
      outDir: dir,
    });
    expect(path).toBe(join(dir, "2026-12-07.md"));
    const body = new TextDecoder("utf-8").decode(readFileSync(path!));
    expect(body).toMatch(/eventCount: 4/);
  });
});

describe("createGeminiObserverModel", () => {
  it("posts generateContent and returns text", async () => {
    let seenUrl = "";
    const fetchImpl = vi.fn(async (input: string) => {
      seenUrl = input;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: "ری امروز آرام‌تر نفس کشید." }],
              },
            },
          ],
        }),
        text: async () => "",
      };
    });
    const model = createGeminiObserverModel({
      apiKey: "test-key",
      model: "gemma-3-4b-it",
      fetch: fetchImpl,
    });
    const text = await model.narrate(summarizeDay("2026-12-07", FIXTURE_EVENTS));
    expect(text).toMatch(/آرام/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(seenUrl).toContain("gemma-3-4b-it");
    expect(seenUrl).toContain("key=test-key");
  });
});

describe("fixture file smoke", () => {
  it("loads JSONL and produces a page via mock", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-obs-arc-"));
    const lines = FIXTURE_EVENTS.map((e) => JSON.stringify(e)).join("\n");
    writeFileSync(join(dir, "events.jsonl"), `${lines}\n`);
    const { page } = await observeDayFromEvents({
      date: "2026-12-07",
      events: FIXTURE_EVENTS,
      model: createMockObserverModel("fixture-mock"),
    });
    expect(page.brief.eventCount).toBe(4);
    expect(page.modelId).toBe("fixture-mock");
  });
});

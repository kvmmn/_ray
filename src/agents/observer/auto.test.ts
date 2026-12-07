import { describe, expect, it } from "vitest";
import type { ArchiveEvent } from "../../archive/types";
import {
  createAutoObserverModel,
  factCheckJournal,
  observeDay,
  pickObserverModel,
} from "./index";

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
    intensity: 0.4,
  },
  {
    id: "g1",
    at: "2026-12-07T05:22:00.000Z",
    kind: "gene_shift",
    genes: ["TP53", "MYC"],
    previousHead: ["ACTB"],
  },
];

describe("auto observer P7-5", () => {
  it("writes a fact-only page that passes factcheck", async () => {
    const page = await observeDay({
      date: "2026-12-07",
      events: EVENTS,
      model: createAutoObserverModel(),
    });
    expect(page.modelId).toBe("auto-observer");
    expect(page.markdown).toMatch(/گزارش خودکار/);
    expect(page.markdown).toMatch(/بدون مدل/);
    expect(page.markdown).toMatch(/contacts: 1/);
    expect(factCheckJournal(page.markdown, page.brief).ok).toBe(true);
  });

  it("pickObserverModel falls back to auto when no API key", () => {
    const prev = process.env.GEMINI_API_KEY;
    const prevG = process.env.GOOGLE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    try {
      const model = pickObserverModel({ mock: false, auto: false });
      expect(model.id).toBe("auto-observer");
    } finally {
      if (prev !== undefined) process.env.GEMINI_API_KEY = prev;
      else delete process.env.GEMINI_API_KEY;
      if (prevG !== undefined) process.env.GOOGLE_API_KEY = prevG;
      else delete process.env.GOOGLE_API_KEY;
    }
  });

  it("pickObserverModel --auto forces auto even if key exists", () => {
    const prev = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "fake-key-for-test";
    try {
      const model = pickObserverModel({ mock: false, auto: true });
      expect(model.id).toBe("auto-observer");
    } finally {
      if (prev !== undefined) process.env.GEMINI_API_KEY = prev;
      else delete process.env.GEMINI_API_KEY;
    }
  });
});

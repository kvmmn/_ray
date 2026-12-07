import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ArchiveEvent } from "../archive/types";
import { decodePngMeta } from "../self/png";
import { mediumIdFromEvents, renderDailyFrame } from "./daily-frame";

describe("mediumIdFromEvents", () => {
  it("returns the last heartbeat medium", () => {
    const events: ArchiveEvent[] = [
      {
        id: "a",
        at: "2026-01-01T00:00:00.000Z",
        kind: "turn_enter",
        mediumId: "pale-shelf",
        checkpointId: "c",
        day: 1,
      },
      {
        id: "b",
        at: "2026-01-01T00:00:01.000Z",
        kind: "heartbeat",
        mediumId: "crimson-reef",
        day: 1,
        deaths: 0,
      },
    ];
    expect(mediumIdFromEvents(events)).toBe("crimson-reef");
  });
});

describe("renderDailyFrame", () => {
  it("writes dated + latest PNG from archive medium (surface path)", () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-daily-"));
    const archiveDir = join(dir, "events");
    const outDir = join(dir, "frames");
    mkdirSync(archiveDir, { recursive: true });
    writeFileSync(
      join(archiveDir, "events.jsonl"),
      `${JSON.stringify({
        id: "hb-1",
        at: "2026-12-07T00:00:00.000Z",
        kind: "heartbeat",
        mediumId: "pale-shelf",
        day: 2,
        deaths: 0,
      })}\n`,
    );

    const result = renderDailyFrame({
      archiveDir,
      outDir,
      date: "2026-12-07",
      useEngine: false,
      seed: "test-daily",
      steps: 8,
    });

    expect(result.mediumId).toBe("pale-shelf");
    expect(result.usedEngine).toBe(false);
    expect(result.width).toBe(64);
    expect(result.height).toBe(64);
    expect(result.bytes).toBeGreaterThan(100);

    const dated = new Uint8Array(readFileSync(result.datedPath));
    const latest = new Uint8Array(readFileSync(result.latestPath));
    expect(dated.length).toBe(latest.length);
    expect(Array.from(dated)).toEqual(Array.from(latest));
    const meta = decodePngMeta(dated);
    expect(meta.width).toBe(64);
    expect(meta.height).toBe(64);
  }, 60_000);
});

import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_DAY_BEATS,
  formatDaySummary,
  parseDayArgs,
  runDay,
} from "./day";

describe("runDay (P5-7)", () => {
  it("runs mock beats and writes a non-empty archive", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-day-"));
    const result = await runDay({
      beats: 3,
      archiveDir: dir,
      queue: ["crimson-reef"],
    });

    expect(result.beats).toBe(3);
    expect(result.events).toBeGreaterThan(0);
    expect(existsSync(result.eventsPath)).toBe(true);
    expect(existsSync(result.lineagePath)).toBe(true);

    const raw = readFileSync(result.eventsPath, "utf8");
    expect(raw.trim().split("\n").length).toBe(result.events);
    expect(result.langfuseEnabled).toBe(false);
    expect(result.contacts.length).toBeGreaterThan(0);
    expect(result.contactSummary.contacts).toBe(result.contacts.length);
    expect(formatDaySummary(result)).toMatch(/day ok beats=3/);
    expect(formatDaySummary(result)).toMatch(/langfuse=off/);
    expect(formatDaySummary(result)).toMatch(/gpuSec=/);
  });

  it("parses CLI args with defaults", () => {
    expect(parseDayArgs([])).toEqual({
      beats: DEFAULT_DAY_BEATS,
      archiveDir: "tmp/day",
      checkpointPath: undefined,
      help: false,
    });
    expect(parseDayArgs(["--beats", "2", "--archive-dir", "out/d"])).toEqual({
      beats: 2,
      archiveDir: "out/d",
      checkpointPath: undefined,
      help: false,
    });
  });
});

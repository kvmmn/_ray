import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_DAY_BEATS,
  berlinDateStamp,
  formatDaySummary,
  parseDayArgs,
  runDay,
} from "./day";
import { FileEntryCheckpointStore } from "./entry-checkpoints";
import { createLifeState } from "./state";

describe("runDay (P5-7 / R1-1 / R1-2)", () => {
  it("runs mock beats and writes a non-empty archive with real initial genome", async () => {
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
    expect(result.day).toBe(1);
    expect(result.state.turn?.enteredAt).not.toBe("1970-01-01T00:00:00.000Z");
    expect(result.state.genome.inner.genes.length).toBeGreaterThanOrEqual(100);
    expect(result.state.genome.inner.genes.length).toBeLessThanOrEqual(200);
    expect(result.state.genome.outer.shape).toEqual([32, 32]);

    const raw = readFileSync(result.eventsPath, "utf8");
    expect(raw.trim().split("\n").length).toBe(result.events);
    expect(result.langfuseEnabled).toBe(false);
    expect(result.contacts.length).toBeGreaterThan(0);
    expect(result.contactSummary.contacts).toBe(result.contacts.length);
    expect(formatDaySummary(result)).toMatch(/day ok beats=3/);
    expect(formatDaySummary(result)).toMatch(/langfuse=off/);
    expect(formatDaySummary(result)).toMatch(/gpuSec=/);
  });

  it("carries state and persistent entry checkpoints across sequential days (day 1 -> day 2, not 7)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-day-seq-"));
    const statePath = join(dir, "life-state.json");
    const entryPath = join(dir, "entry-checkpoints.json");

    const day1At = new Date("2026-12-22T06:00:00.000Z");
    const day1 = await runDay({
      beats: 6,
      archiveDir: join(dir, "day1"),
      queue: ["crimson-reef", "pale-shelf"],
      stateInPath: statePath,
      stateOutPath: statePath,
      entryCheckpointsPath: entryPath,
      now: () => day1At,
    });

    expect(day1.day).toBe(1);
    expect(day1.state.turn?.mediumId).toBe("crimson-reef");
    expect(day1.state.turn?.enteredAt).toBe(day1At.toISOString());
    expect(existsSync(statePath)).toBe(true);
    expect(existsSync(entryPath)).toBe(true);

    const cpId = day1.state.turn!.checkpointId;
    const day1Cp = new FileEntryCheckpointStore(entryPath).load(cpId);
    expect(day1Cp).not.toBeNull();
    expect(day1Cp!.genome.inner.genes).toHaveLength(190);
    expect(day1Cp!.genome.outer.shape).toEqual([32, 32]);

    const day2At = new Date("2026-12-23T06:00:00.000Z");
    const day2 = await runDay({
      beats: 6,
      archiveDir: join(dir, "day2"),
      stateInPath: statePath,
      stateOutPath: statePath,
      entryCheckpointsPath: entryPath,
      now: () => day2At,
    });

    expect(day2.day).toBe(2);
    expect(day2.state.turn?.mediumId).toBe("crimson-reef");
    expect(day2.state.turn?.enteredAt).toBe(day1At.toISOString());
    expect(day2.state.turn?.checkpointId).toBe(cpId);
    expect(day2.state.body.age).toBeGreaterThan(day1.state.body.age);
    expect(day2.state.genome.inner.genes).not.toEqual(
      day1.state.genome.inner.genes,
    );
    expect(day2.state.genome.inner.genes.length).toBeLessThanOrEqual(200);
    expect(new FileEntryCheckpointStore(entryPath).load(cpId)).not.toBeNull();
  });

  it("createLifeState seeds the real 190-gene fibroblast strand and 32x32 NCA", () => {
    const state = createLifeState();
    expect(state.genome.inner.genes).toHaveLength(190);
    expect(state.genome.outer.shape).toEqual([32, 32]);
    expect(state.genome.outer.nca).toBeInstanceOf(Float32Array);
    expect(state.genome.outer.seed).toBeInstanceOf(Uint8Array);
    expect(state.genome.outer.seed).toHaveLength(32 * 32);
  });

  it("berlinDateStamp formats dates in Europe/Berlin across CET and CEST", () => {
    // Winter (CET = UTC+1)
    expect(berlinDateStamp(new Date("2026-12-15T22:30:00.000Z"))).toBe(
      "2026-12-15",
    );
    expect(berlinDateStamp(new Date("2026-12-15T23:30:00.000Z"))).toBe(
      "2026-12-16",
    );
    // Summer (CEST = UTC+2)
    expect(berlinDateStamp(new Date("2026-07-15T21:30:00.000Z"))).toBe(
      "2026-07-15",
    );
    expect(berlinDateStamp(new Date("2026-07-15T22:30:00.000Z"))).toBe(
      "2026-07-16",
    );
  });

  it("parses CLI args with defaults and continuity paths", () => {
    expect(parseDayArgs([])).toEqual({
      beats: DEFAULT_DAY_BEATS,
      archiveDir: "tmp/day",
      checkpointPath: undefined,
      stateInPath: undefined,
      stateOutPath: undefined,
      entryCheckpointsPath: undefined,
      help: false,
    });
    expect(
      parseDayArgs([
        "--beats",
        "2",
        "--archive-dir",
        "out/d",
        "--state-in",
        "life/state/life-state.json",
        "--state-out",
        "life/state/life-state.json",
        "--entry-checkpoints",
        "life/state/entry-checkpoints.json",
      ]),
    ).toEqual({
      beats: 2,
      archiveDir: "out/d",
      checkpointPath: undefined,
      stateInPath: "life/state/life-state.json",
      stateOutPath: "life/state/life-state.json",
      entryCheckpointsPath: "life/state/entry-checkpoints.json",
      help: false,
    });
  });
});

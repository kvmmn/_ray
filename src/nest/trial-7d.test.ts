import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  formatTrialSummary,
  parseTrial7dArgs,
  runTrial7dCli,
} from "./trial-7d-cli";
import {
  TRIAL_DAYS,
  TRIAL_QUEUE,
  runSevenDayTrial,
} from "./trial-7d";

describe("seven-day trial (P10-1)", () => {
  it("runs 7 consecutive mock days on crimson-reef with gates", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-trial-"));
    const report = await runSevenDayTrial({
      trialDir: dir,
      beatsPerDay: 2,
      writtenAt: "2026-12-07T12:00:00.000Z",
    });

    expect(report.ok).toBe(true);
    expect(report.succeeded).toBe(TRIAL_DAYS);
    expect(report.failed).toBe(0);
    expect(report.medium).toBe(TRIAL_QUEUE[0]);
    expect(report.results).toHaveLength(7);
    expect(report.results.every((r) => r.ok && r.gatesOk)).toBe(true);
    // Turn may leave after the week cap; any open Medium must stay crimson-reef.
    expect(
      report.results.every(
        (r) => r.mediumId === null || r.mediumId === "crimson-reef",
      ),
    ).toBe(true);
    expect(report.results.some((r) => r.mediumId === "crimson-reef")).toBe(
      true,
    );
    expect(report.totalEvents).toBeGreaterThan(0);
    expect(existsSync(join(dir, "trial-report.json"))).toBe(true);
    expect(existsSync(join(dir, "trial-report.md"))).toBe(true);
    expect(existsSync(join(dir, "days", "day-07", "events.jsonl"))).toBe(true);
    expect(existsSync(join(dir, "days", "day-07", "life-state.json"))).toBe(
      true,
    );

    const json = JSON.parse(
      readFileSync(join(dir, "trial-report.json"), "utf8"),
    );
    expect(json.succeeded).toBe(7);
    expect(formatTrialSummary(report)).toMatch(/trial-7d ok 7\/7/);
  }, 60_000);

  it("parses CLI args", () => {
    expect(
      parseTrial7dArgs(["--trial-dir", "tmp/t", "--beats", "3", "--skip-gates"]),
    ).toEqual({
      trialDir: "tmp/t",
      beats: 3,
      skipGates: true,
      help: false,
    });
  });

  it("CLI run matches harness", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-trial-cli-"));
    const report = await runTrial7dCli({
      trialDir: dir,
      beats: 2,
      skipGates: false,
      help: false,
    });
    expect(report.ok).toBe(true);
    expect(report.succeeded).toBe(7);
  }, 60_000);
});

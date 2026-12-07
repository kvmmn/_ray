import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIM_BEATS_PER_DAY,
  DEFAULT_SIM_DAYS,
  runSimulation,
} from "./sim";

describe("30-day mock simulation (P5-8)", () => {
  it("runs 30 days without error, grows genome distance, and records a death", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-sim-"));
    const result = await runSimulation({
      days: DEFAULT_SIM_DAYS,
      beatsPerDay: DEFAULT_SIM_BEATS_PER_DAY,
      archiveDir: dir,
      forceDeathOnDay: 8,
    });

    expect(result.totalBeats).toBe(30 * 2);
    expect(result.deaths).toBeGreaterThanOrEqual(1);
    expect(result.deathEvents).toBeGreaterThanOrEqual(1);
    expect(result.heartbeatEvents).toBe(result.totalBeats);
    expect(result.maxGenomeDistance).toBeGreaterThan(0.01);
    // After death rollback + more Contacts, final distance should still move.
    expect(result.finalGenomeDistance).toBeGreaterThan(0);
  }, 60_000);
});

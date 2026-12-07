import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JsonlArchivist } from "../archive/archivist";
import { CellGemmaRequestError } from "../engines/cellgemma";
import { GpuBudget } from "../engines/gpu-budget";
import type { InteractionEngine } from "../engines/types";
import { forceQuietFromEnv } from "./nodes";
import { runHeartbeat } from "./heartbeat";
import { createLifeState } from "./state";

describe("quiet day (P6-6)", () => {
  it("forceQuiet skips GeneShift and archives quiet_day", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-quiet-"));
    const archivist = new JsonlArchivist({ dir });
    const seed = createLifeState({ queue: ["crimson-reef"], deaths: 0 });
    const beforeGenes = [...seed.genome.inner.genes];

    const after = await runHeartbeat(seed, {
      archivist,
      interaction: { forceQuiet: "quota" },
    });

    expect(after.genome.inner.genes).toEqual(beforeGenes);
    expect(after.body.age).toBeGreaterThan(seed.body.age);

    const kinds = archivist.readEvents().map((e) => e.kind);
    expect(kinds).toContain("quiet_day");
    expect(kinds).not.toContain("gene_shift");
    const quiet = archivist.readEvents().find((e) => e.kind === "quiet_day");
    expect(quiet?.kind === "quiet_day" && quiet.reason).toBe("quota");
  });

  it("failing engine after retry reaches quiet day", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-quiet2-"));
    const archivist = new JsonlArchivist({ dir });
    let calls = 0;
    const engine: InteractionEngine = {
      id: "boom",
      respond: async () => {
        calls += 1;
        throw new CellGemmaRequestError("GPU gone", { retryable: true });
      },
    };
    const budget = new GpuBudget({
      now: () => Date.parse("2026-12-07T12:00:00Z"),
    });
    const seed = createLifeState({ queue: ["pale-shelf"] });
    const genesBefore = [...seed.genome.inner.genes];

    const after = await runHeartbeat(seed, {
      archivist,
      interaction: { engine, budget, retries: 1 },
    });

    expect(calls).toBe(2);
    expect(after.genome.inner.genes).toEqual(genesBefore);
    expect(budget.spent()).toBe(120);
    const quiet = archivist.readEvents().find((e) => e.kind === "quiet_day");
    expect(quiet?.kind === "quiet_day" && quiet.reason).toBe("space_error");
  });

  it("forceQuietFromEnv maps RAY_FORCE_QUIET", () => {
    expect(forceQuietFromEnv({ RAY_FORCE_QUIET: "1" })).toBe("space_error");
    expect(forceQuietFromEnv({ RAY_FORCE_QUIET: "quota" })).toBe("quota");
    expect(forceQuietFromEnv({})).toBeNull();
  });
});

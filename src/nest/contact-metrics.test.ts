import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GpuBudget } from "../engines/gpu-budget";
import { createMockEngine } from "../engines/mock";
import {
  _resetContactMetricsForTests,
  contactMetricsToLangfuseAttributes,
  recordContactMetrics,
  subscribeContactMetrics,
  summarizeContactMetrics,
  type ContactMetrics,
} from "./contact-metrics";
import { formatDaySummary, runDay } from "./day";
import { createInteractionNode } from "./nodes";
import { createLifeState } from "./state";

afterEach(() => {
  _resetContactMetricsForTests();
  delete process.env.LANGFUSE_PUBLIC_KEY;
  delete process.env.LANGFUSE_SECRET_KEY;
});

describe("contact metrics (P9-2)", () => {
  it("maps stable Langfuse metadata field names", () => {
    const attrs = contactMetricsToLangfuseAttributes({
      mediumId: "crimson-reef",
      wallMs: 42,
      spentSec: 60,
      attempts: 1,
      ok: true,
      budget: {
        dayKey: "2026-12-07",
        spentSec: 60,
        remainingSec: 240,
        capSec: 300,
      },
    });
    expect(attrs.metadata).toMatchObject({
      wall_ms: 42,
      gpu_reserve_sec: 60,
      contact_ok: true,
      medium_id: "crimson-reef",
      gpu_budget_cap_sec: 300,
      gpu_budget_remaining_sec: 240,
    });
    expect(attrs.level).toBe("DEFAULT");
  });

  it("records quiet reason on failed Contact", () => {
    const attrs = contactMetricsToLangfuseAttributes({
      mediumId: null,
      wallMs: 0,
      spentSec: 0,
      attempts: 0,
      ok: false,
      quiet: "quota",
      detail: "daily GPU budget exhausted",
    });
    expect(attrs.metadata.quiet_reason).toBe("quota");
    expect(attrs.level).toBe("WARNING");
    expect(attrs.statusMessage).toBe("quiet:quota");
  });

  it("fans out to sinks without Langfuse secrets", async () => {
    const seen: ContactMetrics[] = [];
    const stop = subscribeContactMetrics((m) => seen.push(m));
    await recordContactMetrics({
      mediumId: "pale-shelf",
      wallMs: 5,
      spentSec: 60,
      attempts: 1,
      ok: true,
    });
    stop();
    expect(seen).toHaveLength(1);
    expect(seen[0]?.spentSec).toBe(60);
  });

  it("interaction node emits metrics on mock Contact", async () => {
    const seen: ContactMetrics[] = [];
    const stop = subscribeContactMetrics((m) => seen.push(m));
    const node = createInteractionNode({
      engine: createMockEngine({ id: "metrics-mock" }),
      budget: new GpuBudget({ capSec: 300, reserveSec: 60 }),
    });
    const state = createLifeState({
      queue: ["crimson-reef"],
      turn: {
        mediumId: "crimson-reef",
        enteredAt: "1970-01-01T00:00:00.000Z",
        checkpointId: "c",
        day: 1,
        novelty: [],
      },
    });
    await node(state);
    stop();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      mediumId: "crimson-reef",
      ok: true,
      spentSec: 60,
      attempts: 1,
    });
    expect(seen[0]!.wallMs).toBeGreaterThanOrEqual(0);
    expect(seen[0]!.budget?.capSec).toBe(300);
  });

  it("forced quiet emits zero-spend metrics", async () => {
    const seen: ContactMetrics[] = [];
    const stop = subscribeContactMetrics((m) => seen.push(m));
    const node = createInteractionNode({ forceQuiet: "quota" });
    await node(
      createLifeState({
        turn: {
          mediumId: "crimson-reef",
          enteredAt: "1970-01-01T00:00:00.000Z",
          checkpointId: "c",
          day: 1,
          novelty: [],
        },
      }),
    );
    stop();
    expect(seen[0]).toMatchObject({
      ok: false,
      quiet: "quota",
      spentSec: 0,
      wallMs: 0,
      attempts: 0,
    });
  });

  it("runDay rollup includes contact summary", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-p92-"));
    const result = await runDay({
      beats: 2,
      archiveDir: dir,
      queue: ["crimson-reef"],
      langfuse: false,
    });
    expect(result.contacts.length).toBeGreaterThan(0);
    expect(result.contactSummary).toEqual(
      summarizeContactMetrics(result.contacts),
    );
    expect(result.contactSummary.spentSec).toBeGreaterThan(0);
    expect(formatDaySummary(result)).toMatch(/gpuSec=\d+/);
    expect(formatDaySummary(result)).toMatch(/wallMs=\d+/);
  });
});

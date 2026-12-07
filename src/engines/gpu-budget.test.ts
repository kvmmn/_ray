import { describe, expect, it, vi } from "vitest";
import { createGenome } from "../genome";
import {
  CellGemmaConfigError,
  CellGemmaRequestError,
  CellGemmaTimeoutError,
} from "./cellgemma";
import {
  GpuBudget,
  GPU_CALL_RESERVE_SEC,
  GPU_DAILY_CAP_SEC,
  dayKeyFor,
  parseGpuBudget,
  serializeGpuBudget,
} from "./gpu-budget";
import { createMockEngine } from "./mock";
import {
  classifyQuietReason,
  respondWithBudget,
} from "./respond-with-budget";
import type { InteractionEngine, Perturbation } from "./types";

function sampleGenome() {
  return createGenome({
    inner: { genes: ["ACTB", "GAPDH", "TP53", "VIM", "COL1A1"] },
    outer: {
      nca: new Float32Array([0.1, 0.2, 0.3, 0.4]),
      seed: new Uint8Array(16).fill(1),
      shape: [4, 4],
    },
  });
}

const perturbation: Perturbation = { name: "tectonic_edge", intensity: 0.8 };

describe("GpuBudget (P4-7)", () => {
  it("starts empty under the ZeroGPU defaults", () => {
    const budget = new GpuBudget({ now: () => Date.parse("2026-12-07T10:00:00Z") });
    expect(budget.capSec).toBe(GPU_DAILY_CAP_SEC);
    expect(budget.reserveSec).toBe(GPU_CALL_RESERVE_SEC);
    expect(budget.spent()).toBe(0);
    expect(budget.canSpend()).toBe(true);
    expect(budget.remaining()).toBe(300);
  });

  it("blocks when reserve would exceed the remaining cap", () => {
    const budget = new GpuBudget({
      capSec: 120,
      reserveSec: 60,
      now: () => Date.parse("2026-12-07T10:00:00Z"),
    });
    budget.recordSpend(60);
    expect(budget.canSpend(60)).toBe(true);
    budget.recordSpend(60);
    expect(budget.canSpend(60)).toBe(false);
    expect(budget.remaining()).toBe(0);
  });

  it("resets spend on Europe/Berlin day rollover", () => {
    // 22:30 UTC on Dec 7 = 23:30 Berlin (CET); next instant after midnight Berlin.
    let t = Date.parse("2026-12-07T22:30:00Z");
    const budget = new GpuBudget({
      now: () => t,
      capSec: 300,
      reserveSec: 60,
    });
    const dayA = budget.currentDayKey();
    budget.recordSpend(180);
    expect(budget.spent()).toBe(180);

    t = Date.parse("2026-12-07T23:00:00Z"); // still Dec 8 00:00 Berlin
    expect(dayKeyFor(t)).not.toBe(dayA);
    expect(budget.spent()).toBe(0);
    expect(budget.canSpend(60)).toBe(true);
  });

  it("round-trips through JSON snapshot", () => {
    const budget = new GpuBudget({
      now: () => Date.parse("2026-12-07T12:00:00Z"),
    });
    budget.recordSpend(60);
    const raw = serializeGpuBudget(budget.toSnapshot());
    const restored = GpuBudget.fromSnapshot(parseGpuBudget(raw), {
      now: () => Date.parse("2026-12-07T12:00:00Z"),
    });
    expect(restored.spent()).toBe(60);
    expect(restored.currentDayKey()).toBe(budget.currentDayKey());
  });
});

describe("respondWithBudget (P4-7)", () => {
  it("returns shifts and records reserve when under budget", async () => {
    const engine = createMockEngine();
    const budget = new GpuBudget({
      capSec: 300,
      reserveSec: 60,
      now: () => Date.parse("2026-12-07T12:00:00Z"),
    });
    const result = await respondWithBudget(
      engine,
      sampleGenome(),
      perturbation,
      budget,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.shifts.length).toBeGreaterThan(0);
      expect(result.spentSec).toBe(60);
    }
    expect(budget.spent()).toBe(60);
  });

  it("returns quiet quota without calling the engine when over budget", async () => {
    const respond = vi.fn(async () => []);
    const engine: InteractionEngine = { id: "spy", respond };
    const budget = new GpuBudget({
      capSec: 60,
      reserveSec: 60,
      now: () => Date.parse("2026-12-07T12:00:00Z"),
    });
    budget.recordSpend(60);

    const result = await respondWithBudget(
      engine,
      sampleGenome(),
      perturbation,
      budget,
    );
    expect(result).toEqual({
      ok: false,
      quiet: "quota",
      detail: "daily GPU budget exhausted",
      attempts: 0,
      spentSec: 0,
    });
    expect(respond).not.toHaveBeenCalled();
    expect(budget.spent()).toBe(60);
  });

  it("retries once on retryable failure then quiets, spending twice", async () => {
    let calls = 0;
    const engine: InteractionEngine = {
      id: "flaky",
      respond: async () => {
        calls += 1;
        throw new CellGemmaRequestError("transient", { retryable: true });
      },
    };
    const budget = new GpuBudget({
      now: () => Date.parse("2026-12-07T12:00:00Z"),
    });
    const result = await respondWithBudget(
      engine,
      sampleGenome(),
      perturbation,
      budget,
      { retries: 1 },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.quiet).toBe("space_error");
      expect(result.attempts).toBe(2);
      expect(result.spentSec).toBe(120);
    }
    expect(calls).toBe(2);
    expect(budget.spent()).toBe(120);
  });

  it("does not retry non-retryable errors", async () => {
    let calls = 0;
    const engine: InteractionEngine = {
      id: "fail",
      respond: async () => {
        calls += 1;
        throw new CellGemmaRequestError("Space exploded", {
          retryable: false,
        });
      },
    };
    const budget = new GpuBudget({
      now: () => Date.parse("2026-12-07T12:00:00Z"),
    });
    const result = await respondWithBudget(
      engine,
      sampleGenome(),
      perturbation,
      budget,
      { retries: 1 },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.quiet).toBe("space_error");
      expect(result.detail).toMatch(/exploded/);
      expect(result.attempts).toBe(1);
      expect(result.spentSec).toBe(60);
    }
    expect(calls).toBe(1);
    expect(budget.spent()).toBe(60);
  });

  it("classifies config / timeout / quota messages", () => {
    expect(classifyQuietReason(new CellGemmaConfigError("no token"))).toBe(
      "config",
    );
    expect(classifyQuietReason(new CellGemmaTimeoutError("slow"))).toBe(
      "timeout",
    );
    expect(
      classifyQuietReason(
        new CellGemmaRequestError(
          "exceeded free ZeroGPU quota (270s requested vs. 267s left)",
          { retryable: false },
        ),
      ),
    ).toBe("quota");
  });
});

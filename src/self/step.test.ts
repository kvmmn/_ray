import { describe, expect, it, vi } from "vitest";
import { createSelfState, step } from "./step";
import type { Body } from "./types";

function assertBodyInvariants(body: Body): void {
  const numericFields = [
    body.age,
    body.vitality,
    body.warmth,
    body.tension,
    body.curiosity,
    body.coherence,
    body.hue,
    body.scale,
    body.x,
    body.y,
    body.vx,
    body.vy,
  ];
  for (const value of numericFields) {
    expect(Number.isFinite(value)).toBe(true);
  }

  const boundedTraits = [
    body.vitality,
    body.warmth,
    body.tension,
    body.curiosity,
    body.coherence,
  ];
  for (const trait of boundedTraits) {
    expect(trait).toBeGreaterThanOrEqual(0);
    expect(trait).toBeLessThanOrEqual(1);
  }

  expect(body.form).toHaveLength(12);
  for (const entry of body.form) {
    expect(Number.isFinite(entry)).toBe(true);
  }
}

describe("step (headless Node simulation)", () => {
  it("runs in Node without window or document", () => {
    expect(typeof window).toBe("undefined");
    expect(typeof document).toBe("undefined");
  });

  it("initializes SelfState with innate tendencies, germination trace, and zero clock", () => {
    const defaultState = createSelfState();
    expect(defaultState.clock).toBe(0);
    expect(defaultState.field.width).toBe(1);
    expect(defaultState.field.height).toBe(1);

    const ids = defaultState.membrane.list().map((t) => t.id);
    expect(ids).toContain("breath");
    expect(ids).toContain("echo-seed");

    const entries = defaultState.trace.list();
    expect(entries.some((e) => e.note === "Ray germinates" && e.source === "germ")).toBe(true);

    const sizedState = createSelfState({ width: 640, height: 480 });
    expect(sizedState.field.width).toBe(640);
    expect(sizedState.field.height).toBe(480);
  });

  it("advances age, field time, and clock cleanly over 120 steps while preserving Body invariants", () => {
    const state = createSelfState({ width: 800, height: 600 });
    const dt = 1 / 60;
    const rng = () => 0.5;

    for (let i = 0; i < 120; i++) {
      const result = step(state, dt, rng);
      expect(result.dt).toBeCloseTo(dt, 10);
      expect(result.stimuli).toEqual([]);
      assertBodyInvariants(state.body);
    }

    expect(state.clock).toBeCloseTo(2, 6);
    expect(state.body.age).toBeCloseTo(2, 6);
    expect(state.field.time).toBeCloseTo(2, 6);
  });

  it("clamps excessive, negative, and NaN dt values safely", () => {
    const state = createSelfState();

    const capped = step(state, 1.5);
    expect(capped.dt).toBe(0.05);
    expect(state.clock).toBeCloseTo(0.05, 10);

    const negative = step(state, -0.2);
    expect(negative.dt).toBe(0);
    expect(state.clock).toBeCloseTo(0.05, 10);

    const nanStep = step(state, Number.NaN);
    expect(nanStep.dt).toBe(0);
    expect(state.clock).toBeCloseTo(0.05, 10);
    assertBodyInvariants(state.body);
  });

  it("drains touch and signal stimuli, updates body and trace, and grows the echo tendency", () => {
    const state = createSelfState({ width: 400, height: 400 });
    const dt = 1 / 60;
    const rng = () => 0.25;

    // Advance past breath's 0.8s touch-note cooldown
    for (let i = 0; i < 60; i++) {
      step(state, dt, rng);
    }

    const beforeTouch = {
      tension: state.body.tension,
      warmth: state.body.warmth,
      curiosity: state.body.curiosity,
    };
    state.field.pressure = { x: 0.8, y: 0.2, force: 1 };
    state.channel.send("touch", 0.7, { x: 0.8, y: 0.2 });

    const touchResult = step(state, dt, rng);
    expect(touchResult.stimuli).toHaveLength(1);
    expect(touchResult.stimuli[0].kind).toBe("touch");
    expect(state.body.tension).toBeGreaterThan(beforeTouch.tension);
    expect(state.body.warmth).toBeGreaterThan(beforeTouch.warmth);
    expect(state.body.curiosity).toBeGreaterThan(beforeTouch.curiosity);
    expect(state.trace.list().some((e) => e.note.includes("touched"))).toBe(true);

    // Channel should be empty on the next step
    expect(step(state, dt, rng).stimuli).toEqual([]);

    // Send 3 signals to cross echo-seed thresholds (signalCount >= 3, curiosity >= 0.72)
    const hueBeforeSignals = state.body.hue;
    const warmthBeforeSignals = state.body.warmth;

    state.channel.send("signal", 0.55, "first light");
    step(state, dt, rng);
    state.channel.send("signal", 0.55, "second wave");
    step(state, dt, rng);
    state.channel.send("signal", 0.55, "third resonance");
    step(state, dt, rng);

    expect(state.body.hue).not.toBe(hueBeforeSignals);
    expect(state.body.warmth).toBeGreaterThan(warmthBeforeSignals);
    expect(
      state.trace.list().some((e) => e.note.includes("signal folds in:")),
    ).toBe(true);

    // Echo tendency should now be attached and active across further headless steps
    const tendencyIds = state.membrane.list().map((t) => t.id);
    expect(tendencyIds).toContain("echo");
    expect(
      state.trace
        .list()
        .some((e) => e.note === "something new begins to form" && e.source === "echo"),
    ).toBe(true);

    for (let i = 0; i < 30; i++) {
      step(state, dt, rng);
      assertBodyInvariants(state.body);
    }
  });

  it("forwards the rng function to tendencies through PulseContext", () => {
    const state = createSelfState();
    const values = [0.125, 0.875];
    let index = 0;
    const rng = vi.fn(() => values[index++ % values.length]);
    const observed: number[] = [];

    state.membrane.attach({
      id: "rng-probe",
      attachedAt: 0,
      sense(ctx) {
        expect(ctx.rng).toBe(rng);
        observed.push(ctx.rng());
      },
      integrate(ctx) {
        expect(ctx.rng).toBe(rng);
        observed.push(ctx.rng());
      },
    });

    step(state, 1 / 60, rng);

    expect(rng).toHaveBeenCalledTimes(2);
    expect(observed).toEqual([0.125, 0.875]);
  });
});

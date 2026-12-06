import { describe, expect, it, vi } from "vitest";
import { soften } from "./body";
import { createRng, restoreRng } from "./rng";
import { createSelfState, step } from "./step";
import type { Tendency } from "./types";

function draw(rng: () => number, count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(rng());
  return out;
}

function createJitterTendency(attachedAt = 0): Tendency {
  return {
    id: "rng-jitter",
    attachedAt,
    integrate(ctx) {
      const nudge = (ctx.rng() - 0.5) * 0.04;
      const hueShift = ctx.rng() * 3;
      ctx.body.curiosity = soften(ctx.body.curiosity + nudge);
      ctx.body.hue = (ctx.body.hue + hueShift) % 360;
    },
  };
}

function runHeadlessSimulation(opts: {
  seed: number | string;
  useStateSeed?: boolean;
}) {
  const state = opts.useStateSeed
    ? createSelfState({ width: 800, height: 600, seed: opts.seed })
    : createSelfState({ width: 800, height: 600 });
  const explicitRng = opts.useStateSeed ? undefined : createRng(opts.seed);
  const dt = 1 / 60;
  const drainedAt: number[] = [];

  state.membrane.attach(createJitterTendency(state.clock));

  for (let i = 0; i < 240; i++) {
    if (i === 55) {
      state.field.pressure = { x: 0.72, y: 0.34, force: 1 };
      state.channel.send("touch", 0.7, { x: 0.72, y: 0.34 });
    }
    if (i === 70) {
      state.channel.send("signal", 0.55, "first light");
    }
    if (i === 95) {
      state.channel.send("signal", 0.55, "second wave");
    }
    if (i === 120) {
      state.channel.send("signal", 0.55, "third resonance");
    }
    if (i === 165) {
      state.field.pressure = { x: 0.28, y: 0.66, force: 0.9 };
      state.channel.send("touch", 0.6, { x: 0.28, y: 0.66 });
    }

    const res = explicitRng ? step(state, dt, explicitRng) : step(state, dt);
    for (const s of res.stimuli) {
      drainedAt.push(s.at);
    }
  }

  return {
    body: state.body,
    field: state.field,
    clock: state.clock,
    trace: state.trace.list(),
    membrane: state.membrane.list().map(({ id, attachedAt }) => ({ id, attachedAt })),
    drainedAt,
    rngState: (explicitRng ?? state.rng)!.getState(),
  };
}

describe("rng (seeded deterministic PRNG)", () => {
  it("produces the exact same 1,000-number sequence in [0, 1) for the same numeric seed", () => {
    const a = draw(createRng(42), 1000);
    const b = draw(createRng(42), 1000);

    expect(a).toEqual(b);
    for (const value of a) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("produces the exact same 1,000-number sequence in [0, 1) for the same string seed", () => {
    const a = draw(createRng("crimson-reef-day-1"), 1000);
    const b = draw(createRng("crimson-reef-day-1"), 1000);

    expect(a).toEqual(b);
    for (const value of a) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }

    // Also deterministic for empty and Unicode strings
    expect(draw(createRng(""), 32)).toEqual(draw(createRng(""), 32));
    expect(draw(createRng("ری"), 32)).toEqual(draw(createRng("ری"), 32));
  });

  it("produces different sequences for different numeric and string seeds", () => {
    expect(draw(createRng(0), 16)).not.toEqual(draw(createRng(1), 16));
    expect(draw(createRng(42), 16)).not.toEqual(draw(createRng(43), 16));
    expect(draw(createRng(0.1), 16)).not.toEqual(draw(createRng(0.2), 16));
    expect(draw(createRng("seed-a"), 16)).not.toEqual(draw(createRng("seed-b"), 16));
    expect(draw(createRng("ray"), 16)).not.toEqual(draw(createRng("ray!"), 16));
  });

  it("restores exact continuation from getState() via restoreRng()", () => {
    const rng = createRng("checkpoint-test");
    const initialSnapshot = rng.getState();
    expect(Number.isInteger(initialSnapshot)).toBe(true);
    expect(initialSnapshot).toBeGreaterThanOrEqual(0);
    expect(initialSnapshot).toBeLessThanOrEqual(0xffffffff);

    const freshRestored = restoreRng(initialSnapshot);
    const prefix = draw(rng, 128);
    expect(draw(freshRestored, 128)).toEqual(prefix);

    const midSnapshot = rng.getState();
    const midRestored = restoreRng(midSnapshot);
    const tailOriginal = draw(rng, 256);
    const tailRestored = draw(midRestored, 256);

    expect(tailRestored).toEqual(tailOriginal);
    expect(midRestored.getState()).toBe(rng.getState());
  });
});

describe("end-to-end Ray determinism", () => {
  it("reproduces identical state across two independent 240-step runs with the same seed", () => {
    const nowSpy = vi.spyOn(performance, "now");
    try {
      nowSpy.mockReturnValue(1111.5);
      const runA = runHeadlessSimulation({ seed: 20261206 });

      nowSpy.mockReturnValue(999999.25);
      const runB = runHeadlessSimulation({ seed: 20261206 });

      expect(nowSpy).not.toHaveBeenCalled();
      expect(runA.body).toEqual(runB.body);
      expect(runA.field).toEqual(runB.field);
      expect(runA.clock).toBe(runB.clock);
      expect(runA.trace).toEqual(runB.trace);
      expect(runA.membrane).toEqual(runB.membrane);
      expect(runA.drainedAt).toEqual(runB.drainedAt);
      expect(runA.rngState).toBe(runB.rngState);

      // Confirm echo actually spawned with a simulation-clock attachedAt
      const echoEntry = runA.membrane.find((t) => t.id === "echo");
      expect(echoEntry).toBeDefined();
      expect(echoEntry!.attachedAt).toBeGreaterThan(0);
      expect(echoEntry!.attachedAt).toBeLessThanOrEqual(runA.clock);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("supports seed option on createSelfState() and reproduces identical runs without passing rng to step()", () => {
    const runA = runHeadlessSimulation({ seed: "ray-born-seeded", useStateSeed: true });
    const runB = runHeadlessSimulation({ seed: "ray-born-seeded", useStateSeed: true });
    const runExplicit = runHeadlessSimulation({ seed: "ray-born-seeded", useStateSeed: false });

    expect(runA).toEqual(runB);
    expect(runA).toEqual(runExplicit);
  });

  it("diverges when two runs use different seeds with a tendency consuming ctx.rng()", () => {
    const runA = runHeadlessSimulation({ seed: "seed-alpha" });
    const runB = runHeadlessSimulation({ seed: "seed-beta" });

    expect(runA.body.hue).not.toBe(runB.body.hue);
    expect(runA.body.curiosity).not.toBe(runB.body.curiosity);
    expect(runA.body).not.toEqual(runB.body);
  });
});

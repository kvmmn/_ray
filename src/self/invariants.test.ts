import { describe, expect, it, vi } from "vitest";
import { resizeField } from "./field";
import { createRng } from "./rng";
import { deserialize, serialize } from "./serialize";
import { createSelfState, step, type SelfState } from "./step";
import { MAX_TRACE } from "./trace";
import type { Body, Field } from "./types";

type StepSnapshot = {
  age: number;
  clock: number;
  fieldTime: number;
};

function check(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Invariant violation: ${message}`);
  }
}

/**
 * Reusable assertion helper verifying all Body numeric, range, and shape invariants.
 * Optionally checks monotonic age progression against a prior step's age.
 */
export function assertBodyInvariants(body: Body, prevAge?: number): void {
  check(Number.isFinite(body.age), `body.age is not finite (${body.age})`);
  check(Number.isFinite(body.vitality), `body.vitality is not finite (${body.vitality})`);
  check(Number.isFinite(body.warmth), `body.warmth is not finite (${body.warmth})`);
  check(Number.isFinite(body.tension), `body.tension is not finite (${body.tension})`);
  check(Number.isFinite(body.curiosity), `body.curiosity is not finite (${body.curiosity})`);
  check(Number.isFinite(body.coherence), `body.coherence is not finite (${body.coherence})`);
  check(Number.isFinite(body.hue), `body.hue is not finite (${body.hue})`);
  check(Number.isFinite(body.scale), `body.scale is not finite (${body.scale})`);
  check(Number.isFinite(body.x), `body.x is not finite (${body.x})`);
  check(Number.isFinite(body.y), `body.y is not finite (${body.y})`);
  check(Number.isFinite(body.vx), `body.vx is not finite (${body.vx})`);
  check(Number.isFinite(body.vy), `body.vy is not finite (${body.vy})`);

  check(body.vitality >= 0 && body.vitality <= 1, `body.vitality out of [0, 1] (${body.vitality})`);
  check(body.warmth >= 0 && body.warmth <= 1, `body.warmth out of [0, 1] (${body.warmth})`);
  check(body.tension >= 0 && body.tension <= 1, `body.tension out of [0, 1] (${body.tension})`);
  check(body.curiosity >= 0 && body.curiosity <= 1, `body.curiosity out of [0, 1] (${body.curiosity})`);
  check(body.coherence >= 0 && body.coherence <= 1, `body.coherence out of [0, 1] (${body.coherence})`);

  check(body.x >= 0 && body.x <= 1, `body.x out of [0, 1] (${body.x})`);
  check(body.y >= 0 && body.y <= 1, `body.y out of [0, 1] (${body.y})`);

  check(body.scale > 0, `body.scale must be > 0 (${body.scale})`);
  check(body.hue >= 0 && body.hue < 360, `body.hue out of [0, 360) (${body.hue})`);

  check(body.age >= 0, `body.age must be >= 0 (${body.age})`);
  if (prevAge !== undefined) {
    check(body.age >= prevAge, `body.age decreased from ${prevAge} to ${body.age}`);
  }

  check(body.form.length === 12, `body.form length must be 12 (got ${body.form.length})`);
  for (let i = 0; i < body.form.length; i++) {
    check(Number.isFinite(body.form[i]), `body.form[${i}] is not finite (${body.form[i]})`);
  }
}

export function assertFieldInvariants(field: Field, prevTime?: number): void {
  check(Number.isFinite(field.width) && field.width > 0, `field.width invalid (${field.width})`);
  check(Number.isFinite(field.height) && field.height > 0, `field.height invalid (${field.height})`);

  check(Number.isFinite(field.time) && field.time >= 0, `field.time invalid (${field.time})`);
  if (prevTime !== undefined) {
    check(field.time >= prevTime, `field.time decreased from ${prevTime} to ${field.time}`);
  }

  check(
    Number.isFinite(field.noise) && field.noise >= 0 && field.noise <= 1,
    `field.noise out of [0, 1] (${field.noise})`,
  );
  check(Number.isFinite(field.drift), `field.drift is not finite (${field.drift})`);

  if (field.pressure !== null) {
    check(Number.isFinite(field.pressure.x), `field.pressure.x is not finite (${field.pressure.x})`);
    check(Number.isFinite(field.pressure.y), `field.pressure.y is not finite (${field.pressure.y})`);
    check(
      Number.isFinite(field.pressure.force) && field.pressure.force >= 0,
      `field.pressure.force invalid (${field.pressure.force})`,
    );
  }
}

export function assertStateInvariants(
  state: SelfState,
  prev?: StepSnapshot,
): StepSnapshot {
  assertBodyInvariants(state.body, prev?.age);
  assertFieldInvariants(state.field, prev?.fieldTime);

  check(Number.isFinite(state.clock) && state.clock >= 0, `clock invalid (${state.clock})`);
  if (prev !== undefined) {
    check(state.clock >= prev.clock, `clock decreased from ${prev.clock} to ${state.clock}`);
  }

  const entries = state.trace.list();
  check(entries.length <= MAX_TRACE, `trace length exceeded ${MAX_TRACE} (${entries.length})`);
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    check(
      Number.isFinite(entry.at) && entry.at >= 0,
      `trace[${i}].at invalid (${entry.at})`,
    );
    check(typeof entry.note === "string", `trace[${i}].note must be string`);
    check(typeof entry.source === "string", `trace[${i}].source must be string`);
  }

  return {
    age: state.body.age,
    clock: state.clock,
    fieldTime: state.field.time,
  };
}

const STRESS_SEEDS: ReadonlyArray<number | string> = [
  0,
  1,
  42,
  20261206,
  0xffffffff,
  "",
  "ray",
  "crimson-reef-day-1",
  "ری-در-آب-عمیق",
  "deep-drift-999",
];

const SIGNAL_PAYLOADS: ReadonlyArray<string> = [
  "",
  "a",
  "soft current along the seam",
  "نور آرام در آب عمیق — ری بیدار می‌شود",
  "🌊✨🫧",
  "x".repeat(2500),
  "ری ".repeat(400),
];

const DT_POOL: ReadonlyArray<number> = [
  1e-5,
  1 / 120,
  1 / 60,
  1 / 60,
  1 / 30,
  0.05,
  0.2,
  1.5,
  0,
  -0.05,
  Number.NaN,
];

const RESIZE_POOL: ReadonlyArray<[number, number]> = [
  [1, 1],
  [320, 568],
  [800, 600],
  [1440, 900],
  [3840, 2160],
];

/**
 * Applies a deterministic, rich stimulus schedule for a given step index using
 * an independent driver PRNG so stimulus generation never perturbs state.rng.
 */
function applyStressEvents(
  state: SelfState,
  stepIndex: number,
  driver: () => number,
): void {
  // Heavy burst windows every 97 steps
  if (stepIndex % 97 === 10) {
    for (let burst = 0; burst < 6; burst++) {
      const px = driver();
      const py = driver();
      state.field.pressure = { x: px, y: py, force: 0.4 + driver() * 0.8 };
      state.channel.send("touch", driver() * 1.4 - 0.2, { x: px, y: py });
    }
    state.channel.send(
      "signal",
      0.7,
      SIGNAL_PAYLOADS[stepIndex % SIGNAL_PAYLOADS.length],
    );
    state.channel.send("stillness", 0.3);
    state.channel.send("resize", 0.5, { width: 1024, height: 768 });
    resizeField(state.field, 1024, 768);
    return;
  }

  const roll = driver();
  if (roll < 0.14) {
    const px = driver();
    const py = driver();
    state.field.pressure = { x: px, y: py, force: 0.2 + driver() * 1.1 };
    state.channel.send("touch", driver(), { x: px, y: py });
  } else if (roll < 0.24) {
    const payload =
      SIGNAL_PAYLOADS[Math.floor(driver() * SIGNAL_PAYLOADS.length)];
    state.channel.send("signal", driver(), payload);
  } else if (roll < 0.3) {
    const [w, h] = RESIZE_POOL[Math.floor(driver() * RESIZE_POOL.length)];
    resizeField(state.field, w, h);
    state.channel.send("resize", driver(), { width: w, height: h });
  } else if (roll < 0.36) {
    state.channel.send("stillness", driver(), stepIndex % 2 === 0 ? undefined : { quiet: true });
  }
}

describe("body, field, and trace invariants under stress", () => {
  it("preserves all invariants across 10 numeric & string seeds over 1,200 stressed steps each", () => {
    const stepsPerSeed = 1200;

    for (const seed of STRESS_SEEDS) {
      const state = createSelfState({ width: 800, height: 600, seed });
      const driver = createRng(`driver:${String(seed)}`);
      let prev = assertStateInvariants(state);
      let sawFullTraceCap = false;

      for (let i = 0; i < stepsPerSeed; i++) {
        applyStressEvents(state, i, driver);
        const dt = DT_POOL[Math.floor(driver() * DT_POOL.length)];
        step(state, dt);

        prev = assertStateInvariants(state, prev);
        if (state.trace.list().length === MAX_TRACE) {
          sawFullTraceCap = true;
        }
      }

      // Confirm simulation genuinely progressed and exercised echo + trace cap
      expect(state.clock).toBeGreaterThan(10);
      expect(state.body.age).toBe(state.clock);
      expect(state.field.time).toBe(state.clock);
      expect(state.membrane.list().map((t) => t.id)).toContain("echo");
      expect(sawFullTraceCap).toBe(true);
    }
  });

  it("handles extreme and degenerate dt schedules cleanly while keeping clocks aligned", () => {
    const state = createSelfState({ width: 640, height: 480, seed: "dt-edge" });
    const extremeSchedule = [
      0,
      1e-9,
      1e-4,
      1 / 60,
      0.05,
      0.2,
      10,
      1e6,
      -0.01,
      -999,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];

    let prev = assertStateInvariants(state);
    for (let round = 0; round < 100; round++) {
      for (const dt of extremeSchedule) {
        if (round % 10 === 0 && dt === 0.2) {
          state.field.pressure = { x: 0.95, y: 0.05, force: 1.5 };
          state.channel.send("touch", 1, { x: 0.95, y: 0.05 });
          state.channel.send("signal", 1, "نور");
        }
        const res = step(state, dt);
        expect(Number.isFinite(res.dt)).toBe(true);
        expect(res.dt).toBeGreaterThanOrEqual(0);
        expect(res.dt).toBeLessThanOrEqual(0.05);
        prev = assertStateInvariants(state, prev);
      }
    }

    expect(state.body.age).toBe(state.clock);
    expect(state.field.time).toBe(state.clock);
  });

  it("remains stable during 2,000 steps of uninterrupted stillness and decays pressure to null", () => {
    const state = createSelfState({ width: 500, height: 500, seed: "still" });
    state.field.pressure = { x: 0.9, y: 0.1, force: 1 };

    let prev = assertStateInvariants(state);
    for (let i = 0; i < 2000; i++) {
      if (i % 100 === 0) {
        state.channel.send("stillness", 0.1);
      }
      step(state, 1 / 60);
      prev = assertStateInvariants(state, prev);
    }

    expect(state.field.pressure).toBeNull();
    expect(
      state.trace.list().some((e) => e.note === "still becoming"),
    ).toBe(true);
  });
});

describe("multi-seed determinism and replay", () => {
  const replaySeeds: ReadonlyArray<number | string> = [
    0,
    42,
    987654321,
    "seed-alpha",
    "ری-آزمایش-قطعی",
    "multi-checkpoint-seed",
  ];

  function runDeterministicTimeline(
    seed: number | string,
    totalSteps: number,
    checkpoints: ReadonlySet<number>,
  ): Map<number, string> {
    const state = createSelfState({ width: 800, height: 600, seed });
    const driver = createRng(`replay-driver:${String(seed)}`);
    const captured = new Map<number, string>();

    if (checkpoints.has(0)) {
      captured.set(0, serialize(state));
    }

    for (let i = 1; i <= totalSteps; i++) {
      // Exercise RNG state progression directly at fixed steps
      if (i % 19 === 0) {
        state.rng!();
      }
      applyStressEvents(state, i, driver);
      const dt = DT_POOL[Math.floor(driver() * DT_POOL.length)];
      step(state, dt);

      if (checkpoints.has(i)) {
        captured.set(i, serialize(state));
      }
    }

    return captured;
  }

  it("produces byte-identical serialize(state) JSON at every checkpoint across independent runs", () => {
    const checkpoints = new Set([0, 1, 25, 100, 250, 400, 600]);
    const finalStates: string[] = [];
    const nowSpy = vi.spyOn(performance, "now");

    try {
      for (const seed of replaySeeds) {
        nowSpy.mockReturnValue(1234.5);
        const runA = runDeterministicTimeline(seed, 600, checkpoints);

        nowSpy.mockReturnValue(9876543.25);
        const runB = runDeterministicTimeline(seed, 600, checkpoints);

        for (const cp of checkpoints) {
          expect(runA.get(cp)).toBe(runB.get(cp));
        }

        const finalJson = runA.get(600)!;
        const parsed = JSON.parse(finalJson) as {
          tendencies: Array<{ id: string }>;
        };
        expect(parsed.tendencies.map((t) => t.id)).toContain("echo");
        finalStates.push(finalJson);
      }

      expect(nowSpy).not.toHaveBeenCalled();

      // Distinct seeds must produce distinct serialized timelines
      expect(new Set(finalStates).size).toBe(replaySeeds.length);
    } finally {
      nowSpy.mockRestore();
    }
  });
});

describe("multi-checkpoint serialize / deserialize / continue invariance", () => {
  const splitPoints = [0, 1, 17, 63, 150, 300] as const;
  const totalSteps = 420;

  function applyTimelineStep(state: SelfState, i: number): void {
    // Advance RNG state at fixed intervals so PRNG checkpointing is always exercised
    if (i % 13 === 0) {
      state.rng!();
    }

    // Touch and pressure before step 17 (active pressure crosses step 17 split)
    if (i === 15) {
      state.field.pressure = { x: 0.78, y: 0.22, force: 1 };
      state.channel.send("touch", 0.7, { x: 0.78, y: 0.22 });
    }

    // Queue pending stimuli right before step 17 checkpoint (will be serialized in-queue)
    if (i === 16) {
      state.channel.send("signal", 0.55, "first light");
      state.channel.send("stillness", 0.25);
    }

    // Resize + second signal before step 63 checkpoint
    if (i === 55) {
      resizeField(state.field, 1024, 768);
      state.channel.send("resize", 0.4, { width: 1024, height: 768 });
      state.channel.send("signal", 0.6, "موج دوم");
    }

    // Trigger echo spawn around step 110 (between splits 63 and 150)
    if (i === 108) {
      state.field.pressure = { x: 0.25, y: 0.75, force: 0.95 };
      state.channel.send("touch", 0.85, { x: 0.25, y: 0.75 });
    }
    if (i === 110) {
      state.channel.send("signal", 0.65, "third resonance");
    }

    // Post-echo activity and pending queued stimuli across step 150 checkpoint
    if (i === 149) {
      state.field.pressure = { x: 0.6, y: 0.4, force: 0.8 };
      state.channel.send("touch", 0.5, { x: 0.6, y: 0.4 });
      state.channel.send("signal", 0.5, "queued across echo boundary");
    }

    // Resize and mixed burst before step 300 checkpoint
    if (i === 295) {
      resizeField(state.field, 1280, 720);
      state.channel.send("signal", 0.45, "x".repeat(200));
      state.channel.send("stillness", 0.15, { note: "quiet" });
    }

    // Late touch after step 300 checkpoint
    if (i === 360) {
      state.field.pressure = { x: 0.33, y: 0.67, force: 0.9 };
      state.channel.send("touch", 0.75, { x: 0.33, y: 0.67 });
    }
  }

  function dtForStep(i: number): number {
    if (i % 41 === 0) return 0;
    if (i % 53 === 0) return Number.NaN;
    if (i % 29 === 0) return 0.2;
    return 1 / 60;
  }

  it("matches an uninterrupted run byte-for-byte after chained checkpoints at steps 0, 1, 17, 63, 150, 300", () => {
    const seeds: ReadonlyArray<number | string> = [2026, "checkpoint-chain", "ری"];
    const splitSet = new Set<number>(splitPoints);

    for (const seed of seeds) {
      const uninterrupted = createSelfState({ width: 800, height: 600, seed });
      let chained = createSelfState({ width: 800, height: 600, seed });

      // Checkpoint at step 0 (before any stepping)
      chained = deserialize(serialize(chained));
      expect(serialize(chained)).toBe(serialize(uninterrupted));

      let sawPendingChannelAtSplit = false;
      let sawPreEchoSplit = false;
      let sawPostEchoSplit = false;

      for (let i = 1; i <= totalSteps; i++) {
        // Queue events scheduled before step i
        applyTimelineStep(uninterrupted, i - 1);
        applyTimelineStep(chained, i - 1);

        // Perform checkpoint BEFORE stepping on split indices 17 and 150 to cover queued stimuli,
        // and AFTER stepping on the other split points.
        if (i === 17 || i === 150) {
          if (chained.channel.list().length > 0) {
            sawPendingChannelAtSplit = true;
          }
          chained = deserialize(serialize(chained));
          expect(serialize(chained)).toBe(serialize(uninterrupted));
        }

        const dt = dtForStep(i);
        step(uninterrupted, dt);
        step(chained, dt);

        if (splitSet.has(i) && i !== 17 && i !== 150) {
          const ids = chained.membrane.list().map((t) => t.id);
          if (ids.includes("echo")) {
            sawPostEchoSplit = true;
          } else {
            sawPreEchoSplit = true;
          }
          chained = deserialize(serialize(chained));
          expect(serialize(chained)).toBe(serialize(uninterrupted));
        }
      }

      expect(sawPendingChannelAtSplit).toBe(true);
      expect(sawPreEchoSplit).toBe(true);
      expect(sawPostEchoSplit).toBe(true);
      expect(serialize(chained)).toBe(serialize(uninterrupted));
    }
  });

  it("matches an uninterrupted run when split once at each individual checkpoint", () => {
    const seed = "single-split-verify";

    for (const splitAt of splitPoints) {
      const uninterrupted = createSelfState({ width: 800, height: 600, seed });
      let splitRun = createSelfState({ width: 800, height: 600, seed });

      if (splitAt === 0) {
        splitRun = deserialize(serialize(splitRun));
      }

      for (let i = 1; i <= totalSteps; i++) {
        applyTimelineStep(uninterrupted, i - 1);
        applyTimelineStep(splitRun, i - 1);

        const dt = dtForStep(i);
        step(uninterrupted, dt);
        step(splitRun, dt);

        if (i === splitAt) {
          splitRun = deserialize(serialize(splitRun));
        }
      }

      expect(serialize(splitRun)).toBe(serialize(uninterrupted));
    }
  });
});

describe("serialize / deserialize idempotency", () => {
  it("satisfies serialize(deserialize(serialize(state))) === serialize(state) across diverse mid-life states", () => {
    const states: SelfState[] = [];

    // 1. Freshly germinated seeded state (step 0)
    states.push(createSelfState({ width: 800, height: 600, seed: 101 }));

    // 2. Unseeded state after stepping with explicit rng
    const unseeded = createSelfState({ width: 320, height: 240 });
    for (let i = 0; i < 45; i++) {
      step(unseeded, 1 / 60, () => 0.5);
    }
    states.push(unseeded);

    // 3. State with active pressure and diverse pending stimuli in channel queue
    const withPending = createSelfState({ width: 640, height: 480, seed: "pending" });
    for (let i = 0; i < 70; i++) {
      step(withPending, 1 / 60);
    }
    withPending.field.pressure = { x: 0.42, y: 0.77, force: 0.88 };
    withPending.channel.send("touch", 0.65, { x: 0.42, y: 0.77 });
    withPending.channel.send("signal", 0.55, "سلام ری");
    withPending.channel.send("resize", 0.4, { width: 1024, height: 512 });
    withPending.channel.send("stillness", 0.2);
    states.push(withPending);

    // 4. Mature post-echo state with saturated 48-entry trace buffer and resizes
    const mature = createSelfState({ width: 800, height: 600, seed: "mature-ری" });
    const driver = createRng("mature-driver");
    for (let i = 0; i < 650; i++) {
      applyStressEvents(mature, i, driver);
      if (i % 17 === 0) mature.rng!();
      step(mature, DT_POOL[i % DT_POOL.length]);
    }
    expect(mature.membrane.list().map((t) => t.id)).toContain("echo");
    expect(mature.trace.list()).toHaveLength(MAX_TRACE);
    states.push(mature);

    for (const state of states) {
      const once = serialize(state);
      const twice = serialize(deserialize(once));
      const thrice = serialize(deserialize(twice));

      expect(twice).toBe(once);
      expect(thrice).toBe(once);
    }
  });
});

describe("invariant helper sanity checks", () => {
  it("rejects non-finite fields, out-of-range traits, bad coordinates, non-positive scale, decreasing age, and invalid form", () => {
    const base = createSelfState({ seed: 1 }).body;

    expect(() => assertBodyInvariants({ ...base, vitality: Number.NaN })).toThrow(
      /body\.vitality/,
    );
    expect(() => assertBodyInvariants({ ...base, warmth: 1.01 })).toThrow(
      /body\.warmth/,
    );
    expect(() => assertBodyInvariants({ ...base, tension: -0.01 })).toThrow(
      /body\.tension/,
    );
    expect(() => assertBodyInvariants({ ...base, x: 1.2 })).toThrow(/body\.x/);
    expect(() => assertBodyInvariants({ ...base, y: -0.1 })).toThrow(/body\.y/);
    expect(() => assertBodyInvariants({ ...base, scale: 0 })).toThrow(/body\.scale/);
    expect(() => assertBodyInvariants({ ...base, age: 1 }, 2)).toThrow(/body\.age/);
    expect(() =>
      assertBodyInvariants({ ...base, form: base.form.slice(0, 11) }),
    ).toThrow(/body\.form/);
  });
});

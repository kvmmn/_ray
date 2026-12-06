import { describe, expect, it, vi } from "vitest";
import { createChannel } from "./channel";
import {
  deserialize,
  SERIALIZE_VERSION,
  serialize,
  type SerializedSelfState,
} from "./serialize";
import { createSelfState, step, type SelfState } from "./step";
import { createTrace, MAX_TRACE } from "./trace";

function snapshotComparable(state: SelfState) {
  return {
    body: state.body,
    field: state.field,
    clock: state.clock,
    trace: state.trace.list(),
    channel: state.channel.list(),
    membrane: state.membrane.list().map(({ id, attachedAt }) => ({
      id,
      attachedAt,
    })),
    rngState: state.rng?.getState() ?? null,
  };
}

function applyScheduleAtStep(
  state: SelfState,
  i: number,
  mode: "cross-boundary-echo" | "pre-split-echo",
) {
  if (mode === "cross-boundary-echo") {
    // 2 signals + touch before split (step 100); 3rd signal after split triggers "echo"
    if (i === 40) {
      state.field.pressure = { x: 0.72, y: 0.34, force: 1 };
      state.channel.send("touch", 0.7, { x: 0.72, y: 0.34 });
    }
    if (i === 65) {
      state.channel.send("signal", 0.55, "first light");
    }
    if (i === 85) {
      state.channel.send("signal", 0.55, "second wave");
    }
    if (i === 130) {
      state.channel.send("signal", 0.55, "third resonance");
    }
    if (i === 180) {
      state.field.pressure = { x: 0.28, y: 0.66, force: 0.9 };
      state.channel.send("touch", 0.6, { x: 0.28, y: 0.66 });
    }
    return;
  }

  // All 3 signals + touch happen before step 100 so "echo" spawns before the split
  if (i === 30) {
    state.field.pressure = { x: 0.75, y: 0.3, force: 1 };
    state.channel.send("touch", 0.75, { x: 0.75, y: 0.3 });
  }
  if (i === 50) {
    state.channel.send("signal", 0.55, "alpha");
  }
  if (i === 65) {
    state.channel.send("signal", 0.55, "beta");
  }
  if (i === 80) {
    state.channel.send("signal", 0.55, "gamma");
  }
  if (i === 145) {
    state.field.pressure = { x: 0.2, y: 0.8, force: 0.85 };
    state.channel.send("touch", 0.65, { x: 0.2, y: 0.8 });
  }
  if (i === 190) {
    state.channel.send("signal", 0.6, "after echo");
  }
}

describe("serialize / deserialize", () => {
  it("matches an uninterrupted 240-step run when split at step 100 across the echo spawn threshold", () => {
    const dt = 1 / 60;
    const nowSpy = vi.spyOn(performance, "now");

    try {
      const uninterrupted = createSelfState({ width: 800, height: 600, seed: 2026 });
      let resumed = createSelfState({ width: 800, height: 600, seed: 2026 });

      for (let i = 0; i < 240; i++) {
        if (i === 100) {
          // Verify echo has not spawned yet at the split point
          expect(resumed.membrane.list().map((t) => t.id)).toEqual([
            "breath",
            "echo-seed",
          ]);
          const saved = serialize(resumed);
          resumed = deserialize(saved);
        }

        // Advance RNG on both runs at fixed steps so rngState restoration is exercised
        if (i === 50 || i === 150) {
          uninterrupted.rng!();
          resumed.rng!();
        }

        applyScheduleAtStep(uninterrupted, i, "cross-boundary-echo");
        applyScheduleAtStep(resumed, i, "cross-boundary-echo");

        step(uninterrupted, dt);
        step(resumed, dt);
      }

      expect(nowSpy).not.toHaveBeenCalled();
      expect(snapshotComparable(resumed)).toEqual(snapshotComparable(uninterrupted));
      expect(resumed.membrane.list().map((t) => t.id)).toEqual([
        "breath",
        "echo-seed",
        "echo",
      ]);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("matches an uninterrupted 240-step run when split at step 100 after echo has already spawned", () => {
    const dt = 1 / 60;
    const uninterrupted = createSelfState({ width: 800, height: 600, seed: 2026 });
    let resumed = createSelfState({ width: 800, height: 600, seed: 2026 });

    for (let i = 0; i < 240; i++) {
      if (i === 100) {
        expect(resumed.membrane.list().map((t) => t.id)).toEqual([
          "breath",
          "echo-seed",
          "echo",
        ]);
        const saved = serialize(resumed);
        resumed = deserialize(saved);
      }

      applyScheduleAtStep(uninterrupted, i, "pre-split-echo");
      applyScheduleAtStep(resumed, i, "pre-split-echo");

      step(uninterrupted, dt);
      step(resumed, dt);
    }

    expect(snapshotComparable(resumed)).toEqual(snapshotComparable(uninterrupted));
    expect(resumed.membrane.list().map((t) => t.id)).toEqual([
      "breath",
      "echo-seed",
      "echo",
    ]);
  });

  it("preserves breath still-becoming note timer and touch cooldown across deserialize", () => {
    const dt = 0.05;
    const uninterrupted = createSelfState({ width: 640, height: 480, seed: 77 });
    let resumed = createSelfState({ width: 640, height: 480, seed: 77 });

    // First, trigger a touch at t = 1.0s (past initial 0.8s window) so lastTouchNote becomes 1.0s
    for (let i = 0; i < 20; i++) {
      step(uninterrupted, dt);
      step(resumed, dt);
    }

    uninterrupted.channel.send("touch", 0.5, { x: 0.6, y: 0.4 });
    resumed.channel.send("touch", 0.5, { x: 0.6, y: 0.4 });
    step(uninterrupted, dt);
    step(resumed, dt);

    // Split right after the touch (within the 0.8s cooldown)
    resumed = deserialize(serialize(resumed));

    // Send another touch 0.25s later (still inside cooldown -> must NOT add a touch trace)
    for (let i = 0; i < 5; i++) {
      step(uninterrupted, dt);
      step(resumed, dt);
    }
    uninterrupted.channel.send("touch", 0.4, { x: 0.4, y: 0.6 });
    resumed.channel.send("touch", 0.4, { x: 0.4, y: 0.6 });
    step(uninterrupted, dt);
    step(resumed, dt);

    expect(
      resumed.trace.list().filter((e) => e.note === "touched — tension rises"),
    ).toHaveLength(1);
    expect(snapshotComparable(resumed)).toEqual(snapshotComparable(uninterrupted));

    // Advance until just before breath's "still becoming" timer fires (~11 + (1 - curiosity) * 8)
    while (
      !uninterrupted.trace.list().some((e) => e.note === "still becoming") &&
      uninterrupted.field.time < 12.5
    ) {
      step(uninterrupted, dt);
      step(resumed, dt);
    }
    expect(
      uninterrupted.trace.list().some((e) => e.note === "still becoming"),
    ).toBe(false);

    // Split right before the timer threshold
    resumed = deserialize(serialize(resumed));

    // Continue through first "still becoming" note and past a second split right after it
    let firstNoteStep = -1;
    for (let i = 0; i < 250; i++) {
      step(uninterrupted, dt);
      step(resumed, dt);
      if (
        firstNoteStep === -1 &&
        uninterrupted.trace.list().some((e) => e.note === "still becoming")
      ) {
        firstNoteStep = i;
        // Split immediately after "still becoming" fires — lastNote must not reset to 0
        resumed = deserialize(serialize(resumed));
      }
    }

    expect(firstNoteStep).toBeGreaterThanOrEqual(0);
    expect(
      resumed.trace.list().filter((e) => e.note === "still becoming"),
    ).toHaveLength(1);
    expect(snapshotComparable(resumed)).toEqual(snapshotComparable(uninterrupted));
  });

  it("preserves pending queued stimuli when serialized before stepping", () => {
    const dt = 1 / 60;
    const uninterrupted = createSelfState({ width: 500, height: 500, seed: 99 });
    const toSave = createSelfState({ width: 500, height: 500, seed: 99 });

    // Advance past 0.8s touch cooldown so the queued touch leaves a trace entry
    for (let i = 0; i < 60; i++) {
      step(uninterrupted, dt);
      step(toSave, dt);
    }

    const payload = { x: 0.82, y: 0.19 };
    uninterrupted.field.pressure = { x: 0.82, y: 0.19, force: 0.9 };
    toSave.field.pressure = { x: 0.82, y: 0.19, force: 0.9 };
    uninterrupted.channel.send("touch", 0.65, payload);
    uninterrupted.channel.send("signal", 0.55, "queued whisper");
    toSave.channel.send("touch", 0.65, payload);
    toSave.channel.send("signal", 0.55, "queued whisper");

    // Non-destructive inspection
    expect(toSave.channel.list()).toHaveLength(2);

    const saved = serialize(toSave);
    // Mutating original payload object after serialize must not leak
    payload.x = 0.01;

    const restored = deserialize(saved);
    expect(restored.channel.list()).toHaveLength(2);
    expect(restored.channel.list()[0].payload).toEqual({ x: 0.82, y: 0.19 });

    // Step both and verify identical drain and state evolution
    const origRes = step(uninterrupted, dt);
    const restRes = step(restored, dt);

    expect(restRes.stimuli).toHaveLength(2);
    expect(restRes.stimuli[0].kind).toBe("touch");
    expect(restRes.stimuli[1].kind).toBe("signal");
    expect(restRes.stimuli[1].payload).toBe("queued whisper");
    expect(origRes.dt).toBe(restRes.dt);

    // Fix payload back only to compare remaining simulation steps cleanly
    // (uninterrupted saw mutated payload ref; compare against fresh reference)
    const ref = createSelfState({ width: 500, height: 500, seed: 99 });
    for (let i = 0; i < 60; i++) step(ref, dt);
    ref.field.pressure = { x: 0.82, y: 0.19, force: 0.9 };
    ref.channel.send("touch", 0.65, { x: 0.82, y: 0.19 });
    ref.channel.send("signal", 0.55, "queued whisper");
    step(ref, dt);

    for (let i = 0; i < 20; i++) {
      step(ref, dt);
      step(restored, dt);
    }

    expect(snapshotComparable(restored)).toEqual(snapshotComparable(ref));
  });

  it("round-trips a no-seed state (rng === undefined) cleanly", () => {
    const state = createSelfState({ width: 320, height: 240 });
    expect(state.rng).toBeUndefined();

    for (let i = 0; i < 30; i++) {
      step(state, 1 / 60, () => 0.5);
    }

    const json = serialize(state);
    const parsed = JSON.parse(json) as SerializedSelfState;
    expect(parsed.version).toBe(SERIALIZE_VERSION);
    expect(parsed.rngState).toBeNull();

    const restored = deserialize(json);
    expect(restored.rng).toBeUndefined();
    expect("rng" in restored).toBe(false);
    expect(snapshotComparable(restored)).toEqual(snapshotComparable(state));

    // Continues stepping cleanly with an explicit rng
    const rng = () => 0.5;
    step(state, 1 / 60, rng);
    step(restored, 1 / 60, rng);
    expect(snapshotComparable(restored)).toEqual(snapshotComparable(state));
  });

  it("deep-clones body, field, trace, and channel so no mutable references are shared", () => {
    const state = createSelfState({ width: 400, height: 300, seed: 123 });
    state.field.pressure = { x: 0.5, y: 0.5, force: 0.8 };
    state.channel.send("touch", 0.5, { nested: { value: 1 } });

    const json = serialize(state);
    const restoredA = deserialize(json);
    const restoredB = deserialize(json);

    restoredA.body.form[0] = 999;
    restoredA.field.pressure!.force = 0.01;
    restoredA.trace.push("mutated", "test");
    restoredA.channel.drain();

    expect(restoredB.body.form[0]).not.toBe(999);
    expect(restoredB.field.pressure!.force).toBe(0.8);
    expect(restoredB.trace.list().some((e) => e.note === "mutated")).toBe(false);
    expect(restoredB.channel.list()).toHaveLength(1);
  });

  it("supports createChannel initialQueue cloning and createTrace MAX_TRACE cap", () => {
    const initialStimuli = [
      { kind: "touch", intensity: 0.5, at: 1.5, payload: { x: 0.2 } },
    ];
    const ch = createChannel(() => 2, initialStimuli);
    (initialStimuli[0].payload as { x: number }).x = 0.9;
    expect(ch.list()[0].payload).toEqual({ x: 0.2 });

    const listed = ch.list();
    (listed[0].payload as { x: number }).x = 0.7;
    expect(ch.list()[0].payload).toEqual({ x: 0.2 });
    expect(ch.drain()).toHaveLength(1);
    expect(ch.list()).toHaveLength(0);

    const manyEntries = Array.from({ length: MAX_TRACE + 12 }, (_, idx) => ({
      at: MAX_TRACE + 12 - idx,
      note: `entry-${idx}`,
      source: "test",
    }));
    const trace = createTrace(() => 100, manyEntries);
    manyEntries[0].note = "mutated-input";

    expect(trace.list()).toHaveLength(MAX_TRACE);
    expect(trace.list()[0].note).toBe("entry-0");
    expect(trace.list()[MAX_TRACE - 1].note).toBe(`entry-${MAX_TRACE - 1}`);
  });

  it("throws clear errors on invalid JSON, unsupported versions, missing fields, and invalid state", () => {
    const valid = JSON.parse(
      serialize(createSelfState({ width: 100, height: 100, seed: 1 })),
    ) as Record<string, unknown>;

    // Malformed JSON
    expect(() => deserialize("")).toThrow(/Invalid JSON/i);
    expect(() => deserialize("{not valid json")).toThrow(/Invalid JSON/i);

    // Non-object roots
    expect(() => deserialize("null")).toThrow(/must be an object/i);
    expect(() => deserialize("[]")).toThrow(/must be an object/i);
    expect(() => deserialize("42")).toThrow(/must be an object/i);

    // Unsupported version
    expect(() =>
      deserialize(JSON.stringify({ ...valid, version: 2 })),
    ).toThrow(/Unsupported serialized state version/i);
    expect(() =>
      deserialize(JSON.stringify({ ...valid, version: undefined })),
    ).toThrow(/Unsupported serialized state version/i);

    // Missing required fields
    const withoutBody = { ...valid };
    delete withoutBody.body;
    expect(() => deserialize(JSON.stringify(withoutBody))).toThrow(/"body"/);

    const withoutField = { ...valid };
    delete withoutField.field;
    expect(() => deserialize(JSON.stringify(withoutField))).toThrow(/"field"/);

    const withoutClock = { ...valid };
    delete withoutClock.clock;
    expect(() => deserialize(JSON.stringify(withoutClock))).toThrow(/"clock"/);

    const withoutTendencies = { ...valid };
    delete withoutTendencies.tendencies;
    expect(() => deserialize(JSON.stringify(withoutTendencies))).toThrow(
      /"tendencies"/,
    );

    // Invalid rngState
    expect(() =>
      deserialize(JSON.stringify({ ...valid, rngState: -1 })),
    ).toThrow(/"rngState"/);
    expect(() =>
      deserialize(JSON.stringify({ ...valid, rngState: "bad" })),
    ).toThrow(/"rngState"/);

    // Unknown or duplicate tendency
    expect(() =>
      deserialize(
        JSON.stringify({
          ...valid,
          tendencies: [{ id: "unknown-tendency", attachedAt: 0 }],
        }),
      ),
    ).toThrow(/unsupported tendency/i);

    expect(() =>
      deserialize(
        JSON.stringify({
          ...valid,
          tendencies: [
            { id: "echo", attachedAt: 1 },
            { id: "echo", attachedAt: 2 },
          ],
        }),
      ),
    ).toThrow(/duplicate tendency/i);

    // serialize() rejects unsupported custom tendencies and non-finite numbers
    const customState = createSelfState({ width: 100, height: 100, seed: 5 });
    customState.membrane.attach({ id: "custom-probe", attachedAt: 0 });
    expect(() => serialize(customState)).toThrow(/unsupported tendency/i);

    const badNumberState = createSelfState({ width: 100, height: 100, seed: 5 });
    badNumberState.body.vitality = Number.NaN;
    expect(() => serialize(badNumberState)).toThrow(/finite number/i);
  });
});

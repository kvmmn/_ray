import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  createHeartbeatGraph,
  createLifeState,
  loadLifeThread,
  openLifeCheckpointer,
  perturbationFromTurn,
  runHeartbeat,
} from "./index";

describe("heartbeat graph (P5-3)", () => {
  it("runs a full mock heartbeat that changes genome and body deterministically", async () => {
    const seed = createLifeState({
      queue: ["crimson-reef"],
      deaths: 0,
      turn: null,
    });
    const fixedNow = () => new Date("2026-12-22T06:00:00.000Z");
    const a = await runHeartbeat(seed, { now: fixedNow });
    const b = await runHeartbeat(
      createLifeState({
        queue: ["crimson-reef"],
        deaths: 0,
        turn: null,
      }),
      { now: fixedNow },
    );

    expect(a.turn?.mediumId).toBe("crimson-reef");
    expect(a.turn?.day).toBe(1); // orchestrator opens day=1; turn_guide stays on day=1
    expect(a.turn?.enteredAt).toBe("2026-12-22T06:00:00.000Z");
    expect(a.turn?.enteredAt).not.toBe("1970-01-01T00:00:00.000Z");
    expect(a.genome.inner.genes).not.toEqual(seed.genome.inner.genes);
    expect(a.body.age).toBeGreaterThan(seed.body.age);
    expect(a.genome.inner.genes).toEqual(b.genome.inner.genes);
    expect(a.body).toEqual(b.body);
  });

  it("leaves a Medium on week cap during the turn_guide node", async () => {
    const seed = createLifeState({
      queue: ["crimson-reef", "pale-shelf"],
      turn: {
        mediumId: "crimson-reef",
        enteredAt: "1970-01-01T00:00:00.000Z",
        checkpointId: "old",
        day: 7,
        novelty: [0.9],
      },
    });
    const out = await runHeartbeat(seed);
    expect(out.turn).toBeNull();
    expect(out.queue).toEqual(["pale-shelf", "crimson-reef"]);
  });

  it("exposes the named heartbeat node chain", () => {
    const graph = createHeartbeatGraph();
    expect(typeof graph.invoke).toBe("function");
  });

  it("derives a stable perturbation from the Turn", () => {
    expect(perturbationFromTurn(null)).toEqual({
      name: "stillness",
      intensity: 0,
    });
    expect(
      perturbationFromTurn({
        mediumId: "pale-shelf",
        enteredAt: "x",
        checkpointId: "y",
        day: 1,
        novelty: [],
      }),
    ).toEqual({ name: "medium:pale-shelf", intensity: 0.65 });
  });

  it("checkpoints a heartbeat thread to SQLite", async () => {
    const dbPath = join(
      mkdtempSync(join(tmpdir(), "ray-hb-")),
      "life.sqlite",
    );
    const seed = createLifeState({ queue: ["pale-shelf"] });
    const out = await runHeartbeat(seed, {
      checkpointer: openLifeCheckpointer(dbPath),
      threadId: "ray-hb",
    });
    const restored = await loadLifeThread(
      openLifeCheckpointer(dbPath),
      "ray-hb",
    );
    expect(restored).not.toBeNull();
    expect(restored!.turn?.mediumId).toBe("pale-shelf");
    expect(restored!.genome.inner.genes).toEqual(out.genome.inner.genes);
    expect([...restored!.genome.outer.nca]).toEqual([...out.genome.outer.nca]);
  });
});

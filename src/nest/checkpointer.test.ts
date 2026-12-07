import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  createEmptyLifeGraph,
  createLifeState,
  lifeThreadConfig,
  loadLifeThread,
  openLifeCheckpointer,
  runEmptyLifeGraph,
} from "./index";

function tempDb(): string {
  return join(mkdtempSync(join(tmpdir(), "ray-cp-")), "life-checkpoints.sqlite");
}

describe("SQLite life checkpointer (P5-2)", () => {
  it("persists a thread and restores typed LifeState from a fresh opener", async () => {
    const dbPath = tempDb();
    const seed = createLifeState({
      deaths: 3,
      queue: ["crimson-reef", "pale-shelf"],
      turn: {
        mediumId: "crimson-reef",
        enteredAt: "2026-12-07T06:17:00+01:00",
        checkpointId: "entry",
        day: 2,
        novelty: [0.4],
      },
    });

    const checkpointer = openLifeCheckpointer(dbPath);
    const out = await runEmptyLifeGraph(seed, {
      checkpointer,
      threadId: "ray-main",
    });
    expect(out.deaths).toBe(3);
    expect(out.genome.outer.nca).toBeInstanceOf(Float32Array);

    // New saver + graph (simulates next process / next day wake).
    const restored = await loadLifeThread(
      openLifeCheckpointer(dbPath),
      "ray-main",
    );
    expect(restored).not.toBeNull();
    expect(restored!.deaths).toBe(3);
    expect(restored!.queue).toEqual(["crimson-reef", "pale-shelf"]);
    expect(restored!.turn?.mediumId).toBe("crimson-reef");
    expect(restored!.genome.outer.nca).toBeInstanceOf(Float32Array);
    expect([...restored!.genome.outer.nca]).toEqual([...seed.genome.outer.nca]);
    expect(restored!.genome.outer.seed).toBeInstanceOf(Uint8Array);
    expect([...restored!.genome.outer.seed]).toEqual([...seed.genome.outer.seed]);
  });

  it("keeps two thread ids isolated in one SQLite file", async () => {
    const dbPath = tempDb();
    const checkpointer = openLifeCheckpointer(dbPath);
    const graph = createEmptyLifeGraph({ checkpointer });

    await graph.invoke(
      createLifeState({ deaths: 1, queue: ["a"] }),
      lifeThreadConfig("thread-a"),
    );
    await graph.invoke(
      createLifeState({ deaths: 9, queue: ["b"] }),
      lifeThreadConfig("thread-b"),
    );

    const a = await loadLifeThread(openLifeCheckpointer(dbPath), "thread-a");
    const b = await loadLifeThread(openLifeCheckpointer(dbPath), "thread-b");
    expect(a?.deaths).toBe(1);
    expect(a?.queue).toEqual(["a"]);
    expect(b?.deaths).toBe(9);
    expect(b?.queue).toEqual(["b"]);
  });

  it("returns null for an unknown thread", async () => {
    const dbPath = tempDb();
    const missing = await loadLifeThread(
      openLifeCheckpointer(dbPath),
      "never-written",
    );
    expect(missing).toBeNull();
  });
});

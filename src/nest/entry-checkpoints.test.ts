import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FileEntryCheckpointStore,
  MemoryEntryCheckpointStore,
} from "./entry-checkpoints";
import { createLifeState } from "./state";

describe("entry checkpoints", () => {
  it("MemoryEntryCheckpointStore saves and loads deep clones", () => {
    const store = new MemoryEntryCheckpointStore();
    const state = createLifeState({
      queue: ["crimson-reef", "pale-shelf"],
      deaths: 1,
    });
    const id = store.save(state);
    state.deaths = 99;
    state.genome.inner.genes[0] = "MUTATED";

    const loaded = store.load(id);
    expect(loaded).not.toBeNull();
    expect(loaded!.deaths).toBe(1);
    expect(loaded!.genome.inner.genes[0]).not.toBe("MUTATED");
    expect(store.load("missing")).toBeNull();
  });

  it("FileEntryCheckpointStore round-trips typed arrays and optional Turn fields across instances", () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-entry-cp-"));
    const filePath = join(dir, "nested", "entry-checkpoints.json");

    const writer = new FileEntryCheckpointStore(filePath);
    expect(writer.load("before-any-write")).toBeNull();

    const state = createLifeState({
      queue: ["crimson-reef", "pale-shelf"],
      deaths: 2,
      turn: {
        mediumId: "crimson-reef",
        enteredAt: "2026-12-22T06:00:00.000Z",
        checkpointId: "prev",
        day: 3,
        novelty: [0.4, 0.5],
        visited: [
          { x: 0.25, y: 0.75, kind: "sharp_edge", weight: 0.8 },
          { x: 0.6, y: 0.2, kind: "calm_region", weight: 0.5 },
        ],
        entryProgramScores: {
          proliferation: 0.2,
          stress: 0.3,
          motility: 0.4,
          metabolism: 0.5,
          apoptosis: 0.1,
          differentiation: 0.6,
        },
      },
    });
    state.genome.outer.nca[0] = 0.42;
    state.genome.outer.seed[5] = 123;

    const id1 = writer.save(state);
    expect(existsSync(filePath)).toBe(true);

    const state2 = createLifeState({ queue: ["pale-shelf"], deaths: 0 });
    const id2 = writer.save(state2);

    // Fresh instance simulates next-day process wake.
    const reader = new FileEntryCheckpointStore(filePath);
    const loaded = reader.load(id1);
    expect(loaded).not.toBeNull();
    expect(loaded!.deaths).toBe(2);
    expect(loaded!.queue).toEqual(["crimson-reef", "pale-shelf"]);
    expect(loaded!.genome.inner.genes).toHaveLength(190);
    expect(loaded!.genome.outer.shape).toEqual([32, 32]);
    expect(loaded!.genome.outer.nca).toBeInstanceOf(Float32Array);
    expect(loaded!.genome.outer.nca[0]).toBeCloseTo(0.42, 6);
    expect(loaded!.genome.outer.seed).toBeInstanceOf(Uint8Array);
    expect(loaded!.genome.outer.seed[5]).toBe(123);
    expect(loaded!.turn?.visited).toEqual(state.turn?.visited);
    expect(loaded!.turn?.entryProgramScores).toEqual(
      state.turn?.entryProgramScores,
    );

    const loaded2 = reader.load(id2);
    expect(loaded2?.queue).toEqual(["pale-shelf"]);
    expect(loaded2?.deaths).toBe(0);
    expect(reader.load("does-not-exist")).toBeNull();

    // Mutating returned object does not mutate persisted file.
    loaded!.turn!.visited![0]!.weight = 0;
    const reloaded = reader.load(id1);
    expect(reloaded!.turn!.visited![0]!.weight).toBe(0.8);

    // File contains valid JSON keyed by both checkpoint ids.
    const parsed = JSON.parse(readFileSync(filePath, "utf8")) as Record<
      string,
      unknown
    >;
    expect(Object.keys(parsed).sort()).toEqual([id1, id2].sort());
  });
});

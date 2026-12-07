import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  createEmptyLifeGraph,
  createLifeState,
  parseLifeState,
  runEmptyLifeGraph,
  serializeLifeState,
} from "./index";

describe("life graph (P5-1)", () => {
  it("compiles and invokes an empty nest graph preserving LifeState", async () => {
    const seed = createLifeState({
      queue: ["crimson-reef"],
      deaths: 0,
      turn: {
        mediumId: "crimson-reef",
        enteredAt: "2026-12-07T05:17:00+01:00",
        checkpointId: "boot",
        day: 1,
        novelty: [0.1, 0.2],
      },
    });
    const out = await runEmptyLifeGraph(seed);
    expect(out.queue).toEqual(["crimson-reef"]);
    expect(out.deaths).toBe(0);
    expect(out.turn?.mediumId).toBe("crimson-reef");
    expect(out.body.vitality).toBe(seed.body.vitality);
    expect([...out.genome.outer.nca]).toEqual([...seed.genome.outer.nca]);
    expect(out.genome.inner.genes).toEqual(seed.genome.inner.genes);
  });

  it("exposes a compiled StateGraph with a nest node", () => {
    const graph = createEmptyLifeGraph();
    expect(graph).toBeTruthy();
    expect(typeof graph.invoke).toBe("function");
  });

  it("persists a run result to a JSON snapshot file and reloads it", async () => {
    const seed = createLifeState({ deaths: 2, queue: ["pale-shelf"] });
    const out = await runEmptyLifeGraph(seed);
    const dir = mkdtempSync(join(tmpdir(), "ray-life-"));
    const path = join(dir, "life-state.json");
    writeFileSync(path, serializeLifeState(out));

    const raw = readFileSync(path, "utf8");
    const restored = parseLifeState(raw);
    expect(restored.deaths).toBe(2);
    expect(restored.queue).toEqual(["pale-shelf"]);
    expect(restored.genome.outer.nca).toBeInstanceOf(Float32Array);
    expect([...restored.genome.outer.nca]).toEqual([...seed.genome.outer.nca]);
    expect(restored.genome.outer.seed).toBeInstanceOf(Uint8Array);
  });
});

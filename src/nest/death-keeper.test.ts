import { describe, expect, it } from "vitest";
import { applyGeneShiftsToGenome } from "../engines/gene-shifts";
import { createMockEngine } from "../engines/mock";
import {
  applyDeathKeeper,
  deathCause,
  isDead,
} from "./death-keeper";
import { MemoryEntryCheckpointStore } from "./entry-checkpoints";
import {
  createDeathKeeperNode,
  createHeartbeatGraph,
  createLifeState,
  createOrchestratorNode,
  runHeartbeat,
} from "./index";

describe("death keeper (P5-5)", () => {
  it("detects vitality and coherence collapse", () => {
    const alive = createLifeState().body;
    expect(isDead(alive)).toBe(false);
    expect(isDead({ ...alive, vitality: 0 })).toBe(true);
    expect(deathCause({ ...alive, vitality: 0 })).toBe("vitality");
    expect(isDead({ ...alive, coherence: 0 })).toBe(true);
    expect(deathCause({ ...alive, coherence: -0.1 })).toBe("coherence");
  });

  it("rolls back to the pre-entry checkpoint and increments deaths", async () => {
    const store = new MemoryEntryCheckpointStore();
    const before = createLifeState({
      queue: ["crimson-reef", "pale-shelf"],
      deaths: 2,
    });
    const checkpointId = store.save(before);

    const engine = createMockEngine({ id: "death-test" });
    const shifts = await engine.respond(before.genome, {
      name: "medium:crimson-reef",
      intensity: 0.65,
    });
    const mutated = applyGeneShiftsToGenome(before.genome, shifts);

    const dying = createLifeState({
      body: { ...before.body, vitality: 0, form: [...before.body.form] },
      genome: mutated,
      queue: ["crimson-reef", "pale-shelf"],
      deaths: 2,
      turn: {
        mediumId: "crimson-reef",
        enteredAt: "1970-01-01T00:00:00.000Z",
        checkpointId,
        day: 4,
        novelty: [0.2],
      },
    });

    expect(dying.genome.inner.genes).not.toEqual(before.genome.inner.genes);

    const result = applyDeathKeeper(dying, store);
    expect(result.died).toBe(true);
    expect(result.rollback).toBe("entry_checkpoint");
    expect(result.cause).toBe("vitality");
    expect(result.state.deaths).toBe(3);
    expect(result.state.turn).toBeNull();
    expect(result.state.body.vitality).toBe(before.body.vitality);
    expect(result.state.genome.inner.genes).toEqual(before.genome.inner.genes);
    expect(result.state.queue).toEqual(["crimson-reef", "pale-shelf"]);
  });

  it("soft-revives without crashing when no entry snapshot exists", () => {
    const dying = createLifeState({
      deaths: 0,
      turn: {
        mediumId: "pale-shelf",
        enteredAt: "x",
        checkpointId: "missing",
        day: 1,
        novelty: [],
      },
    });
    dying.body.coherence = 0;

    const result = applyDeathKeeper(dying, new MemoryEntryCheckpointStore());
    expect(result.died).toBe(true);
    expect(result.rollback).toBe("soft_revive");
    expect(result.state.deaths).toBe(1);
    expect(result.state.body.coherence).toBeGreaterThan(0);
    expect(result.state.turn).toBeNull();
  });

  it("wires orchestrator entry snapshots through a heartbeat death", async () => {
    const store = new MemoryEntryCheckpointStore();
    const seed = createLifeState({ queue: ["crimson-reef"], deaths: 0 });

    // Open turn via orchestrator factory (saves entry).
    const orch = createOrchestratorNode(store);
    const afterOrch = { ...seed, ...orch(seed) };
    expect(afterOrch.turn?.checkpointId).toMatch(/^entry-/);

    const dying = {
      ...afterOrch,
      body: { ...afterOrch.body, vitality: 0, form: [...afterOrch.body.form] },
    };
    const deathNode = createDeathKeeperNode(store);
    const patch = deathNode(dying);
    expect(patch.deaths).toBe(1);
    expect(patch.turn).toBeNull();
    expect(patch.body?.vitality).toBe(seed.body.vitality);

    // Full graph still runs when alive.
    const alive = await runHeartbeat(seed, { entryStore: store });
    expect(alive.deaths).toBe(0);
    expect(alive.turn?.mediumId).toBe("crimson-reef");
    expect(createHeartbeatGraph({ entryStore: store })).toBeTruthy();
  });
});

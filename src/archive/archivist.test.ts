import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyDeathKeeper } from "../nest/death-keeper";
import { MemoryEntryCheckpointStore } from "../nest/entry-checkpoints";
import { createLifeState, runHeartbeat } from "../nest";
import { JsonlArchivist } from "./archivist";
import { eventsFromHeartbeatDiff } from "./record";

describe("archivist JSONL (P5-6)", () => {
  it("records turn_enter, contact, gene_shift, and heartbeat for a mock beat", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-arc-"));
    const archivist = new JsonlArchivist({ dir });
    const seed = createLifeState({ queue: ["crimson-reef"], deaths: 0 });
    await runHeartbeat(seed, { archivist });

    const events = archivist.readEvents();
    const kinds = events.map((e) => e.kind);
    expect(kinds).toContain("turn_enter");
    expect(kinds).toContain("contact");
    expect(kinds).toContain("gene_shift");
    expect(kinds).toContain("heartbeat");
    expect(kinds).not.toContain("death");

    const lineage = archivist.getLineage();
    expect(lineage.eventCount).toBe(events.length);
    expect(lineage.kinds.heartbeat).toBe(1);
    expect(lineage.lastEventId).toBe(events[events.length - 1]?.id);

    // No secret-looking keys in payloads.
    const blob = JSON.stringify(events);
    expect(blob).not.toMatch(/HF_TOKEN|password|api[_-]?key/i);
  });

  it("records a death event with deaths count when LifeState dies", () => {
    const store = new MemoryEntryCheckpointStore();
    const before = createLifeState({ queue: ["pale-shelf"], deaths: 1 });
    const id = store.save(before);
    const dying = createLifeState({
      body: { ...before.body, vitality: 0, form: [...before.body.form] },
      genome: before.genome,
      queue: ["pale-shelf"],
      deaths: 1,
      turn: {
        mediumId: "pale-shelf",
        enteredAt: "x",
        checkpointId: id,
        day: 2,
        novelty: [],
      },
    });
    const after = applyDeathKeeper(dying, store).state;
    const events = eventsFromHeartbeatDiff(dying, after);
    const death = events.find((e) => e.kind === "death");
    expect(death).toBeDefined();
    if (death?.kind === "death") {
      expect(death.deaths).toBe(2);
      expect(death.cause).toBeTruthy();
    }
  });

  it("replays JSONL from disk across archivist instances", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-arc2-"));
    const a = new JsonlArchivist({ dir });
    await runHeartbeat(createLifeState({ queue: ["crimson-reef"] }), {
      archivist: a,
    });
    const b = new JsonlArchivist({ dir });
    expect(b.readEvents().length).toBe(a.readEvents().length);
    expect(b.getLineage().eventCount).toBe(a.getLineage().eventCount);
  });
});

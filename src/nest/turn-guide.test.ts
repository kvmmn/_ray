import { describe, expect, it } from "vitest";
import { NOVELTY_THRESHOLD } from "../agents/novelty";
import { createLifeState } from "./state";
import { turnGuideNode } from "./nodes";
import {
  TURN_MAX_DAYS,
  advanceTurnDay,
  appendTurnNovelty,
  decideTurnGuide,
  isNoveltyStagnant,
} from "./turn-guide";
import type { Turn } from "./types";

function turn(partial: Partial<Turn> & Pick<Turn, "mediumId">): Turn {
  return {
    enteredAt: "1970-01-01T00:00:00.000Z",
    checkpointId: "t",
    day: 1,
    novelty: [],
    ...partial,
  };
}

describe("turn guide policy (P5-4)", () => {
  it("does not mark short series as stagnant", () => {
    expect(isNoveltyStagnant([0.1, 0.1])).toBe(false);
    expect(
      isNoveltyStagnant([0.1, 0.1, 0.1], { threshold: NOVELTY_THRESHOLD }),
    ).toBe(true);
    expect(isNoveltyStagnant([0.9, 0.8, 0.7])).toBe(false);
  });

  it("stays without advancing day while novelty is fresh", () => {
    const state = createLifeState({
      queue: ["crimson-reef", "pale-shelf"],
      turn: turn({
        mediumId: "crimson-reef",
        day: 2,
        novelty: [0.8, 0.7],
        visited: [{ x: 0.3, y: 0.4, kind: "calm_region", weight: 0.9 }],
        entryProgramScores: {
          proliferation: 0.1,
          stress: 0.2,
          motility: 0.3,
          metabolism: 0.4,
          apoptosis: 0.05,
          differentiation: 0.5,
        },
      }),
    });
    const decision = decideTurnGuide(state);
    expect(decision.action).toBe("stay");
    expect(decision.turn?.day).toBe(2);
    expect(decision.turn?.visited).toEqual(state.turn?.visited);
    expect(decision.turn?.entryProgramScores).toEqual(
      state.turn?.entryProgramScores,
    );
    expect(decision.queue).toEqual(["crimson-reef", "pale-shelf"]);
  });

  it("advances calendar day explicitly via advanceTurnDay without mutating input", () => {
    const original = turn({
      mediumId: "crimson-reef",
      day: 1,
      novelty: [0.5],
      visited: [{ x: 0.2, y: 0.8, kind: "sharp_edge", weight: 0.6 }],
      entryProgramScores: {
        proliferation: 0.2,
        stress: 0.1,
        motility: 0.3,
        metabolism: 0.4,
        apoptosis: 0.1,
        differentiation: 0.5,
      },
    });
    const next = advanceTurnDay(original);
    expect(next.day).toBe(2);
    expect(original.day).toBe(1);
    next.visited![0]!.weight = 0;
    expect(original.visited![0]!.weight).toBe(0.6);
    next.entryProgramScores!.stress = 1;
    expect(original.entryProgramScores!.stress).toBe(0.1);
  });

  it("leaves on stagnant novelty and rotates queue for return-later", () => {
    const state = createLifeState({
      queue: ["crimson-reef", "pale-shelf"],
      turn: turn({
        mediumId: "crimson-reef",
        day: 3,
        novelty: [0.1, 0.05, 0.02],
      }),
    });
    const decision = decideTurnGuide(state);
    expect(decision.action).toBe("leave");
    expect(decision.leaveReason).toBe("novelty_stagnant");
    expect(decision.turn).toBeNull();
    expect(decision.queue).toEqual(["pale-shelf", "crimson-reef"]);
  });

  it("leaves on week cap even if novelty is high", () => {
    const state = createLifeState({
      queue: ["crimson-reef", "pale-shelf"],
      turn: turn({
        mediumId: "crimson-reef",
        day: TURN_MAX_DAYS,
        novelty: [0.9, 0.9, 0.9],
      }),
    });
    const decision = decideTurnGuide(state);
    expect(decision.action).toBe("leave");
    expect(decision.leaveReason).toBe("week_cap");
    expect(decision.queue).toEqual(["pale-shelf", "crimson-reef"]);
  });

  it("wires turnGuideNode and supports appendTurnNovelty for tests", () => {
    let t = turn({ mediumId: "pale-shelf", day: 1, novelty: [] });
    t = appendTurnNovelty(t, 0.1);
    t = appendTurnNovelty(t, 0.05);
    t = appendTurnNovelty(t, 0.02);
    const state = createLifeState({
      queue: ["pale-shelf", "crimson-reef"],
      turn: t,
    });
    const patch = turnGuideNode(state);
    expect(patch.turn).toBeNull();
    expect(patch.queue).toEqual(["crimson-reef", "pale-shelf"]);
  });
});

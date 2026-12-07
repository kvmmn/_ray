import { describe, expect, it } from "vitest";
import { createGenome, type Genome } from "../genome";
import {
  CELLGEMMA_ENGINE_INFO,
  CellGemmaConfigError,
  CellGemmaRequestError,
  CellGemmaTimeoutError,
  createCellGemmaEngine,
  normalizeSpaceId,
  provisionalParseGeneShifts,
  spaceToGradioHost,
  type CellGemmaFetch,
} from "./cellgemma";
import type { InteractionEngine, Perturbation } from "./types";

function sampleGenome(
  genes = ["ACTB", "GAPDH", "TP53", "MT-CO1", "HLA-A"],
): Genome {
  return createGenome({
    inner: { genes },
    outer: {
      nca: new Float32Array([0.1, -0.2, 0.3, 0.4]),
      seed: new Uint8Array(16).fill(3),
      shape: [4, 4],
    },
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function sseComplete(payload: string): Response {
  const data = JSON.stringify([payload]);
  const body = `event: complete\ndata: ${data}\n\n`;
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

describe("cellgemma helpers (P4-4)", () => {
  it("advertises a GPU cellgemma engine", () => {
    expect(CELLGEMMA_ENGINE_INFO).toEqual({
      id: "cellgemma",
      kind: "cellgemma",
      requiresGpu: true,
    });
  });

  it("normalizes Space URLs to user/name and Gradio hosts", () => {
    expect(normalizeSpaceId("kvmmn/CELLGEMMA_SPACE")).toBe(
      "kvmmn/CELLGEMMA_SPACE",
    );
    expect(
      normalizeSpaceId("https://huggingface.co/spaces/kvmmn/CELLGEMMA_SPACE"),
    ).toBe("kvmmn/CELLGEMMA_SPACE");
    expect(spaceToGradioHost("kvmmn/CELLGEMMA_SPACE")).toBe(
      "https://kvmmn-cellgemma-space.hf.space",
    );
    expect(() => normalizeSpaceId("not-a-space")).toThrow(CellGemmaConfigError);
  });

  it("alias provisionalParseGeneShifts keeps legacy no-vocab parse", () => {
    const shifts = provisionalParseGeneShifts(
      "+ACTB -GAPDH +TP53 garbage -ACTB +HLA-A",
    );
    expect(shifts).toEqual([
      { gene: "ACTB", direction: 1, rank: 1 },
      { gene: "GAPDH", direction: -1, rank: 2 },
      { gene: "TP53", direction: 1, rank: 3 },
      { gene: "HLA-A", direction: 1, rank: 4 },
    ]);
  });
});

describe("createCellGemmaEngine with mock transport", () => {
  it("satisfies InteractionEngine and returns shifts on happy path", async () => {
    let calls = 0;
    const fetchMock: CellGemmaFetch = async (input, init) => {
      calls += 1;
      const url = String(input);
      if (url.endsWith("/gradio_api/call/respond") && init?.method === "POST") {
        return jsonResponse({ event_id: "evt-1" });
      }
      if (url.includes("/gradio_api/call/respond/evt-1")) {
        return sseComplete(
          JSON.stringify({
            text: "+ACTB -GAPDH +TP53",
            wall_sec: 1.2,
          }),
        );
      }
      return new Response("not found", { status: 404 });
    };

    const engine: InteractionEngine = createCellGemmaEngine({
      space: "kvmmn/CELLGEMMA_SPACE",
      token: "test-token",
      fetch: fetchMock,
      sleep: async () => undefined,
      timeoutMs: 5_000,
      maxRetries: 0,
    });

    const shifts = await engine.respond(sampleGenome(), {
      name: "tectonic_edge",
      intensity: 0.76,
    });
    expect(engine.id).toBe("cellgemma");
    expect(calls).toBe(2);
    expect(shifts.map((s) => s.gene)).toEqual(["ACTB", "GAPDH", "TP53"]);
  });

  it("retries on 503 then succeeds", async () => {
    let posts = 0;
    const fetchMock: CellGemmaFetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/gradio_api/call/respond") && init?.method === "POST") {
        posts += 1;
        if (posts === 1) {
          return new Response("sleeping", { status: 503 });
        }
        return jsonResponse({ event_id: "evt-ok" });
      }
      if (url.includes("/evt-ok")) {
        return sseComplete(JSON.stringify({ text: "+VIM -COL1A1" }));
      }
      return new Response("nope", { status: 404 });
    };

    const delays: number[] = [];
    const engine = createCellGemmaEngine({
      space: "user/space",
      token: "t",
      fetch: fetchMock,
      maxRetries: 2,
      retryBackoffMs: 10,
      sleep: async (ms) => {
        delays.push(ms);
      },
      timeoutMs: 5_000,
    });

    const genome = sampleGenome(["VIM", "COL1A1", "ACTB"]);
    const shifts = await engine.respond(genome, {
      name: "warm_field",
      intensity: 0.5,
    } satisfies Perturbation);

    expect(posts).toBe(2);
    expect(delays).toEqual([10]);
    expect(shifts).toEqual([
      { gene: "VIM", direction: 1, rank: 1 },
      { gene: "COL1A1", direction: -1, rank: 2 },
    ]);
  });

  it("rejects with timeout when fetch aborts", async () => {
    const fetchMock: CellGemmaFetch = async (_input, init) => {
      await new Promise<void>((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) {
          reject(new Error("missing signal"));
          return;
        }
        if (signal.aborted) {
          const err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
          return;
        }
        signal.addEventListener("abort", () => {
          const err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
      throw new Error("unreachable");
    };

    const engine = createCellGemmaEngine({
      space: "user/space",
      token: "t",
      fetch: fetchMock,
      timeoutMs: 20,
      maxRetries: 0,
      sleep: async () => undefined,
    });

    await expect(
      engine.respond(sampleGenome(), { name: "x", intensity: 0.2 }),
    ).rejects.toBeInstanceOf(CellGemmaTimeoutError);
  });

  it("does not retry non-retryable 4xx", async () => {
    let posts = 0;
    const fetchMock: CellGemmaFetch = async (input, init) => {
      if (String(input).endsWith("/respond") && init?.method === "POST") {
        posts += 1;
        return new Response("unauthorized", { status: 401 });
      }
      return new Response("no", { status: 404 });
    };

    const engine = createCellGemmaEngine({
      space: "user/space",
      token: "bad",
      fetch: fetchMock,
      maxRetries: 3,
      sleep: async () => undefined,
    });

    await expect(
      engine.respond(sampleGenome(), { name: "x", intensity: 1 }),
    ).rejects.toBeInstanceOf(CellGemmaRequestError);
    expect(posts).toBe(1);
  });

  it("returns [] for an empty inner strand without calling the network", async () => {
    let calls = 0;
    const engine = createCellGemmaEngine({
      space: "user/space",
      token: "t",
      fetch: async () => {
        calls += 1;
        return new Response("no", { status: 500 });
      },
    });
    const genome = sampleGenome(["ACTB"]);
    genome.inner.genes = [];
    await expect(
      engine.respond(genome, { name: "x", intensity: 1 }),
    ).resolves.toEqual([]);
    expect(calls).toBe(0);
  });
});

describe("createCellGemmaEngine live Space (optional)", () => {
  const token = process.env.HF_TOKEN || process.env.HUGGING_FACE_HUB_TOKEN;
  const space =
    process.env.CELLGEMMA_SPACE?.trim() || "kvmmn/CELLGEMMA_SPACE";
  // Require explicit CELLGEMMA_LIVE=1 so routine `npm test` / CI never burns ZeroGPU quota.
  const live =
    process.env.CELLGEMMA_LIVE === "1" && Boolean(token);

  it.skipIf(!live)(
    "calls the live ZeroGPU Space once",
    async () => {
      const engine = createCellGemmaEngine({
        space,
        token,
        timeoutMs: 180_000,
        maxRetries: 1,
        maxNewTokens: 32,
      });
      const shifts = await engine.respond(sampleGenome(), {
        name: "tectonic_edge",
        intensity: 0.76,
      });
      expect(Array.isArray(shifts)).toBe(true);
      // Live model may return 0..n ranked genes; just ensure shape is valid.
      for (const shift of shifts) {
        expect(shift.direction === 1 || shift.direction === -1).toBe(true);
        expect(shift.rank).toBeGreaterThan(0);
        expect(shift.gene.length).toBeGreaterThan(0);
      }
    },
    200_000,
  );
});

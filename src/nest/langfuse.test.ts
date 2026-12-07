import { BaseCallbackHandler } from "@langchain/core/callbacks/base";
import type { Serialized } from "@langchain/core/load/serializable";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runDay } from "./day";
import { runHeartbeat } from "./heartbeat";
import {
  _resetLangfuseForTests,
  createDayTraceCallbacks,
  DEFAULT_LANGFUSE_HOST,
  isLangfuseConfigured,
  resolveLangfuseEnv,
  syncLangfuseBaseUrlEnv,
} from "./langfuse";
import { createLifeState } from "./state";

class RecordingHandler extends BaseCallbackHandler {
  name = "recording_handler";
  starts: string[] = [];

  async handleChainStart(
    _chain: Serialized,
    _inputs: Record<string, unknown>,
    _runId: string,
    _parentRunId?: string,
    _tags?: string[],
    _metadata?: Record<string, unknown>,
    runName?: string,
  ): Promise<void> {
    this.starts.push(runName ?? _chain?.id?.join(".") ?? "chain");
  }
}

afterEach(() => {
  _resetLangfuseForTests();
  delete process.env.LANGFUSE_PUBLIC_KEY;
  delete process.env.LANGFUSE_SECRET_KEY;
  delete process.env.LANGFUSE_HOST;
  delete process.env.LANGFUSE_BASE_URL;
});

describe("langfuse env (P9-1)", () => {
  it("is off when keys are missing (CI default)", () => {
    expect(isLangfuseConfigured({})).toBe(false);
    expect(resolveLangfuseEnv({})).toBeNull();
  });

  it("reads LANGFUSE_HOST and mirrors BASE_URL", () => {
    const env: Record<string, string | undefined> = {
      LANGFUSE_PUBLIC_KEY: "pk-lf-test",
      LANGFUSE_SECRET_KEY: "sk-lf-test",
      LANGFUSE_HOST: "https://cloud.langfuse.com/",
    };
    const resolved = resolveLangfuseEnv(env);
    expect(resolved).toEqual({
      publicKey: "pk-lf-test",
      secretKey: "sk-lf-test",
      host: DEFAULT_LANGFUSE_HOST,
    });
    syncLangfuseBaseUrlEnv(env);
    expect(env.LANGFUSE_BASE_URL).toBe(DEFAULT_LANGFUSE_HOST);
  });

  it("accepts LANGFUSE_BASE_URL when HOST is unset", () => {
    expect(
      resolveLangfuseEnv({
        LANGFUSE_PUBLIC_KEY: "pk",
        LANGFUSE_SECRET_KEY: "sk",
        LANGFUSE_BASE_URL: "https://us.cloud.langfuse.com",
      })?.host,
    ).toBe("https://us.cloud.langfuse.com");
  });

  it("createDayTraceCallbacks no-ops without secrets", async () => {
    const probe = new RecordingHandler();
    const { enabled, callbacks } = await createDayTraceCallbacks({
      callbacks: [probe],
    });
    expect(enabled).toBe(false);
    expect(callbacks).toEqual([probe]);
  });
});

describe("day / heartbeat callback wiring (P9-1)", () => {
  it("runHeartbeat invokes caller callbacks (mock span path)", async () => {
    const probe = new RecordingHandler();
    await runHeartbeat(createLifeState({ queue: ["crimson-reef"] }), {
      callbacks: [probe],
      langfuse: false,
    });
    expect(probe.starts.length).toBeGreaterThan(0);
  });

  it("runDay wires callbacks across beats without Langfuse secrets", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ray-langfuse-"));
    const probe = new RecordingHandler();
    const result = await runDay({
      beats: 2,
      archiveDir: dir,
      queue: ["crimson-reef"],
      callbacks: [probe],
      langfuse: false,
    });
    expect(result.beats).toBe(2);
    expect(probe.starts.length).toBeGreaterThan(0);
  });
});

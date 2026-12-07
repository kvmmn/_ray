import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  envReadiness,
  missingRequiredEnv,
  REQUIRED_NEST_ENV,
} from "./status.js";

describe("nest status env readiness (P10-3)", () => {
  it("lists required env keys (CRON_SECRET is cron-route only)", () => {
    assert.deepEqual(REQUIRED_NEST_ENV, [
      "NEST_PASSWORD",
      "BLOB_READ_WRITE_TOKEN",
      "GITHUB_TOKEN",
    ]);
  });

  it("reports missing required flags without values", () => {
    const env = { BLOB_READ_WRITE_TOKEN: "x" };
    const ready = envReadiness(env);
    assert.equal(ready.BLOB_READ_WRITE_TOKEN, true);
    assert.equal(ready.NEST_PASSWORD, false);
    assert.equal(ready.GITHUB_TOKEN, false);
    assert.equal(ready.CRON_SECRET, false);
    assert.deepEqual(missingRequiredEnv(env).sort(), [
      "GITHUB_TOKEN",
      "NEST_PASSWORD",
    ]);
  });

  it("accepts GH_TOKEN as github presence", () => {
    const ready = envReadiness({ GH_TOKEN: "t" });
    assert.equal(ready.GITHUB_TOKEN, true);
  });
});

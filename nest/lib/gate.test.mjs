import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkPassword,
  sessionTokenFromPassword,
} from "./gate.js";

describe("nest gate (P8-2)", () => {
  it("rejects when NEST_PASSWORD is unset", () => {
    const result = checkPassword("anything", undefined);
    assert.equal(result.ok, false);
    assert.equal(result.code, "gate_not_configured");
  });

  it("rejects a wrong password", () => {
    const result = checkPassword("nope", "secret");
    assert.equal(result.ok, false);
    assert.equal(result.code, "bad_password");
  });

  it("accepts the correct password", () => {
    const result = checkPassword("secret", "secret");
    assert.equal(result.ok, true);
  });

  it("derives a stable session token", async () => {
    const a = await sessionTokenFromPassword("secret");
    const b = await sessionTokenFromPassword("secret");
    const c = await sessionTokenFromPassword("other");
    assert.equal(a, b);
    assert.notEqual(a, c);
    assert.equal(a.length, 64);
  });
});

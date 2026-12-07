import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildIntakeStub,
  slugifyTitle,
  validateImageMeta,
  validateTitle,
} from "./intake.js";
import { persistIntakeStub } from "./intake-store.js";

describe("world intake (P8-3)", () => {
  it("requires a non-empty title", () => {
    assert.equal(validateTitle("").ok, false);
    assert.equal(validateTitle("   ").ok, false);
    assert.equal(validateTitle("صخره").ok, true);
  });

  it("slugifies Latin titles and hashes non-Latin", () => {
    assert.equal(slugifyTitle("Crimson Reef"), "crimson-reef");
    assert.match(slugifyTitle("صخره سرخ"), /^world-[0-9a-f]+$/);
  });

  it("requires an image/* file under the size cap", () => {
    assert.equal(validateImageMeta(null).ok, false);
    assert.equal(validateImageMeta({ type: "text/plain", size: 10 }).ok, false);
    assert.equal(
      validateImageMeta({ type: "image/png", size: 10 }).ok,
      true,
    );
    assert.equal(
      validateImageMeta({ type: "image/jpeg", size: 9 * 1024 * 1024 }).code,
      "image_too_large",
    );
  });

  it("builds a queued stub", () => {
    const stub = buildIntakeStub({
      title: "Reef",
      slug: "reef",
      filename: "a.png",
      contentType: "image/png",
      byteLength: 12,
    });
    assert.equal(stub.kind, "world-intake-stub");
    assert.equal(stub.status, "queued-stub");
    assert.equal(stub.slug, "reef");
  });

  it("persists a stub to the temp backend without Blob token", async () => {
    const prev = process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    try {
      const stub = await persistIntakeStub({
        title: "Temp Reef",
        slug: "temp-reef",
        filename: "dot.png",
        contentType: "image/png",
        buffer: Buffer.from([137, 80, 78, 71]),
      });
      assert.equal(stub.stored.backend, "tmp");
      assert.ok(stub.stored.metaPath);
    } finally {
      if (prev !== undefined) process.env.BLOB_READ_WRITE_TOKEN = prev;
    }
  });
});

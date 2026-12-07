import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import {
  buildIntakeStub,
  slugifyTitle,
  validateImageMeta,
  validateTitle,
} from "./intake.js";
import { persistIntakeStub } from "./intake-store.js";
import { fingerprintBuffer } from "./doorman.js";

describe("world intake (P8-3/P8-4)", () => {
  it("requires a non-empty title", () => {
    assert.equal(validateTitle("").ok, false);
    assert.equal(validateTitle("   ").ok, false);
    assert.equal(validateTitle("صخره").ok, true);
  });

  it("slugifies Latin titles and hashes non-Latin", () => {
    assert.equal(slugifyTitle("Crimson Reef"), "crimson-reef");
    assert.match(slugifyTitle("صخره سرخ"), /^world-[0-9a-f]+$/);
  });

  it("requires an allowed image type under the size cap", () => {
    assert.equal(validateImageMeta(null).ok, false);
    assert.equal(validateImageMeta({ type: "text/plain", size: 10 }).ok, false);
    assert.equal(validateImageMeta({ type: "image/png", size: 10 }).ok, true);
    assert.equal(
      validateImageMeta({ type: "image/jpeg", size: 9 * 1024 * 1024 }).code,
      "image_too_large",
    );
  });

  it("builds a queued stub with fingerprint fields", () => {
    const stub = buildIntakeStub({
      title: "Reef",
      slug: "reef",
      filename: "surface.png",
      contentType: "image/png",
      byteLength: 12,
      fingerprint: "abc",
      surface: { width: 10, height: 8, byteLength: 12, contentType: "image/png" },
    });
    assert.equal(stub.kind, "world-intake-stub");
    assert.equal(stub.status, "awaiting-confirm");
    assert.equal(stub.fingerprint, "abc");
    assert.equal(stub.surface.width, 10);
  });

  it("persists surface + original to the temp backend without Blob token", async () => {
    const prev = process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    try {
      const original = await sharp({
        create: { width: 32, height: 24, channels: 3, background: "#c45c26" },
      })
        .png()
        .toBuffer();
      const surface = await sharp(original).resize(16, 12).png().toBuffer();
      const stub = await persistIntakeStub({
        title: "Temp Reef",
        slug: "temp-reef",
        fingerprint: fingerprintBuffer(original),
        surface: {
          buffer: surface,
          contentType: "image/png",
          filename: "surface.png",
          byteLength: surface.length,
          width: 16,
          height: 12,
        },
        original: {
          buffer: original,
          contentType: "image/png",
          filename: "original.png",
          byteLength: original.length,
        },
      });
      assert.equal(stub.stored.backend, "tmp");
      assert.ok(stub.stored.surfacePath);
      assert.ok(stub.stored.originalPath);
    } finally {
      if (prev !== undefined) process.env.BLOB_READ_WRITE_TOKEN = prev;
    }
  });
});

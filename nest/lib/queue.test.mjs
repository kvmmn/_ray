import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import { fingerprintBuffer } from "./doorman.js";
import { persistIntakeStub } from "./intake-store.js";
import {
  confirmStubToQueue,
  discardStub,
  loadQueue,
  reorderQueue,
  saveQueue,
} from "./queue.js";

async function makePendingStub(title, slug, tint = "#3d5a45") {
  const original = await sharp({
    create: { width: 24, height: 24, channels: 3, background: tint },
  })
    .png()
    .toBuffer();
  const surface = await sharp(original).resize(16, 16).png().toBuffer();
  return persistIntakeStub({
    title,
    slug,
    fingerprint: fingerprintBuffer(original),
    surface: {
      buffer: surface,
      contentType: "image/png",
      filename: "surface.png",
      byteLength: surface.length,
      width: 16,
      height: 16,
    },
    original: {
      buffer: original,
      contentType: "image/png",
      filename: "original.png",
      byteLength: original.length,
    },
    preview: {
      kind: "image-dry-run",
      version: 1,
      signals: { color_warmth: 0.5 },
      rules: { color_warmth: { name: "ember_warmth", intensity: 0.5 } },
      note: "test",
    },
  });
}

describe("world queue (P8-5)", () => {
  it("confirms a preview stub into the queue and reorders", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    await saveQueue({ version: 1, items: [] });

    const a = await makePendingStub("Alpha Reef", "alpha-reef", "#3d5a45");
    const b = await makePendingStub("Beta Shelf", "beta-shelf", "#c45c26");
    assert.equal(a.status, "awaiting-confirm");

    const confirmedA = await confirmStubToQueue(a.id);
    assert.equal(confirmedA.ok, true);
    assert.equal(confirmedA.stub.status, "queued");
    assert.equal(confirmedA.queue.items.length, 1);

    const confirmedB = await confirmStubToQueue(b.id);
    assert.equal(confirmedB.queue.items.map((i) => i.slug).join(","), "alpha-reef,beta-shelf");

    const reordered = await reorderQueue([b.id, a.id]);
    assert.equal(reordered.ok, true);
    assert.equal(
      reordered.queue.items.map((i) => i.slug).join(","),
      "beta-shelf,alpha-reef",
    );
    assert.equal(reordered.queue.items[0].order, 0);
  });

  it("discards a preview without enqueueing", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    await saveQueue({ version: 1, items: [] });
    const stub = await makePendingStub("Discard Me", "discard-me", "#e8e2d6");
    const discarded = await discardStub(stub.id);
    assert.equal(discarded.ok, true);
    assert.equal(discarded.stub.status, "discarded");
    const queue = await loadQueue();
    assert.equal(queue.items.length, 0);
  });
});

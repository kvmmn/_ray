import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import { dryRunNavigationPreview } from "./preview.js";

describe("navigation preview (P8-5)", () => {
  it("builds signal intensities and rule names from a surface", async () => {
    const png = await sharp({
      create: {
        width: 48,
        height: 32,
        channels: 3,
        background: { r: 200, g: 80, b: 40 },
      },
    })
      .png()
      .toBuffer();

    const preview = await dryRunNavigationPreview(png);
    assert.equal(preview.kind, "image-dry-run");
    assert.ok(preview.signals.color_warmth > 0.4);
    assert.equal(preview.rules.color_warmth.name, "ember_warmth");
    assert.equal(preview.rules.sharp_edge.name, "tectonic_edge");
    assert.match(preview.thumbnailDataUrl, /^data:image\/png;base64,/);
  });
});

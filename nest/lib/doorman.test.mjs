import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import piexif from "piexifjs";
import exifr from "exifr";
import {
  fingerprintBuffer,
  normalizeWorldImage,
  sniffImageKind,
  validateUploadMeta,
  SURFACE_LONG_EDGE,
} from "./doorman.js";
import { fingerprintSeen, rememberFingerprint } from "./fingerprints.js";

async function jpegWithGps() {
  const base = await sharp({
    create: {
      width: 64,
      height: 48,
      channels: 3,
      background: { r: 196, g: 92, b: 38 },
    },
  })
    .jpeg()
    .toBuffer();

  const binary = base.toString("binary");
  const zeroth = {};
  zeroth[piexif.ImageIFD.Make] = "RayFixture";
  const gps = {};
  gps[piexif.GPSIFD.GPSVersionID] = [2, 0, 0, 0];
  gps[piexif.GPSIFD.GPSLatitudeRef] = "N";
  gps[piexif.GPSIFD.GPSLatitude] = [
    [52, 1],
    [31, 1],
    [0, 1],
  ];
  gps[piexif.GPSIFD.GPSLongitudeRef] = "E";
  gps[piexif.GPSIFD.GPSLongitude] = [
    [13, 1],
    [24, 1],
    [0, 1],
  ];
  const exifObj = { "0th": zeroth, Exif: {}, GPS: gps };
  const dumped = piexif.dump(exifObj);
  return Buffer.from(piexif.insert(dumped, binary), "binary");
}

describe("doorman (P8-4)", () => {
  it("allow-lists image types and sniffs PNG/JPEG", async () => {
    const png = await sharp({
      create: { width: 8, height: 8, channels: 3, background: "#3d5a45" },
    })
      .png()
      .toBuffer();
    assert.equal(sniffImageKind(png, "image/png")?.kind, "png");
    assert.equal(validateUploadMeta({ buffer: png, type: "image/png", size: png.length }).ok, true);
    // Declared MIME is ignored when magic bytes are a real image; reject non-image bytes.
    assert.equal(
      validateUploadMeta({
        buffer: Buffer.from("%PDF-1.4"),
        type: "application/pdf",
        size: 8,
      }).code,
      "image_type",
    );
  });

  it("strips GPS and caps the long edge at 1024", async () => {
    const withGps = await jpegWithGps();
    const before = await exifr.gps(withGps);
    assert.ok(before?.latitude || before?.Longitude || before);
    assert.ok(typeof before.latitude === "number" || before.latitude);

    const big = await sharp(withGps)
      .resize(1800, 1200)
      .jpeg()
      .toBuffer();
    // re-insert GPS on the large jpeg
    const largeWithGps = Buffer.from(
      piexif.insert(piexif.dump(piexif.load(withGps.toString("binary"))), big.toString("binary")),
      "binary",
    );

    const out = await normalizeWorldImage({
      buffer: largeWithGps,
      mimeType: "image/jpeg",
      filename: "phone.jpg",
    });

    assert.equal(out.surface.contentType, "image/png");
    assert.ok(out.surface.width <= SURFACE_LONG_EDGE);
    assert.ok(out.surface.height <= SURFACE_LONG_EDGE);
    assert.equal(Math.max(out.surface.width, out.surface.height), SURFACE_LONG_EDGE);

    const gpsAfter = await exifr.gps(out.surface.buffer);
    assert.equal(gpsAfter, undefined);

    const parsed = await exifr.parse(out.surface.buffer, { gps: true });
    assert.ok(!parsed || (parsed.latitude == null && parsed.longitude == null));

    assert.equal(out.original.byteLength, largeWithGps.length);
    assert.equal(fingerprintBuffer(largeWithGps), out.fingerprint);
  });

  it("records fingerprints for dedupe", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    const png = await sharp({
      create: { width: 16, height: 16, channels: 3, background: "#e8e2d6" },
    })
      .png()
      .toBuffer();
    const hash = fingerprintBuffer(png);
    const fpDir = path.join(tmpdir(), "ray-nest-intake", "fingerprints");
    await rm(path.join(fpDir, `${hash}.json`), { force: true });

    assert.equal(await fingerprintSeen(hash), false);
    await rememberFingerprint(hash, { stubId: "test" });
    assert.equal(await fingerprintSeen(hash), true);
    const saved = JSON.parse(await readFile(path.join(fpDir, `${hash}.json`), "utf8"));
    assert.equal(saved.fingerprint, hash);
  });
});

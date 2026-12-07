import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { put } from "@vercel/blob";
import { INTAKE_PREFIX, buildIntakeStub } from "./intake.js";
import { rememberFingerprint } from "./fingerprints.js";

async function saveTmp({ surface, original, stub }) {
  const dir = path.join(tmpdir(), "ray-nest-intake", stub.id);
  await mkdir(dir, { recursive: true });
  const surfacePath = path.join(dir, surface.filename || "surface.png");
  const originalPath = path.join(dir, original.filename || "original.bin");
  const metaPath = path.join(dir, "stub.json");
  await writeFile(surfacePath, surface.buffer);
  await writeFile(originalPath, original.buffer);
  const stored = {
    backend: "tmp",
    dir,
    surfacePath,
    originalPath,
    metaPath,
  };
  stub.stored = stored;
  await writeFile(metaPath, JSON.stringify(stub, null, 2), "utf8");
  return stub;
}

async function saveBlob({ surface, original, stub }) {
  const base = `${INTAKE_PREFIX}/${stub.id}`;
  const surfaceBlob = await put(`${base}/${surface.filename || "surface.png"}`, surface.buffer, {
    access: "private",
    contentType: surface.contentType || "image/png",
    addRandomSuffix: false,
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });
  const originalBlob = await put(
    `${base}/${original.filename || "original.bin"}`,
    original.buffer,
    {
      access: "private",
      contentType: original.contentType || "application/octet-stream",
      addRandomSuffix: false,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    },
  );
  stub.stored = {
    backend: "blob",
    surfaceUrl: surfaceBlob.url,
    originalUrl: originalBlob.url,
  };
  const meta = await put(`${base}/stub.json`, JSON.stringify(stub, null, 2), {
    access: "private",
    contentType: "application/json; charset=utf-8",
    addRandomSuffix: false,
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });
  stub.stored.metaUrl = meta.url;
  return stub;
}

/**
 * Persist normalized intake (surface PNG + original bytes).
 * Prefers Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set.
 */
export async function persistIntakeStub({
  title,
  slug,
  fingerprint,
  surface,
  original,
  preview,
}) {
  const stub = buildIntakeStub({
    title,
    slug,
    filename: surface.filename,
    contentType: surface.contentType,
    byteLength: surface.byteLength,
    fingerprint,
    surface: {
      width: surface.width,
      height: surface.height,
      byteLength: surface.byteLength,
      contentType: surface.contentType,
    },
    original: {
      filename: original.filename,
      contentType: original.contentType,
      byteLength: original.byteLength,
    },
  });
  if (preview) {
    // Persist signals/rules without the large data-URL thumbnail.
    stub.preview = {
      kind: preview.kind,
      version: preview.version,
      grid: preview.grid,
      signals: preview.signals,
      rules: preview.rules,
      note: preview.note,
    };
  }

  const saved =
    process.env.BLOB_READ_WRITE_TOKEN
      ? await saveBlob({ surface, original, stub })
      : await saveTmp({ surface, original, stub });

  await rememberFingerprint(fingerprint, {
    stubId: saved.id,
    slug: saved.slug,
  });

  return saved;
}

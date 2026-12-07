import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { put } from "@vercel/blob";
import { INTAKE_PREFIX, buildIntakeStub } from "./intake.js";

async function saveTmp({ filename, buffer, stub }) {
  const dir = path.join(tmpdir(), "ray-nest-intake", stub.id);
  await mkdir(dir, { recursive: true });
  const imagePath = path.join(dir, filename || "image.bin");
  const metaPath = path.join(dir, "stub.json");
  await writeFile(imagePath, buffer);
  const stored = { backend: "tmp", dir, imagePath, metaPath };
  stub.stored = stored;
  await writeFile(metaPath, JSON.stringify(stub, null, 2), "utf8");
  return stub;
}

async function saveBlob({ filename, buffer, contentType, stub }) {
  const base = `${INTAKE_PREFIX}/${stub.id}`;
  const image = await put(`${base}/${filename || "image.bin"}`, buffer, {
    access: "private",
    contentType: contentType || "application/octet-stream",
    addRandomSuffix: false,
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });
  stub.stored = {
    backend: "blob",
    imageUrl: image.url,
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
 * Persist an intake stub. Prefers Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set;
 * otherwise writes under the process temp dir (ephemeral on serverless).
 */
export async function persistIntakeStub({
  title,
  slug,
  filename,
  contentType,
  buffer,
}) {
  const stub = buildIntakeStub({
    title,
    slug,
    filename,
    contentType,
    byteLength: buffer?.byteLength ?? buffer?.length ?? 0,
  });

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return saveBlob({ filename, buffer, contentType, stub });
  }
  return saveTmp({ filename, buffer, stub });
}

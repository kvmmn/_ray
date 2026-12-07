import { access, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { head, put } from "@vercel/blob";
import { INTAKE_PREFIX } from "./intake.js";

function fingerprintKey(hash) {
  return `${INTAKE_PREFIX}/fingerprints/${hash}.json`;
}

function tmpFingerprintPath(hash) {
  return path.join(tmpdir(), "ray-nest-intake", "fingerprints", `${hash}.json`);
}

async function existsTmp(hash) {
  try {
    await access(tmpFingerprintPath(hash));
    return true;
  } catch {
    return false;
  }
}

async function existsBlob(hash) {
  try {
    await head(fingerprintKey(hash), {
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    return true;
  } catch {
    return false;
  }
}

/** True if this content fingerprint was already admitted. */
export async function fingerprintSeen(hash) {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return existsBlob(hash);
  }
  return existsTmp(hash);
}

/** Record a fingerprint after a successful intake. */
export async function rememberFingerprint(hash, meta = {}) {
  const body = JSON.stringify(
    {
      fingerprint: hash,
      rememberedAt: new Date().toISOString(),
      ...meta,
    },
    null,
    2,
  );

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await put(fingerprintKey(hash), body, {
      access: "private",
      contentType: "application/json; charset=utf-8",
      addRandomSuffix: false,
      allowOverwrite: true,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    return { backend: "blob" };
  }

  const file = tmpFingerprintPath(hash);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body, "utf8");
  return { backend: "tmp", path: file };
}

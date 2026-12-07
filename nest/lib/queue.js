import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { head, put } from "@vercel/blob";
import { INTAKE_PREFIX } from "./intake.js";

const QUEUE_KEY = `${INTAKE_PREFIX}/queue.json`;

function tmpQueuePath() {
  return path.join(tmpdir(), "ray-nest-intake", "queue.json");
}

function emptyQueue() {
  return { version: 1, items: [] };
}

async function readJsonBlob(pathname) {
  const meta = await head(pathname, {
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });
  const res = await fetch(meta.url, {
    headers: {
      Authorization: `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}`,
    },
  });
  if (!res.ok) {
    throw new Error(`blob_read_failed:${res.status}`);
  }
  return res.json();
}

async function writeJsonBlob(pathname, data) {
  await put(pathname, JSON.stringify(data, null, 2), {
    access: "private",
    contentType: "application/json; charset=utf-8",
    addRandomSuffix: false,
    allowOverwrite: true,
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });
}

export async function loadQueue() {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      return await readJsonBlob(QUEUE_KEY);
    } catch {
      return emptyQueue();
    }
  }
  try {
    const raw = await readFile(tmpQueuePath(), "utf8");
    return JSON.parse(raw);
  } catch {
    return emptyQueue();
  }
}

export async function saveQueue(queue) {
  const normalized = {
    version: 1,
    items: (queue.items || []).map((item, index) => ({
      ...item,
      order: index,
    })),
  };
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await writeJsonBlob(QUEUE_KEY, normalized);
    return normalized;
  }
  const file = tmpQueuePath();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(normalized, null, 2), "utf8");
  return normalized;
}

export async function loadStub(stubId) {
  const id = String(stubId || "");
  if (!id || id.includes("..") || id.includes("/")) {
    return null;
  }
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      return await readJsonBlob(`${INTAKE_PREFIX}/${id}/stub.json`);
    } catch {
      return null;
    }
  }
  try {
    const file = path.join(tmpdir(), "ray-nest-intake", id, "stub.json");
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return null;
  }
}

export async function saveStub(stub) {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await writeJsonBlob(
      `${INTAKE_PREFIX}/${stub.id}/stub.json`,
      stub,
    );
    return stub;
  }
  const file = path.join(tmpdir(), "ray-nest-intake", stub.id, "stub.json");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(stub, null, 2), "utf8");
  return stub;
}

/** Confirm a preview stub into the durable world queue. */
export async function confirmStubToQueue(stubId) {
  const stub = await loadStub(stubId);
  if (!stub) return { ok: false, code: "stub_not_found" };
  if (stub.status === "queued") {
    const queue = await loadQueue();
    const existing = queue.items.find((i) => i.stubId === stub.id);
    return { ok: true, stub, queue, already: Boolean(existing) };
  }
  if (stub.status !== "awaiting-confirm") {
    return { ok: false, code: "stub_not_confirmable" };
  }

  stub.status = "queued";
  stub.confirmedAt = new Date().toISOString();
  await saveStub(stub);

  const queue = await loadQueue();
  if (!queue.items.some((i) => i.stubId === stub.id)) {
    queue.items.push({
      stubId: stub.id,
      title: stub.title,
      slug: stub.slug,
      fingerprint: stub.fingerprint,
      surface: stub.surface,
      preview: stub.preview
        ? {
            signals: stub.preview.signals,
            rules: stub.preview.rules,
          }
        : null,
      confirmedAt: stub.confirmedAt,
      order: queue.items.length,
    });
  }
  const saved = await saveQueue(queue);
  return { ok: true, stub, queue: saved };
}

export async function discardStub(stubId) {
  const stub = await loadStub(stubId);
  if (!stub) return { ok: false, code: "stub_not_found" };
  if (stub.status === "queued") {
    return { ok: false, code: "stub_already_queued" };
  }
  stub.status = "discarded";
  stub.discardedAt = new Date().toISOString();
  await saveStub(stub);
  return { ok: true, stub };
}

export async function reorderQueue(orderedIds) {
  if (!Array.isArray(orderedIds)) {
    return { ok: false, code: "bad_order" };
  }
  const queue = await loadQueue();
  const byId = new Map(queue.items.map((i) => [i.stubId, i]));
  const next = [];
  for (const id of orderedIds) {
    const item = byId.get(id);
    if (item) {
      next.push(item);
      byId.delete(id);
    }
  }
  for (const leftover of byId.values()) next.push(leftover);
  const saved = await saveQueue({ version: 1, items: next });
  return { ok: true, queue: saved };
}

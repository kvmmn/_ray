import { parseJsonBody } from "../lib/gate.js";
import {
  confirmStubToQueue,
  discardStub,
  loadQueue,
  reorderQueue,
} from "../lib/queue.js";
import { hasValidSession } from "../lib/session.js";

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (!(await hasValidSession(req.headers.cookie))) {
    json(res, 401, { ok: false, error: "unauthorized" });
    return;
  }

  if (req.method === "GET") {
    const queue = await loadQueue();
    json(res, 200, { ok: true, queue });
    return;
  }

  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET, POST");
    res.end("Method Not Allowed");
    return;
  }

  const body = parseJsonBody(req.body);
  const action = String(body.action || "");

  if (action === "confirm") {
    const result = await confirmStubToQueue(body.stubId);
    if (!result.ok) {
      json(res, 400, { ok: false, error: result.code });
      return;
    }
    json(res, 200, {
      ok: true,
      message: "رسید · در صف",
      stub: {
        id: result.stub.id,
        title: result.stub.title,
        slug: result.stub.slug,
        status: result.stub.status,
      },
      queue: result.queue,
      already: Boolean(result.already),
    });
    return;
  }

  if (action === "discard") {
    const result = await discardStub(body.stubId);
    if (!result.ok) {
      json(res, 400, { ok: false, error: result.code });
      return;
    }
    json(res, 200, { ok: true, stub: { id: result.stub.id, status: result.stub.status } });
    return;
  }

  if (action === "reorder") {
    const result = await reorderQueue(body.orderedIds);
    if (!result.ok) {
      json(res, 400, { ok: false, error: result.code });
      return;
    }
    json(res, 200, { ok: true, queue: result.queue });
    return;
  }

  json(res, 400, { ok: false, error: "bad_action" });
}

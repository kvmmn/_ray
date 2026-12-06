import type { Genome } from "../genome/types";
import type {
  GeneShift,
  InteractionEngine,
  InteractionEngineInfo,
  Perturbation,
} from "./types";

/** Default Space id when `CELLGEMMA_SPACE` is unset (Kawe’s P4-3 deploy). */
export const DEFAULT_CELLGEMMA_SPACE = "kvmmn/CELLGEMMA_SPACE";

export const CELLGEMMA_ENGINE_INFO: InteractionEngineInfo = {
  id: "cellgemma",
  kind: "cellgemma",
  requiresGpu: true,
};

export type CellGemmaFetch = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export type CellGemmaEngineOptions = {
  /** Override Space URL or `user/name` id. Default: env `CELLGEMMA_SPACE` or DEFAULT. */
  space?: string;
  /** HF token. Default: env `HF_TOKEN` or `HUGGING_FACE_HUB_TOKEN`. */
  token?: string;
  /** Per-attempt timeout in ms (default 180_000). */
  timeoutMs?: number;
  /** Extra attempts after the first (default 2 → 3 tries total). */
  maxRetries?: number;
  /** Base backoff in ms before retry (default 1000); doubles each attempt. */
  retryBackoffMs?: number;
  /** Injected fetch for tests (default global fetch). */
  fetch?: CellGemmaFetch;
  /** Sleep helper for backoff (default real delay). */
  sleep?: (ms: number) => Promise<void>;
  /** max_new_tokens sent to the Space (default 256). */
  maxNewTokens?: number;
  /** Sampling temperature (default 0.7). */
  temperature?: number;
  /**
   * When true (default), apply a provisional +/-GENE → GeneShift parse.
   * Full mapping / validation is P4-6 — this is enough for engine smoke.
   */
  provisionalParse?: boolean;
};

export class CellGemmaConfigError extends Error {
  readonly code = "cellgemma_config" as const;
  constructor(message: string) {
    super(message);
    this.name = "CellGemmaConfigError";
  }
}

export class CellGemmaRequestError extends Error {
  readonly code = "cellgemma_request" as const;
  readonly status?: number;
  readonly retryable: boolean;
  constructor(message: string, opts: { status?: number; retryable: boolean }) {
    super(message);
    this.name = "CellGemmaRequestError";
    this.status = opts.status;
    this.retryable = opts.retryable;
  }
}

export class CellGemmaTimeoutError extends Error {
  readonly code = "cellgemma_timeout" as const;
  constructor(message: string) {
    super(message);
    this.name = "CellGemmaTimeoutError";
  }
}

/** Normalize Space URL or id to `user/name`. */
export function normalizeSpaceId(space: string): string {
  let s = space.trim().replace(/\/+$/, "");
  const marker = "huggingface.co/spaces/";
  const idx = s.indexOf(marker);
  if (idx >= 0) s = s.slice(idx + marker.length);
  if (!s.includes("/") || s.split("/").filter(Boolean).length !== 2) {
    throw new CellGemmaConfigError(
      `CELLGEMMA_SPACE must look like user/name or a spaces URL, got "${space}"`,
    );
  }
  return s;
}

/** Gradio direct host: https://user-name.hf.space (lowercased, `_` → `-`). */
export function spaceToGradioHost(spaceId: string): string {
  const id = normalizeSpaceId(spaceId);
  const host = id.toLowerCase().replace(/_/g, "-").replace(/\//g, "-");
  return `https://${host}.hf.space`;
}

function readEnvToken(): string | undefined {
  const a = process.env.HF_TOKEN?.trim();
  if (a) return a;
  const b = process.env.HUGGING_FACE_HUB_TOKEN?.trim();
  return b || undefined;
}

function readEnvSpace(): string {
  return process.env.CELLGEMMA_SPACE?.trim() || DEFAULT_CELLGEMMA_SPACE;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatPerturbation(p: Perturbation): string {
  return (
    `Perturbation name: ${p.name}\n` +
    `Perturbation class: artistic_signal_proxy\n` +
    `Intensity: ${p.intensity}`
  );
}

/**
 * Provisional Stage-1 text parser (P4-4).
 * TODO(P4-6): harden against vocab, ranks, and ExpressionDecoder paths.
 */
export function provisionalParseGeneShifts(text: string): GeneShift[] {
  const shifts: GeneShift[] = [];
  const seen = new Set<string>();
  for (const token of text.split(/\s+/)) {
    if (!token) continue;
    const sign = token[0];
    if (sign !== "+" && sign !== "-") continue;
    const gene = token.slice(1).toUpperCase();
    if (!/^[A-Z][A-Z0-9-]*$/.test(gene)) continue;
    if (seen.has(gene)) continue;
    seen.add(gene);
    shifts.push({
      gene,
      direction: sign === "+" ? 1 : -1,
      rank: shifts.length + 1,
    });
  }
  return shifts;
}

function parseSseCompletePayload(body: string): string {
  // Gradio SSE: lines like `event: complete` then `data: [...]`
  const lines = body.split(/\r?\n/);
  let event = "";
  for (const line of lines) {
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
      continue;
    }
    if (line.startsWith("data:") && (event === "complete" || event === "")) {
      const raw = line.slice(5).trim();
      if (!raw || raw === "null") continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return raw;
      }
      if (Array.isArray(parsed) && parsed.length > 0) {
        const first = parsed[0];
        return typeof first === "string" ? first : JSON.stringify(first);
      }
      if (typeof parsed === "string") return parsed;
      return JSON.stringify(parsed);
    }
  }
  throw new CellGemmaRequestError("Gradio SSE response missing complete data", {
    retryable: true,
  });
}

function extractTextFromSpaceJson(raw: string): string {
  try {
    const obj = JSON.parse(raw) as { text?: unknown; error?: unknown };
    if (typeof obj.error === "string" && obj.error.length > 0) {
      throw new CellGemmaRequestError(`Space error: ${obj.error}`, {
        retryable: false,
      });
    }
    if (typeof obj.text === "string") return obj.text;
  } catch (err) {
    if (err instanceof CellGemmaRequestError) throw err;
    // Not JSON — treat whole string as model text.
  }
  return raw;
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

async function fetchWithTimeout(
  fetchImpl: CellGemmaFetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === "AbortError" || /aborted/i.test(err.message))
    ) {
      throw new CellGemmaTimeoutError(
        `CellGemma request timed out after ${timeoutMs}ms`,
      );
    }
    throw new CellGemmaRequestError(
      `CellGemma network error: ${err instanceof Error ? err.message : String(err)}`,
      { retryable: true },
    );
  } finally {
    clearTimeout(timer);
  }
}

async function callRespondOnce(
  host: string,
  token: string | undefined,
  data: unknown[],
  fetchImpl: CellGemmaFetch,
  timeoutMs: number,
): Promise<string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const start = await fetchWithTimeout(
    fetchImpl,
    `${host}/gradio_api/call/respond`,
    { method: "POST", headers, body: JSON.stringify({ data }) },
    timeoutMs,
  );

  if (!start.ok) {
    const detail = (await start.text().catch(() => "")).slice(0, 200);
    throw new CellGemmaRequestError(
      `CellGemma call failed (${start.status})${detail ? `: ${detail}` : ""}`,
      { status: start.status, retryable: isRetryableStatus(start.status) },
    );
  }

  const startJson = (await start.json()) as { event_id?: string };
  if (!startJson.event_id) {
    throw new CellGemmaRequestError("CellGemma call missing event_id", {
      retryable: true,
    });
  }

  const poll = await fetchWithTimeout(
    fetchImpl,
    `${host}/gradio_api/call/respond/${startJson.event_id}`,
    { method: "GET", headers },
    timeoutMs,
  );

  if (!poll.ok) {
    const detail = (await poll.text().catch(() => "")).slice(0, 200);
    throw new CellGemmaRequestError(
      `CellGemma poll failed (${poll.status})${detail ? `: ${detail}` : ""}`,
      { status: poll.status, retryable: isRetryableStatus(poll.status) },
    );
  }

  const body = await poll.text();
  return parseSseCompletePayload(body);
}

/**
 * Live CellGemma InteractionEngine (P4-4).
 * Talks to the Gradio ZeroGPU Space over HTTP (no extra npm deps).
 */
export function createCellGemmaEngine(
  options: CellGemmaEngineOptions = {},
): InteractionEngine {
  const timeoutMs = options.timeoutMs ?? 180_000;
  const maxRetries = options.maxRetries ?? 2;
  const retryBackoffMs = options.retryBackoffMs ?? 1_000;
  const fetchImpl = options.fetch ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const maxNewTokens = options.maxNewTokens ?? 256;
  const temperature = options.temperature ?? 0.7;
  const provisionalParse = options.provisionalParse ?? true;

  if (!Number.isFinite(timeoutMs) || timeoutMs < 1) {
    throw new RangeError(`timeoutMs must be a positive number, got ${timeoutMs}`);
  }
  if (!Number.isInteger(maxRetries) || maxRetries < 0) {
    throw new RangeError(`maxRetries must be an integer >= 0, got ${maxRetries}`);
  }

  const spaceRaw = options.space ?? readEnvSpace();
  const spaceId = normalizeSpaceId(spaceRaw);
  const host = spaceToGradioHost(spaceId);
  const token = options.token ?? readEnvToken();

  // Private Spaces need a token; public still works without. Fail fast only when
  // caller explicitly passed empty token string.
  if (options.token === "") {
    throw new CellGemmaConfigError("HF_TOKEN must not be an empty string");
  }

  return {
    id: CELLGEMMA_ENGINE_INFO.id,
    async respond(
      genome: Genome,
      perturbation: Perturbation,
    ): Promise<GeneShift[]> {
      const genes = genome.inner.genes.join(" ");
      if (!genes.trim()) return [];

      const data = [
        genes,
        formatPerturbation(perturbation),
        "",
        maxNewTokens,
        temperature,
      ];

      let lastError: unknown;
      const attempts = maxRetries + 1;
      for (let attempt = 0; attempt < attempts; attempt += 1) {
        try {
          const raw = await callRespondOnce(
            host,
            token,
            data,
            fetchImpl,
            timeoutMs,
          );
          const text = extractTextFromSpaceJson(raw);
          if (!provisionalParse) return [];
          return provisionalParseGeneShifts(text);
        } catch (err) {
          lastError = err;
          const retryable =
            err instanceof CellGemmaTimeoutError ||
            (err instanceof CellGemmaRequestError && err.retryable);
          if (!retryable || attempt >= attempts - 1) throw err;
          await sleep(retryBackoffMs * 2 ** attempt);
        }
      }
      throw lastError instanceof Error
        ? lastError
        : new CellGemmaRequestError(String(lastError), { retryable: false });
    },
  };
}

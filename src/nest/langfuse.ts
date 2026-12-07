import type { BaseCallbackHandler } from "@langchain/core/callbacks/base";
import type { Callbacks } from "@langchain/core/callbacks/manager";

/** Default Hobby cloud host (EU). Prefer `LANGFUSE_HOST`; `LANGFUSE_BASE_URL` is the SDK alias. */
export const DEFAULT_LANGFUSE_HOST = "https://cloud.langfuse.com";

export type LangfuseEnv = {
  publicKey: string;
  secretKey: string;
  /** Normalized base URL (no trailing slash). */
  host: string;
};

type SpanProcessorLike = { forceFlush(): Promise<void>; shutdown(): Promise<void> };

let otelReady = false;
let spanProcessor: SpanProcessorLike | null = null;

type EnvMap = Record<string, string | undefined>;

/**
 * Read Langfuse env. Supports project name `LANGFUSE_HOST` and SDK name `LANGFUSE_BASE_URL`.
 * Returns null when keys are missing (CI / local without secrets).
 */
export function resolveLangfuseEnv(env: EnvMap = process.env): LangfuseEnv | null {
  const publicKey = env.LANGFUSE_PUBLIC_KEY?.trim() ?? "";
  const secretKey = env.LANGFUSE_SECRET_KEY?.trim() ?? "";
  if (!publicKey || !secretKey) return null;

  const raw =
    env.LANGFUSE_HOST?.trim() ||
    env.LANGFUSE_BASE_URL?.trim() ||
    DEFAULT_LANGFUSE_HOST;
  const host = raw.replace(/\/+$/, "");
  return { publicKey, secretKey, host };
}

export function isLangfuseConfigured(env: EnvMap = process.env): boolean {
  return resolveLangfuseEnv(env) !== null;
}

/**
 * Align project `LANGFUSE_HOST` with the SDK's `LANGFUSE_BASE_URL` before constructing clients.
 * No-op when not configured.
 */
export function syncLangfuseBaseUrlEnv(env: EnvMap = process.env): LangfuseEnv | null {
  const resolved = resolveLangfuseEnv(env);
  if (!resolved) return null;
  if (!env.LANGFUSE_BASE_URL?.trim()) {
    env.LANGFUSE_BASE_URL = resolved.host;
  }
  if (!env.LANGFUSE_HOST?.trim()) {
    env.LANGFUSE_HOST = resolved.host;
  }
  return resolved;
}

/**
 * Register OpenTelemetry → Langfuse once when keys are present.
 * Safe to call repeatedly; missing keys leave tracing disabled.
 */
export async function ensureLangfuseTracing(
  env: EnvMap = process.env,
): Promise<{ enabled: boolean }> {
  const cfg = syncLangfuseBaseUrlEnv(env);
  if (!cfg) return { enabled: false };
  if (otelReady) return { enabled: true };

  const [{ NodeTracerProvider }, { LangfuseSpanProcessor }] = await Promise.all([
    import("@opentelemetry/sdk-trace-node"),
    import("@langfuse/otel"),
  ]);

  const processor = new LangfuseSpanProcessor({
    publicKey: cfg.publicKey,
    secretKey: cfg.secretKey,
    baseUrl: cfg.host,
    exportMode: "batched",
  });
  new NodeTracerProvider({ spanProcessors: [processor] }).register();
  spanProcessor = processor;
  otelReady = true;
  return { enabled: true };
}

export type DayTraceOptions = {
  /** Session / day id shown in Langfuse (default: ray-day). */
  sessionId?: string;
  /** Extra tags (always includes ray + day). */
  tags?: string[];
  /** Extra callbacks (tests / callers). */
  callbacks?: Callbacks;
  /**
   * When false, skip Langfuse even if env is set.
   * When true, require env (still no-ops if missing).
   * Default: auto from env.
   */
  enabled?: boolean;
};

function isHandler(value: unknown): value is BaseCallbackHandler {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    typeof (value as BaseCallbackHandler).handleChainStart === "function" &&
    // CallbackManager has handlers[]; BaseCallbackHandler has name/lc_namespace.
    !Array.isArray((value as { handlers?: unknown }).handlers)
  );
}

function asCallbackList(callbacks: Callbacks | undefined): BaseCallbackHandler[] {
  if (!callbacks) return [];
  if (Array.isArray(callbacks)) {
    return callbacks.filter(isHandler);
  }
  return isHandler(callbacks) ? [callbacks] : [];
}

/**
 * Build LangChain callbacks for one day / heartbeat invoke.
 * Returns only caller-supplied callbacks when Langfuse is off.
 */
export async function createDayTraceCallbacks(
  options: DayTraceOptions = {},
  env: EnvMap = process.env,
): Promise<{ enabled: boolean; callbacks: BaseCallbackHandler[] }> {
  const extra = asCallbackList(options.callbacks);
  const want =
    options.enabled === false
      ? false
      : options.enabled === true || isLangfuseConfigured(env);

  if (!want) {
    return { enabled: false, callbacks: extra };
  }

  const { enabled } = await ensureLangfuseTracing(env);
  if (!enabled) {
    return { enabled: false, callbacks: extra };
  }

  const { CallbackHandler } = await import("@langfuse/langchain");
  const handler = new CallbackHandler({
    sessionId: options.sessionId ?? "ray-day",
    userId: "kawe",
    tags: ["ray", "day", ...(options.tags ?? [])],
  });
  return { enabled: true, callbacks: [handler, ...extra] };
}

/** Flush pending Langfuse spans (CLI exit). No-op when tracing was never enabled. */
export async function flushLangfuse(): Promise<void> {
  if (!spanProcessor) return;
  await spanProcessor.forceFlush();
}

/** Test helper — reset singleton state between Vitest cases. */
export function _resetLangfuseForTests(): void {
  otelReady = false;
  spanProcessor = null;
}

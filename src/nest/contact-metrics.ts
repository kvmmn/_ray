import type { QuietDayReason } from "../engines/gpu-budget";
import { ensureLangfuseTracing, isLangfuseConfigured } from "./langfuse";

/**
 * One Contact (or quiet-day skip) for Langfuse / tests (P9-2).
 * Field names below are the Hobby UI metadata keys.
 */
export type ContactMetrics = {
  /** World id when a Turn is open. */
  mediumId: string | null;
  /** Client wall time covering respondWithBudget (ms). Forced quiet → 0. */
  wallMs: number;
  /** Reserved ZeroGPU seconds charged to the daily budget. */
  spentSec: number;
  /** How many engine.respond invocations ran. */
  attempts: number;
  /** True when GeneShift path succeeded. */
  ok: boolean;
  /** Present on quiet day. */
  quiet?: QuietDayReason;
  /** Short detail; never secrets. */
  detail?: string;
  /** Budget snapshot after this Contact (optional). */
  budget?: {
    dayKey: string;
    spentSec: number;
    remainingSec: number;
    capSec: number;
  };
};

export type ContactMetricsSink = (metrics: ContactMetrics) => void;

const sinks = new Set<ContactMetricsSink>();

/** Subscribe to Contact metrics (tests / day rollups). Returns unsubscribe. */
export function subscribeContactMetrics(sink: ContactMetricsSink): () => void {
  sinks.add(sink);
  return () => {
    sinks.delete(sink);
  };
}

/** Test helper. */
export function _resetContactMetricsForTests(): void {
  sinks.clear();
}

/**
 * Stable metadata keys written onto the Langfuse `ray.contact` observation.
 * Hobby UI: open the day session → expand graph → look for span `ray.contact`.
 */
export function contactMetricsToLangfuseAttributes(metrics: ContactMetrics): {
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  metadata: Record<string, unknown>;
  level: "DEFAULT" | "WARNING";
  statusMessage: string;
} {
  const metadata: Record<string, unknown> = {
    wall_ms: metrics.wallMs,
    gpu_reserve_sec: metrics.spentSec,
    contact_ok: metrics.ok,
    attempts: metrics.attempts,
    medium_id: metrics.mediumId,
  };
  if (metrics.quiet) metadata.quiet_reason = metrics.quiet;
  if (metrics.detail) metadata.detail = metrics.detail;
  if (metrics.budget) {
    metadata.gpu_budget_day = metrics.budget.dayKey;
    metadata.gpu_budget_spent_sec = metrics.budget.spentSec;
    metadata.gpu_budget_remaining_sec = metrics.budget.remainingSec;
    metadata.gpu_budget_cap_sec = metrics.budget.capSec;
  }

  return {
    input: {
      medium_id: metrics.mediumId,
      attempts: metrics.attempts,
    },
    output: {
      ok: metrics.ok,
      quiet: metrics.quiet ?? null,
      spent_sec: metrics.spentSec,
      wall_ms: metrics.wallMs,
    },
    metadata,
    level: metrics.ok ? "DEFAULT" : "WARNING",
    statusMessage: metrics.quiet
      ? `quiet:${metrics.quiet}`
      : metrics.ok
        ? "contact_ok"
        : "contact_empty",
  };
}

/**
 * Fan out to sinks and, when Langfuse keys exist, emit a `ray.contact` span.
 * Never throws — telemetry must not break the day.
 */
export async function recordContactMetrics(
  metrics: ContactMetrics,
): Promise<void> {
  for (const sink of sinks) {
    try {
      sink(metrics);
    } catch {
      /* ignore sink errors */
    }
  }

  if (!isLangfuseConfigured()) return;

  try {
    await ensureLangfuseTracing();
    const { startObservation } = await import("@langfuse/tracing");
    const attrs = contactMetricsToLangfuseAttributes(metrics);
    const obs = startObservation("ray.contact", {
      input: attrs.input,
      output: attrs.output,
      metadata: attrs.metadata,
      level: attrs.level,
      statusMessage: attrs.statusMessage,
    });
    obs.end();
  } catch (err) {
    /* never break life for telemetry, but surface the failure loudly in logs */
    console.warn(
      `[langfuse] failed to emit ray.contact span: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }
}

/** Sum reserved GPU seconds + wall from a metrics list (day rollup). */
export function summarizeContactMetrics(rows: ContactMetrics[]): {
  contacts: number;
  quiet: number;
  ok: number;
  wallMs: number;
  spentSec: number;
} {
  let quiet = 0;
  let ok = 0;
  let wallMs = 0;
  let spentSec = 0;
  for (const row of rows) {
    if (row.ok) ok += 1;
    if (row.quiet) quiet += 1;
    wallMs += row.wallMs;
    spentSec += row.spentSec;
  }
  return { contacts: rows.length, quiet, ok, wallMs, spentSec };
}

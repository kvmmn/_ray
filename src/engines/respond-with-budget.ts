import {
  CellGemmaConfigError,
  CellGemmaRequestError,
  CellGemmaTimeoutError,
} from "./cellgemma";
import {
  GpuBudget,
  GPU_CALL_RESERVE_SEC,
  type QuietDayReason,
} from "./gpu-budget";
import type { Genome } from "../genome/types";
import type { GeneShift, InteractionEngine, Perturbation } from "./types";

export type BudgetedContactOk = {
  ok: true;
  shifts: GeneShift[];
  /** Reserved GPU-seconds recorded for this call (sum across attempts). */
  spentSec: number;
  /** How many engine.respond invocations ran. */
  attempts: number;
};

export type BudgetedContactQuiet = {
  ok: false;
  quiet: QuietDayReason;
  /** Optional engine/error detail for the observer (no secrets). */
  detail?: string;
  /** How many engine.respond invocations ran (0 if skipped by quota). */
  attempts: number;
  /** Reserved GPU-seconds recorded across attempts. */
  spentSec: number;
};

export type BudgetedContactResult = BudgetedContactOk | BudgetedContactQuiet;

export type RespondWithBudgetOptions = {
  /** Seconds to require and record for a live call (default budget.reserveSec). */
  reserveSec?: number;
  /**
   * Extra attempts after the first failure (default 1 → two tries total).
   * Config errors are not retried. Quota skip never calls the engine.
   */
  retries?: number;
};

/**
 * Map a thrown engine error to a quiet-day reason.
 * Quota messages from ZeroGPU count as `quota` even when wrapped as request errors.
 */
export function classifyQuietReason(err: unknown): QuietDayReason {
  if (err instanceof CellGemmaConfigError) return "config";
  if (err instanceof CellGemmaTimeoutError) return "timeout";
  const message =
    err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (/quota|exceeded free ZeroGPU|GPU quota/i.test(message)) return "quota";
  if (err instanceof CellGemmaRequestError) return "space_error";
  return "space_error";
}

/** Whether another attempt is worth spending GPU reserve on. */
export function shouldRetryContact(err: unknown): boolean {
  if (err instanceof CellGemmaConfigError) return false;
  if (err instanceof CellGemmaTimeoutError) return true;
  if (err instanceof CellGemmaRequestError) return err.retryable;
  // Unknown failures: allow the single documented retry.
  return true;
}

/**
 * Call an InteractionEngine only when the daily GPU budget allows it.
 * On skip or failure after retries: quiet day (does not throw).
 * Records reserve seconds whenever `engine.respond` is actually invoked
 * (ZeroGPU charges by `duration=` reservation, success or fail).
 */
export async function respondWithBudget(
  engine: InteractionEngine,
  genome: Genome,
  perturbation: Perturbation,
  budget: GpuBudget,
  options: RespondWithBudgetOptions = {},
): Promise<BudgetedContactResult> {
  const reserveSec = options.reserveSec ?? budget.reserveSec ?? GPU_CALL_RESERVE_SEC;
  const extraRetries = options.retries ?? 1;
  if (!Number.isInteger(extraRetries) || extraRetries < 0) {
    throw new RangeError(`retries must be a non-negative integer, got ${extraRetries}`);
  }

  let attempts = 0;
  let spentSec = 0;
  let lastErr: unknown;

  const maxAttempts = 1 + extraRetries;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (!budget.canSpend(reserveSec)) {
      if (attempts === 0) {
        return {
          ok: false,
          quiet: "quota",
          detail: "daily GPU budget exhausted",
          attempts: 0,
          spentSec: 0,
        };
      }
      // Spent earlier attempts; no room for another — quiet with last error.
      const quiet = classifyQuietReason(lastErr);
      const detail =
        lastErr instanceof Error
          ? lastErr.message
          : "daily GPU budget exhausted after partial attempts";
      return { ok: false, quiet, detail, attempts, spentSec };
    }

    try {
      attempts += 1;
      const shifts = await engine.respond(genome, perturbation);
      budget.recordSpend(reserveSec);
      spentSec += reserveSec;
      return { ok: true, shifts, spentSec, attempts };
    } catch (err) {
      budget.recordSpend(reserveSec);
      spentSec += reserveSec;
      lastErr = err;
      const moreLeft = attempt + 1 < maxAttempts && shouldRetryContact(err);
      if (!moreLeft) {
        const quiet = classifyQuietReason(err);
        const detail = err instanceof Error ? err.message : String(err);
        return { ok: false, quiet, detail, attempts, spentSec };
      }
    }
  }

  const quiet = classifyQuietReason(lastErr);
  const detail =
    lastErr instanceof Error ? lastErr.message : String(lastErr ?? "unknown");
  return { ok: false, quiet, detail, attempts, spentSec };
}

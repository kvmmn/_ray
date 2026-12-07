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
  /** Reserved GPU-seconds recorded for this call. */
  spentSec: number;
};

export type BudgetedContactQuiet = {
  ok: false;
  quiet: QuietDayReason;
  /** Optional engine/error detail for the observer (no secrets). */
  detail?: string;
};

export type BudgetedContactResult = BudgetedContactOk | BudgetedContactQuiet;

export type RespondWithBudgetOptions = {
  /** Seconds to require and record for a live call (default budget.reserveSec). */
  reserveSec?: number;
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

  if (!budget.canSpend(reserveSec)) {
    return { ok: false, quiet: "quota", detail: "daily GPU budget exhausted" };
  }

  try {
    const shifts = await engine.respond(genome, perturbation);
    budget.recordSpend(reserveSec);
    return { ok: true, shifts, spentSec: reserveSec };
  } catch (err) {
    budget.recordSpend(reserveSec);
    const quiet = classifyQuietReason(err);
    const detail = err instanceof Error ? err.message : String(err);
    return { ok: false, quiet, detail };
  }
}

/**
 * Daily ZeroGPU budget (P4-7).
 * Day boundaries use Europe/Berlin (Ray’s wake timezone).
 * Spend is tracked in reserved GPU-seconds (Space `duration=`), not wall time.
 */

export const GPU_DAILY_CAP_SEC = 300;
export const GPU_CALL_RESERVE_SEC = 60;
export const GPU_BUDGET_TIMEZONE = "Europe/Berlin";

export type GpuBudgetSnapshot = {
  /** Calendar day `YYYY-MM-DD` in {@link GPU_BUDGET_TIMEZONE}. */
  dayKey: string;
  spentSec: number;
  capSec: number;
};

export type GpuBudgetOptions = {
  capSec?: number;
  /** Default reserve checked/recorded per CellGemma call. */
  reserveSec?: number;
  /** Clock for day-key + tests (default: Date.now). */
  now?: () => number;
  timeZone?: string;
};

export type QuietDayReason =
  | "quota"
  | "space_error"
  | "config"
  | "timeout";

export function dayKeyFor(
  epochMs: number,
  timeZone: string = GPU_BUDGET_TIMEZONE,
): string {
  // en-CA yields YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(epochMs));
}

export function serializeGpuBudget(snapshot: GpuBudgetSnapshot): string {
  return JSON.stringify(snapshot);
}

export function parseGpuBudget(raw: string): GpuBudgetSnapshot {
  const obj = JSON.parse(raw) as Partial<GpuBudgetSnapshot>;
  if (
    typeof obj.dayKey !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(obj.dayKey) ||
    typeof obj.spentSec !== "number" ||
    !Number.isFinite(obj.spentSec) ||
    obj.spentSec < 0 ||
    typeof obj.capSec !== "number" ||
    !Number.isFinite(obj.capSec) ||
    obj.capSec < 1
  ) {
    throw new RangeError("invalid GpuBudgetSnapshot");
  }
  return {
    dayKey: obj.dayKey,
    spentSec: obj.spentSec,
    capSec: obj.capSec,
  };
}

/** Mutable in-memory daily GPU budget with Berlin day rollover. */
export class GpuBudget {
  readonly capSec: number;
  readonly reserveSec: number;
  private readonly now: () => number;
  private readonly timeZone: string;
  private dayKey: string;
  private spentSec: number;

  constructor(options: GpuBudgetOptions = {}) {
    this.capSec = options.capSec ?? GPU_DAILY_CAP_SEC;
    this.reserveSec = options.reserveSec ?? GPU_CALL_RESERVE_SEC;
    this.now = options.now ?? Date.now;
    this.timeZone = options.timeZone ?? GPU_BUDGET_TIMEZONE;
    if (!Number.isFinite(this.capSec) || this.capSec < 1) {
      throw new RangeError(`capSec must be >= 1, got ${this.capSec}`);
    }
    if (!Number.isFinite(this.reserveSec) || this.reserveSec < 1) {
      throw new RangeError(`reserveSec must be >= 1, got ${this.reserveSec}`);
    }
    this.dayKey = dayKeyFor(this.now(), this.timeZone);
    this.spentSec = 0;
  }

  static fromSnapshot(
    snapshot: GpuBudgetSnapshot,
    options: GpuBudgetOptions = {},
  ): GpuBudget {
    const budget = new GpuBudget({
      ...options,
      capSec: options.capSec ?? snapshot.capSec,
    });
    budget.dayKey = snapshot.dayKey;
    budget.spentSec = snapshot.spentSec;
    budget.rollDayIfNeeded();
    return budget;
  }

  /** Ensure spend belongs to today’s Berlin calendar day. */
  private rollDayIfNeeded(): void {
    const today = dayKeyFor(this.now(), this.timeZone);
    if (today !== this.dayKey) {
      this.dayKey = today;
      this.spentSec = 0;
    }
  }

  currentDayKey(): string {
    this.rollDayIfNeeded();
    return this.dayKey;
  }

  spent(): number {
    this.rollDayIfNeeded();
    return this.spentSec;
  }

  remaining(): number {
    this.rollDayIfNeeded();
    return Math.max(0, this.capSec - this.spentSec);
  }

  canSpend(reserveSec: number = this.reserveSec): boolean {
    if (!Number.isFinite(reserveSec) || reserveSec < 0) {
      throw new RangeError(`reserveSec must be >= 0, got ${reserveSec}`);
    }
    return this.remaining() >= reserveSec;
  }

  recordSpend(sec: number): void {
    if (!Number.isFinite(sec) || sec < 0) {
      throw new RangeError(`spend must be >= 0, got ${sec}`);
    }
    this.rollDayIfNeeded();
    this.spentSec += sec;
  }

  toSnapshot(): GpuBudgetSnapshot {
    this.rollDayIfNeeded();
    return {
      dayKey: this.dayKey,
      spentSec: this.spentSec,
      capSec: this.capSec,
    };
  }
}

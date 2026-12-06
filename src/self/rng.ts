/** Deterministic or non-deterministic uniform [0, 1) random number generator. */
export type Rng = () => number;

/** Seeded PRNG whose internal 32-bit state can be inspected for serialization. */
export type SeededRng = Rng & {
  getState: () => number;
};

/**
 * Deterministic 32-bit string hash (FNV-1a with Murmur3 fmix32 finalizer).
 * Uses only 32-bit unsigned integer arithmetic for cross-engine reproducibility.
 */
function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

function normalizeSeed(seed: number | string): number {
  if (typeof seed === "string") {
    return hashString(seed);
  }
  if (Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff) {
    return seed >>> 0;
  }
  return hashString(String(seed));
}

/**
 * Restore a Mulberry32 PRNG directly from a previously captured 32-bit state.
 */
export function restoreRng(initialState: number): SeededRng {
  let state = initialState >>> 0;

  const next = (() => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as SeededRng;

  next.getState = () => state;
  return next;
}

/**
 * Create a dependency-free, deterministic PRNG (Mulberry32) from a numeric or string seed.
 * Returns floats in [0, 1) and exposes getState() for checkpointing / restoration.
 */
export function createRng(seed: number | string): SeededRng {
  return restoreRng(normalizeSeed(seed));
}

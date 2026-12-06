import type { Genome } from "../genome/types";
import type {
  GeneShift,
  InteractionEngine,
  InteractionEngineInfo,
  Perturbation,
} from "./types";

export type MockEngineOptions = {
  /** Stable engine id (default "mock"). */
  id?: string;
  /** Maximum gene shifts returned per respond() call (default 5). */
  maxShifts?: number;
};

const DEFAULT_MAX_SHIFTS = 5;

/** FNV-1a 32-bit hash for deterministic mock responses. */
function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function clampIntensity(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/**
 * Deterministic InteractionEngine for offline tests.
 * Same genome + perturbation always yields the same GeneShift[].
 * Never touches the network or GPU.
 */
export function createMockEngine(
  options: MockEngineOptions = {},
): InteractionEngine {
  const id = options.id ?? "mock";
  const maxShifts = options.maxShifts ?? DEFAULT_MAX_SHIFTS;

  if (!Number.isInteger(maxShifts) || maxShifts < 1) {
    throw new RangeError(`maxShifts must be a positive integer, got ${maxShifts}`);
  }

  return {
    id,
    async respond(genome: Genome, perturbation: Perturbation): Promise<GeneShift[]> {
      if (!Array.isArray(genome.inner.genes) || genome.inner.genes.length === 0) {
        return [];
      }

      const intensity = clampIntensity(perturbation.intensity);
      if (intensity <= 0) {
        return [];
      }

      const count = Math.min(
        maxShifts,
        Math.max(1, Math.round(intensity * maxShifts)),
        genome.inner.genes.length,
      );

      const seed = hash32(
        `${id}|${perturbation.name}|${intensity.toFixed(6)}|${genome.inner.genes.join(",")}`,
      );

      // Pick distinct gene indices via a deterministic LCG walk.
      const chosen = new Set<number>();
      let state = seed || 1;
      while (chosen.size < count) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        chosen.add(state % genome.inner.genes.length);
      }

      const indices = [...chosen].sort((a, b) => a - b);
      const shifts: GeneShift[] = indices.map((geneIndex, order) => {
        const mix = hash32(`${seed}|${geneIndex}|${perturbation.name}`);
        const direction: 1 | -1 = (mix & 1) === 0 ? 1 : -1;
        return {
          gene: genome.inner.genes[geneIndex]!,
          direction,
          rank: order + 1,
        };
      });

      return shifts;
    },
  };
}

export const MOCK_ENGINE_INFO: InteractionEngineInfo = {
  id: "mock",
  kind: "mock",
  requiresGpu: false,
};

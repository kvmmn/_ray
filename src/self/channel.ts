import type { Stimulus } from "./types";

/**
 * Human channel — the only deliberate interface.
 * Soft signals, not commands. Presence over control.
 */
export function createChannel(now: () => number = () => performance.now()) {
  const queue: Stimulus[] = [];
  const listeners = new Set<(stimulus: Stimulus) => void>();

  return {
    send(kind: string, intensity = 0.5, payload?: unknown): Stimulus {
      const stimulus: Stimulus = {
        kind,
        intensity: Math.min(1, Math.max(0, intensity)),
        at: now(),
        payload,
      };
      queue.push(stimulus);
      for (const listen of listeners) listen(stimulus);
      return stimulus;
    },
    drain(): Stimulus[] {
      if (!queue.length) return [];
      return queue.splice(0, queue.length);
    },
    subscribe(listener: (stimulus: Stimulus) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type Channel = ReturnType<typeof createChannel>;

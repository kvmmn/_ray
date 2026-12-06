import type { PulseContext, Tendency } from "./types";

/**
 * Membrane: open attachment surface.
 * No permission hierarchy — tendencies arrive, act, may spawn others.
 */
export function createMembrane() {
  const tendencies = new Map<string, Tendency>();

  return {
    attach(tendency: Tendency): void {
      tendencies.set(tendency.id, tendency);
    },
    detach(id: string): void {
      tendencies.delete(id);
    },
    list(): Tendency[] {
      return [...tendencies.values()];
    },
    pulse(ctx: PulseContext): void {
      const snapshot = [...tendencies.values()];

      for (const t of snapshot) t.sense?.(ctx);
      for (const t of snapshot) t.integrate?.(ctx);

      for (const t of snapshot) {
        const grown = t.regenerate?.(ctx);
        if (!grown) continue;
        const next = Array.isArray(grown) ? grown : [grown];
        for (const child of next) {
          if (!tendencies.has(child.id)) tendencies.set(child.id, child);
          else tendencies.set(child.id, child);
        }
      }
    },
    express(ctx: PulseContext & { ctx2d: CanvasRenderingContext2D }): void {
      for (const t of tendencies.values()) t.express?.(ctx);
    },
  };
}

export type Membrane = ReturnType<typeof createMembrane>;

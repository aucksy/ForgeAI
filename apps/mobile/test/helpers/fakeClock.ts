/**
 * R-1287: a clock for tests that wait: setTimeout and Date stand still until `advance`. After each timer the
 * promises run to their end, so the order is the one of a phone. No vitest import: any runner can use it.
 */
const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, now: Date.now };

export interface FakeClock {
  advance: (ms: number) => Promise<void>;
  /** Let the promises that can go on run, without time passing. */
  settle: () => Promise<void>;
  /** Timers that still wait. */
  waiting: () => number;
  stop: () => void;
}

export function fakeClock(start = 1_766_000_000_000): FakeClock {
  let now = start;
  let ids = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  globalThis.setTimeout = ((fn: (...a: unknown[]) => void, ms = 0, ...a: unknown[]) => {
    const id = ids++;
    timers.set(id, { at: now + Math.max(0, ms), fn: () => fn(...a) });
    return id;
  }) as unknown as typeof setTimeout;
  globalThis.clearTimeout = ((id?: number) => void timers.delete(id as number)) as unknown as typeof clearTimeout;
  Date.now = () => now;
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 5; i++) await new Promise<void>((r) => void real.setTimeout(r, 0));
  };
  return {
    settle,
    waiting: () => timers.size,
    advance: async (ms) => {
      const end = now + ms;
      await settle();
      for (;;) {
        const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!next || next[1].at > end) break;
        timers.delete(next[0]);
        now = Math.max(now, next[1].at);
        next[1].fn();
        await settle();
      }
      now = end;
      await settle();
    },
    stop: () => {
      globalThis.setTimeout = real.setTimeout;
      globalThis.clearTimeout = real.clearTimeout;
      Date.now = real.now;
    },
  };
}

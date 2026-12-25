/**
 * R-1287: runs hooks without a screen, in the order a phone runs them: draw, then the effects, and once more after a
 * change of state (all changes of one moment in one draw). For a test file with
 *   vi.mock('react', async (original) => ({ ...(await original<object>()), ...(await import('../helpers/hookScreen')).hooks }));
 * One screen at a time. Use it with `fakeClock`. No vitest import: any runner can use it.
 */
interface Effect {
  deps: readonly unknown[] | undefined;
  stop: (() => void) | void;
}
let slots: unknown[] = [];
let at = 0;
let after: (() => void)[] = [];
let changed: () => void = () => undefined;

function slot<S>(first: () => S): S {
  const i = at++;
  if (slots.length <= i) slots.push(first());
  return slots[i] as S;
}
const same = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined): boolean =>
  a !== undefined && b !== undefined && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

function useState<S>(first: S | (() => S)): [S, (next: S | ((cur: S) => S)) => void] {
  const box = slot(() => {
    const b = {
      value: (typeof first === 'function' ? (first as () => S)() : first) as S,
      set: (next: S | ((cur: S) => S)): void => {
        const value = (typeof next === 'function' ? (next as (cur: S) => S)(b.value) : next) as S;
        if (Object.is(value, b.value)) return;
        b.value = value;
        changed();
      },
    };
    return b;
  });
  return [box.value, box.set];
}
function useMemo<S>(make: () => S, deps: readonly unknown[]): S {
  const box = slot<{ deps: readonly unknown[] | undefined; value: S | undefined }>(() => ({ deps: undefined, value: undefined }));
  if (!same(box.deps, deps)) Object.assign(box, { deps, value: make() });
  return box.value as S;
}
function useEffect(run: () => (() => void) | void, deps?: readonly unknown[]): void {
  const box = slot<Effect>(() => ({ deps: undefined, stop: undefined }));
  if (same(box.deps, deps)) return;
  after.push(() => {
    box.stop?.();
    box.deps = deps;
    box.stop = run();
  });
}
export const hooks = {
  useState,
  useMemo,
  useEffect,
  useLayoutEffect: useEffect,
  useRef: <S>(first: S): { current: S } => slot(() => ({ current: first })),
  useCallback: <F>(fn: F, deps: readonly unknown[]): F => useMemo(() => fn, deps),
};

export interface HookScreen<T> {
  /** What the newest draw gave. */
  now: () => T;
  /** Every draw, oldest first. */
  draws: T[];
  /** Draw again, as after a change from outside. */
  again: () => void;
}

export function hookScreen<T>(draw: () => T): HookScreen<T> {
  slots = [];
  const draws: T[] = [];
  let asked = false;
  const run = (): void => {
    asked = false;
    at = 0;
    after = [];
    draws.push(draw());
    const mine = after;
    after = [];
    for (const f of mine) f();
  };
  changed = () => {
    if (asked) return;
    asked = true;
    queueMicrotask(run);
  };
  run();
  return { now: () => draws[draws.length - 1], draws, again: () => changed() };
}

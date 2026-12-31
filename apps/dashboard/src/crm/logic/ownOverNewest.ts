/**
 * other-forms-own-fields (R-1205): a save sends only what this person changed. Just before a save the
 * panel reads the newest record and puts only what this person changed on top of it. In every function here:
 * `opened` is the record as the form took it, `mine` is the form now, `newest` is the record just read.
 * `tried` holds the form as earlier taps on Save sent it, when no answer came: such a save can still have reached the
 * gym. Where the newest record holds what this person sent, the form is compared with that, so an undo is a change too.
 * The same detail changed on two devices: the later save wins. PURE: no screen, no clock, no network here.
 */
import { ownChanges } from './ownChanges';

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export interface HowToPut<T> {
  /** Details that mean something only as one: when one of them was changed, all of them are this person's. */
  together?: readonly (readonly (keyof T)[])[];
  /** The record as it is saved (extra spaces out): only a difference that is saved counts as a change. */
  tidy?: (x: T) => T;
  tried?: readonly T[];
}

/** `opened`, with each detail that this person sent before (`tried`) and that is in `newest` now. */
function openedNow<T extends object>(opened: T, tried: readonly T[], newest: T): T {
  const out = { ...opened };
  for (const sent of tried) {
    for (const k of Object.keys({ ...opened, ...sent }) as (keyof T)[]) {
      if (!same(sent[k], opened[k]) && same(sent[k], newest[k])) out[k] = newest[k];
    }
  }
  return out;
}

/** A record: each detail by itself. PURE. */
export function ownOverNewest<T extends object>(opened: T, mine: T, newest: T, how: HowToPut<T> = {}): T {
  const tidy = how.tidy ?? ((x: T) => x);
  const was = openedNow(tidy(opened), (how.tried ?? []).map(tidy), tidy(newest));
  const is = tidy(mine);
  const now = { ...mine };
  for (const k of Object.keys(now) as (keyof T)[]) if (same(was[k], is[k])) now[k] = was[k];
  return { ...newest, ...ownChanges(was, now, how.together) };
}

/** A set of named values (counts, tape sizes): each value by itself. `none`: the value that means "not there". PURE. */
export function ownMapOverNewest<V>(
  opened: Readonly<Record<string, V>>,
  mine: Readonly<Record<string, V>>,
  newest: Readonly<Record<string, V>>,
  none: V,
  tried: readonly Readonly<Record<string, V>>[] = [],
): Record<string, V> {
  const was = openedNow(opened, tried, newest);
  const out: Record<string, V> = {};
  for (const k of new Set([...Object.keys(newest), ...Object.keys(mine)])) {
    const now = mine[k] ?? none;
    const v = same(was[k] ?? none, now) ? (newest[k] ?? none) : now;
    if (!same(v, none)) out[k] = v;
  }
  return out;
}

/** The same as openedNow for a list: items this person added, changed, moved or removed, and that are so in `newest`. */
function listOpenedNow<I>(opened: readonly I[], tried: readonly (readonly I[])[], newest: readonly I[], idOf: (i: I) => string): readonly I[] {
  const sent = tried.filter((l) => !same(l, opened));
  if (sent.some((l) => same(l, newest))) return newest;
  const there = new Map(newest.map((i) => [idOf(i), i] as const));
  const was = new Map(opened.map((i) => [idOf(i), i] as const));
  const out = new Map(was);
  for (const l of sent) {
    const kept = new Set(l.map((i) => idOf(i)));
    for (const i of l) if (!same(was.get(idOf(i)), i) && same(there.get(idOf(i)), i)) out.set(idOf(i), i);
    for (const id of was.keys()) if (!kept.has(id) && !there.has(id)) out.delete(id);
  }
  return [...out.values()];
}

/**
 * A list whose items have an id: what this person added, changed, moved or removed goes on top of the newest list. An
 * item that another device added stays, after the items of this form; one that another device removed stays removed. PURE.
 */
export function ownListOverNewest<I>(
  opened: readonly I[],
  mine: readonly I[],
  newest: readonly I[],
  idOf: (i: I) => string,
  tried: readonly (readonly I[])[] = [],
): I[] {
  const before = listOpenedNow(opened, tried, newest, idOf);
  if (same(before, mine)) return [...newest];
  const was = new Map(before.map((i) => [idOf(i), i] as const));
  const there = new Map(newest.map((i) => [idOf(i), i] as const));
  const here = new Set(mine.map((i) => idOf(i)));
  const out: I[] = [];
  for (const i of mine) {
    const first = was.get(idOf(i));
    const now = there.get(idOf(i));
    if (first === undefined) out.push(i); // added here
    else if (now !== undefined) out.push(same(first, i) ? now : i); // changed here, or as it is now
  }
  for (const i of newest) if (!was.has(idOf(i)) && !here.has(idOf(i))) out.push(i); // added on another device
  return out;
}

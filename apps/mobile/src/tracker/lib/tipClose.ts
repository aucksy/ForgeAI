/**
 * R-1154 (F352): a tip on the exercise card can be closed with an X. It stays closed for that exercise in every workout
 * until the member taps the "i". A tip counts as the same tip by its key, never by its words
 * (openspec/changes/simpler-exercise-card/design.md X1 to X6). PURE.
 */
import type { ProgressionTarget } from '../engine/progression';
import { boxWhy, seenAfterOpen, type BoxWhy, type Why } from './kgTarget';

/** At most this many closed tips are kept for one exercise: the newest. */
const CLOSED_MAX = 5;

/** What a tip's key needs from the Target. */
export type TipTarget = Partial<Pick<ProgressionTarget, 'easy' | 'rule' | 'version'>> | null | undefined;

/** What makes a tip "the same tip" (X3). No default on purpose: a new kind with no key fails the type check. PURE. */
export function tipKey(w: Why, t: TipTarget): string {
  switch (w.kind) {
    case 'break':
      return `break:${w.weeks}`;
    case 'said':
      return t?.easy ? 'easy' : `said:${t?.rule ?? ''}:${t?.version?.id ?? 'none'}`;
    case 'stepBack':
    case 'heavier':
    case 'notAbove':
    case 'cannotReach':
    case 'counting':
    case 'again':
    case 'extra':
    case 'held':
    case 'catchUp':
    case 'liftUp':
      return w.kind;
  }
}

/** The reasons whose key the member closed, and the others, each in their order. PURE. */
export function splitTips(why: readonly Why[], closed: readonly string[], t: TipTarget): { open: Why[]; closed: Why[] } {
  const shut = (w: Why): boolean => closed.includes(tipKey(w, t));
  return { open: why.filter((w) => !shut(w)), closed: why.filter(shut) };
}

/** An exercise's closed tips with these added: each once, the newest last, at most 5. PURE. */
export function withClosed(list: readonly string[], keys: readonly string[]): string[] {
  return [...list.filter((k) => !keys.includes(k)), ...new Set(keys)].slice(-CLOSED_MAX);
}

/** The saved closed tips by exercise id; anything that is not a list of keys is dropped. PURE. */
export function cleanClosedTips(v: unknown): Record<string, string[]> {
  if (v == null || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string[]> = {};
  for (const [id, list] of Object.entries(v as Record<string, unknown>)) {
    if (!id || !Array.isArray(list)) continue;
    const keys = withClosed([], list.filter((k): k is string => typeof k === 'string' && k !== ''));
    if (keys.length > 0) out[id] = keys;
  }
  return out;
}

/** What the box says with some of its tips closed (`tipBox`). */
export interface TipBox extends BoxWhy {
  /** The keys of the tips the box shows now: the X closes these. */
  openKeys: string[];
  /** The keys of the closed tips of this moment: the "i" opens these. */
  closedKeys: string[];
  /** A reason about some sets only is there, so a tap on the "i" has more to open than the closed tips. */
  waits: boolean;
}

/**
 * The box's reasons (`boxWhy`) with the member's closed tips behind the "i". A closed reason that has nothing to say any
 * more (its sets are done, or the exercise is finished) brings no "i". PURE.
 */
export function tipBox(
  why: readonly Why[],
  closed: readonly string[],
  t: TipTarget,
  o: { workingSets: number; doneSets: readonly number[]; finished: boolean; seenKey: string | null },
  text: (w: Why) => string,
): TipBox {
  const tips = splitTips(why, closed, t);
  const key = (w: Why): string => tipKey(w, t);
  const shut = boxWhy(tips.closed, { ...o, closedTips: false, all: why }, key);
  const closedKeys = [...shut.notes, ...shut.more];
  const box = boxWhy(tips.open, { ...o, closedTips: closedKeys.length > 0, all: why }, text);
  return {
    ...box,
    key: seenAfterOpen(box.key, shut.key),
    openKeys: boxWhy(tips.open, { ...o, closedTips: false, all: why }, key).notes,
    closedKeys,
    waits: box.more.length + shut.more.length > 0,
  };
}

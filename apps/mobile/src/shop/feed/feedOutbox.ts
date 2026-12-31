/**
 * F153 Gym feed: what waits to be sent, and which numbers go with it (design D1.10, D1.11, D2.3). PURE: feedSync.ts reads the
 * phone and makes the calls.
 */
import { addDays } from '@/lib/date';
import { weekStreak } from '@/lib/streak';
import { recordsTotal } from '@/tracker/engine/headline';
import { chartBars, type ChartSession } from '@/tracker/engine/historyChart';

import type { WorkoutTotal } from '../leaderboard';
import type { FeedSend, FeedSendItem } from './feedApi';
import { cappedOutbox, keptWith, type FeedBlob, type FeedOut } from './feedStore';
import { feedItemFrom } from './feedText';
import type { FeedSendAnswer, FeedWorkout } from './feedTypes';
import { baseText, RANKING_DAYS } from './ranking';

/** The most items of one call. */
export const FEED_SEND_MAX = 10;
/** A post that the closed feed does not take is dropped when its day is this old. */
const CLOSED_DAYS = 7;
const DAY_MS = 86_400_000;
const INDIA_MS = 5.5 * 3_600_000;

type Queue = Pick<FeedBlob, 'outbox' | 'posted' | 'kept'>;
/** What the phone knows about its posts at a moment of the server's clock. */
type Known = Queue & { serverNow: number };

export const takesAway = (x: Pick<FeedOut, 'op'>): boolean => x.op === 'drop' || x.op === 'keep';

// ------------------------------------------------------------------ into the outbox

/** Own posts that gym mates do not see yet by the server's clock, the first to show first (equal times: as they were sent). */
export function waitingPosts(s: Known): string[] {
  const now = new Date(s.serverNow + INDIA_MS).toISOString().slice(0, 16);
  return Object.entries(s.posted)
    .filter(([id, p]) => p.showAt != null && p.showAt > now && !s.kept.includes(id))
    .sort(([, a], [, b]) => (a.showAt === b.showAt ? a.at - b.at : a.showAt! < b.showAt! ? -1 : 1))
    .map(([id]) => id);
}

/** One place for each workout: what takes away stands over all, and a post that was never sent stays a `put` after an edit. */
function withItem(items: readonly FeedOut[], x: FeedOut): FeedOut[] {
  const old = items.find((o) => o.id === x.id);
  if (!old) return [...items, x];
  if (takesAway(x) || x.op === 'show' || takesAway(old)) return [...items.filter((o) => o !== old), x];
  return items.map((o) => (o === old ? { ...x, op: old.op === 'edit' ? x.op : old.op } : o));
}

/**
 * The outbox after one event. A change of a post that is there already (edit, keep, drop) also sends each own waiting post
 * again, so that the numbers in it are right when its time comes. A workout kept private sends nothing after an edit.
 */
export function queued(s: Known, x: FeedOut): Pick<FeedBlob, 'outbox' | 'kept'> {
  if ((x.op === 'put' || x.op === 'edit') && s.kept.includes(x.id)) return { outbox: s.outbox, kept: s.kept };
  let outbox = withItem(s.outbox, x);
  let kept = x.op === 'keep' ? keptWith(s.kept, [x.id]) : x.op === 'show' ? s.kept.filter((id) => id !== x.id) : s.kept;
  if (takesAway(x) || x.op === 'edit') {
    for (const id of waitingPosts({ ...s, kept })) if (!outbox.some((o) => o.id === id)) outbox = [...outbox, { op: 'edit', id, day: x.day, at: x.at }];
  }
  const capped = cappedOutbox(outbox);
  // A "show" that has no room: the workout stays private, as the server has it.
  kept = keptWith(kept, outbox.filter((o) => o.op === 'show' && !capped.includes(o)).map((o) => o.id));
  return { outbox: capped, kept };
}

// ------------------------------------------------------------------ the numbers

/** The own workouts of this phone, as much as `sum` and `base` need. */
export interface OwnHistory {
  all: readonly { id: string; dateISO: string }[];
  /** The weeks of the chart; kg without the body weight (`sharedKg`). */
  weeks: readonly (ChartSession & { sessionId: string })[];
  /** The past 31 days. */
  lifted: readonly (WorkoutTotal & { sessionId: string })[];
  records: readonly { sessionId: string }[];
}

const up = (n: number, max: number): number => Math.min(max, Math.max(0, Math.round(Number.isFinite(n) ? n : 0)));

/** The numbers of the own Profile without the workouts of `out` (design D1.10). PURE. */
export function sumText(h: OwnHistory, out: ReadonlySet<string>, today: string): string {
  const all = h.all.filter((w) => !out.has(w.id));
  const bars = chartBars(h.weeks.filter((w) => !out.has(w.sessionId)), 'weeks', today).slice(-14);
  const streak = weekStreak(all.map((w) => w.dateISO).filter((d) => d <= today).sort(), today);
  const records = recordsTotal(h.records.filter((r) => !out.has(r.sessionId)));
  const weeks = bars.map((b) => [up(b.workouts, 999), up(b.durationSec / 60, 99_999), up(b.volumeKg, 9_999_999), up(b.reps, 999_999)].join(','));
  return [`${up(all.length, 999_999)},${up(streak, 9999)},${up(records, 999_999)}`, bars[0].start, ...weeks].join(';');
}

/** `base` without the days that fell out of the 30: they alone are no change. PURE. */
export function baseNow(base: string | null, today: string): string | null {
  const from = addDays(today, -(RANKING_DAYS - 1));
  return base == null ? null : base.split(';').filter((p) => p.slice(0, 10) >= from).join(';');
}

// ------------------------------------------------------------------ one send

/** A workout as it is on the phone now; null = it is gone. */
export type OwnWorkout = { post: FeedWorkout; endedAt: number } | null;

export interface SendFacts {
  /** Every workout of an item that is not a drop or a keep. */
  workouts: ReadonlyMap<string, OwnWorkout>;
  history: OwnHistory;
  /** The server's clock (ms) and its day. */
  serverNow: number;
  today: string;
}

export interface BuiltSend {
  send: FeedSend;
  /** The outbox items in it. */
  of: FeedOut[];
}

/** What goes in one call: the first 10 items with their texts, and the numbers of the person. PURE. */
export function buildSend(s: Queue & Pick<FeedBlob, 'onAt'>, f: SendFacts): BuiltSend {
  const known: Known = { ...s, serverNow: f.serverNow };
  const before = waitingPosts(known);
  /** An item that makes a new post. A workout that ended before the switch can only change a post. */
  const isNew = (x: FeedOut): boolean => {
    if (x.op === 'show') return true;
    const w = f.workouts.get(x.id);
    return x.op === 'put' && !(x.id in s.posted) && w != null && w.endedAt > (s.onAt ?? 0);
  };
  const fresh = s.outbox.filter(isNew).map((x) => x.id);
  const waiting = [...before.filter((id) => !fresh.includes(id)), ...fresh];
  const sumWithout = (ids: readonly string[]): string => sumText(f.history, new Set([...s.kept, ...ids]), f.today);
  const of = s.outbox.slice(0, FEED_SEND_MAX);
  const items = of.map((x): FeedSendItem => {
    const away = { id: x.id, day: x.day };
    if (x.op === 'keep' || x.op === 'drop') return { op: x.op, ...away };
    const w = f.workouts.get(x.id);
    const post = w ? feedItemFrom(w.post) : null;
    // Deleted meanwhile, or no done set left.
    if (!post) return { op: 'drop', ...away };
    const at = waiting.indexOf(x.id);
    return { op: x.op === 'put' && !isNew(x) ? 'edit' : x.op, ...post, ...(at >= 0 ? { sum: sumWithout(waiting.slice(at + 1)) } : {}) };
  });
  return { of, send: { items, sum: sumWithout(waiting), base: baseText(f.history.lifted, new Set([...Object.keys(s.posted), ...s.kept, ...waiting]), f.today) } };
}

/** The phone after the answer. Only an item that did not change meanwhile is done; one without a line waits. PURE. */
export function afterSend(s: FeedBlob, built: BuiltSend, a: FeedSendAnswer, at: number): FeedBlob {
  const posted = { ...s.posted };
  let { kept } = s;
  const again: FeedOut[] = [];
  const done = new Set<FeedOut>();
  built.of.forEach((x, i) => {
    const r = a.done.find((d) => d.id === x.id);
    if (!r) return;
    done.add(x);
    const { op } = built.send.items[i];
    const newer = s.outbox.some((o) => o.id === x.id && o !== x);
    if (op === 'drop' || op === 'keep') {
      delete posted[x.id];
      if (op === 'drop' && !newer) kept = kept.filter((id) => id !== x.id);
    } else if (r.result === 'ok') {
      // Equal times show in the order of sending. A changed post keeps its place.
      posted[x.id] = { showAt: r.showAt, at: op === 'show' ? at + i : (posted[x.id]?.at ?? at + i) };
    } else if (op === 'show' && r.result === 'none') {
      // Hidden before the feed was off and on again: the server does not know it any more.
      if (!newer) again.push({ ...x, op: 'put' });
    } else {
      delete posted[x.id];
      if (r.result === 'kept' || op === 'show') kept = keptWith(kept, [x.id]);
    }
  });
  return {
    ...s,
    posted,
    kept,
    outbox: cappedOutbox([...s.outbox.filter((o) => !done.has(o)), ...again]),
    baseSent: built.send.base ?? null,
    clock: a.now == null ? s.clock : a.now - at,
  };
}

/** The feed is closed for this member: the items wait, but not one that is too old by now. PURE. */
export function afterClosed(s: FeedBlob, today: string, at: number): FeedBlob {
  const old = s.outbox.filter((x) => !takesAway(x) && (x.op === 'put' ? x.day < addDays(today, -CLOSED_DAYS) : at - x.at > CLOSED_DAYS * DAY_MS));
  return { ...s, outbox: s.outbox.filter((x) => !old.includes(x)), kept: keptWith(s.kept, old.filter((x) => x.op === 'show').map((x) => x.id)) };
}

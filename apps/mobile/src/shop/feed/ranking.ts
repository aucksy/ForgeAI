/**
 * F153, F241: the ranking inside Feed (design D1.11 and D2.4): the server's answer read with care, the member's own numbers
 * from this phone, and what the row in Feed says. PURE.
 */
import { addDays } from '@/lib/date';
import type { UnitSystem } from '@/lib/units';

import { rankText, valueText } from '../boardWords';
import { boardDays, type BoardDay, type BoardMeasure, type WorkoutTotal } from '../leaderboard';
import { answerOf, feedAnswerFrom, good, idOf, personOf, photoOf, rankPairFrom, whole } from './feedAnswer';
import type { FeedClosedAnswer, FeedOffAnswer, FeedPerson, FeedPhoto } from './feedTypes';

/** The days that the ranking counts, this day too. */
export const RANKING_DAYS = 30;
/** Rows of each list; the own place stands under them. */
export const RANKING_ROWS = 10;

/** The own workouts and kg of the 30 days: the newest workout counts at once. */
export interface OwnNumbers {
  w: number;
  kg: number;
}

export interface RankingRow {
  place: number;
  person: number;
  value: number;
}

export interface RankingList {
  /** In the order of the places. */
  top: RankingRow[];
  /** The member's own place, also when it is one of `top`; null = no number yet. */
  me: { place: number; value: number } | null;
  /** People in this list. */
  of: number;
}

/** `member_ranking` when the member shares. */
export interface Ranking {
  gym: string;
  /** People of the gym who share, this member too. */
  count: number;
  /** The member's own person id. */
  person: number;
  workouts: RankingList;
  kg: RankingList;
  /** By person id. */
  people: Record<string, FeedPerson>;
  photos: FeedPhoto[];
  morePhotos: boolean;
}

/** `member_ranking` in each state; without sharing it says the same as `member_feed`. */
export type RankingAnswer = { state: 'on'; ranking: Ranking } | FeedOffAnswer | FeedClosedAnswer;

/** The lists without these people: the places close up, for the member too. PURE. */
export function rankingWithout(r: Ranking, people: ReadonlySet<number>): Ranking {
  if (people.size === 0) return r;
  const list = (l: RankingList): RankingList => {
    const out = l.top.filter((x) => people.has(x.person)).map((x) => x.place);
    if (out.length === 0) return l;
    const place = (n: number): number => n - out.filter((o) => o < n).length;
    return { top: l.top.filter((x) => !people.has(x.person)).map((x) => ({ ...x, place: place(x.place) })), me: l.me && { ...l.me, place: place(l.me.place) }, of: l.of - out.length };
  };
  const known = Object.entries(r.people);
  const left = known.filter(([, p]) => !people.has(p.person));
  return { ...r, workouts: list(r.workouts), kg: list(r.kg), people: Object.fromEntries(left), count: Math.max(1, r.count - (known.length - left.length)) };
}

/** The own place by workouts and the people in the list, as `member_feed` gives it for the row in Feed. */
export type RankPair = readonly [place: number, of: number];
export { rankPairFrom };

/** The sums of the past 30 days, from the day totals of `boardDays`. */
export function ownNumbers(days: readonly BoardDay[], today: string): OwnNumbers {
  const from = addDays(today, -(RANKING_DAYS - 1));
  return days.reduce((n, d) => (d.d >= from && d.d <= today ? { w: n.w + d.w, kg: n.kg + d.kg } : n), { w: 0, kg: 0 });
}

/**
 * `base` (design D1.11): the days of the past 30 with workouts that have no post and never get one, newest first:
 * "2026-12-28,1,4250;2026-12-27,2,8100". `skip`: the workouts with a post, those that wait to be sent and those kept private.
 */
export function baseText(workouts: readonly (WorkoutTotal & { sessionId: string })[], skip: ReadonlySet<string>, today: string): string {
  const from = addDays(today, -(RANKING_DAYS - 1));
  return boardDays(workouts.filter((t) => !skip.has(t.sessionId)), today)
    .filter((d) => d.d >= from)
    .reverse()
    .map((d) => `${d.d},${d.w},${d.kg}`)
    .join(';');
}

function rowOf(v: unknown): RankingRow | null {
  if (!Array.isArray(v)) return null;
  const [place, person, value] = [idOf(v[0]), idOf(v[1]), whole(v[2])];
  return place && person && value ? { place, person, value } : null;
}

function listOf(v: unknown): RankingList {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  const me = Array.isArray(o.me) ? [idOf(o.me[0]), whole(o.me[1])] : [];
  const top = good(o.top, rowOf).slice(0, RANKING_ROWS);
  return { top, me: me[0] && me[1] ? { place: me[0], value: me[1] } : null, of: Math.max(whole(o.of) ?? 0, top.length) };
}

/** The answer of `member_ranking` for a member who shares; null = another state, or a broken answer. */
export function rankingFrom(raw: unknown): Ranking | null {
  const a = answerOf(raw);
  const person = idOf(a?.person);
  if (!a || a.state !== 'on' || person == null) return null;
  return {
    gym: typeof a.gym === 'string' ? a.gym : '',
    count: whole(a.count) ?? 1,
    person,
    workouts: listOf(a.workouts),
    kg: listOf(a.kg),
    people: Object.fromEntries(good(a.people, personOf).map((p) => [String(p.person), p])),
    photos: good(a.photos, photoOf),
    morePhotos: a.morePhotos === true,
  };
}

/** The answer of `member_ranking` in each state; null = a broken answer. */
export function rankingAnswerFrom(raw: unknown): RankingAnswer | null {
  const ranking = rankingFrom(raw);
  if (ranking) return { state: 'on', ranking };
  const shut = feedAnswerFrom(raw);
  return shut && shut.state !== 'on' ? shut : null;
}

/** The pair of the row in Feed, from the lists of the page. null = no workout in the 30 days. */
export const pairOf = (r: Ranking): RankPair | null => (r.workouts.me ? [r.workouts.me.place, r.workouts.of] : null);

/** The row in Feed. `rank`: undefined = not known yet, null = no workout in the 30 days. */
export function rankingRowWords(rank: RankPair | null | undefined): string {
  if (rank === undefined) return 'Ranking';
  if (rank === null) return 'Ranking: log a workout to get a place';
  return rank[1] === 1 ? 'Ranking: only you so far' : `Ranking: you are ${rankText(rank[0])} of ${rank[1]}`;
}

/** "Your past 30 days: 6 workouts, 18,400 kg.": the own numbers while nobody else can be seen. */
export function ownLine(own: OwnNumbers, u: UnitSystem): string {
  return `Your past 30 days: ${valueText('workouts', own.w, u)}, ${valueText('kg', own.kg, u)}.`;
}

/** The own line under the ten rows is needed when no row is the member's. */
export function meUnderTheTen(list: RankingList, person: number): RankingList['me'] {
  return list.top.some((r) => r.person === person) ? null : list.me;
}

export const RANKING_MEASURES: readonly BoardMeasure[] = ['workouts', 'kg'];

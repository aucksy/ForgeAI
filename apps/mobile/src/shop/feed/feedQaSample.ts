/**
 * F153: made-up answers of the gym feed for the owner's pictures, in the test build only (hasMateStandIn). mettleup://shop/feed?sample=<name> opens one state. The answers have the server's shape and
 * go through the live readers. Made-up people, a made-up gym, drawn faces; nothing is saved or sent.
 */
import { addDays, weekStartISO } from '@/lib/date';
import { barSetKg } from '@/tracker/engine/volume';

import { feedAnswerFrom, feedPersonFrom, feedShowAt, postsOf, putFeedAnswer } from './feedAnswer';
import { postLoadMode, postLogType } from './feedLook';
import { NO_FEED, type FeedNow } from './feedNow';
import type { FeedView } from './FeedPart';
import { QA_FACES } from './feedQaPictures';
import { readBody } from './feedText';
import type { FeedClosedState } from './feedTypes';
import { rankingFrom, RANKING_DAYS, type Ranking } from './ranking';

/** True in a build for the phone tests: qa-device.yml writes 'mateSample' into extra.qaStandIns, a store build has none. PURE. */
export function hasMateStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && list.includes('mateSample');
}

export const QA_GYM = 'Iron House';
const ME = 1;
const ASHA = 2;
const RAHUL = 3;
const NEHA = 4;
const KABIR = 5;
const jpeg = (b: string): string => `data:image/jpeg;base64,${b}`;
/** Neha's photo is broken on purpose: her initials show. */
const FACES = { [ME]: jpeg(QA_FACES.me!), [ASHA]: jpeg(QA_FACES.asha!), [RAHUL]: jpeg(QA_FACES.rahul!), [NEHA]: 'data:image/jpeg;base64,AAAA' };

/** The library's key and name, then the sets as in the text of a post; w = weight and reps, r = reps, t = seconds. */
const ex = (key: string, name: string, sets: string, kind = 'w'): string => `${name}\t${key}\t${kind}\t${sets}`;
const PUSH = [
  ex('barbell_bench_press', 'Barbell Bench Press', 'u20x10,u40x6,60x8,65x6,65x6,d45x10'),
  ex('incline_dumbbell_press', 'Incline Dumbbell Press', '20x10,22.5x8,22.5x8'),
  ex('overhead_press', 'Overhead Press', '35x8,35x7,35x6'),
  ex('triceps_pushdown', 'Triceps Pushdown', '25x12,27.5x10,27.5x9'),
];
const LEGS = [
  ex('barbell_back_squat', 'Barbell Squat', 'u40x8,80x5,85x5,85x5'),
  ex('romanian_deadlift', 'Romanian Deadlift', '70x8,70x8,70x8'),
  ex('leg_press', 'Leg Press', '140x10,150x10,150x8'),
  ex('seated_leg_curl', 'Seated Leg Curl', '40x12,40x11'),
  ex('standing_calf_raise', 'Standing Calf Raise', '60x15,60x14,60x12'),
];
const PULL = [
  ex('pull_up', 'Pull-Up', '+5x6,0x8,0x7'),
  ex('seated_cable_row', 'Seated Cable Row', '55x10,60x8,60x8'),
  ex('lat_pulldown', 'Lat Pulldown', '50x10,50x10'),
  ex('hammer_curl', 'Hammer Curl', '14x10,14x9'),
];
const WHOLE = [...LEGS.slice(0, 3), ...PULL, ...PUSH, ex('plank', 'Plank', '60,60,45', 't')];
const CORE = [ex('hanging_leg_raise', 'Hanging Leg Raise', '15,12,12', 'r'), ex('russian_twist', 'Russian Twist', '30,30', 'r'), ex('plank', 'Plank', '60,60', 't')];
const M = {
  push: 'chest:2,front_delts:2,triceps:2,side_delts:1',
  legs: 'quads:2,glutes:2,hamstrings:2,calves:2,lower_back:1,adductors:1',
  pull: 'lats:2,upper_back:2,biceps:2,rear_delts:1,forearms:1',
  whole: 'chest:2,lats:2,quads:2,glutes:2,upper_back:2,front_delts:2,hamstrings:2,biceps:2,triceps:2,abs:1',
  core: 'abs:2,obliques:2',
};

/** The number on a post is the sum of its own sets, by the app's rule: no warm-ups, two dumbbells count two times. */
const kgOf = (body: string): number =>
  readBody(body).reduce((n, e) => {
    const rule = { logType: postLogType(e), loadMode: postLoadMode(e) };
    return n + e.sets.reduce((k, x) => k + barSetKg({ weightKg: x.load === 'help' ? -x.kg : x.kg, reps: x.reps, isWarmup: x.mark === 'warmup' }, rule), 0);
  }, 0);
const repsOf = (body: string): number => readBody(body).reduce((n, e) => n + e.sets.reduce((k, x) => k + (x.mark === 'warmup' ? 0 : x.reps), 0), 0);
const post = (id: number, p: number, day: string, n: string, m: number, r: number, u: string, lines: readonly string[], w: string | null = null) => {
  const b = lines.join('\n');
  const k = id === 11 ? 123456 : id === 12 ? 1234567 : id === 13 ? 4250 : id === 15 ? 999999 : kgOf(b); // try branch only: the longest numbers
  return { id, p, v: 1, day, n, m, k, r, u, b, w };
};

const PEOPLE = [
  [ASHA, 'Asha R.', null, 1],
  [RAHUL, 'Rahul S.', null, 1],
  [NEHA, 'Neha K.', null, 1],
  [KABIR, 'Kabir D.', null, null],
] as const;
/** The member of the demo workouts, Arjun Mehra, by the name that gym mates see. */
const ME_RAW = { person: ME, name: 'Arjun M.', branch: null, photoV: 1, line: 'Training for my first 100 kg squat.', likesPush: true };

type Kind = readonly [name: string, muscles: string, lines: readonly string[]];
const K: Record<'push' | 'legs' | 'pull' | 'core' | 'whole', Kind> = {
  push: ['Push 1', M.push, PUSH],
  legs: ['Leg day', M.legs, LEGS],
  pull: ['Pull 1', M.pull, PULL],
  core: ['Core', M.core, CORE],
  whole: ['Upper and lower body', M.whole, WHOLE],
};

interface Mate {
  /** The id of their newest post, which stands in the feed; how many days ago it was, its minutes and records. */
  id: number;
  ago: number;
  min: number;
  rec: number;
  /** Their workouts, the newest first, again and again. */
  turn: readonly Kind[];
  /** Workouts in each of the 14 weeks of the graph, this week first. */
  weeks: readonly number[];
  /** Workouts and records ever, as their own Profile says. */
  ever: readonly [workouts: number, records: number];
  bio: string | null;
}
const MATES: Record<number, Mate> = {
  // One empty week 11 weeks back: 11 weeks in a row.
  [ASHA]: { id: 12, ago: 0, min: 118, rec: 12, turn: [K.push, K.legs, K.pull], weeks: [2, 3, 3, 4, 3, 3, 2, 3, 4, 3, 3, 0, 3, 2], ever: [214, 96], bio: 'Mornings are for lifting. Say hello at the rack.' },
  [RAHUL]: { id: 13, ago: 1, min: 58, rec: 1, turn: [K.legs, K.push, K.pull], weeks: [1, 3, 2, 0, 2, 3, 1, 2, 0, 0, 2, 3, 2, 1], ever: [58, 21], bio: null },
  [NEHA]: { id: 14, ago: 1, min: 24, rec: 0, turn: [K.core, K.pull, K.legs], weeks: [2, 2, 3, 2, 1, 2, 2, 3, 0, 2, 2, 1, 2, 2], ever: [87, 34], bio: 'Learning the pull-up.' },
  [KABIR]: { id: 15, ago: 2, min: 1439, rec: 88, turn: [K.whole, K.core], weeks: [1, 2, 2, 2, 0, 1, 2, 2, 1, 2, 2, 2, 1, 2], ever: [130, 61], bio: null },
};
/** Mon; Mon, Wed; Mon, Wed, Fri; Mon, Wed, Fri, Sat: the newest first. */
const DAYS = [[], [0], [2, 0], [4, 2, 0], [5, 4, 2, 0]] as const;

/** All workouts of a mate in the weeks of the graph, the newest first. */
function history(person: number, today: string) {
  const mate = MATES[person]!;
  const newest = addDays(today, -mate.ago);
  const monday = weekStartISO(today);
  const days = [newest, ...mate.weeks.flatMap((n, i) => (DAYS[n] ?? []).map((d) => addDays(monday, d - 7 * i)).filter((day) => day < newest))];
  return days.map((day, i) => {
    const [name, muscles, all] = mate.turn[i % mate.turn.length]!;
    // Now and then one exercise less, so that the weeks are not all the same.
    const lines = i % 4 === 3 ? all.slice(0, -1) : all;
    return i === 0 ? post(mate.id, person, day, name, mate.min, mate.rec, muscles, lines) : post(person * 1000 + i, person, day, name, 46 + ((i * 7) % 24), i % 5 === 1 ? 1 : 0, muscles, lines);
  });
}

/** The text `sum` that this mate's phone would send, worked out from the same workouts. */
function sumOf(person: number, today: string, done: ReturnType<typeof history>): string {
  const monday = weekStartISO(today);
  const weeks = MATES[person]!.weeks.map((_, i) => {
    const from = addDays(monday, -7 * i);
    const w = done.filter((p) => weekStartISO(p.day) === from);
    return { n: w.length, min: w.reduce((n, p) => n + p.m, 0), kg: Math.round(w.reduce((n, p) => n + p.k, 0)), reps: w.reduce((n, p) => n + repsOf(p.b), 0) };
  });
  // A week that has only begun does not break the row.
  const row = weeks[0]!.n > 0 ? weeks : weeks.slice(1);
  const end = row.findIndex((w) => w.n === 0);
  const [workouts, records] = MATES[person]!.ever;
  const head = `${workouts},${end < 0 ? row.length : end},${records}`;
  return [head, addDays(monday, -7 * (weeks.length - 1)), ...weeks.reverse().map((w) => `${w.n},${w.min},${w.kg},${w.reps}`)].join(';');
}

/** The feed: a mate's post first, then the own one that they do not see yet. */
function posts(today: string, now: number) {
  const own = post(11, ME, today, 'Pull 1', 118, 12, M.pull, PULL, feedShowAt(now));
  const [asha, ...others] = [ASHA, RAHUL, NEHA, KABIR].map((p) => history(p, today)[0]!);
  return { own, all: [asha!, own, ...others] };
}
const LIKES: Record<number, readonly number[]> = { 12: [RAHUL, NEHA, KABIR], 13: [ASHA, ME], 15: [ASHA] };
const rowOf = (p: { id: number; p: number }): [number, number, number, readonly number[]] => {
  const others = [ASHA, RAHUL, NEHA, KABIR].filter((x) => x !== p.p);
  const likers = LIKES[p.id] ?? (p.id < 1000 ? [] : p.id % 4 === 1 ? [ME, others[0]!] : p.id % 4 === 2 ? [others[1]!] : []);
  return [p.id, 1, likers.length, likers];
};

function onView(today: string, now: number, alone: boolean): FeedView | null {
  const { own, all } = posts(today, now);
  const shown = alone ? [own] : all;
  const a = feedAnswerFrom({
    state: 'on', me: ME_RAW, gym: QA_GYM, branches: 1, more: false, notice: [], photos: [],
    count: alone ? 1 : 12,
    list: shown.map(rowOf),
    posts: shown,
    people: PEOPLE,
  });
  return a?.state === 'on' ? { kind: 'on', list: putFeedAnswer(null, a), notices: a.notice, offlineAt: null } : null;
}

/** A gym mate's page: the newest 12 workouts, and the numbers of all. */
function person(id: number, today: string) {
  const done = history(id, today);
  const newest = done.slice(0, 12);
  const row = PEOPLE.find((r) => r[0] === id);
  const months = new Map<string, number>();
  for (const p of done) months.set(p.day.slice(0, 7), (months.get(p.day.slice(0, 7)) ?? 0) + 1);
  return feedPersonFrom({
    state: 'on',
    person: { person: id, name: row?.[1], branch: null, photoV: row?.[3], line: MATES[id]!.bio },
    sum: sumOf(id, today, done), months: [...months], list: newest.map(rowOf), posts: newest, people: PEOPLE, photos: [], more: done.length > newest.length,
  });
}

/** The member's own numbers, read from the phone (app/shop/feed/index.tsx), so that every page of the pictures says the same. */
export interface SampleOwn {
  /** Workouts and kg of the past 30 days. */
  w: number;
  kg: number;
  /** Workouts in this calendar month. */
  month: number;
}
const DEMO_OWN: SampleOwn = { w: 23, kg: 250_260, month: 24 };

type Ranked = readonly [person: number, name: string, workouts: number, kg: number];
/** The people of the ranking: two stand over the member, two have as many workouts, the four with a page count their own ones. */
function ranked(own: SampleOwn, today: string): readonly Ranked[] {
  const share = (part: number): number => Math.round((own.kg * part) / 10) * 10;
  const from = addDays(today, -(RANKING_DAYS - 1));
  const four = PEOPLE.map(([id, name]): Ranked => {
    const done = history(id, today).filter((p) => p.day >= from);
    return [id, name, done.length, Math.round(done.reduce((n, p) => n + p.k, 0))];
  });
  return [
    [24, 'Vikram T.', own.w + 4, share(1.12)], [23, 'Meera J.', own.w + 2, share(0.55)], [21, 'Priya N.', own.w, share(0.9)], [22, 'Karan B.', own.w, share(0.78)],
    ...four,
    [25, 'Sana K.', 6, 12_480], [26, 'Rohit P.', 5, 23_760], [27, 'Divya L.', 3, 5_120],
    [28, 'Imran A.', 7, 30_900], [29, 'Pooja V.', 7, 14_300], [30, 'Dev C.', 6, 28_150], [31, 'Nisha G.', 4, 9_870],
  ];
}

/** The two lists as the server makes them: one place for each person, equal numbers by the other number. PURE. */
export function rankingSample(mine: readonly [workouts: number, kg: number], people: number, today: string, own: SampleOwn = DEMO_OWN): Ranking | null {
  const all = [...ranked(own, today).slice(0, people - 1), [ME, ME_RAW.name, ...mine] as const];
  const list = (at: 2 | 3) => {
    const other = at === 2 ? 3 : 2;
    const rows = [...all].filter((r) => r[at] > 0).sort((a, b) => b[at] - a[at] || b[other] - a[other]);
    const own = rows.findIndex((r) => r[0] === ME);
    return { top: rows.slice(0, 10).map((r, i) => [i + 1, r[0], r[at]]), me: own < 0 ? null : [own + 1, rows[own]![at]], of: rows.length };
  };
  return rankingFrom({ state: 'on', gym: QA_GYM, count: people, person: ME, workouts: list(2), kg: list(3), people: all.map((r) => [r[0], r[1], null, null]), photos: [], morePhotos: false });
}

const CLOSED: readonly FeedClosedState[] = ['verify', 'not_on_list', 'shared', 'minor', 'no_plan', 'ended', 'stopped', 'hold'];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The feed of one state; null for a name that is not known. PURE. */
export function feedSample(name: string, today: string, now: number, mineNow: SampleOwn = DEMO_OWN): FeedNow | null {
  const on = onView(today, now, false);
  const me = on?.kind === 'on' ? on.list.me : null;
  const { own } = posts(today, now);
  // The next 5 over the workouts of this month: the challenge runs, and its number is the one of the Profile.
  const goal = (Math.floor(mineNow.month / 5) + 1) * 5;
  const base: FeedNow = {
    ...NO_FEED,
    sample: true,
    me,
    faces: FACES,
    visited: true,
    now,
    persons: Object.fromEntries([ASHA, RAHUL, NEHA, KABIR].flatMap((id) => {
      const p = person(id, today);
      return p ? [[String(id), p]] : [];
    })),
    challenge: { id: 'qa', title: `${goal} workouts in ${MONTHS[Number(today.slice(5, 7)) - 1]}`, measure: 'workouts', goal, startsOn: `${today.slice(0, 7)}-01`, endsOn: addDays(`${addDays(`${today.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1), prizeDays: 7, myValue: mineNow.month, hit: false },
  };
  const example = feedPersonFrom({ state: 'on', person: { person: ME, name: ME_RAW.name }, list: [rowOf(own)], posts: [{ ...own, w: null }], people: [] });
  const preview = example?.state === 'on' ? (postsOf([], example)[0] ?? null) : null;
  const off = (p: typeof preview): FeedView => ({ kind: 'off', gym: QA_GYM, count: 11, preview: p, photo: FACES[ME]!, busy: false, failed: false });
  // Equal workouts at the places 3, 4 and 5; `rank14`: another member, whose place is under the ten rows.
  const placed = (mine: readonly [number, number], people: number): Partial<FeedNow> => {
    const r = rankingSample(mine, people, today, mineNow);
    return { ranking: r, rank: r?.workouts.me ? [r.workouts.me.place, r.workouts.of] : null };
  };
  if (name === 'five') return on && { ...base, view: on, ...placed([mineNow.w, mineNow.kg], 12) };
  if (name === 'noshop') return on && { ...base, view: on, noShop: true, ...placed([mineNow.w, mineNow.kg], 12) };
  if (name === 'rank14') return on && { ...base, view: on, ...placed([4, 15_640], 16) };
  if (name === 'first') return { ...base, visited: false, view: off(preview) };
  if (name === 'first-none') return { ...base, visited: false, view: off(null) };
  if (name === 'empty') return { ...base, view: onView(today, now, true), ...placed([mineNow.w, mineNow.kg], 1) };
  if (name === 'loading' || name === 'offline' || name === 'failed') return { ...base, view: { kind: name } };
  const state = CLOSED.find((s) => s === name);
  return state ? { ...base, view: { kind: 'closed', state, wasOn: state === 'hold' } } : null;
}

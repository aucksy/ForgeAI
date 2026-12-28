/**
 * F153: made-up answers of the gym feed for the owner's pictures, in the test build only (the same switch as the made-up
 * gym mate, hasMateStandIn). mettleup://shop/feed?sample=<name> opens one state. The answers have the server's shape and
 * go through the live readers. Made-up people, a made-up gym, drawn faces; nothing is saved or sent.
 */
import { addDays, weekStartISO } from '@/lib/date';

import { feedAnswerFrom, feedPersonFrom, feedShowAt, postsOf, putFeedAnswer } from './feedAnswer';
import { NO_FEED, type FeedNow } from './feedNow';
import type { FeedView } from './FeedPart';
import { QA_FACES } from './feedQaPictures';
import { readBody } from './feedText';
import type { FeedClosedState } from './feedTypes';

export const QA_GYM = 'Iron House';
const ME = 1;
const ASHA = 2;
const RAHUL = 3;
const NEHA = 4;
const ARJUN = 5;
const jpeg = (b: string): string => `data:image/jpeg;base64,${b}`;
/** Neha's photo is broken on purpose: her initials show. */
const FACES = { [ME]: jpeg(QA_FACES.me!), [ASHA]: jpeg(QA_FACES.asha!), [RAHUL]: jpeg(QA_FACES.rahul!), [NEHA]: 'data:image/jpeg;base64,AAAA' };

/** name, sets as in the text of a post; w = weight and reps, r = reps, t = seconds. */
const ex = (name: string, sets: string, kind = 'w'): string => `${name}\t\t${kind}\t${sets}`;
const PUSH = [
  ex('Bench Press (Barbell)', 'u20x10,u40x6,60x8,65x6,65x6,d45x10'),
  ex('Incline Bench Press (Dumbbell)', '20x10,22.5x8,22.5x8'),
  ex('Overhead Press (Barbell)', '35x8,35x7,35x6'),
  ex('Triceps Pushdown (Cable)', '25x12,27.5x10,27.5x9'),
];
const LEGS = [
  ex('Squat (Barbell)', 'u40x8,80x5,85x5,85x5'),
  ex('Romanian Deadlift (Barbell)', '70x8,70x8,70x8'),
  ex('Leg Press', '140x10,150x10,150x8'),
  ex('Seated Leg Curl', '40x12,40x11'),
  ex('Standing Calf Raise', '60x15,60x14,60x12'),
];
const PULL = [
  ex('Pull Up', '+5x6,0x8,0x7'),
  ex('Seated Cable Row', '55x10,60x8,60x8'),
  ex('Lat Pulldown', '50x10,50x10'),
  ex('Hammer Curl (Dumbbell)', '14x10,14x9'),
];
const WHOLE = [...LEGS.slice(0, 3), ...PULL, ...PUSH, ex('Plank', '60,60,45', 't')];
const CORE = [ex('Hanging Leg Raise', '15,12,12', 'r'), ex('Russian Twist', '30,30', 'r'), ex('Plank', '60,60', 't')];
const M = {
  push: 'chest:2,front_delts:2,triceps:2,side_delts:1',
  legs: 'quads:2,glutes:2,hamstrings:2,calves:2,lower_back:1,adductors:1',
  pull: 'lats:2,upper_back:2,biceps:2,rear_delts:1,forearms:1',
  whole: 'chest:2,lats:2,quads:2,glutes:2,upper_back:2,front_delts:2,hamstrings:2,biceps:2,triceps:2,abs:1',
  core: 'abs:2,obliques:2',
};

/** The number on a post is the sum of its own sets. */
const kgOf = (body: string): number => readBody(body).reduce((n, e) => n + e.sets.reduce((k, s) => k + (s.load === 'help' ? 0 : s.kg * s.reps), 0), 0);
const post = (id: number, p: number, day: string, n: string, m: number, r: number, u: string, lines: readonly string[], w: string | null = null) => {
  const b = lines.join('\n');
  return { id, p, v: 1, day, n, m, k: kgOf(b), r, u, b, w };
};

const PEOPLE = (today: string) => [
  [ASHA, 'Asha R.', null, 1, addDays(today, -200)],
  [RAHUL, 'Rahul S.', null, 1, addDays(weekStartISO(today), -7)],
  [NEHA, 'Neha K.', null, 1, addDays(today, -90)],
  [ARJUN, 'Arjun M.', null, null, addDays(today, -120)],
];
const ME_RAW = { person: ME, name: 'Kabir D.', branch: null, photoV: 1, line: 'Training for my first 100 kg squat.', likesPush: true };

function posts(today: string, now: number) {
  return [
    post(11, ME, today, 'Pull 1', 58, 1, M.pull, PULL, feedShowAt(now)),
    post(12, ASHA, today, 'Push 1', 52, 2, M.push, PUSH),
    post(13, RAHUL, addDays(today, -1), 'Leg day', 64, 0, M.legs, LEGS),
    post(14, NEHA, addDays(today, -1), 'Core', 24, 0, M.core, CORE),
    post(15, ARJUN, addDays(today, -2), 'Upper and lower body', 95, 3, M.whole, WHOLE),
  ];
}
const LIST = [[11, 1, 0, []], [12, 1, 3, [RAHUL, NEHA, ARJUN]], [13, 1, 2, [ASHA, ME]], [14, 1, 0, []], [15, 1, 1, [ASHA]]];

function onView(today: string, now: number, alone: boolean): FeedView | null {
  const all = posts(today, now);
  const a = feedAnswerFrom({
    state: 'on', me: ME_RAW, gym: QA_GYM, branches: 1, more: false, notice: [], photos: [],
    count: alone ? 1 : 12,
    list: alone ? LIST.slice(0, 1) : LIST,
    posts: alone ? all.slice(0, 1) : all,
    people: PEOPLE(today),
  });
  return a?.state === 'on' ? { kind: 'on', list: putFeedAnswer(null, a), notices: a.notice, offlineAt: null } : null;
}

/** Day and minutes of the workouts of the past weeks, the newest week first: how many in each, never after today. */
function weeksOf(today: string, each: readonly number[]): [string, number][] {
  const monday = weekStartISO(today);
  return each.flatMap((n, i) =>
    [0, 2, 4, 5].slice(0, n).flatMap((d): [string, number][] => {
      const day = addDays(monday, d - 7 * i);
      return day <= today ? [[day, 46 + ((i * 7 + d * 5) % 24)]] : [];
    }),
  );
}

function person(id: number, today: string, now: number, since: string, line: string | null, each: readonly number[]) {
  const mine = posts(today, now).filter((p) => p.p === id);
  const row = PEOPLE(today).find((r) => r[0] === id);
  return feedPersonFrom({
    state: 'on',
    person: { person: id, name: id === ME ? ME_RAW.name : row?.[1], branch: null, photoV: 1, since, line },
    // The posts of this sample count too, so the bars and the posts agree.
    weeks: [...mine.map((p): [string, number] => [p.day, p.m]), ...weeksOf(today, each)], list: LIST.filter((l) => mine.some((p) => p.id === l[0])), posts: mine, people: PEOPLE(today), photos: [], more: false,
  });
}

const CLOSED: readonly FeedClosedState[] = ['verify', 'not_on_list', 'shared', 'minor', 'no_plan', 'ended', 'stopped', 'hold'];

/** The feed of one state; null for a name that is not known. PURE. */
export function feedSample(name: string, today: string, now: number): FeedNow | null {
  const on = onView(today, now, false);
  const me = on?.kind === 'on' ? on.list.me : null;
  const mine = posts(today, now)[0]!;
  const list = [{ id: 11, v: 1, likes: 0, likers: [] }];
  const persons = { [ME]: person(ME, today, now, addDays(today, -200), ME_RAW.line, [0, 3, 3, 2, 4, 3, 0, 3, 2, 3, 3, 1]), [ASHA]: person(ASHA, today, now, addDays(today, -200), 'Mornings are for lifting. Say hello at the rack.', [0, 3, 3, 4, 2, 3, 0, 3, 4, 3, 2, 3]), [RAHUL]: person(RAHUL, today, now, addDays(weekStartISO(today), -7), null, [0, 2]) };
  const base: FeedNow = {
    ...NO_FEED,
    me,
    faces: FACES,
    visited: true,
    now,
    persons: Object.fromEntries(Object.entries(persons).flatMap(([k, v]) => (v ? [[k, v]] : []))),
    challenge: { id: 'qa', title: '12 workouts in December', measure: 'workouts', goal: 12, startsOn: `${today.slice(0, 7)}-01`, endsOn: addDays(`${addDays(`${today.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1), prizeDays: 7, myValue: 9, hit: false },
  };
  const own = feedPersonFrom({ state: 'on', person: { person: ME, name: 'Kabir D.' }, weeks: [], list: list.map((l) => [l.id, l.v, 0, []]), posts: [{ ...mine, w: null }], people: [] });
  const preview = own?.state === 'on' ? (postsOf([], own)[0] ?? null) : null;
  const off = (p: typeof preview): FeedView => ({ kind: 'off', gym: QA_GYM, count: 12, preview: p, photo: FACES[ME]!, busy: false, failed: false });
  if (name === 'five') return on && { ...base, view: on };
  if (name === 'first') return { ...base, visited: false, view: off(preview) };
  if (name === 'first-none') return { ...base, visited: false, view: off(null) };
  if (name === 'empty') return { ...base, view: onView(today, now, true) };
  if (name === 'loading' || name === 'offline' || name === 'failed') return { ...base, view: { kind: name } };
  const state = CLOSED.find((s) => s === name);
  return state ? { ...base, view: { kind: 'closed', state, wasOn: state === 'hold' } } : null;
}

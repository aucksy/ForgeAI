/**
 * F658: the gyms that hold two rules equal. The list "Stopped coming" is made in the browser (`atRiskList`); the daily
 * alert is made in the database (`_stopped_members`, supabase/migrations/0230). Both get these gyms and must name the same
 * members. Named cases stand on each side of every line of the rule; the made-up gyms mix all of them.
 *
 * Every day here is counted back from TODAY, so nothing depends on the real clock.
 */
import { addDays } from '../../src/crm/logic/dates';
import { atRiskList } from '../../src/crm/logic/attendance';
import type { Freeze, Member, Membership, Visit } from '../../src/crm/types';
import { makeMember, makeMembership, makeVisit } from './fixtures';

export const TODAY = '2026-12-30';
const day = (ago: number): string => addDays(TODAY, -ago);
/** Noon in India on that day, in epoch ms; `n` keeps two times on one day apart. */
const noon = (ago: number, n = 0): number => Date.parse(`${day(ago)}T12:00:00+05:30`) + n;

export interface CasePlan {
  startsOn: string;
  endsOn: string;
  cancelled?: boolean;
  ptSessions?: number;
  freezes?: Freeze[];
  extraDaysAt?: number;
  extraDays?: number;
  notes?: string;
}
export interface CaseMember {
  id: string;
  data: { joinedOn: string; archived?: boolean; passCompany?: string };
  plans: CasePlan[];
  /** Days ago of the visits here, and of the visits at another branch. */
  here: number[];
  away?: number[];
}
export interface GymCase {
  name: string;
  members: CaseMember[];
}
export interface AnsweredCase extends GymCase {
  today: string;
  stopped: string[];
}

/** The answer of the admin app. */
export function answer(c: GymCase): AnsweredCase {
  const members: Member[] = c.members.map((m) => makeMember({ id: m.id, fullName: m.id, ...m.data }));
  const plans: Membership[] = c.members.flatMap((m) => m.plans.map((p, i) => makeMembership({ id: `${m.id}-p${i}`, memberId: m.id, ...p })));
  const visits: Visit[] = c.members.flatMap((m) => [
    ...m.here.map((ago) => makeVisit({ id: `${m.id}-h${ago}`, memberId: m.id, visitedOn: day(ago), checkedInAt: noon(ago) })),
    ...(m.away ?? []).map((ago) => makeVisit({ id: `${m.id}-a${ago}`, memberId: m.id, visitedOn: day(ago), checkedInAt: noon(ago), atGymId: 'gym_2' })),
  ]);
  return { ...c, today: TODAY, stopped: atRiskList(members, plans, visits, TODAY).map((r) => r.member.id).sort() };
}

// ------------------------------------------------------------------ named cases
const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** `n` visits, the last one `last` days ago, one each `gap` days. */
const each = (gap: number, last: number, n = 12): number[] => range(0, n - 1).map((i) => last + i * gap);
/** Visits from the gaps between them, the newest gap first. */
const gaps = (last: number, list: number[]): number[] => list.reduce<number[]>((a, g) => [...a, a[a.length - 1]! + g], [last]);
const plan = (from: number, to: number, more: Partial<CasePlan> = {}): CasePlan => ({ startsOn: day(from), endsOn: day(-to), ...more });
const who = (here: number[], over: Partial<CaseMember> = {}): CaseMember => ({
  id: 'm',
  data: { joinedOn: day(100) },
  plans: [plan(100, 100)],
  here,
  ...over,
});
/** Somebody who comes each day, so the gym has a register and is never "closed". */
const regular = (here: number[] = range(1, 70), more: Partial<CaseMember> = {}): CaseMember => ({
  id: 'reg',
  data: { joinedOn: day(100) },
  plans: [plan(100, 100)],
  here,
  ...more,
});
const freeze = (from: number, to: number, app = false): Freeze => ({ at: noon(from), from: day(from), to: day(to), app });
const line = (days: number, reason: string): string => `+${days} days (${reason}): ${day(-85)} -> ${day(-100)}`;

/** A gym of 12 who pay: `seenN` of them came once in the last weeks, the others never. */
const twelve = (seenN: number): CaseMember[] =>
  range(1, 12).map((i) => ({ id: `t${String(i).padStart(2, '0')}`, data: { joinedOn: day(100) }, plans: [plan(100, 100)], here: i <= seenN ? range(1, 20) : [] }));

/** [name, the gym, is member "m" on the list?] */
export const NAMED: [string, CaseMember[], boolean][] = [
  ['every 3 days, away 9 days', [regular(), who(each(3, 9))], false],
  ['every 3 days, away 10 days', [regular(), who(each(3, 10))], true],
  ['every 2 days, away 6 days', [regular(), who(each(2, 6))], false],
  ['every 2 days, away 7 days', [regular(), who(each(2, 7))], true],
  ['every 6 days, away 14 days', [regular(), who(each(6, 14))], false],
  ['every 6 days, away 15 days', [regular(), who(each(6, 15))], true],
  ['3 visits only, away 11 days', [regular(), who(each(3, 11, 3))], false],
  ['3 visits only, away 12 days', [regular(), who(each(3, 12, 3))], true],
  ['gaps of 2 and 3 days, half and half', [regular(), who(gaps(7, [2, 3, 2, 3]))], true],
  ['gaps of 3 days, one of 2', [regular(), who(gaps(7, [3, 2, 3, 3]))], false],
  ['one long break does not make a member slow', [regular(), who(gaps(7, [2, 2, 2, 30, 2, 2, 2]))], true],
  ['a break of 10 days counts as a usual gap', [regular(), who(gaps(7, [2, 2, 2, 10, 2, 2, 2]))], false],
  ['a visit of 181 days ago is too old', [regular(), who([11, 14, 17, 181], { data: { joinedOn: day(200) }, plans: [plan(200, 100)] })], false],
  ['a visit of 180 days ago counts', [regular(), who([11, 14, 17, 180], { data: { joinedOn: day(200) }, plans: [plan(200, 100)] })], true],
  ['new, 1 visit in 11 days', [regular(), who([5], { data: { joinedOn: day(10) }, plans: [plan(10, 80)] })], true],
  ['new, 2 visits in 11 days', [regular(), who([5, 9], { data: { joinedOn: day(10) }, plans: [plan(10, 80)] })], false],
  ['new, plan of 6 days, no visit', [regular(), who([], { data: { joinedOn: day(5) }, plans: [plan(5, 80)] })], false],
  ['new, plan of 7 days, no visit', [regular(), who([], { data: { joinedOn: day(6) }, plans: [plan(6, 80)] })], true],
  ['never seen, the register is 13 days old', [regular(range(1, 13)), who([], { data: { joinedOn: day(40) } })], false],
  ['never seen, the register is 14 days old', [regular(range(1, 14)), who([], { data: { joinedOn: day(40) } })], true],
  ['4 days with a visit: no register', [regular([1, 10, 20, 30]), who([])], false],
  ['5 days with a visit: a register', [regular([1, 10, 20, 30, 40]), who([])], true],
  ['the gym was closed for 5 of the 12 days', [regular([0, ...range(6, 70)]), who(each(3, 12))], false],
  ['the gym was open on these 12 days', [regular([0, ...range(1, 70)]), who(each(3, 12))], true],
  ['2 closed days do not count', [regular([0, 1, ...range(4, 70)]), who(each(3, 11))], true],
  ['3 closed days count', [regular([0, 1, ...range(5, 70)]), who(each(3, 12))], false],
  ['closed here, a visit at the other branch', [regular([0, ...range(6, 70)], { away: [3] }), who(each(3, 12))], false],
  ['the member came to the other branch', [regular(), who(each(3, 12), { away: [2] })], false],
  ['the plan ends in 7 days', [regular(), who(each(3, 10), { plans: [plan(100, 7)] })], false],
  ['the plan ends in 8 days', [regular(), who(each(3, 10), { plans: [plan(100, 8)] })], true],
  ['ends in 3 days, the next plan follows', [regular(), who(each(3, 10), { plans: [plan(100, 3), plan(-4, 90)] })], true],
  ['ends in 3 days, the next plan begins later', [regular(), who(each(3, 10), { plans: [plan(100, 3), plan(-9, 90)] })], true],
  ['ends in 3 days, the next plan was cancelled', [regular(), who(each(3, 10), { plans: [plan(100, 3), plan(-4, 90, { cancelled: true })] })], false],
  ['back with a new plan for 9 days', [regular(), who(each(3, 45), { plans: [plan(100, -40), plan(9, 90)] })], false],
  ['back with a new plan for 12 days', [regular(), who(each(3, 45), { plans: [plan(100, -40), plan(12, 90)] })], true],
  ['a freeze ended 5 days ago', [regular(), who(each(3, 21), { plans: [plan(100, 100, { freezes: [freeze(20, 5)] })] })], false],
  ['a freeze ended 10 days ago', [regular(), who(each(3, 21), { plans: [plan(100, 100, { freezes: [freeze(20, 10)] })] })], true],
  ['a freeze by the member, one visit after it began', [regular(), who([20, ...each(3, 32)], { plans: [plan(100, 100, { freezes: [freeze(30, -5, true)] })] })], false],
  ['a freeze by the member, two visits after it began', [regular(), who([17, 20, ...each(3, 32)], { plans: [plan(100, 100, { freezes: [freeze(30, -5, true)] })] })], true],
  ['a freeze by the desk, never away', [regular(), who(each(3, 17), { plans: [plan(100, 100, { freezes: [freeze(30, -5)] })] })], false],
  ['a freeze by the desk, back after 12 days', [regular(), who([17, 20, ...each(3, 32)], { plans: [plan(100, 100, { freezes: [freeze(30, -5)] })] })], true],
  ['an old freeze that stands in the notes', [regular(), who(each(3, 21), { plans: [plan(100, 100, { extraDaysAt: noon(20), extraDays: 15, notes: line(15, 'Freeze - medical') })] })], false],
  ['extra days as a gift are no freeze', [regular(), who(each(3, 21), { plans: [plan(100, 100, { extraDaysAt: noon(20), extraDays: 15, notes: line(15, 'Gift - extra days') })] })], true],
  ['a reward of the server after the freeze', [regular(), who(each(3, 21), { plans: [plan(100, 100, { extraDaysAt: noon(20), extraDays: 15, notes: `Paid at the desk\n${line(15, 'was ill (doctor)')}\n${line(3, 'Reward - Workout offer Nov')}` })] })], false],
  ['a reward of the desk after the freeze', [regular(), who(each(3, 21), { plans: [plan(100, 100, { extraDaysAt: noon(20), extraDays: 15, notes: `${line(15, 'Freeze - medical')}\n${line(15, 'Reward - for a friend')}` })] })], true],
  ['two freezes, one inside the other', [regular(), who(each(3, 31), { plans: [plan(100, 100, { freezes: [freeze(30, 15), freeze(20, 14)] })] })], false],
  ['the member left', [regular(), who(each(3, 10), { data: { joinedOn: day(100), archived: true } })], false],
  ['the member has a FITPASS', [regular(), who(each(3, 10), { data: { joinedOn: day(100), passCompany: 'FITPASS' } })], false],
  ['an empty pass company is no pass', [regular(), who(each(3, 10), { data: { joinedOn: day(100), passCompany: '  ' } })], true],
  ['only a PT pack is left', [regular(), who(each(3, 10), { plans: [plan(100, 100, { cancelled: true }), plan(60, 60, { ptSessions: 12 })] })], true],
  ['the gym plan ended, a PT pack runs', [regular(), who(each(3, 10), { plans: [plan(100, -20), plan(60, 60, { ptSessions: 12 })] })], false],
  ['a visit yesterday', [regular(), who([1], { data: { joinedOn: day(28) }, plans: [plan(28, 60)] })], false],
  ['no plan runs', [regular(), who(each(3, 10), { plans: [plan(100, -1)] })], false],
];

/** The gym where few members are checked in (the critic's find): never seen is no news there. */
export const FEW: [string, CaseMember[], string[]][] = [
  ['5 of 12 are checked in: never seen is no news', twelve(5), []],
  ['6 of 12 are checked in: never seen is news', twelve(6), range(7, 12).map((i) => `t${String(i).padStart(2, '0')}`)],
  ['5 of 13 are checked in, and one of them stopped', [...twelve(4), who(each(3, 10))], ['m']],
  ['4 of 9 are checked in: too small to tell', twelve(4).slice(0, 9), ['t05', 't06', 't07', 't08', 't09']],
];

// ------------------------------------------------------------------ made-up gyms (the same ones each time)
function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function madeUpGyms(count: number, seed = 658): GymCase[] {
  const r = dice(seed);
  const int = (lo: number, hi: number): number => lo + Math.floor(r() * (hi - lo + 1));
  const chance = (p: number): boolean => r() < p;
  const pick = <T>(list: readonly T[]): T => list[int(0, list.length - 1)]!;

  return range(1, count).map((g) => {
    const first = pick([6, 12, 13, 14, 15, 30, 60, 90, 150, 200]);
    const neverSeen = pick([0.05, 0.1, 0.6]);
    // Days the gym was closed: up to 3 stretches.
    const closed = new Set<number>();
    for (let i = int(0, 3); i > 0; i -= 1) {
      const at = int(1, Math.max(2, Math.min(first, 90)));
      for (const d of range(at, at + int(1, 9))) closed.add(d);
    }
    const members = range(1, int(1, 14)).map((i): CaseMember => {
      const joined = pick([int(0, 12), int(0, 35), int(20, 260), int(20, 260)]);
      const plans: CasePlan[] = [];
      let from = joined;
      for (let k = int(1, 3); k > 0 && from >= 0; k -= 1) {
        const length = pick([30, 30, 90, 90, 180, 365]);
        plans.push(plan(from, length - 1 - from, chance(0.08) ? { cancelled: true } : {}));
        from -= length + pick([0, 0, 0, 1, 5, 20]);
      }
      if (chance(0.1)) plans.push(plan(int(0, 60), int(0, 60), { ptSessions: 12 }));
      if (chance(0.15)) plans.push(plan(-int(1, 12), int(40, 90), chance(0.3) ? { cancelled: true } : {}));

      const rhythm = pick([1, 2, 2, 3, 3, 4, 7]);
      const last = pick([int(0, 3), int(0, 16), int(0, 40)]);
      const here = new Set<number>();
      if (!chance(neverSeen)) {
        for (let d = last; d <= Math.min(joined, first); d += Math.max(1, rhythm + pick([-1, 0, 0, 1, 2]))) {
          if (!closed.has(d)) here.add(d);
          if (chance(0.03)) d += int(8, 30);
        }
      }
      const away = chance(0.1) ? [int(0, 20)].filter((d) => !here.has(d)) : [];

      for (const p of plans) {
        if (p.ptSessions || !chance(0.25)) continue;
        const rows = range(1, int(1, 2)).map((n): Freeze => {
          const at = int(0, 50);
          return { at: noon(at, n), from: day(at - pick([0, 0, 2])), to: day(at - int(3, 30)), app: chance(0.4) };
        });
        if (chance(0.6)) p.freezes = rows;
        if (chance(0.5)) {
          p.extraDaysAt = noon(int(0, 50), 7);
          if (chance(0.7)) p.extraDays = int(3, 30);
          p.notes = pick([line(10, 'Freeze - travel'), line(7, 'Gift - extra days'), `${line(12, 'was ill')}\n${line(3, 'Reward - Gym challenge')}`, 'Paid in two parts']);
        }
      }
      return {
        id: `g${g}m${i}`,
        data: { joinedOn: day(joined), ...(chance(0.05) ? { archived: true } : {}), ...(chance(0.05) ? { passCompany: 'cultpass' } : {}) },
        plans,
        here: [...here].sort((x, y) => x - y),
        ...(away.length > 0 ? { away } : {}),
      };
    });
    return { name: `made-up gym ${g}`, members };
  });
}

export function allCases(): AnsweredCase[] {
  return [
    ...NAMED.map(([name, members]) => answer({ name, members })),
    ...FEW.map(([name, members]) => answer({ name, members })),
    ...madeUpGyms(200).map(answer),
  ];
}

/** One gym on each line, so a change is easy to read. */
export const asFile = (cases: readonly AnsweredCase[]): string => `[\n${cases.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`;

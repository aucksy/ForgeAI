/**
 * R-1405, "Nothing else changes": the free month on its days and each other plan, with and without Plus for life. The app's own
 * kept record (memberPlanStore), rules (packages/theme memberPlan) and words (planWords) answer; the expected words and limits
 * are written out here as members read them before the change.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { chartMonthsAllowed, FREE_OWN_EXERCISES, FREE_OWN_ROUTINES, ownExerciseLimitReached, ownRoutinesWouldGoOver } from '@forgeai/theme';

const fakeRN = vi.hoisted(() => ({
  Platform: { OS: 'android' },
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
vi.mock('react-native', () => fakeRN);
vi.mock('@react-native-async-storage/async-storage', () => fakeRN);
vi.mock('@/lib/onIphone', () => ({ onIphone: () => false }));

import { connectCardShown, duePopUp, EMPTY_PLAN, planCards, planLabelShown, watchLockMove, type PlanBlob } from '@/plan/memberPlan';
import { canUseNow, memberAccessNow, noteFoundGym, noteLifeAnswer, noteServerDay, noteServerTrialStart, planTodayNow, startTrialIfDue, useMemberPlan } from '@/plan/memberPlanStore';
import { accessLine, planSubLine } from '@/plan/planWords';

/** Noon on day n of a free month that began on 1 December 2026. */
const day = (n: number): void => void vi.setSystemTime(new Date(2026, 11, n, 12, 0, 0, 345));
const settings = (): string => planSubLine(memberAccessNow(), planTodayNow());
const popUp = (): string | null => duePopUp(memberAccessNow(), useMemberPlan.getState())?.kind ?? null;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  day(1);
  useMemberPlan.setState({ ...EMPTY_PLAN });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a new member with no gym, and still works: the free month', () => {
  it.each([
    ['nothing was asked yet', null],
    ['the offer is on and the server was asked', { state: 'open' as const, since: '2026-12-01', promise: true }],
    ['all places are taken', { state: 'full' as const, since: '2026-12-01', promise: false }],
  ])('day 1, 10, 26, 30 and 31, when %s', (_name, answer) => {
    startTrialIfDue();
    if (answer) noteLifeAnswer(answer, 'me');
    const read = (n: number): unknown[] => {
      day(n);
      startTrialIfDue();
      return [settings(), canUseNow('watch'), popUp()];
    };
    expect(read(1)).toEqual(['MettleUp Plus, free month: 30 days left', true, null]);
    expect(read(10)).toEqual(['MettleUp Plus, free month: 21 days left', true, null]);
    expect(read(25)).toEqual(['MettleUp Plus, free month: 6 days left', true, null]);
    expect(read(26)).toEqual(['MettleUp Plus, free month: 5 days left', true, 'soon']);
    expect(read(30)).toEqual(['MettleUp Plus, free month ends today', true, 'soon']);
    expect(read(31)).toEqual(['Basic', false, 'ended']);
    expect(accessLine(memberAccessNow(), planTodayNow())).toBe('Your free month has ended, so you are on Basic. Nothing you logged was deleted.');
  });

  it('a new install on day 26: the free month goes on from its first day, it does not begin again', () => {
    day(26);
    startTrialIfDue();
    expect(settings()).toBe('MettleUp Plus, free month: 30 days left');
    // The sign-in: our server has the first day of this account, and there is no gift.
    noteServerDay('2026-12-26');
    noteServerTrialStart('2026-12-01');
    noteLifeAnswer({ state: 'open', since: '2026-12-01', promise: true }, 'me');
    expect(settings()).toBe('MettleUp Plus, free month: 5 days left');
    day(31);
    expect([settings(), canUseNow('watch')]).toEqual(['Basic', false]);
  });

  it('still works: the gym unlock: a gym that links a member on Basic opens every feature at once, also next to a kept answer', () => {
    startTrialIfDue();
    noteLifeAnswer({ state: 'open', since: '2026-12-01', promise: true }, 'me');
    day(31);
    expect([settings(), canUseNow('watch')]).toEqual(['Basic', false]);
    noteFoundGym('m1', 'Iron Temple', '2027-02-28');
    expect([settings(), canUseNow('watch')]).toEqual(['MettleUp Plus from Iron Temple', true]);
  });
});

describe('still works: every other plan', () => {
  const TODAY = 15;
  const gym = (p: object = {}): Partial<PlanBlob> => ({ gym: { memberId: 'm1', gymName: 'Iron Temple', endsOn: '2027-01-31', lockAfterEnd: true, ...p } });
  const bought = (option: 'monthly' | 'yearly' | 'lifetime'): Partial<PlanBlob> => ({ bought: { option, known: true, until: null, checkedOn: '2026-12-10', by: 'me' } });
  const CASES: { name: string; has: Partial<PlanBlob>; line: string; page: string; all: boolean; pill: boolean; card: boolean; wins: boolean }[] = [
    { name: 'staff', has: { staff: { gymName: 'Iron Temple', joinCode: 'AB23CD', via: 'pin', checkedOn: '2026-12-10' } }, line: 'MettleUp Plus, you work at Iron Temple', page: 'You work at Iron Temple, so every feature is free for you.', all: true, pill: true, card: false, wins: true },
    { name: 'gym', has: gym(), line: 'MettleUp Plus from Iron Temple', page: 'Iron Temple gives you every feature free, because you are a member there.', all: true, pill: true, card: false, wins: true },
    { name: 'gym plan that ended 3 days ago', has: gym({ endsOn: '2026-12-12' }), line: 'MettleUp Plus from Iron Temple until 19 Dec', page: 'Your plan at Iron Temple ended on 12 Dec. Every feature stays open until 19 Dec. Renew at Iron Temple to keep them free.', all: true, pill: true, card: false, wins: true },
    { name: 'bought, monthly', has: bought('monthly'), line: 'MettleUp Plus', page: 'You have MettleUp Plus, paid every month. Thank you!', all: true, pill: true, card: true, wins: true },
    { name: 'bought, yearly', has: bought('yearly'), line: 'MettleUp Plus', page: 'You have MettleUp Plus, paid every year. Thank you!', all: true, pill: true, card: true, wins: true },
    { name: 'bought, for life', has: bought('lifetime'), line: 'MettleUp Plus', page: 'You have MettleUp Plus for life. Thank you!', all: true, pill: true, card: true, wins: true },
    { name: 'free month', has: { trialStartedOn: '2026-12-10' }, line: 'MettleUp Plus, free month: 25 days left', page: 'Your free month: every feature is open for 25 more days.', all: true, pill: false, card: true, wins: false },
    { name: 'Basic', has: {}, line: 'Basic', page: 'Your free month has ended, so you are on Basic. Nothing you logged was deleted.', all: false, pill: false, card: true, wins: false },
    { name: 'Basic after a gym plan', has: gym({ endsOn: '2026-11-20' }), line: 'Basic, your plan at Iron Temple has ended', page: 'Your plan at Iron Temple has ended, so you are on Basic. Renew there to get every feature free again.', all: false, pill: false, card: true, wins: false },
  ];
  const set = (has: Partial<PlanBlob>): void => {
    useMemberPlan.setState({ ...EMPTY_PLAN, trialStartedOn: '2026-10-01', seenEnded: '2026-10-30', ...has });
  };
  /** What this member reads and may do: the words, the locks, the limits, the pill, the gym card and the watch. */
  const facts = (): object => {
    const a = memberAccessNow();
    return {
      line: settings(),
      page: accessLine(a, planTodayNow()),
      plus: planCards(a).active,
      pill: planLabelShown(a, false),
      card: connectCardShown(a, false),
      watch: watchLockMove(!a.all, null, false),
      calculators: canUseNow('calculators'),
      charts: [3, 12, null].map((m) => chartMonthsAllowed(a, m)),
      ownExercise: !ownExerciseLimitReached(a, FREE_OWN_EXERCISES),
      routine: !ownRoutinesWouldGoOver(a, FREE_OWN_ROUTINES, 1),
    };
  };
  const wanted = (c: { line: string; page: string; all: boolean; pill: boolean; card: boolean }): object => ({
    line: c.line,
    page: c.page,
    plus: c.all ? 'plus' : 'basic',
    pill: c.pill,
    card: c.card,
    watch: c.all ? 'unlock' : 'lock',
    calculators: c.all,
    charts: [true, c.all, c.all],
    ownExercise: c.all,
    routine: c.all,
  });

  beforeEach(() => day(TODAY));

  it.each(CASES)('$name, no gift: every word, lock and limit as before, also when all places are taken', (c) => {
    set(c.has);
    expect(facts()).toEqual(wanted(c));
    noteLifeAnswer({ state: 'full', since: '2026-12-01', promise: false }, 'me');
    expect(facts()).toEqual(wanted(c));
  });

  it.each(CASES)('$name, with the gift: staff, gym and bought keep their own words; the free month and Basic read "free for life"', (c) => {
    set(c.has);
    noteLifeAnswer({ state: 'given', givenOn: '2026-12-15', show: true }, 'me');
    const life = { line: 'MettleUp Plus, free for life', page: 'MettleUp Plus is yours, free for life. Every feature is open.', all: true, pill: true, card: false };
    expect(facts()).toEqual(wanted(c.wins ? c : life));
  });
});

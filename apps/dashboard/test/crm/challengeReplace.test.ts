/**
 * F673: what stands in the way of a new challenge, the words before a replace, and the questions before a save
 * (logic/challengeReplace.ts). The moves are the cases of supabase/tests/challenge-move-cases.json: the server's test
 * (0237_challenge_free_numbers.sql) reads the same file.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setLang } from '../../src/crm/lang/lang';
import {
  bigPrizeQuestion, blockedWords, endsWords, isSavedAlready, laterChoices, laterWords, numberInWords, offerTwiceQuestion,
  pastStartWords, replaceDraft, replacePlan, replacedToast, saveQuestions,
} from '../../src/crm/logic/challengeReplace';
import type { Challenge, ChallengePayload, ChallengeStatus } from '../../src/crm/logic/challenges';
import { addDays, diffDays } from '../../src/crm/logic/dates';

const TODAY = '2027-01-05';
// The clock stands on that day too, so no date here grows old.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00+05:30`));
});
afterAll(() => vi.useRealTimers());
const day = (n: number) => addDays(TODAY, n);
const make = (id: string, status: ChallengeStatus, from: number, to: number, over: Partial<Challenge> = {}): Challenge => ({
  id, title: id, measure: 'workouts', goal: 12, startsOn: day(from), endsOn: day(to), prizeDays: 3, createdByName: null, createdAt: 1, cancelledAt: null,
  status, entrants: 0, hitters: [], ...over,
});
const fresh = (from: number, to: number, over: Partial<ChallengePayload> = {}): ChallengePayload => ({
  title: 'January challenge', measure: 'workouts', goal: 12, startsOn: day(from), endsOn: day(to), prizeDays: 7, ...over,
});
const winner = (name: string, value: number) => ({ memberId: name, name, phone: null, value, reward: null });

afterEach(() => setLang('en'));

describe('which later ones move, and where to (the same cases as the server)', () => {
  const file = fileURLToPath(new URL('../../../../supabase/tests/challenge-move-cases.json', import.meta.url));
  const { cases } = JSON.parse(readFileSync(file, 'utf8')) as { cases: { name: string; new: [number, number]; later: [number, number][]; moved: ([number, number] | null)[] }[] };

  it('has the cases', () => expect(cases.length).toBeGreaterThanOrEqual(9));

  it.each(cases)('$name', (c) => {
    const list = c.later.map(([a, b], i) => make(`l${i}`, 'upcoming', a, b));
    const plan = replacePlan(list, fresh(c.new[0], c.new[1]));
    const moved = list.map((l) => {
      const m = plan.later.find((x) => x.c.id === l.id);
      return m ? [diffDays(TODAY, m.startsOn), diffDays(TODAY, m.endsOn)] : null;
    });
    expect(moved).toEqual(c.moved);
  });
});

describe('what is in the way', () => {
  const run = make('old', 'running', -14, 16);

  it('the running one is replaced; one that has ended and is not final yet blocks the days; a cancelled one is nothing', () => {
    expect(replacePlan([run], fresh(-6, 24)).old?.id).toBe('old');
    const plan = replacePlan([make('gone', 'cancelled', -14, 16), make('morning', 'running', -20, -1, { settling: true }), make('over', 'ended', -21, -10)], fresh(-15, 5));
    expect([plan.old, plan.finished?.id]).toEqual([null, 'morning']);
    expect(blockedWords(plan, fresh(-15, 5), TODAY)).toBe('“morning” ran until 4 Jan. Pick a first day after that.');
  });

  it('a new one from tomorrow can not replace the running one', () => {
    expect(blockedWords(replacePlan([run], fresh(1, 20)), fresh(1, 20), TODAY)).toBe('To replace the running challenge, pick today or an earlier day.');
    expect(blockedWords(replacePlan([run], fresh(0, 20)), fresh(0, 20), TODAY)).toBeNull();
  });

  it('the form of "Replace this challenge": a new challenge with the numbers of the old one, at most 21 days back', () => {
    const limits = { pastDays: 21, prizeMax: 365, goalMax: 366 };
    expect(replaceDraft(run, TODAY, limits)).toMatchObject({ id: null, title: 'old', startsOn: day(-14), days: '31', prizeDays: '3' });
    expect(replaceDraft(make('long', 'running', -28, 2), TODAY, limits).startsOn).toBe(day(-21));
  });

  it('the answer was lost: the list says if it was saved', () => {
    const p = fresh(-6, 24);
    const saved = make('new', 'running', -6, 24, { title: p.title, prizeDays: 7 });
    expect(isSavedAlready([saved], p, 'old')).toBe(true);
    expect(isSavedAlready([{ ...saved, status: 'cancelled' }], p, 'old')).toBe(false);
    expect(isSavedAlready([{ ...saved, id: 'old' }], p, 'old')).toBe(false);
    expect(isSavedAlready([{ ...saved, prizeDays: 3 }], p, 'old')).toBe(false);
  });
});

describe('the words before a replace', () => {
  const old = make('December', 'running', -14, 16, { goal: 12, entrants: 9, hitters: [winner('A', 14), winner('B', 12)] });

  it('who takes part, who loses the old days, and which workouts count', () => {
    expect(endsWords(old, fresh(-6, 24))).toEqual([
      '“December” ends when you save. 9 members take part in it.',
      '2 members already reached the goal of “December”. They will not get its 3 free days.',
      'In the new challenge, workouts since 30 Dec count.',
      'Workouts before 30 Dec do not count in the new challenge.',
    ]);
  });

  it('who reaches the new goal already is said only when the same workouts count', () => {
    expect(endsWords(old, fresh(-14, 10))[1]).toBe('2 members already reached the goal of “December”. They will not get its 3 free days. 2 of these members have already reached the new goal too.');
    expect(endsWords(old, fresh(-14, 10, { goal: 14 }))[1]).toContain('1 of these members has already reached the new goal too.');
    expect(endsWords(old, fresh(-14, 10, { goal: 20 }))[1]).toBe('2 members already reached the goal of “December”. They will not get its 3 free days.');
    expect(endsWords(old, fresh(-14, 10, { measure: 'checkins' }))[1]).toBe('2 members already reached the goal of “December”. They will not get its 3 free days.');
  });

  it('nobody, one, no free days, and visits', () => {
    expect(endsWords({ ...old, entrants: 0, hitters: [] }, fresh(0, 20))[0]).toBe('“December” ends when you save. Nobody takes part in it yet.');
    expect(endsWords({ ...old, entrants: 1, hitters: [winner('A', 12)] }, fresh(-6, 24)).slice(0, 2)).toEqual([
      '“December” ends when you save. 1 member takes part in it.',
      '1 member already reached the goal of “December”. That member will not get its 3 free days.',
    ]);
    expect(endsWords({ ...old, prizeDays: 0 }, fresh(-14, 10))).toHaveLength(2);
    expect(endsWords(old, fresh(-6, 24, { measure: 'checkins' }))[2]).toBe('In the new challenge, visits since 30 Dec count.');
  });

  it('one later challenge: its new days on the choice; two: one choice for both', () => {
    const feb = make('February', 'upcoming', 17, 30);
    const one = replacePlan([old, feb], fresh(-6, 24)).later;
    expect(laterWords(one)).toEqual(['“February” (22 Jan to 4 Feb) is on some of the same days.']);
    expect(laterChoices(one).map((c) => c.label)).toEqual(['Move the later challenge: 6 to 19 Feb', 'Cancel the later challenge']);
    const twoMonths = one.map((m) => ({ ...m, startsOn: '2027-01-28', endsOn: '2027-02-10' }));
    expect(laterChoices(twoMonths)[0]?.label).toBe('Move the later challenge: 28 Jan to 10 Feb');
    const two = replacePlan([old, feb, make('March', 'upcoming', 31, 44)], fresh(-6, 24)).later;
    expect(laterChoices(two).map((c) => c.label)).toEqual(['Move the later challenges', 'Cancel the later challenges']);
    expect(replacedToast(fresh(-6, 24), { old, later: one }, 'move')).toBe('“January challenge” is on. “December” has ended. “February” now runs 6 Feb to 19 Feb.');
    expect(replacedToast(fresh(-6, 24), { old: null, later: one }, 'cancel')).toBe('Challenge saved. Members see it in the MettleUp app within 10 minutes. “February” is cancelled.');
  });

  it('a first day in the past says what counts', () => {
    expect(pastStartWords('workouts', day(-6), TODAY)).toBe('Workouts since 30 Dec count, also those from before you made this challenge.');
    expect(pastStartWords('checkins', day(-6), TODAY)).toMatch(/^Visits since 30 Dec/);
    expect([pastStartWords('workouts', TODAY, TODAY), pastStartWords('workouts', '', TODAY)]).toEqual([null, null]);
  });
});

describe('the questions before a save', () => {
  it('numbers in words', () => {
    expect([0, 7, 13, 20, 31, 45, 90, 100, 101, 120, 365, 999].map(numberInWords)).toEqual([
      'zero', 'seven', 'thirteen', 'twenty', 'thirty-one', 'forty-five', 'ninety', 'one hundred', 'one hundred and one', 'one hundred and twenty',
      'three hundred and sixty-five', 'nine hundred and ninety-nine',
    ]);
    expect([-1, 1000, 1.5].map(numberInWords)).toEqual(['', '', '']);
  });

  it('above 30 free days, and not again for the number that is saved', () => {
    expect(bigPrizeQuestion(30, null)).toBeNull();
    expect(bigPrizeQuestion(45, null)).toBe('Each member with a gym membership who reaches the goal gets 45 (forty-five) free days. Is that right?');
    expect(bigPrizeQuestion(45, 45)).toBeNull();
    expect(bigPrizeQuestion(46, 45)).not.toBeNull();
  });

  it('a workout offer that runs too: the big number first, nothing without free days, no second time on a change', () => {
    expect(saveQuestions({ prizeDays: 45 }, null, true).map((q) => q.slice(0, 18))).toEqual(['Each member with a', 'Your workout offer']);
    expect(saveQuestions({ prizeDays: 0 }, null, true)).toEqual([]);
    expect(saveQuestions({ prizeDays: 7 }, 7, true)).toEqual([]);
    expect(saveQuestions({ prizeDays: 7 }, 0, true)).toHaveLength(1);
    expect(saveQuestions({ prizeDays: 7 }, null, false)).toEqual([]);
    expect(offerTwiceQuestion('January challenge')).toContain('“January challenge” gives free days too');
    expect(offerTwiceQuestion(null)).toBeNull();
  });

  it('Hinglish keeps the number in English words', () => {
    setLang('hinglish');
    expect(bigPrizeQuestion(45, null)).toBe('Goal tak pahunchne wale har membership wale member ko 45 (forty-five) free din milenge. Kya yeh sahi hai?');
  });
});

describe('the alert about winners', () => {
  // MAIN, 31 Dec 2026: the browser test had words of its own ("3 members reached the goal"), and the page said 5. The pretend
  // server must say what the real one says (0236).
  it('the browser test shows the words of the server', () => {
    const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
    const line = /const LINE = '([^']+)'/.exec(read('../../e2e/challenge-winners.spec.mjs'))?.[1];
    const [, start, end] = /else n \|\| '([^']+)' \|\| x\.title \|\| '([^']+)' end/.exec(read('../../../../supabase/migrations/0236_challenge_days_right.sql')) ?? [];
    expect(line).toBe(`3${start}September challenge${end}`);
  });
});

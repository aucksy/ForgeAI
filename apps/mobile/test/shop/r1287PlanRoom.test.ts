/**
 * R-1287 (design 6.3): the "My membership" card keeps the place of "Pause my plan" and "Renew my plan" from the visit
 * before, so nothing moves when the gym answers, and "Message your gym" does not change its words while the member looks.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ ctx: null as unknown, mem: new Map<string, string>(), slowGet: 0 }));
// react-native and async-storage are one stub file in vitest.config.ts: both get the same object (d24Freshness way).
const fakeRN = vi.hoisted(() => ({
  View: 'View',
  Text: 'Text',
  default: {
    getItem: async (k: string) => {
      const was = h.mem.get(k) ?? null;
      for (let i = 0; i < h.slowGet; i++) await Promise.resolve();
      return was;
    },
    setItem: async (k: string, v: string) => void h.mem.set(k, v),
    removeItem: async (k: string) => void h.mem.delete(k),
  },
}));
vi.mock('react', async (original) => ({
  ...(await original<object>()),
  ...(await import('../helpers/hookScreen')).hooks,
  createContext: () => ({}),
  useContext: () => h.ctx,
}));
vi.mock('react-native', () => fakeRN);
vi.mock('@/components/ui', () => ({ Skeleton: 'Skeleton' }));
vi.mock('@/plan/memberPlanStore', () => ({ noteMembership: () => undefined }));
vi.mock('@react-native-async-storage/async-storage', () => fakeRN);

import { useGateValue, useMoneyPlace } from '@/shop/gymHeld';
import { GymJobStopped } from '@/shop/gymJobStopped';
import { membershipFromRow, type MembershipAnswer } from '@/shop/membership';
import { keepMembership, keepPlanRoom, readKeptMembership, roomFrom } from '@/shop/membershipKept';
import { PlanRoom, roomRows } from '@/shop/PlanRoom';

import { hookScreen } from '../helpers/hookScreen';

const plan = (name: string): MembershipAnswer =>
  membershipFromRow({
    ok: true,
    gymName: 'QA Gym',
    memberName: 'Riya',
    day: '2026-12-20',
    current: { planName: name, startsOn: '2026-12-01', endsOn: '2027-01-15', ptSessions: null, ptUsed: 0, trainer: null },
    next: null,
    lastEndedOn: null,
    visitsThisMonth: 3,
  })!;
const room = async (id = 'm1'): Promise<number | undefined> => (await readKeptMembership(id))?.planRoom;

beforeEach(() => {
  h.mem.clear();
  h.slowGet = 0;
});
afterEach(() => {
  h.ctx = null;
});

describe('the kept height of the buttons', () => {
  it('is there at the next visit, and stays when a new answer is kept', async () => {
    await keepMembership('m1', plan('Monthly'), { quiet: true });
    expect(await room()).toBe(0);
    await keepPlanRoom('m1', 108.4);
    expect(await room()).toBe(108);
    await keepMembership('m1', plan('Yearly'), { quiet: true });
    expect(await room()).toBe(108);
  });

  it('goes when there is no button any more', async () => {
    await keepMembership('m1', plan('Monthly'), { quiet: true });
    await keepPlanRoom('m1', 50);
    await keepPlanRoom('m1', 0);
    expect(await room()).toBe(0);
  });

  it('is never kept for another member, without a kept answer, or after an erase', async () => {
    await keepPlanRoom('m1', 50);
    expect(h.mem.size).toBe(0);
    await keepMembership('m1', plan('Monthly'), { quiet: true });
    await keepPlanRoom('m2', 50);
    expect(await room()).toBe(0);
    await keepPlanRoom('m1', 50, async () => {
      throw new GymJobStopped();
    });
    expect(await room()).toBe(0);
  });

  it('never puts an older answer back when both are kept at the same moment', async () => {
    await keepMembership('m1', plan('Monthly'), { quiet: true });
    h.slowGet = 5;
    await Promise.all([keepPlanRoom('m1', 50), keepMembership('m1', plan('Yearly'), { quiet: true })]);
    const kept = await readKeptMembership('m1');
    expect(kept?.answer.ok && kept.answer.current?.planName).toBe('Yearly');
    expect(kept?.planRoom).toBe(50);
  });

  it('a height that no card can have counts as unknown', () => {
    for (const v of [undefined, null, '50', NaN, Infinity, -1, 0, 5000]) expect(roomFrom(v)).toBe(0);
  });

  it('one grey button for each button', () => {
    expect([50, 108, 166].map(roomRows)).toEqual([1, 2, 3]);
  });
});

describe('the words in the place of the buttons', () => {
  type El = { props: { testID?: string; style: { height?: number; minHeight?: number }; children: unknown } };
  it('are as high as the grey buttons, so "Check in" does not move', () => {
    const grey = PlanRoom({ height: 50 }) as unknown as El;
    const words = PlanRoom({ height: 50, words: 'No internet. As of 6:42 pm today.' }) as unknown as El;
    expect(grey.props.style.height).toBe(50);
    expect(words.props.style.minHeight).toBe(50);
    expect(words.props.testID).toBe(grey.props.testID);
    expect(JSON.stringify(words.props.children)).toContain('No internet. As of 6:42 pm today.');
    expect(JSON.stringify(words.props.children)).not.toContain('Skeleton');
    expect(JSON.stringify(grey.props.children)).toContain('Skeleton');
  });
});

describe('late answers on the Gym tab', () => {
  const drawn = { open: true, ready: true, now: false, away: false, look: 0 };

  const soon = (): Promise<void> => new Promise((done) => setTimeout(done, 5));

  it.each([
    [true, 'card'],
    [false, 'below'],
  ])('a kept place: %s, so late buttons stand here: %s', async (place, where) => {
    h.ctx = drawn;
    let has = false;
    const s = hookScreen(() => useMoneyPlace(has, place));
    await soon();
    has = true;
    s.again();
    await soon();
    expect(s.now()).toBe(where);
  });

  it('the words of a row stay while the page is open, and change with the next visit', async () => {
    let v = 'gym';
    h.ctx = { ...drawn, open: false };
    const row = hookScreen(() => useGateValue(v));
    const draw = async (open: boolean): Promise<void> => {
      h.ctx = { ...drawn, open };
      row.again();
      await soon();
    };
    await draw(true);
    v = 'both';
    await draw(true);
    expect(row.now()).toBe('gym');
    await draw(false);
    await draw(true);
    expect(row.now()).toBe('both');
  });
});

describe('the card uses them', () => {
  const read = (f: string): string => readFileSync(path.resolve(__dirname, '../../src/shop', f), 'utf8');
  it('the page does not wait when the place is known, and without internet the words stand in the place', () => {
    const c = read('MembershipCard.tsx');
    expect(c).toMatch(/if \(keptOk\.planRoom > 0 && !keptOk\.answer\.pass\) setPlanRoom\(keptOk\.planRoom\);\s*else setMoneyAsked\(true\);/);
    expect(c).not.toMatch(/if \(noSignal\) setPlanRoom/);
    expect(c).toMatch(/<PlanRoom height=\{planRoom\} words=\{place\.ageLine === 'inButtons' \? ageWords : null\} \/>/);
    expect(c).toMatch(/buttonsKept: planRoom > 0,/);
    expect(c).toMatch(/shownKind === 'kept' && shown\.answer\.ok && planRoom > 0 \? <PlanRoom/);
  });
  it('no second card has the title "My membership"', () => {
    expect(read('gymLate.tsx')).not.toMatch(/>\s*My membership\s*</);
  });
  it('"Message your gym" says what it said when the page was drawn', () => {
    expect(read('GymTalkRow.tsx')).toMatch(/useGateValue\(sides, sides\.length === 0\)/);
  });
});

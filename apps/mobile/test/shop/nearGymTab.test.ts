/**
 * R-1208 (F221) task 3.16, design D8: the row "Check in" of the Gym tab. A gym that checks this member in by location has
 * no such row; every other person and gym has it. The answer is taken when the tab opens and is kept until it is opened
 * again. Drawn for real (test/helpers/draw.ts) inside the real GymReadyGate, with a pretend clock and a made-up gym.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ opened: new Set<() => void>() }));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart({}));
vi.mock('expo-router', async () => {
  const { useEffect, useState } = await import('react');
  return {
    // The tab is in front when it is drawn; `reopen()` = the member goes to another tab and comes back.
    useFocusEffect: (f: () => void | (() => void)) => {
      const [visit, setVisit] = useState(0);
      useEffect(() => {
        const again = (): void => setVisit((n) => n + 1);
        h.opened.add(again);
        return () => void h.opened.delete(again);
      }, []);
      useEffect(() => f(), [f, visit]);
    },
  };
});
vi.mock('@/shop/nearCheckInRun', async () => ({ useNearCheckIn: await (await import('../helpers/draw')).storePart({}) }));

import { GYM_READY_CAP_MS, GYM_READY_KEYS } from '@/shop/gymReady';
import { GymReadyGate, ReportReady } from '@/shop/gymSectionReady';
import { useNearCheckIn } from '@/shop/nearCheckInRun';
import { NotByLocation } from '@/shop/NotByLocation';

import { draw, phone, type Drawn } from '../helpers/draw';

const near = useNearCheckIn as unknown as { setState: (p: object) => void };
const SPOT = [{ code: 'AB23CD', gymName: 'Iron Temple', lat: 19.076, lng: 72.8777 }];
const MEMBER = { spots: SPOT, under18: false, demo: false, memberId: 'm1', account: 'a1', owner: { memberId: 'm1', account: 'a1' }, ask: null, known: true };
let page: Drawn | null = null;

/** The Gym part: the eight other parts have their answer already. */
function tab(): Drawn {
  const others = GYM_READY_KEYS.filter((k) => k !== 'check-in').map((part) => createElement(ReportReady, { key: part, part, ready: true }));
  page = draw(
    createElement(GymReadyGate, { gymCode: 'AB23CD' } as never, ...others, createElement(NotByLocation, null, createElement('View', { testID: 'the-row' }))),
  );
  return page;
}
const row = (): boolean => page?.has('the-row') === true;
const waits = (): boolean => page?.has('gym-section-loading') === true;
async function later(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await page?.settle();
}
async function reopen(): Promise<void> {
  for (const f of [...h.opened]) f();
  await later(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse('2026-12-28T18:00:00+05:30'));
  phone.reset();
  near.setState(MEMBER);
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.useRealTimers();
});

describe('a gym with check-in by location', () => {
  it.each([
    ['never asked', {}],
    ['allowed', { ask: { day: '2026-12-20', yesDay: '2026-12-27', again: false }, phone: 'exact', locationOn: true }],
    ['said no', { ask: { day: '2026-12-20', yesDay: null, again: false }, phone: 'no', locationOn: true }],
    ['location is off on the phone', { ask: { day: '2026-12-20', yesDay: '2026-12-27', again: false }, phone: 'exact', locationOn: false }],
  ])('no "Check in": %s', async (_name, change) => {
    near.setState(change);
    tab();
    await later(0);
    expect(row()).toBe(false);
    expect(waits()).toBe(false);
  });
});

describe('everybody else has "Check in"', () => {
  it.each([
    ['the gym has no spot', { spots: [] }],
    ['under 18', { under18: true }],
    ['sample data', { demo: true }],
    ['nobody is signed in', { account: null }],
    ['another person is signed in', { account: 'a2' }],
    ['the gym link is of another member', { owner: { memberId: 'm9', account: 'a1' } }],
    ['the gym link is of nobody yet', { owner: null }],
  ])('%s', async (_name, change) => {
    near.setState(change);
    tab();
    await later(0);
    expect(row()).toBe(true);
    expect(waits()).toBe(false);
  });
});

describe('the row never comes and goes', () => {
  it('the app does not know yet: the tab waits, and then shows all at once', async () => {
    near.setState({ known: false, spots: [] });
    tab();
    await later(1_000);
    expect([row(), waits()]).toEqual([false, true]);
    near.setState({ known: true, spots: SPOT });
    await later(0);
    expect([row(), waits()]).toEqual([false, false]);
  });
  it('no answer until the limit of the page: "Check in" is there, and it stays when the answer comes', async () => {
    near.setState({ known: false, spots: [] });
    tab();
    await later(GYM_READY_CAP_MS - 1);
    expect([row(), waits()]).toEqual([false, true]);
    await later(1);
    expect([row(), waits()]).toEqual([true, false]);
    near.setState({ known: true, spots: SPOT });
    await later(10_000);
    expect(row()).toBe(true);
    await reopen();
    expect(row()).toBe(false);
  });
  it('the gym turns it on, or off, while the tab is open: the change comes with the next opening', async () => {
    near.setState({ spots: [] });
    tab();
    await later(0);
    near.setState({ spots: SPOT });
    await later(5_000);
    expect(row()).toBe(true);
    await reopen();
    expect(row()).toBe(false);
    near.setState({ spots: [] });
    await later(5_000);
    expect(row()).toBe(false);
    await reopen();
    expect(row()).toBe(true);
  });
});

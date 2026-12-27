/**
 * R-1208 (F221) tasks 3.17 and 3.17b, design D8: the QR offer on the summary page, drawn for real (test/helpers/draw.ts)
 * with a pretend clock. The card, its words, the reason to check in by hand and the once-a-day rule are the real ones; the
 * phone, the gym's server and the member's kept offer are made up.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  went: [] as string[],
  /** The gym's answer about its challenge; 'never' = no answer comes. */
  board: null as { measure: string; endsOn: string } | null | 'never',
  asked: 0,
  kept: null as unknown,
  consent: null as unknown,
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart({}));
vi.mock('react-native-reanimated', async () => ({
  ...(await import('../helpers/draw')).motionPart(),
  useSharedValue: (value: number) => ({ value }),
  useAnimatedStyle: (f: () => object) => f(),
  withTiming: (v: number) => v,
}));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: (to: string) => void h.went.push(to) }) }));
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/ui/useReduceMotion', () => ({ useReduceMotion: () => false }));
vi.mock('@/shop/gymStore', async () => ({ useGymShop: await (await import('../helpers/draw')).storePart({ link: { memberKey: 'k1' } }) }));
vi.mock('@/shop/leaderboardSync', () => {
  let kept: object | null = null;
  return {
    forgetBoard: () => void (kept = null),
    peekChallenge: () => kept,
    readBoard: async () => {
      h.asked += 1;
      if (h.board === 'never') return new Promise(() => undefined);
      kept = { memberKey: 'k1', at: Date.now(), challenge: h.board };
      return { kind: 'board' };
    },
  };
});
vi.mock('@/shop/offerActions', () => ({ readKeptOffer: async () => h.kept, readConsent: async () => h.consent }));
vi.mock('@/shop/offer', async (real) => ({ ...(await real<object>()), mayShareDates: (consent: unknown) => consent === 'yes' }));
vi.mock('@/shop/nearCheckInRun', async () => {
  const store = (await (await import('../helpers/draw')).storePart({})) as { setState: (p: object) => void; getState: () => { offer: object | null } };
  return {
    useNearCheckIn: store,
    noteNearSaid: () => void h.went.push('said'),
    allowNear: async () => void h.went.push('allow'),
  };
});

import * as board from '@/shop/leaderboardSync';
import type { OfferKind } from '@/shop/nearCheckIn';
import { useNearCheckIn } from '@/shop/nearCheckInRun';
import { NearScanOffer } from '@/shop/NearScanOffer';

import { draw, phone, type Drawn } from '../helpers/draw';

const near = useNearCheckIn as unknown as { setState: (p: object) => void };
const START = Date.parse('2026-12-28T18:00:00+05:30');
const SCAN = 'At the gym? Scan the QR to check in.';
const DESK = 'At the gym? For your workout offer, check in at the desk.';
const gymOffer = (countAppCheckins: boolean): unknown => ({ at: Date.now(), answer: { offer: { countAppCheckins }, me: { windowEndsOn: '2027-01-20' } } });
let page: Drawn | null = null;

async function later(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await page?.settle();
}
async function show(kind: OfferKind, startedAt = START): Promise<Drawn> {
  near.setState({ offer: { startedAt: START, kind } });
  page = draw(createElement(NearScanOffer, { startedAt }));
  await later(0);
  return page;
}
const has = (id: string): boolean => page?.has(id) === true;
const tap = (id: string): void => (page?.byId(id).onPress as () => void)();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START + 60 * 60_000);
  phone.reset();
  (board as unknown as { forgetBoard: () => void }).forgetBoard();
  Object.assign(h, { went: [], board: null, asked: 0, kept: null, consent: null });
  near.setState({
    spots: [{ code: 'AB23CD', gymName: 'Iron Temple', lat: 19.076, lng: 72.8777 }],
    under18: false,
    demo: false,
    memberId: 'm1',
    account: 'a1',
    owner: { memberId: 'm1', account: 'a1' },
    offer: null,
  });
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.useRealTimers();
});

describe('each reason has its words and its buttons', () => {
  it.each([
    ['not-asked', SCAN, ['Scan QR']],
    ['far', SCAN, ['Scan QR']],
    ['not-found', `We could not find your location. ${SCAN}`, ['Scan QR']],
    ['rough', `Your phone shares only a rough location, so we cannot see that you are at the gym. Scan the QR to check in, or turn on precise location in the phone settings.`, ['Scan QR', 'Open settings']],
    ['refused', 'At the gym? Scan the QR, so your visit counts. Or allow location, and your visit is saved with your workout.', ['Scan QR', 'Allow location']],
    ['location-off', 'Location is off on this phone. At the gym? Scan the QR, so your visit counts.', ['Scan QR']],
    ['allowed', `Location is on. Your next workout at Iron Temple counts when you save it. At the gym now? ${SCAN.slice(12)}`, ['Scan QR']],
  ] as const)('%s', async (kind, text, buttons) => {
    const p = await show(kind);
    expect(p.words()).toEqual([text, ...buttons]);
    expect(h.went).toEqual(['said']);
  });
});

describe('why to check in by hand (his words of 27 December, 09:16)', () => {
  const VISITS = { measure: 'checkins', endsOn: '2027-01-10' };
  it.each([
    ['refused', 'MettleUp cannot see your location.'],
    ['location-off', 'Location is off on this phone.'],
  ] as const)('%s: the challenge, the offer, and neither', async (kind, first) => {
    h.board = VISITS;
    expect((await show(kind)).words()[0]).toBe(`${first} To take part in your gym's challenge, check in by hand: scan the QR at your gym.`);
    page?.unmount();
    (board as unknown as { forgetBoard: () => void }).forgetBoard();
    Object.assign(h, { board: { ...VISITS, measure: 'workouts' }, kept: gymOffer(true), consent: 'yes' });
    expect((await show(kind)).words()[0]).toBe(`${first} For your gym's workout offer, check in by hand: scan the QR at your gym.`);
    page?.unmount();
    h.consent = null;
    expect((await show(kind)).words()[0]).not.toContain('by hand');
  });
  it('the gym gives no answer: after 1.5 seconds the card is there with what is known', async () => {
    h.board = 'never';
    await show('refused');
    await later(1_499);
    expect(has('near-offer')).toBe(false);
    await later(1);
    expect(has('near-offer')).toBe(true);
    expect(page?.words()[0]).not.toContain('challenge');
  });
  it('the other kinds do not ask the gym', async () => {
    await show('not-found');
    expect(h.asked).toBe(0);
  });
  it.each([
    ['refused', ['Allow location']],
    ['rough', ['Open settings']],
    ['not-found', []],
  ] as const)('an offer that counts only the desk: no "Scan QR" (%s)', async (kind, buttons) => {
    Object.assign(h, { board: VISITS, kept: gymOffer(false), consent: 'yes' });
    expect((await show(kind)).words()).toEqual([DESK, ...buttons]);
  });
});

describe('the buttons', () => {
  it('a tap in the first half second does nothing; then "Scan QR" opens the scanner', async () => {
    await show('refused');
    tap('near-offer-scan');
    await later(499);
    tap('near-offer-allow');
    expect(h.went).toEqual(['said']);
    await later(1);
    tap('near-offer-scan');
    expect(h.went).toEqual(['said', '/scan']);
  });
  it('"Allow location": two fast taps ask the phone once; then the words change in the same card', async () => {
    await show('refused');
    await later(500);
    tap('near-offer-allow');
    tap('near-offer-allow');
    expect(h.went).toEqual(['said', 'allow']);
    near.setState({ offer: { startedAt: START, kind: 'allowed' } });
    await later(0);
    expect(page?.words()[0]).toContain('Location is on. Your next workout at Iron Temple counts');
    expect(has('near-offer-allow')).toBe(false);
    // Shown once: it is the same card.
    expect(h.went).toEqual(['said', 'allow']);
  });
  it('"Open settings" opens the settings of the phone', async () => {
    await show('rough');
    await later(500);
    tap('near-offer-settings');
    expect(phone.opened).toEqual(['settings']);
  });
});

describe('nothing shows', () => {
  it('after the scan the card goes', async () => {
    await show('not-found');
    expect(has('near-offer')).toBe(true);
    near.setState({ offer: null });
    await later(0);
    expect(has('near-offer')).toBe(false);
  });
  it('an old workout opened again', async () => {
    await show('not-found', START - 86_400_000);
    expect(has('near-offer')).toBe(false);
    expect(h.went).toEqual([]);
  });
  it.each([
    ['under 18', { under18: true }],
    ['sample data', { demo: true }],
    ['nobody is signed in', { account: null }],
    ['another person is signed in', { account: 'a2' }],
  ])('%s', async (_name, change) => {
    near.setState(change);
    await show('not-asked');
    expect(has('near-offer')).toBe(false);
    expect(h.went).toEqual([]);
  });
});

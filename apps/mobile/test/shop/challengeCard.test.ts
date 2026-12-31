/**
 * F153 Gym feed, task 3.1: the challenge card in "My gym" with the gym's real answer. Drawn for real with the real
 * leaderboardSync.ts, the real sending rules and the real GymReadyGate; only the server and the phone are pretend.
 * Serves "running challenge", "no challenge", "challenge and switch are apart", "challenge without internet",
 * "still works: the monthly challenge".
 */
import { createElement as el } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Answer = { ok: boolean; data?: unknown; missing?: true; error?: { kind: string } };
const h = vi.hoisted(() => ({
  pack: true,
  calls: [] as string[],
  board: (() => ({ ok: false, error: { kind: 'offline' } })) as () => unknown,
  push: (() => ({ ok: true, data: true })) as () => unknown,
}));

vi.mock('react-native', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('expo-router', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('@react-native-async-storage/async-storage', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('@/components/ui', async () => (await import('../helpers/feedParts')).feedKit());
vi.mock('@/lib/useUnits', () => ({ useUnits: () => 'metric' }));
vi.mock('@forgeai/theme', async (real) => ({ ...(await real<object>()), hasFeature: () => h.pack }));
vi.mock('@/shop/gymApi', () => ({
  apiBoard: async () => {
    h.calls.push('read');
    return h.board();
  },
  apiBoardPush: async () => {
    h.calls.push('send');
    return h.push();
  },
}));
vi.mock('@/tracker/services/volumeService', () => ({ getLiftedTotalsBetween: async (_: string, to: string) => [{ sessionId: 's1', dateISO: to, liftedKg: 2400, sets: 9 }] }));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => false }));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => null }));

import { addDays, todayISO } from '@/lib/date';
import { ChallengeCard } from '@/shop/ChallengeCard';
import { NO_FEED, useFeedNow } from '@/shop/feed/feedNow';
import { GYM_READY_KEYS } from '@/shop/gymReady';
import { GymReadyGate, ReportReady } from '@/shop/gymSectionReady';
import { useGymShop } from '@/shop/gymStore';
import { boardFromRow } from '@/shop/leaderboard';
import { resetBoardSyncForTests } from '@/shop/leaderboardSync';
import { setUnder18Hold } from '@/shop/termsReask';

import { draw, type Drawn } from '../helpers/draw';

const NOW = Date.parse('2026-12-28T18:00:00+05:30');
const HIT = 'You hit the goal: 7 free days. Show this screen at the desk.';
let n = 0;
/** A new membership for each test: "at most every 10 minutes" counts for one membership. */
const newLink = () => {
  n += 1;
  return { memberKey: String(n).padStart(48, 'k'), memberId: `m${n}`, gymId: 'g1', gymName: 'Iron House', joinCode: 'IRON01', name: 'Meera' };
};
const says = (c: object | null): Answer => ({
  ok: true,
  data: boardFromRow({ ok: true, gymName: 'Iron House', challenge: c && { id: 'c1', title: '16 workouts in December', measure: 'workouts', goal: 16, startsOn: '2026-12-01', endsOn: '2026-12-31', prizeDays: 7, myValue: 12, ...c } }),
});
const NO_NET: Answer = { ok: false, error: { kind: 'offline' } };
const words = (p: Drawn): string => p.words().join('|');

let page: Drawn | null = null;
let link = newLink();
async function open(props: object = {}): Promise<Drawn> {
  page = draw(el(ChallengeCard, { link, ...props } as never));
  await page.settle();
  return page;
}
async function later(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await page?.settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  resetBoardSyncForTests();
  setUnder18Hold(false);
  Object.assign(h, { pack: true, calls: [], board: () => says({}), push: () => ({ ok: true, data: true }) });
  link = newLink();
  useGymShop.setState({ link });
  useFeedNow.setState(NO_FEED);
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.useRealTimers();
});

describe('the challenge card', () => {
  it('a challenge that runs: title, progress and end; the phone sends its numbers, then reads once more', async () => {
    let read = 0;
    h.board = () => says({ myValue: (read += 1) === 1 ? 12 : 13 });
    expect(words(await open())).toBe('16 workouts in December|13 of 16 workouts · ends 31 Dec');
    expect([...h.calls].sort()).toEqual(['read', 'read', 'send']);
  });

  it('opened again within 10 minutes: read, not sent again; the answer in memory stands at once', async () => {
    (await open()).unmount();
    h.calls = [];
    page = draw(el(ChallengeCard, { link } as never));
    expect(words(page)).toContain('16 workouts in December');
    await page.settle();
    expect(h.calls).toEqual(['read']);
  });

  it('a pull to refresh asks again', async () => {
    const p = await open();
    h.calls = [];
    h.board = () => says({ myValue: 14 });
    await p.redraw(el(ChallengeCard, { link, refreshKey: 1 } as never));
    expect(h.calls).toEqual(['read']);
    expect(words(p)).toContain('14 of 16 workouts');
  });

  it('the goal is reached: the free days and the desk', async () => {
    h.board = () => says({ myValue: 16, hit: true });
    expect(words(await open())).toBe(`16 workouts in December|16 of 16 workouts · ends 31 Dec|${HIT}`);
  });

  it('a kg challenge says what counts while it runs; a challenge that counts visits shows visits', async () => {
    h.board = () => says({ measure: 'kg', goal: 60_000, myValue: 41_200 });
    const p = await open();
    expect(words(p)).toMatch(/41,200 of 60,000 kg · ends 31 Dec\|Your number here counts the weight on the bar/);
    h.board = () => says({ measure: 'checkins', goal: 12, myValue: 5 });
    await p.redraw(el(ChallengeCard, { link, refreshKey: 1 } as never));
    expect(words(p)).toBe('16 workouts in December|5 of 12 visits · ends 31 Dec');
  });

  it('ended 7 days ago: still there, with the prize; ended 8 days ago: gone', async () => {
    h.board = () => says({ startsOn: '2026-11-01', endsOn: addDays(todayISO(), -7), myValue: 16 });
    const p = await open();
    expect(words(p)).toBe(`16 workouts in December|16 of 16 workouts · Ended 21 Dec|${HIT}`);
    h.board = () => says({ startsOn: '2026-11-01', endsOn: addDays(todayISO(), -8), myValue: 16 });
    await p.redraw(el(ChallengeCard, { link, refreshKey: 1 } as never));
    expect(words(p)).toBe('');
  });

  it('no challenge, or a gym server without the leaderboard: nothing on the page', async () => {
    h.board = () => says(null);
    expect(words(await open())).toBe('');
    page?.unmount();
    h.board = () => ({ ok: false, missing: true });
    expect(words(await open())).toBe('');
  });

  it('no internet: the answer in memory; without one no card', async () => {
    h.board = () => NO_NET;
    h.push = () => NO_NET;
    expect(words(await open())).toBe('');
    page?.unmount();
    h.board = () => says({});
    await open();
    page?.unmount();
    h.board = () => NO_NET;
    expect(words(await open())).toContain('12 of 16 workouts');
  });

  it('another gym never shows the challenge of the one before', async () => {
    (await open()).unmount();
    h.board = () => NO_NET;
    link = newLink();
    useGymShop.setState({ link });
    expect(words(await open())).toBe('');
  });

  it('a gym without the ranking pack: no card and no call', async () => {
    h.pack = false;
    expect(words(await open())).toBe('');
    expect(h.calls).toEqual([]);
  });

  it.each([
    ['the switch is off', { kind: 'off' }],
    ['a number that is not verified', { kind: 'closed', why: 'not_verified' }],
    ['the gym switched the feed off', { kind: 'closed', why: 'gym_off' }],
    ['no answer of the feed yet', null],
  ])('%s: the same card', async (_, view) => {
    useFeedNow.setState({ view: view as never });
    expect(words(await open())).toBe('16 workouts in December|12 of 16 workouts · ends 31 Dec');
  });

  it('the made-up answer of the test pictures: its own challenge, and nothing real is asked or sent', async () => {
    const made = (says({ title: 'Made up' }).data as { challenge: never }).challenge;
    useFeedNow.setState({ sample: true, challenge: made });
    expect(words(await open())).toContain('Made up');
    expect(h.calls).toEqual([]);
  });
});

describe('the Gym part waits for it', () => {
  const waits = (): boolean => page?.has('gym-section-loading') === true;
  async function gate(): Promise<void> {
    const others = GYM_READY_KEYS.filter((k) => k !== 'challenge').map((part) => el(ReportReady, { key: part, part, ready: true }));
    page = draw(el(GymReadyGate, { gymCode: 'IRON01' } as never, ...others, el(ChallengeCard, { link } as never)));
    await page.settle();
  }

  it('until its first answer, also when that is "no challenge" or a fault', async () => {
    for (const a of [says({}), says(null), NO_NET]) {
      resetBoardSyncForTests();
      let go = (_: unknown): void => undefined;
      h.board = () => new Promise((r) => { go = r; });
      await gate();
      expect(waits()).toBe(true);
      h.board = () => a;
      go(a);
      await later(0);
      expect(waits()).toBe(false);
      page?.unmount();
    }
  });

  it('at most 4 seconds; the card comes later in its own place', async () => {
    let go = (_: unknown): void => undefined;
    h.board = () => new Promise((r) => { go = r; });
    await gate();
    await later(3900);
    expect(waits()).toBe(true);
    await later(200);
    expect(waits()).toBe(false);
    go(says({}));
    await later(0);
    expect(words(page!)).toContain('16 workouts in December');
  });

  it('not at all with an answer in memory, or without the ranking pack', async () => {
    await open();
    page?.unmount();
    h.board = () => new Promise(() => undefined);
    await gate();
    expect(waits()).toBe(false);
    page?.unmount();
    h.pack = false;
    resetBoardSyncForTests();
    await gate();
    expect(waits()).toBe(false);
  });
});

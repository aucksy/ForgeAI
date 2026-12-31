/**
 * R-133: reading the board (src/shop/leaderboardSync.ts): hidden only when the server has no
 * leaderboard, the last answer kept on any other failure, and boardIsLive() for Settings.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined } }));

let answer: unknown = null;
let calls = 0;
let totalsFail = false;
const pushed: unknown[] = [];
vi.mock('@/shop/gymApi', () => ({
  apiBoard: async () => {
    calls += 1;
    if (answer instanceof Error) throw answer;
    return answer;
  },
  apiBoardPush: async (_key: string, days: unknown) => {
    pushed.push(days);
    return { ok: true, data: true };
  },
}));
// R-1157: the leaderboard shows the kg you lift, so the day totals come from getLiftedTotalsBetween only.
vi.mock('@/tracker/services/volumeService', () => ({
  getLiftedTotalsBetween: async (_from: string, to: string) => {
    if (totalsFail) throw new Error('the phone could not read the workouts');
    return [{ sessionId: 's1', dateISO: to, liftedKg: 2400, sets: 9 }];
  },
  getSessionTotalsBetween: async () => {
    throw new Error("the member's own totals are not for the leaderboard");
  },
}));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => false }));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => null }));

import { todayISO } from '@/lib/date';
import { useGymShop } from '@/shop/gymStore';
import { boardFromRow } from '@/shop/leaderboard';
import { boardIsLive, ensureBoardRead, onBoardLiveChange, peekBoard, pushBoard, readBoard, resetBoardSyncForTests } from '@/shop/leaderboardSync';
import { setUnder18Hold } from '@/shop/termsReask';

const LINK = { memberKey: 'k'.repeat(48), memberId: 'm1', gymId: 'g1', gymName: 'Iron Temple Fitness', joinCode: 'IRON01', name: 'Asha' };
const BOARD = boardFromRow({ ok: true, gymName: 'Iron Temple', workouts: { top: [{ rank: 1, name: 'A member', value: 3, me: true }], me: { rank: 1, value: 3 } } })!;

describe('reading the board', () => {
  beforeEach(() => {
    resetBoardSyncForTests();
    calls = 0;
    answer = { ok: true, data: BOARD };
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  it('an answer is shown, held for the next visit, and makes the board live', async () => {
    expect(boardIsLive()).toBe(false);
    expect(await readBoard(LINK)).toEqual({ kind: 'board', board: BOARD });
    expect(boardIsLive()).toBe(true);
    expect(peekBoard(LINK)).toBe(BOARD);
  });

  it('offline, a server error or an answer that is not one: keep what is held, hide nothing', async () => {
    await readBoard(LINK);
    for (const bad of [
      { ok: false, error: { kind: 'offline' } },
      { ok: false, error: { kind: 'timeout' } },
      { ok: false, error: { kind: 'other' } },
      { ok: false, error: { kind: 'BUSY' } },
      new Error('boom'),
    ]) {
      answer = bad;
      expect(await readBoard(LINK)).toEqual({ kind: 'keep' });
      expect(peekBoard(LINK)).toBe(BOARD);
      expect(boardIsLive()).toBe(true);
    }
  });

  it('a server without the leaderboard: hidden, not live, never asked again this run', async () => {
    answer = { ok: false, missing: true };
    expect(await readBoard(LINK)).toEqual({ kind: 'hidden' });
    expect(boardIsLive()).toBe(false);
    expect(peekBoard(LINK)).toBeNull();
    expect(calls).toBe(1);
    answer = { ok: true, data: BOARD };
    expect(await readBoard(LINK)).toEqual({ kind: 'hidden' });
    expect(calls).toBe(1);
  });

  it('never read, or failing before any answer: not live', async () => {
    answer = { ok: false, error: { kind: 'other' } };
    expect(await readBoard(LINK)).toEqual({ kind: 'keep' });
    expect(boardIsLive()).toBe(false);
  });

  it('R-1302: Settings hears how the first question ended: no answer, a member the gym does not know, no leaderboard, or nothing when it is live', async () => {
    answer = { ok: false, error: { kind: 'offline' } };
    expect(await ensureBoardRead(LINK)).toEqual({ kind: 'keep' });
    answer = { ok: false, error: { kind: 'other' } };
    expect(await ensureBoardRead(LINK)).toEqual({ kind: 'keep' });
    answer = { ok: false, error: { kind: 'BAD_KEY' } };
    expect(await ensureBoardRead(LINK)).toEqual({ kind: 'keep', keyGone: true });
    answer = { ok: true, data: BOARD };
    expect(await ensureBoardRead(LINK)).toEqual({ kind: 'board', board: BOARD });
    expect(await ensureBoardRead(LINK)).toBeNull();
    resetBoardSyncForTests();
    answer = { ok: false, missing: true };
    expect(await ensureBoardRead(LINK)).toEqual({ kind: 'hidden' });
  });

  it('listeners hear when it goes live; Settings opened first asks once, and not again when live', async () => {
    let heard = 0;
    const stop = onBoardLiveChange(() => {
      heard += 1;
    });
    await ensureBoardRead(LINK);
    expect(boardIsLive()).toBe(true);
    expect(heard).toBe(1);
    await ensureBoardRead(LINK);
    expect(calls).toBe(1);
    stop();
  });
});

describe('sending the day totals (R-1157)', () => {
  beforeEach(() => {
    pushed.length = 0;
    totalsFail = false;
    // The app starts on hold until it has read that the member is not under 18.
    setUnder18Hold(false);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('with no gym nothing is sent', async () => {
    useGymShop.setState({ link: null });
    expect(await pushBoard('workout')).toBe('no-gym');
    expect(pushed).toEqual([]);
  });

  it('a saved workout sends the kg that the member lifted', async () => {
    useGymShop.setState({ link: LINK });
    expect(await pushBoard('workout')).toBe('sent');
    expect(pushed).toEqual([[{ d: todayISO(), w: 1, kg: 2400 }]]);
    useGymShop.setState({ link: null });
  });

  it('the phone cannot read the workouts: nothing is sent, not 0 kg', async () => {
    useGymShop.setState({ link: LINK });
    totalsFail = true;
    expect(await pushBoard('workout')).toBe('failed');
    expect(pushed).toEqual([]);
    useGymShop.setState({ link: null });
  });
});

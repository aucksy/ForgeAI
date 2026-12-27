/**
 * R-917 (release phone run 47600289002, part ue, 6 Dec 2026): after "Erase everything" the app opened "Verify your
 * gym membership" for the gym the member had joined, not the fresh welcome. The gym-first state in memory (the
 * joined gym, the Play code, the number, the WhatsApp check) and the pending invite and check-in codes outlived the
 * erase. Main chat decision (6 Dec): "Erase everything must leave no gym, no gym code, no pending verify step; only
 * the referrer read mark may stay". Leave gym forgets the verify step too.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', async () => (await import('./eraseFakes')).fakeNative);
vi.mock('expo-notifications', async () => (await import('./eraseFakes')).fakeNative);
vi.mock('expo-file-system/legacy', async () => (await import('./eraseFakes')).fakeNative);
vi.mock('@/lib/keys', () => ({
  setOpenAiKey: async () => undefined,
  setAnthropicKey: async () => undefined,
  setGroqKey: async () => undefined,
}));
vi.mock('@/shop/pendingLeave', () => ({
  LEAVE_PENDING_STORAGE_KEY: 'forgeai-gym-leave-pending',
  leaveOnServer: async () => true,
}));
vi.mock('@/shop/gymReminders', () => ({ forgetGymReminders: async () => undefined }));
vi.mock('@/tracker/services/trainerVideos', () => ({ forgetTrainerVideos: async () => undefined }));
vi.mock('@/shop/gymApi', () => ({ apiClaimPhone: async () => null, apiFindGyms: async () => null, apiMembership: async () => null }));
// The unit lane has no native modules: expo-constants (through phoneSignInApi) pulls expo-modules-core, which
// needs the native EventEmitter (CI 47615873484). Stub the native edges; the gym-first store stays real.
// A kept link starts the outbox; its senders are not part of this file.
vi.mock('@/lib/outboxSenders', () => ({ startOutbox: () => undefined }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
const straight = vi.hoisted(() => ({ now: { gymName: null, needsSteps: null, saveFailed: null } as Record<string, unknown> }));
vi.mock('@/onboarding/phoneSignInApi', () => ({
  finishStraightIn: async () => 'in',
  useStraightIn: { getState: () => straight.now, setState: (p: Record<string, unknown>) => void Object.assign(straight.now, p) },
}));
// R-967 (10 Dec 2026): react-native and AsyncStorage resolve to ONE stub file in this lane, so this mock replaces the
// AsyncStorage mock above; it carries the same fake storage, or every save vanished and "deleted" checks passed free.
vi.mock('react-native', async () => {
  const storage = (await import('./eraseFakes')).fakeNative;
  const fixed: Record<string, unknown> = {
    ...storage,
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    Linking: { openURL: async () => undefined, canOpenURL: async () => true },
    Platform: { OS: 'test', select: (o: Record<string, unknown>) => o.default },
  };
  const stub: unknown = new Proxy({}, {
    has: () => true,
    get(_t, k) {
      if (k === 'default') return stub;
      if (k === '__esModule') return true;
      if (k === 'then' || typeof k === 'symbol') return undefined;
      if (k in fixed) return fixed[k as string];
      return async () => null;
    },
  });
  return stub as Record<string, unknown>;
});

import { mem, resetFakes } from './eraseFakes';
import { eraseDeviceData } from '@/onboarding/eraseDevice';
import { forgetGymFirst, GYM_FIRST_KEY, noteJoined, resumeJoined, useGymFirst } from '@/onboarding/gymFirstApi';
import { closeReferrer, keepGymCodeFromPlay, REFERRER_DONE_KEY, type ReferrerDeps } from '@/shop/installReferrer';
import { keepLinksOver, peekPendingInvite, PENDING_LINK_STORAGE_KEY, pendingSaved, setPendingCheckIn, setPendingInvite, takePendingCheckIn, takePendingInvite } from '@/shop/pendingInvite';
import { forgetOwed, owedFor, oweWithProof } from '@/shop/gymLinkOwed';
import { useGymShop } from '@/shop/gymStore';

const JOINED = { code: 'B4DFD5', gymName: 'QA Test Gym', firstName: 'Asha' };

beforeEach(() => {
  resetFakes();
  forgetGymFirst();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('Erase everything forgets the gym-first join', () => {
  it('R-1291: "We could not save your setup" and an owed setup question: nothing stays behind for the next set-up', async () => {
    Object.assign(straight.now, { gymName: 'QA Test Gym', needsSteps: { firstName: 'Asha', gymName: 'QA Test Gym' }, saveFailed: { firstName: 'Asha', gymName: 'QA Test Gym', verified: true } });
    await eraseDeviceData();
    expect(straight.now).toEqual({ gymName: null, needsSteps: null, saveFailed: null });
  });
  it('no joined gym, no Play code, no number, and the welcome finds nothing to resume (the fresh welcome)', async () => {
    useGymShop.setState({ link: { memberKey: 'mk-1', joinCode: 'B4DFD5', gymName: 'QA Test Gym' } as never });
    noteJoined(JOINED);
    useGymFirst.setState({ playCode: 'B4DFD5', number: '98765 43210', landOnGym: true });
    await new Promise((r) => setTimeout(r, 0));
    expect(mem.has(GYM_FIRST_KEY)).toBe(true); // R-967: it was on the phone, so "gone" below proves the erase
    await eraseDeviceData();
    const s = useGymFirst.getState();
    expect(s.joined).toBeNull();
    expect(s.playCode).toBeNull();
    expect(s.number).toBe('');
    expect(s.landOnGym).toBe(false);
    expect(mem.has(GYM_FIRST_KEY)).toBe(false);
    expect(await resumeJoined()).toBeNull();
  });

  it('a gym code waiting from a link or poster goes too', async () => {
    setPendingInvite('B4DFD5');
    setPendingCheckIn('C0FFEE');
    await eraseDeviceData();
    expect(peekPendingInvite()).toBeNull();
    expect(takePendingCheckIn()).toBeNull();
  });
});

describe('join-one-journey A2, S23: Play and the waiting link after an erase', () => {
  const at = Date.now();
  /** Play still answers with the QR of this install (a tap one minute before it). */
  const play = (): { d: ReferrerDeps; kept: string[] } => {
    const kept: string[] = [];
    return {
      kept,
      d: {
        platform: 'android',
        read: null,
        readAnswer: async () => ({ answer: 'ok', referrer: 'gym=B4DFD5', installBeginMs: at - 60_000, clickMs: at - 120_000, firstInstallMs: at - 60_000 }),
        getItem: async (k) => mem.get(k) ?? null,
        setItem: async (k, v) => void mem.set(k, v),
        waiting: peekPendingInvite,
        keep: (c) => {
          kept.push(c);
          return true;
        },
        wait: async () => undefined,
      },
    };
  };

  it('an old Play answer after an erase in Settings never brings the gym back', async () => {
    await eraseDeviceData();
    await closeReferrer(); // DataCard.runErase, before the welcome shows (joinReferrerStep.test.ts pins the place)
    const p = play();
    expect(await keepGymCodeFromPlay(p.d)).toBeNull();
    expect(p.kept).toEqual([]);
  });

  it("an erase on the welcome keeps the QR's gym and writes no mark", async () => {
    setPendingInvite('B4DFD5');
    setPendingCheckIn('C0FFEE');
    await keepLinksOver(eraseDeviceData);
    expect(peekPendingInvite()).toBe('B4DFD5');
    expect(await pendingSaved()).toBe(true);
    expect(JSON.parse(mem.get(PENDING_LINK_STORAGE_KEY) ?? '{}')).toMatchObject({ invite: 'B4DFD5', checkIn: 'C0FFEE' });
    expect(mem.has(REFERRER_DONE_KEY)).toBe(false);
    takePendingInvite();
    takePendingCheckIn();
    // With no link waiting, Play is asked as on a new phone.
    await pendingSaved();
    await keepLinksOver(eraseDeviceData);
    const p = play();
    expect(await keepGymCodeFromPlay(p.d)).toBe('B4DFD5');
  });

  it('an erase that fails still gives the waiting link back', async () => {
    setPendingInvite('B4DFD5');
    await expect(keepLinksOver(async () => {
      setPendingInvite(null);
      throw new Error('disk');
    })).rejects.toThrow('disk');
    expect(takePendingInvite()).toBe('B4DFD5');
  });
});

describe('forgetGymFirst (also run by Leave gym)', () => {
  it('drops the join in memory and on the phone', async () => {
    noteJoined(JOINED);
    await new Promise((r) => setTimeout(r, 0));
    expect(mem.has(GYM_FIRST_KEY)).toBe(true); // R-967: saved first
    forgetGymFirst();
    expect(useGymFirst.getState().joined).toBeNull();
    await new Promise((r) => setTimeout(r, 0));
    expect(mem.has(GYM_FIRST_KEY)).toBe(false);
  });

  it('R-1140: a gym link that was still being tried again is not tried any more', () => {
    oweWithProof({ proof: 'p1', at: Date.now(), link: { memberId: 'm1', gymId: 'g1', memberKey: 'mk-1', joinCode: 'B4DFD5', gymName: 'QA Test Gym' } as never, person: null });
    try {
      expect(owedFor('m1')).toBe(true);
      forgetGymFirst();
      expect(owedFor('m1')).toBe(false);
    } finally {
      forgetOwed(); // its 15-minute timer never outlives the test
    }
  });
});

/**
 * R-632 slice 1: "Erase all data" clears every place the app keeps something on this phone, or keeps it for a
 * named reason (design note docs/designs/R-632.md, section 9).
 *
 *  - every saved key the app's source uses is gone after an erase, except the few kept on purpose;
 *  - the sign-in session key goes too (it has no app prefix), while another app's key stays;
 *  - the four workout settings stores go back to their first-install state;
 *  - the gym store is never reset by the settings step, so the gym is still told the member left;
 *  - the look is saved as "Automatic" (called "Same as phone" before R-704) (shown once the welcome screen is up: onboardingStore.test.ts).
 *
 */
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { scanSource } from '../backup/storageScan';

vi.mock('@react-native-async-storage/async-storage', async () => (await import('./eraseFakes')).fakeNative);
vi.mock('expo-notifications', async () => (await import('./eraseFakes')).fakeNative);
vi.mock('expo-file-system/legacy', async () => (await import('./eraseFakes')).fakeNative);

vi.mock('@/lib/keys', () => ({
  setOpenAiKey: async () => undefined,
  setAnthropicKey: async () => undefined,
  setGroqKey: async () => undefined,
}));
const gym = vi.hoisted(() => ({ left: [] as string[] }));
vi.mock('@/shop/pendingLeave', () => ({
  LEAVE_PENDING_STORAGE_KEY: 'forgeai-gym-leave-pending',
  leaveOnServer: async (key: string) => {
    gym.left.push(key);
    return true;
  },
}));
vi.mock('@/shop/gymReminders', () => ({ forgetGymReminders: async () => undefined }));
vi.mock('@/tracker/services/trainerVideos', () => ({ forgetTrainerVideos: async () => undefined }));
const look = vi.hoisted(() => ({ choices: [] as string[] }));
vi.mock('@/theme/lookChoice', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/theme/lookChoice')>()),
  writeLookChoice: (c: string) => void look.choices.push(c),
}));

import { mem, resetFakes } from './eraseFakes';
import { eraseDeviceData } from '@/onboarding/eraseDevice';
import { APP_KEY_PREFIX, KEPT_STORAGE_KEYS, PUSH_FORGET_KEY } from '@/onboarding/eraseList';
import { useGymShop } from '@/shop/gymStore';
import { useFolderOpen } from '@/tracker/store/folderOpenStore';
import { useMuscleTips } from '@/tracker/store/muscleTipsStore';
import { setAppleWatchNativeForTest } from '@/tracker/services/appleWatch/appleWatchNative';
import { usePlateSetup } from '@/tracker/store/plateSetupStore';
import { useRestAlertPrefs } from '@/tracker/store/restAlertPrefsStore';

/** Kept on purpose (design note section 9), each with its reason there. */
const KEPT = ['mettleup-member-plan', 'forgeai-gym-leave-pending', 'forgeai-widget-token', 'mettleup-push-forget', 'mettleup-erase-left', 'mettleup-qa-play-stand-in'];
/** The pop-up note goes too when the address was dropped (these tests have internet). */
const KEPT_AFTER = KEPT.filter((k) => k !== PUSH_FORGET_KEY);
const SESSION = ['sb-abcd-auth-token', 'sb-abcd-auth-token-code-verifier', 'sb-abcd-auth-token-user'];
const OTHER_APP = 'some-library-cache';

const scanned = [...scanSource(path.resolve(__dirname, '../../src')).storage.keys()];

beforeEach(() => {
  resetFakes();
  gym.left = [];
  look.choices = [];
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('every saved key', () => {
  it('is gone after an erase, except the ones kept on purpose; the sign-in session goes; another app keeps its key', async () => {
    for (const k of [...scanned, ...SESSION, OTHER_APP]) mem.set(k, '{"v":1}');
    await eraseDeviceData();
    const left = [...mem.keys()].sort();
    // Only kept keys and the other app's key remain (the plan note is written again by the gym step with the
    // free month's first day only, so it may be there even when the source scan did not seed it).
    expect(left.filter((k) => !KEPT_AFTER.includes(k))).toEqual([OTHER_APP]);
    for (const k of KEPT_AFTER.filter((x) => scanned.includes(x))) expect(left).toContain(k);
  });

  it('the test list and the app list agree on what is kept', () => {
    expect(Object.keys(KEPT_STORAGE_KEYS).sort()).toEqual([...KEPT].sort());
  });

  it('every key the app\'s source uses has an app prefix, so the last step finds it', () => {
    expect(scanned.length).toBeGreaterThan(20);
    expect(scanned.filter((k) => !APP_KEY_PREFIX.test(k))).toEqual([]);
  });
});

describe('the gym', () => {
  it('is still told the member left: the settings step never empties the gym store before the gym step', async () => {
    // In this test lane some gym clean-ups cannot load (no network library), so the gym step itself fails: the
    // gym must still be told, which is the point (a clean-up that throws never keeps the member's number there).
    useGymShop.setState({ link: { memberKey: 'mk-1' } as never });
    await eraseDeviceData();
    expect(gym.left).toEqual(['mk-1']);
    expect(useGymShop.getState().link).toBeNull();
  });
});

describe('R-1166: the Apple Watch link', () => {
  it('still works: erase or start over (no native part, no table: the step ends with no error)', async () => {
    setAppleWatchNativeForTest(null);
    expect(await eraseDeviceData()).not.toContain('apple-watch');
  });

  it('erase, then a late set of the old member: the inbox is emptied while the saved keys are still there', async () => {
    const seen: boolean[] = [];
    mem.set('forgeai-probe', '1');
    setAppleWatchNativeForTest({ clearAll: () => void seen.push(mem.has('forgeai-probe')) });
    const failed = await eraseDeviceData();
    setAppleWatchNativeForTest(null);
    expect(failed).not.toContain('apple-watch');
    expect(seen).toEqual([true]);
  });

  it('an inbox that could not be emptied is named, so the next start tries again', async () => {
    setAppleWatchNativeForTest({
      clearAll: () => {
        throw new Error('disk full');
      },
    });
    const failed = await eraseDeviceData();
    setAppleWatchNativeForTest(null);
    expect(failed).toContain('apple-watch');
  });
});

describe('the saved stores', () => {
  it('the four workout settings stores go back to their first-install state', async () => {
    type Store = { setState: (p: object) => void; getState: () => object };
    const stores = [useFolderOpen, usePlateSetup, useMuscleTips, useRestAlertPrefs] as unknown as Store[];
    for (const s of stores) s.setState({ probe: 1 });
    await eraseDeviceData();
    for (const s of stores) expect(s.getState()).not.toHaveProperty('probe');
  });

  it('the look is saved as "Automatic"', async () => {
    await eraseDeviceData();
    expect(look.choices).toEqual(['system']);
  });

  it('one reset that fails never leaves the ones after it untouched, and the step is still named', async () => {
    // R-680: the step is tried twice (the quiet retry), so it fails both times here.
    const broke = (): never => {
      throw new Error('store broke');
    };
    const spy = vi.spyOn(useFolderOpen, 'setState').mockImplementationOnce(broke).mockImplementationOnce(broke);
    usePlateSetup.setState({ probe: 1 } as never);
    const failed = await eraseDeviceData();
    spy.mockRestore();
    expect(usePlateSetup.getState()).not.toHaveProperty('probe');
    expect(new Set(look.choices)).toEqual(new Set(['system']));
    expect(failed).toContain('settings');
  });

  it('R-680: a reset that fails once is tried again quietly, and nothing is named', async () => {
    const spy = vi.spyOn(useFolderOpen, 'setState').mockImplementationOnce(() => {
      throw new Error('store broke once');
    });
    const failed = await eraseDeviceData();
    spy.mockRestore();
    expect(failed).not.toContain('settings');
    expect(new Set(look.choices)).toEqual(new Set(['system']));
  });
});

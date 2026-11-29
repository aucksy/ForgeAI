/**
 * R-632 slice 1: "Erase all data" clears every place the app keeps something on this phone, or keeps it for a
 * named reason (design note docs/designs/R-632.md, section 9).
 *
 *  - every saved key the app's source uses is gone after an erase, except the few kept on purpose;
 *  - the sign-in session key goes too (it has no app prefix), while another app's key stays;
 *  - the four workout settings stores go back to their first-install state;
 *  - the gym store is never reset by the settings step, so the gym is still told the member left;
 *  - the look goes back to "Same as phone" at once.
 *
 * G3 (tests first): the ones not built yet are `it.failing`; G4 turns them into `it`.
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
vi.mock('@/theme/appearance', () => ({
  setLookChoice: (c: string) => void look.choices.push(c),
}));

import { mem, resetFakes } from './eraseFakes';
import { eraseDeviceData } from '@/onboarding/eraseDevice';
import { useFolderOpen } from '@/tracker/store/folderOpenStore';
import { useMuscleTips } from '@/tracker/store/muscleTipsStore';
import { usePlateSetup } from '@/tracker/store/plateSetupStore';
import { useRestAlertPrefs } from '@/tracker/store/restAlertPrefsStore';

/** Kept on purpose (design note section 9), each with its reason there. */
const KEPT = ['mettleup-member-plan', 'forgeai-gym-leave-pending', 'forgeai-widget-token', 'mettleup-push-forget'];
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
  it.failing('is gone after an erase, except the ones kept on purpose; the sign-in session goes; another app keeps its key', async () => {
    for (const k of [...scanned, ...SESSION, OTHER_APP]) mem.set(k, '{"v":1}');
    await eraseDeviceData();
    const left = [...mem.keys()].sort();
    expect(left).toEqual([...KEPT.filter((k) => scanned.includes(k)), OTHER_APP].sort());
  });
});

describe('the saved stores', () => {
  it.failing('the four workout settings stores go back to their first-install state', async () => {
    for (const s of [useFolderOpen, usePlateSetup, useMuscleTips, useRestAlertPrefs]) s.setState({ probe: 1 } as never);
    await eraseDeviceData();
    for (const s of [useFolderOpen, usePlateSetup, useMuscleTips, useRestAlertPrefs]) expect(s.getState()).not.toHaveProperty('probe');
  });

  it.failing('the look goes back to "Same as phone", applied at once', async () => {
    await eraseDeviceData();
    expect(look.choices).toEqual(['system']);
  });
});

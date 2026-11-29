/**
 * R-632 slice 1: after "Erase all data", a reply to an old help question or a gym message no longer pops up on
 * this phone (finding FN-B-alerts-phone-onboarding-db-a-01). The erase drops the phone's pop-up address with
 * Google's own call. With no internet it keeps a note (only the date, nothing about the person) and tries
 * again at the next start, but never once a new person has linked a gym or signed in: that address is theirs.
 *
 * G3 (tests first): `it.failing` until G4 builds it.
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
vi.mock('@/shop/gymReminders', () => ({ forgetGymReminders: async () => undefined }));
vi.mock('@/tracker/services/trainerVideos', () => ({ forgetTrainerVideos: async () => undefined }));

import { mem, notifications, resetFakes } from './eraseFakes';
import * as erase from '@/onboarding/eraseDevice';
import { useGymShop } from '@/shop/gymStore';

const PUSH_FORGET = 'mettleup-push-forget';
/** Built in G4; read loosely until then so the tests load. */
const retry = (): Promise<void> => (erase as unknown as { retryForgetPushAddress: () => Promise<void> }).retryForgetPushAddress();

beforeEach(() => {
  resetFakes();
  useGymShop.setState({ link: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('the pop-up address', () => {
  it.failing('is dropped by the erase', async () => {
    await erase.eraseDeviceData();
    expect(notifications.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(mem.has(PUSH_FORGET)).toBe(false);
  });

  it.failing('with no internet: no left-behind line, and a note holding only the date', async () => {
    notifications.unregisterForNotificationsAsync.mockRejectedValue(new Error('SERVICE_NOT_AVAILABLE'));
    const failed = await erase.eraseDeviceData();
    expect(failed).not.toContain('push-address');
    const note = JSON.parse(mem.get(PUSH_FORGET) ?? 'null') as Record<string, unknown>;
    expect(Object.keys(note)).toEqual(['at']);
  });

  it.failing('the next start drops it and forgets the note', async () => {
    mem.set(PUSH_FORGET, JSON.stringify({ at: '2026-11-29' }));
    await retry();
    expect(notifications.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(mem.has(PUSH_FORGET)).toBe(false);
  });

  it.failing('never drops a new person\'s address: once a gym is linked, only the note goes', async () => {
    mem.set(PUSH_FORGET, JSON.stringify({ at: '2026-11-29' }));
    useGymShop.setState({ link: { memberKey: 'new-member' } as never });
    await retry();
    expect(notifications.unregisterForNotificationsAsync).not.toHaveBeenCalled();
    expect(mem.has(PUSH_FORGET)).toBe(false);
  });
});

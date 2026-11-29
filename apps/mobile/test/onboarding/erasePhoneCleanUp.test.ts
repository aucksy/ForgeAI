/**
 * R-632 slice 1: after "Erase all data", a reply to an old help question or a gym message no longer pops up on
 * this phone (finding FN-B-alerts-phone-onboarding-db-a-01). The erase drops the phone's pop-up address with
 * Google's own call. With no internet it keeps a note (only the date, nothing about the person) and tries
 * again at the next start, but never once a new person has linked a gym or signed in: that address is theirs.
 *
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
import { PUSH_FORGET_KEY } from '@/onboarding/eraseList';
import { useGymShop } from '@/shop/gymStore';

const PUSH_FORGET = 'mettleup-push-forget';
const retry = erase.retryForgetPushAddress;

beforeEach(() => {
  resetFakes();
  useGymShop.setState({ link: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('the pop-up address', () => {
  it('is dropped by the erase', async () => {
    await erase.eraseDeviceData();
    expect(notifications.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(mem.has(PUSH_FORGET)).toBe(false);
  });

  it('with no internet: no left-behind line, and a note holding only the date', async () => {
    notifications.unregisterForNotificationsAsync.mockRejectedValue(new Error('SERVICE_NOT_AVAILABLE'));
    const failed = await erase.eraseDeviceData();
    expect(failed).not.toContain('push-address');
    const note = JSON.parse(mem.get(PUSH_FORGET) ?? 'null') as Record<string, unknown>;
    expect(Object.keys(note)).toEqual(['at']);
  });

  it('once a new person finishes the welcome screen, only the note goes: their address stays', async () => {
    mem.set(PUSH_FORGET, JSON.stringify({ at: '2026-11-29' }));
    await erase.forgetPushRetryNote();
    expect(mem.has(PUSH_FORGET)).toBe(false);
    await retry();
    expect(notifications.unregisterForNotificationsAsync).not.toHaveBeenCalled();
  });

  it('the next start drops it and forgets the note', async () => {
    mem.set(PUSH_FORGET, JSON.stringify({ at: '2026-11-29' }));
    await retry();
    expect(notifications.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(mem.has(PUSH_FORGET)).toBe(false);
  });

  it('never drops a new person\'s address: once a gym is linked, only the note goes', async () => {
    mem.set(PUSH_FORGET, JSON.stringify({ at: '2026-11-29' }));
    useGymShop.setState({ link: { memberKey: 'new-member' } as never });
    await retry();
    expect(notifications.unregisterForNotificationsAsync).not.toHaveBeenCalled();
    expect(mem.has(PUSH_FORGET)).toBe(false);
  });

  it('never drops a new person\'s address: once someone signs in, only the note goes', async () => {
    mem.set(PUSH_FORGET, JSON.stringify({ at: '2026-11-29' }));
    mem.set('sb-abcd-auth-token', '{"access_token":"x"}');
    await retry();
    expect(notifications.unregisterForNotificationsAsync).not.toHaveBeenCalled();
    expect(mem.has(PUSH_FORGET)).toBe(false);
  });

  it('still offline at the next start: the note stays for the start after', async () => {
    mem.set(PUSH_FORGET, JSON.stringify({ at: '2026-11-29' }));
    notifications.unregisterForNotificationsAsync.mockRejectedValue(new Error('SERVICE_NOT_AVAILABLE'));
    await retry();
    expect(mem.has(PUSH_FORGET)).toBe(true);
  });

  it('the app list names the note', () => {
    expect(PUSH_FORGET_KEY).toBe(PUSH_FORGET);
  });
});

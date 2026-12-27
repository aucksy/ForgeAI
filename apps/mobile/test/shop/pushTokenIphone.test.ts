/**
 * F444 (iphone-gym-alerts, tasks 2.2, 2.4, 6.2; design D7, R2): the iPhone saves its push address (Apple's 64-hex
 * address) as 'ios' while it is in a gym, "Messages from my gym" is on, notifications are allowed and the terms are
 * ticked; the same rules as Android, which still saves 'android'. The address is removed when the switch goes off.
 * Android's channel and background push task stay Android-only.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  plat: { OS: 'ios' as string },
  store: new Map<string, string>(),
  switchOn: true,
  paused: false,
  link: { memberId: 'm1', memberKey: 'k1', gymName: 'Crispy Curves' } as unknown,
  saved: vi.fn(async (_k: string, _t: string, _p?: string) => ({ ok: true as const })),
  cleared: vi.fn(async (_k: string, _t: string) => ({ ok: true as const })),
}));

// react-native and async-storage are both aliased to test/stubs/native.ts (vitest.config.ts), so their two mocks
// land on one module: one shared fake serves both (as d24Freshness.test.ts); two separate fakes overwrite each other.
const fakeRN = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock('react-native', () => fakeRN);
vi.mock('@react-native-async-storage/async-storage', () => fakeRN);
Object.assign(fakeRN, {
  Platform: h.plat,
  AppState: { addEventListener: () => ({ remove: () => undefined }) },
  default: {
    getItem: vi.fn(async (k: string) => h.store.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => void h.store.set(k, v)),
    removeItem: vi.fn(async (k: string) => void h.store.delete(k)),
  },
});
vi.mock('@/tracker/phone/phonePrefs', () => ({
  usePhonePrefs: { getState: () => ({ gymMessagesOn: h.switchOn }), subscribe: () => () => undefined },
}));
vi.mock('@/shop/gymStore', () => ({ useGymShop: { getState: () => ({ link: h.link }), subscribe: () => () => undefined } }));
vi.mock('@/shop/termsReask', () => ({ termsPaused: () => h.paused }));
vi.mock('@/shop/gymApi', () => ({ apiSavePushToken: h.saved, apiClearPushToken: h.cleared }));
vi.mock('@/shop/noticeAlertsRun', () => ({ ensureNoticeChannel: vi.fn(async () => undefined) }));
vi.mock('@/shop/noticeTask', () => ({ PUSH_TASK: 'push-task' }));

const APPLE = '0f'.repeat(32);

function fakeNotifications(granted: boolean, token: string) {
  return {
    getPermissionsAsync: vi.fn(async () => ({ granted, status: granted ? 'granted' : 'denied', canAskAgain: !granted })),
    getDevicePushTokenAsync: vi.fn(async () => ({ type: h.plat.OS, data: token })),
    registerTaskAsync: vi.fn(async () => undefined),
    unregisterForNotificationsAsync: vi.fn(async () => undefined),
    addPushTokenListener: vi.fn(() => ({ remove: () => undefined })),
  };
}

async function load(os: 'ios' | 'android', granted = true, token = APPLE) {
  h.plat.OS = os;
  vi.resetModules();
  (await import('@/shop/iphoneGymAlerts')).setIphoneGymAlertsForTests(true); // off in a normal build
  const m = await import('@/shop/pushToken');
  const fake = fakeNotifications(granted, token);
  m.setPushNotificationsForTests(fake);
  return { m, fake };
}

beforeEach(() => {
  h.store.clear();
  h.switchOn = true;
  h.paused = false;
  h.link = { memberId: 'm1', memberKey: 'k1', gymName: 'Crispy Curves' };
  h.saved.mockClear();
  h.cleared.mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('F444 D7: the iPhone saves its address', () => {
  it("allowed, switch on, terms ticked: Apple's address is saved as 'ios', once", async () => {
    const { m, fake } = await load('ios');
    await m.syncPushToken();
    expect(h.saved).toHaveBeenCalledTimes(1);
    expect(h.saved).toHaveBeenCalledWith('k1', APPLE, 'ios');
    // Android's channel and background push task are not touched on iPhone (R2).
    expect(fake.registerTaskAsync).not.toHaveBeenCalled();
    await m.syncPushToken();
    expect(h.saved).toHaveBeenCalledTimes(1);
  });

  it('NEGATIVE: not allowed ("Don\'t Allow" or never asked): nothing is saved', async () => {
    const { m, fake } = await load('ios', false);
    await m.syncPushToken();
    expect(h.saved).not.toHaveBeenCalled();
    expect(fake.getDevicePushTokenAsync).not.toHaveBeenCalled();
  });

  it('NEGATIVE: switch off: nothing is saved', async () => {
    h.switchOn = false;
    const { m } = await load('ios');
    await m.syncPushToken();
    expect(h.saved).not.toHaveBeenCalled();
  });

  it('NEGATIVE: terms not ticked yet: nothing is saved until the tick', async () => {
    h.paused = true;
    const { m } = await load('ios');
    await m.syncPushToken();
    expect(h.saved).not.toHaveBeenCalled();
    h.paused = false;
    await m.syncPushToken();
    expect(h.saved).toHaveBeenCalledTimes(1);
  });

  it('switch turned off later: the saved iPhone address is removed from the server (R2)', async () => {
    const { m } = await load('ios');
    await m.syncPushToken();
    h.switchOn = false;
    await m.syncPushToken();
    expect(h.cleared).toHaveBeenCalledWith('k1', APPLE);
  });

  it('switch turned off without internet: the iPhone stops taking pop-ups at once, the server is told later', async () => {
    const { m, fake } = await load('ios');
    await m.syncPushToken();
    expect(fake.unregisterForNotificationsAsync).not.toHaveBeenCalled();
    h.switchOn = false;
    h.cleared.mockResolvedValueOnce({ ok: false, error: { kind: 'OFFLINE' } } as never);
    await m.syncPushToken();
    expect(fake.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    await m.syncPushToken(); // back online
    expect(h.cleared).toHaveBeenCalledTimes(2);
    await m.syncPushToken(); // done: nothing more to stop
    expect(fake.unregisterForNotificationsAsync).toHaveBeenCalledTimes(2);
    h.switchOn = true;
    await m.syncPushToken(); // on again: the address is read (which registers the iPhone) and saved
    expect(h.saved).toHaveBeenCalledTimes(2);
  });

  it('left the gym while the gym server cannot be told: the iPhone stops, the next gym starts it again; Android never', async () => {
    const { m, fake } = await load('ios');
    await m.stopIphonePopups();
    expect(fake.unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    await m.syncPushToken(); // in the next gym: the address is read again, which registers the iPhone
    expect(h.saved).toHaveBeenCalledWith('k1', APPLE, 'ios');
    fake.unregisterForNotificationsAsync.mockRejectedValue(new Error('no'));
    await expect(m.stopIphonePopups()).resolves.toBeUndefined();
    const android = await load('android', true, 'fcm:token-1234567890');
    await android.m.stopIphonePopups();
    expect(android.fake.unregisterForNotificationsAsync).not.toHaveBeenCalled();
  });

  it('NEGATIVE: Android never unregisters when the switch goes off (help replies use the same address)', async () => {
    const { m, fake } = await load('android', true, 'fcm:token-1234567890');
    await m.syncPushToken();
    h.switchOn = false;
    await m.syncPushToken();
    expect(h.cleared).toHaveBeenCalledTimes(1);
    expect(fake.unregisterForNotificationsAsync).not.toHaveBeenCalled();
  });

  it('Apple refused once: the library repeats its failure, so the next try asks the iPhone itself', async () => {
    const { m, fake } = await load('ios');
    const own = vi.fn(async () => APPLE);
    m.setAddressModuleForTests({ getDevicePushTokenAsync: own });
    fake.getDevicePushTokenAsync.mockRejectedValue(new Error('no connection'));
    await m.syncPushToken();
    expect(h.saved).not.toHaveBeenCalled();
    expect(own).not.toHaveBeenCalled();
    await m.syncPushToken();
    expect(own).toHaveBeenCalledTimes(1);
    expect(h.saved).toHaveBeenCalledWith('k1', APPLE, 'ios');
  });

  it('still works: Android saves its Google address as android and gets its channel and task ready', async () => {
    const { m, fake } = await load('android', true, 'fcm:token-1234567890');
    await m.syncPushToken();
    expect(h.saved).toHaveBeenCalledWith('k1', 'fcm:token-1234567890', 'android');
    expect(fake.registerTaskAsync).toHaveBeenCalledWith('push-task');
  });
});

describe('the iPhone listener (each read of the address also calls it)', () => {
  /** As the iPhone library does: a read answers, and then calls the listener with the same address. */
  async function started(os: 'ios' | 'android') {
    const { m, fake } = await load(os);
    const phone = { address: APPLE, heard: (_t: { data: string }): void => undefined };
    fake.addPushTokenListener.mockImplementation(((l: typeof phone.heard) => {
      phone.heard = l;
      return { remove: () => undefined };
    }) as never);
    fake.getDevicePushTokenAsync.mockImplementation(async () => {
      const data = phone.address;
      // Bounded, so a loop shows as a wrong count and never as a hung test.
      if (os === 'ios' && fake.getDevicePushTokenAsync.mock.calls.length < 20) setTimeout(() => phone.heard({ data }), 0);
      return { type: os, data };
    });
    m.startPushTokenSync();
    return { fake, phone };
  }

  it('the same address again starts no endless reading, and is saved once', async () => {
    const { fake } = await started('ios');
    await vi.waitFor(() => expect(h.saved).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 100));
    expect(fake.getDevicePushTokenAsync.mock.calls.length).toBeLessThanOrEqual(2);
    expect(h.saved).toHaveBeenCalledTimes(1);
  });

  it('a new address from Apple is saved', async () => {
    const { phone } = await started('ios');
    await vi.waitFor(() => expect(h.saved).toHaveBeenCalledTimes(1));
    phone.address = '1e'.repeat(32);
    phone.heard({ data: phone.address });
    await vi.waitFor(() => expect(h.saved).toHaveBeenLastCalledWith('k1', '1e'.repeat(32), 'ios'));
    await new Promise((r) => setTimeout(r, 50)); // the last answers of this phone never reach the next test
  });

  it('still works: a new Google address on Android is saved', async () => {
    const { phone } = await started('android');
    await vi.waitFor(() => expect(h.saved).toHaveBeenCalledTimes(1));
    phone.address = 'fcm:token-0987654321';
    phone.heard({ data: phone.address });
    await vi.waitFor(() => expect(h.saved).toHaveBeenLastCalledWith('k1', 'fcm:token-0987654321', 'android'));
  });
});

describe('F444 R2: the start on both phones', () => {
  const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');
  it('noticeTaskSync starts the push address sync on iPhone too; the background check stays Android-only', () => {
    const s = src('shop/noticeTaskSync.ts');
    const start = s.slice(s.indexOf('export function startNoticeTaskSync('));
    expect(start).toContain("if (!android && !(Platform.OS === 'ios' && iphoneGymAlertsOn())) return;");
    expect(start).toMatch(/startPushTokenSync\(\)[\s\S]{0,200}if \(!android\) return;\s*void syncNoticeTask\(\);/);
    expect(src('shop/pushToken.ts')).toContain("if (started || (Platform.OS !== 'android' && !(Platform.OS === 'ios' && iphoneGymAlertsOn()))) return;");
  });
});

/**
 * F444 (iphone-gym-alerts, design R22 "The switch"): gym pop-ups on iPhone are switched off in every normal build. Off:
 * an iPhone works as before F444 (no address read or saved, nothing asked, no Reminders row, no "messages" choice, and a
 * join saves messages off). On, as in the trial ios-f444: as built. Android is the same in both states.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  plat: { OS: 'ios' as string },
  store: new Map<string, string>(),
  saved: vi.fn(async (_k: string, _t: string, _p?: string) => ({ ok: true as const })),
  gym: vi.fn(async (_m: string) => true),
}));
const fakeRN = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock('react-native', () => fakeRN);
vi.mock('@react-native-async-storage/async-storage', () => fakeRN);
Object.assign(fakeRN, {
  Platform: h.plat,
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  default: {
    getItem: vi.fn(async (k: string) => h.store.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => void h.store.set(k, v)),
    removeItem: vi.fn(async (k: string) => void h.store.delete(k)),
  },
});
vi.mock('@/db', () => ({ getMeta: vi.fn(async () => null), setMeta: vi.fn(async () => undefined) }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({
  useTrackerPrefs: { getState: () => ({ sounds: true, restSound: 'forge' }), subscribe: () => () => undefined },
}));
vi.mock('@/tracker/phone/liveWorkout', () => ({ liveWorkout: () => null }));
vi.mock('@/tracker/phone/phonePrefs', () => ({
  usePhonePrefs: { persist: { hasHydrated: () => true }, getState: () => ({ gymMessagesOn: true }), subscribe: () => () => undefined },
}));
vi.mock('@/shop/gymStore', () => ({
  useGymShop: { persist: { hasHydrated: () => true }, getState: () => ({ link: { gymId: 'g1', memberKey: 'k1' } }), subscribe: () => () => undefined },
}));
vi.mock('@/shop/gymApi', () => ({ apiSavePushToken: h.saved, apiClearPushToken: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/shop/noticeAlertsRun', () => ({ ensureNoticeChannel: vi.fn(async () => undefined) }));
vi.mock('@/shop/noticeTask', () => ({ PUSH_TASK: 'push-task' }));
vi.mock('@/shop/gymMessagesAsk', () => ({ askGymMessages: h.gym }));

const ADDRESS = '0f'.repeat(32);
const ALL_ON = { trainers: true, machines: true, messages: true };
const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');

async function load(os: 'ios' | 'android', on: boolean | null) {
  h.plat.OS = os;
  vi.resetModules();
  const sw = await import('@/shop/iphoneGymAlerts');
  sw.setIphoneGymAlertsForTests(on);
  // The terms are ticked, so only the switch can hold the address and the question back.
  const terms = await import('@/shop/termsReask');
  terms.setTermsPaused(false);
  terms.setUnder18Hold(false);
  const push = await import('@/shop/pushToken');
  const alerts = await import('@/tracker/services/workoutAlerts');
  const fake = {
    SchedulableTriggerInputTypes: { DATE: 'date' },
    AndroidImportance: { HIGH: 6, DEFAULT: 5 },
    setNotificationHandler: vi.fn(),
    setNotificationChannelAsync: vi.fn(async () => null),
    addNotificationReceivedListener: vi.fn(() => ({ remove: () => undefined })),
    addNotificationResponseReceivedListener: vi.fn(() => ({ remove: () => undefined })),
    addPushTokenListener: vi.fn(() => ({ remove: () => undefined })),
    cancelScheduledNotificationAsync: vi.fn(async () => undefined),
    getPermissionsAsync: vi.fn(async () => ({ granted: true, canAskAgain: true, status: 'granted', ios: {} })),
    requestPermissionsAsync: vi.fn(async () => ({ granted: true, status: 'granted', ios: {} })),
    getDevicePushTokenAsync: vi.fn(async () => ({ type: os, data: ADDRESS })),
    registerTaskAsync: vi.fn(async () => undefined),
    unregisterForNotificationsAsync: vi.fn(async () => undefined),
  };
  push.setPushNotificationsForTests(fake);
  if (os === 'ios') alerts.setIphoneNotificationsForTests(fake);
  else alerts.setNotificationsForTests(fake);
  return { push, alerts, fake };
}
const neverAsked = { granted: false, canAskAgain: true, status: 'undetermined', ios: {} };

beforeEach(() => {
  h.store.clear();
  h.saved.mockClear();
  h.gym.mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('the switch itself', () => {
  it('a normal build has it off; only the stand-in of the trial opens it', async () => {
    const m = await import('@/shop/iphoneGymAlerts');
    m.setIphoneGymAlertsForTests(null);
    expect(m.iphoneGymAlertsOn()).toBe(false);
    expect(m.hasIphoneGymAlertsStandIn({ qaStandIns: ['joinProof', 'iphoneGymAlerts'] })).toBe(true);
    for (const extra of [undefined, null, {}, { qaStandIns: 'iphoneGymAlerts' }, { qaStandIns: ['joinProof', 'gymNote'] }]) {
      expect(m.hasIphoneGymAlertsStandIn(extra)).toBe(false);
    }
    expect(src('shop/iphoneGymAlerts.ts')).toMatch(/^const OPEN = false;$/m);
  });
  it('the build settings of the app hold no stand-in', () => {
    expect(readFileSync(resolve(__dirname, '../../app.json'), 'utf8')).not.toMatch(/qaStandIns|iphoneGymAlerts/);
  });
});

describe('the push address', () => {
  it('off: an iPhone that allows notifications reads no address, saves none and listens for none', async () => {
    const { push, fake } = await load('ios', null);
    push.startPushTokenSync();
    await push.syncPushToken();
    await push.stopIphonePopups();
    expect(fake.getDevicePushTokenAsync).not.toHaveBeenCalled();
    expect(fake.addPushTokenListener).not.toHaveBeenCalled();
    expect(fake.unregisterForNotificationsAsync).not.toHaveBeenCalled();
    expect(h.saved).not.toHaveBeenCalled();
  });
  it('on: the iPhone saves its address', async () => {
    const { push } = await load('ios', true);
    await push.syncPushToken();
    expect(h.saved).toHaveBeenCalledWith('k1', ADDRESS, 'ios');
  });
  it('still works: Android saves its address with the switch off', async () => {
    const { push, fake } = await load('android', null);
    push.startPushTokenSync();
    await push.syncPushToken();
    expect(h.saved).toHaveBeenCalledWith('k1', ADDRESS, 'android');
    expect(fake.addPushTokenListener).toHaveBeenCalledTimes(1);
  });
});

describe('the question and the banner', () => {
  it("off: the gym's messages never open Apple's question, and the row under the switch stays away", async () => {
    const { alerts, fake } = await load('ios', null);
    fake.getPermissionsAsync.mockImplementation(async () => neverAsked);
    await alerts.ensureGymNoticePermission();
    expect(fake.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(await alerts.canAskForGymNotices()).toBe(false);
    expect(await alerts.gymNoticesBlocked()).toBeNull();
    // still works: the rest alerts keep their own question, also after a gym moment in the same run
    await alerts.ensureRestAlertPermission();
    expect(fake.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });
  it('on: the iPhone asks once', async () => {
    const { alerts, fake } = await load('ios', true);
    fake.getPermissionsAsync.mockImplementation(async () => neverAsked);
    expect(await alerts.canAskForGymNotices()).toBe(true);
    expect(await alerts.gymNoticesBlocked()).toBe(true);
    await alerts.ensureGymNoticePermission();
    expect(fake.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });
  it('off: a gym pop-up over the open app shows nothing; on: a banner', async () => {
    const note = { request: { content: { data: { kind: 'gym-message', gymId: 'g1', route: '/shop/inbox' } } } };
    const shown = async (on: boolean | null): Promise<boolean> => {
      const { alerts, fake } = await load('ios', on);
      await alerts.setupWorkoutAlerts();
      const handler = fake.setNotificationHandler.mock.calls[0]?.[0] as { handleNotification: (n: unknown) => Promise<{ shouldShowBanner: boolean }> };
      return (await handler.handleNotification(note)).shouldShowBanner;
    };
    expect(await shown(null)).toBe(false);
    expect(await shown(true)).toBe(true);
  });
  it('after the terms sheet: off asks nothing, on asks', async () => {
    for (const on of [null, true]) {
      await load('ios', on);
      const { askAfterTerms } = await import('@/shop/termsTickRun');
      await askAfterTerms(ALL_ON);
      expect(h.gym).toHaveBeenCalledTimes(on ? 1 : 0);
    }
  });
});

describe('the choices and the pages', () => {
  const read = async (os: 'ios' | 'android', on: boolean | null) => {
    await load(os, on);
    const { choiceToSave, shownFeatures } = await import('@/shop/termsReask');
    const { settingsGroups } = await import('@/components/settings/settingsLines');
    const shown = shownFeatures({ os, machinesOn: true });
    const rows = settingsGroups({ gymName: 'Iron Temple', canAddGymLogo: false, hasHealth: true, coach: false, watch: true, iphone: os === 'ios' });
    return {
      keys: shown.map((f) => f.key),
      saved: choiceToSave(ALL_ON, shown).messages,
      reminders: rows.flatMap((g) => g.rows.map((r) => r.key)).includes('reminders'),
    };
  };
  it('off: no "messages" choice on an iPhone, a join saves it off, and Settings has no Reminders row', async () => {
    expect(await read('ios', null)).toEqual({ keys: ['trainers', 'machines'], saved: false, reminders: false });
  });
  it('on: the choice shows and is kept, and the row is there', async () => {
    expect(await read('ios', true)).toEqual({ keys: ['trainers', 'machines', 'messages'], saved: true, reminders: true });
  });
  it('still works: Android has all three in both states', async () => {
    const all = { keys: ['trainers', 'machines', 'messages'], saved: true, reminders: true };
    expect(await read('android', null)).toEqual(all);
    expect(await read('android', true)).toEqual(all);
  });
  it('the welcome starts with the choices that it shows, and the Reminders page and the help question ask the switch', () => {
    expect(src('onboarding/components/WelcomePhone.tsx')).toContain("messages: features.some((f) => f.key === 'messages')");
    expect(src('app/settings/notifications.tsx')).toContain('if (onIphone() && iphoneGymAlertsOn()) {');
    expect(src('lib/feedback.ts')).toContain('if (onIphone() && iphoneGymAlertsOn()) {');
  });
});

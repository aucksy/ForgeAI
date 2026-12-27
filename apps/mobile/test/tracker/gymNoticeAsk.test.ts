/**
 * F444 (iphone-gym-alerts, tasks 2.1, 2.3, 2.4; design D6, D8, D9, R6, R9): the iPhone asks once for gym pop-ups, at
 * the same moments as Android; a gym pop-up shows as a banner with the app open; a tap opens the page it names, from
 * Android's data or Apple's `body` dictionary. Android keeps its own ask (ensureAlertPermission).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  plat: { OS: 'ios' as string },
  app: { currentState: 'active' as string, addEventListener: () => ({ remove: () => undefined }) },
  live: null as unknown,
  sync: vi.fn(async () => undefined),
  gymId: 'g1' as string | null,
  switchOn: true,
}));

vi.mock('react-native', () => ({ Platform: h.plat, AppState: h.app }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({
  useTrackerPrefs: { getState: () => ({ sounds: true, restSound: 'forge' }), subscribe: () => () => undefined },
}));
vi.mock('@/shop/gymPopup', () => ({ frontPushPost: () => null, gymPopupPlan: () => null }));
vi.mock('@/tracker/phone/liveWorkout', () => ({ liveWorkout: () => h.live }));
vi.mock('@/shop/pushToken', () => ({ syncPushToken: h.sync }));
vi.mock('@/shop/gymStore', () => ({
  useGymShop: { persist: { hasHydrated: () => true }, getState: () => ({ link: h.gymId ? { gymId: h.gymId } : null }) },
}));
vi.mock('@/tracker/phone/phonePrefs', () => ({
  usePhonePrefs: { persist: { hasHydrated: () => true }, getState: () => ({ gymMessagesOn: h.switchOn }) },
}));

function fakeNotifications(perm: { granted: boolean; canAskAgain: boolean; status: string }) {
  return {
    SchedulableTriggerInputTypes: { DATE: 'date' },
    setNotificationHandler: vi.fn(),
    addNotificationReceivedListener: vi.fn(() => ({ remove: () => undefined })),
    addNotificationResponseReceivedListener: vi.fn(() => ({ remove: () => undefined })),
    getLastNotificationResponseAsync: vi.fn(async () => null as unknown),
    clearLastNotificationResponse: vi.fn(),
    cancelScheduledNotificationAsync: vi.fn(async () => undefined),
    dismissNotificationAsync: vi.fn(async () => undefined),
    getPresentedNotificationsAsync: vi.fn(async () => []),
    scheduleNotificationAsync: vi.fn(async () => 'id'),
    getPermissionsAsync: vi.fn(async () => ({ ...perm, ios: {} })),
    requestPermissionsAsync: vi.fn(async () => ({ granted: true, status: 'granted', ios: {} })),
  };
}

const NEVER_ASKED = { granted: false, canAskAgain: true, status: 'undetermined' };
const ALLOWED = { granted: true, canAskAgain: true, status: 'granted' };
const SAID_NO = { granted: false, canAskAgain: false, status: 'denied' };

async function load(os: 'ios' | 'android', perm = NEVER_ASKED) {
  h.plat.OS = os;
  vi.resetModules();
  (await import('@/shop/iphoneGymAlerts')).setIphoneGymAlertsForTests(true); // off in a normal build
  const m = await import('@/tracker/services/workoutAlerts');
  const fake = fakeNotifications(perm);
  if (os === 'ios') m.setIphoneNotificationsForTests(fake);
  else m.setNotificationsForTests(fake);
  return { m, fake };
}

beforeEach(() => {
  h.sync.mockClear();
  h.live = null;
  h.gymId = 'g1';
  h.switchOn = true;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('F444 D6: the ask', () => {
  it("iPhone, never asked: Apple's pop-up once (alerts and sound, no badge), then the push save", async () => {
    const { m, fake } = await load('ios');
    await m.ensureGymNoticePermission();
    expect(fake.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(fake.requestPermissionsAsync).toHaveBeenCalledWith({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
    expect(h.sync).toHaveBeenCalledTimes(1);
  });

  it('iPhone: never twice in one app run (a second moment asks nothing, still saves)', async () => {
    const { m, fake } = await load('ios');
    await m.ensureGymNoticePermission();
    await m.ensureGymNoticePermission();
    expect(fake.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(h.sync).toHaveBeenCalledTimes(2);
  });

  it('iPhone: rest alerts asked already in this run: no second pop-up (one shared flag)', async () => {
    const { m, fake } = await load('ios');
    await m.ensureRestAlertPermission();
    await m.ensureGymNoticePermission();
    expect(fake.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(h.sync).toHaveBeenCalledTimes(1);
  });

  it('iPhone: allowed before (rest alerts, an earlier run): no pop-up, the address is saved', async () => {
    const { m, fake } = await load('ios', ALLOWED);
    await m.ensureGymNoticePermission();
    expect(fake.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(h.sync).toHaveBeenCalledTimes(1);
  });

  it('NEGATIVE iPhone: said no before (Apple can no longer ask): no pop-up', async () => {
    const { m, fake } = await load('ios', SAID_NO);
    expect(await m.canAskForGymNotices()).toBe(false);
    await m.ensureGymNoticePermission();
    expect(fake.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('iPhone: canAskForGymNotices reads only: true before the ask, false after it in the same run', async () => {
    const { m, fake } = await load('ios');
    expect(await m.canAskForGymNotices()).toBe(true);
    expect(fake.requestPermissionsAsync).not.toHaveBeenCalled();
    await m.ensureGymNoticePermission();
    expect(await m.canAskForGymNotices()).toBe(false);
  });

  it("still works: Android asks through ensureAlertPermission, Android's own question, once", async () => {
    const { m, fake } = await load('android');
    await m.ensureGymNoticePermission();
    await m.ensureGymNoticePermission();
    expect(fake.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(fake.requestPermissionsAsync).toHaveBeenCalledWith();
  });
});

describe('F444 R6: the row under the switch', () => {
  // Review 24 Dec 2026: "never asked" gave null, so a member who joined with the switch on saw no row and was not asked.
  it("iPhone: shows after \"Don't Allow\" and when never asked (the tap then asks); not when allowed", async () => {
    expect(await (await load('ios', SAID_NO)).m.gymNoticesBlocked()).toBe(true);
    const never = await load('ios', NEVER_ASKED);
    expect(await never.m.gymNoticesBlocked()).toBe(true);
    expect(await never.m.canAskForGymNotices()).toBe(true);
    expect(never.fake.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(await (await load('ios', ALLOWED)).m.gymNoticesBlocked()).toBe(false);
  });
  it('Android: as before (notificationsGranted)', async () => {
    expect(await (await load('android', SAID_NO)).m.gymNoticesBlocked()).toBe(true);
    expect(await (await load('android', ALLOWED)).m.gymNoticesBlocked()).toBe(false);
  });
});

describe('F444 D8 / R9: the iPhone shows a gym pop-up with the app open', () => {
  type Handler = { handleNotification: (n: unknown) => Promise<Record<string, boolean>> };
  async function handler(): Promise<(data: unknown) => Promise<Record<string, boolean>>> {
    const { m, fake } = await load('ios', ALLOWED);
    await m.setupWorkoutAlerts();
    const first = fake.setNotificationHandler.mock.calls[0] as unknown as [Handler];
    return (data: unknown) => first[0].handleNotification({ request: { content: { data } } });
  }

  it("a gym reply (Apple's body dictionary as data): banner, list and sound, no badge", async () => {
    const show = await handler();
    expect(await show({ kind: 'gym-message', route: '/shop/talk', push: 'gym_reply' })).toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });
  });

  it("the same with Apple's whole payload as data (kind under body)", async () => {
    const show = await handler();
    expect((await show({ aps: {}, body: { kind: 'gym-message', route: '/shop/inbox' } })).shouldShowBanner).toBe(true);
  });

  it('during a live workout: the banner shows with no sound (as Android)', async () => {
    const show = await handler();
    h.live = { id: 'w1' };
    expect(await show({ kind: 'gym-message', route: '/shop/inbox' })).toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });
  });

  it('a changed diet plan: the page that shows it reads the gym again; a message changes no page', async () => {
    const show = await handler();
    const { freshNumber } = await import('@/shop/gymFresh');
    const before = freshNumber('diet_plan');
    await show({ aps: {}, body: { kind: 'gym-message', route: '/shop', push: 'diet_plan', gymId: 'g1' } });
    await vi.waitFor(() => expect(freshNumber('diet_plan')).toBe(before + 1));
    await show({ kind: 'gym-message', route: '/shop/inbox', push: 'message' });
    await new Promise((r) => setTimeout(r, 20));
    expect(freshNumber('diet_plan')).toBe(before + 1);
  });

  it('NEGATIVE: the switch is off, another gym, or no gym: no banner', async () => {
    const show = await handler();
    const reply = { aps: {}, body: { kind: 'gym-message', route: '/shop/talk', push: 'gym_reply', gymId: 'g1' } };
    expect((await show(reply)).shouldShowBanner).toBe(true);
    h.switchOn = false;
    expect((await show(reply)).shouldShowBanner).toBe(false);
    h.switchOn = true;
    h.gymId = 'g2';
    expect((await show(reply)).shouldShowBanner).toBe(false);
    h.gymId = null;
    expect((await show(reply)).shouldShowBanner).toBe(false);
  });

  it("the MettleUp team's reply shows with no gym and the switch off (it comes from no gym)", async () => {
    const show = await handler();
    h.gymId = null;
    h.switchOn = false;
    expect((await show({ kind: 'gym-message', route: '/settings/feedback', push: 'help_reply' })).shouldShowBanner).toBe(true);
  });

  it('NEGATIVE: anything that is not a gym, rest or hold alert still shows nothing', async () => {
    const show = await handler();
    expect((await show({ kind: 'something-else' })).shouldShowBanner).toBe(false);
    expect((await show(null)).shouldShowBanner).toBe(false);
  });

  it('still works: a rest alert with the app open is still decided by the rest timer', async () => {
    const show = await handler();
    const r = await show({ kind: 'rest', endsAt: Date.now() });
    expect(r.shouldSetBadge).toBe(false);
    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^\[ForgeRest\] rest alert with the app in front: (shown|hidden)$/));
  });
});

describe('F444 D9: the tap opens the page the pop-up names', () => {
  it('reads Android data, the iPhone body dictionary, and a body string', async () => {
    const { m } = await load('ios');
    expect(m.alertRouteOf({ route: '/shop/inbox', kind: 'gym-message' })).toBe('/shop/inbox');
    expect(m.alertRouteOf({ aps: { alert: {} }, body: { route: '/shop/talk', push: 'gym_reply' } })).toBe('/shop/talk');
    expect(m.alertRouteOf({ body: JSON.stringify({ route: '/settings/feedback' }) })).toBe('/settings/feedback');
    expect(m.alertRouteOf({ kind: 'rest', route: '/session/active' })).toBe('/session/active');
  });

  it('NEGATIVE: no route anywhere -> nothing opens', async () => {
    const { m } = await load('ios');
    expect(m.alertRouteOf({ body: { push: 'joined' } })).toBe(null);
    expect(m.alertRouteOf(null)).toBe(null);
    expect(m.alertRouteOf('not json')).toBe(null);
  });

  it('an iPhone tap hands on the route and the whole data (F445: the note kind is read from it)', async () => {
    const { m, fake } = await load('ios');
    const got: Array<[string, unknown]> = [];
    const data = { aps: {}, body: { route: '/workout', push: 'joined', kind: 'gym-message' } };
    fake.getLastNotificationResponseAsync.mockResolvedValueOnce({ notification: { request: { content: { data } } } });
    m.listenForAlertTaps((route, d) => got.push([route, d]));
    await vi.waitFor(() => expect(got).toHaveLength(1));
    expect(got[0]).toEqual(['/workout', data]);
    const { noteKindFromTap } = await import('@/shop/pushPlan');
    expect(noteKindFromTap(got[0][1])).toBe('joined');
  });
});

describe('F444 2.1 / R5: who calls which ask', () => {
  const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');
  it('the row says "tap" to a member who was never asked, and "off" to one who said no', () => {
    const settings = src('components/settings/GymSettings.tsx');
    expect(settings).toContain("return onIphone() && (await canAskForGymNotices()) ? 'ask' : 'off';");
    expect(settings).toContain("title={row === 'ask' ? NOTICE_ASK_TITLE : NOTICE_BLOCKED_TITLE}");
    expect(settings).toContain("sub={row === 'ask' ? NOTICE_ASK_SUB : NOTICE_BLOCKED_SUB}");
  });
  it('the gym messages moments ask through ensureGymNoticePermission; the reminders switch keeps ensureAlertPermission', () => {
    expect(src('shop/gymMessagesAsk.ts')).toContain('await ensureGymNoticePermission();');
    expect(src('shop/gymMessagesAsk.ts')).not.toContain('await ensureAlertPermission()');
    const settings = src('components/settings/GymSettings.tsx');
    const messages = settings.slice(settings.indexOf('export function GymMessagesSwitch('), settings.indexOf('export function GymRemindersSwitch('));
    expect(messages).toContain('void ensureGymNoticePermission()');
    expect(messages).not.toContain('ensureAlertPermission()');
    expect(settings.slice(settings.indexOf('export function GymRemindersSwitch('))).toContain('void ensureAlertPermission()');
  });
  it('review fix (R1): the phone-verify join starts "Messages" ON on iPhone too (was: OFF on iPhone); with the switch off it stays OFF, as the features that show', () => {
    const w = src('onboarding/components/WelcomePhone.tsx');
    expect(w).toContain("joinStartChoice({ trainers: true, machines: true, messages: features.some((f) => f.key === 'messages') })");
    expect(w).not.toContain("messages: Platform.OS !== 'ios'");
  });
});

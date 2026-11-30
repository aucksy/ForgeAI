/**
 * R-720 (30 Nov 2026, owner: "The app need to make the sound even when it's not in foreground."):
 * on iPhone, "Rest is over" is ONE scheduled local notification per rest, with the member's own rest
 * sound (or a silent file that only buzzes when Workout sounds are off), marked Time Sensitive.
 * The in-app sound (R-715) still plays when the app is open; the banner is then hidden. Android
 * keeps its own native rest card and channels: nothing here may reach the iPhone module on Android.
 * Design: docs/designs/R-720.md. Platform sides: every case runs with Platform.OS = 'ios' or 'android'.
 */
import fs from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  plat: { OS: 'ios' as string },
  app: { currentState: 'background' as string, addEventListener: () => ({ remove: () => undefined }) },
  prefs: { sounds: true, restSound: 'forge' as string },
  /** Calls into Android's own rest card: proves which path a rest really took. */
  card: [] as string[],
}));

vi.mock('react-native', () => ({ Platform: h.plat, AppState: h.app }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({
  useTrackerPrefs: { getState: () => h.prefs, subscribe: () => () => undefined },
}));
vi.mock('@/shop/gymPopup', () => ({ frontPushPost: () => null, gymPopupPlan: () => null }));
vi.mock('@/tracker/phone/liveWorkout', () => ({ liveWorkout: () => null }));
vi.mock('@/tracker/services/restCard', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/restCard');
  return {
    ...real,
    showRestCard: () => { h.card.push('show'); return false; },
    hasRestCard: () => false,
    clearRestCard: () => { h.card.push('clear'); },
  };
});

const ROOT = path.resolve(__dirname, '..', '..');

function fakeNotifications() {
  return {
    SchedulableTriggerInputTypes: { DATE: 'date' },
    setNotificationHandler: vi.fn(),
    addNotificationReceivedListener: vi.fn(() => ({ remove: () => undefined })),
    addNotificationResponseReceivedListener: vi.fn(() => ({ remove: () => undefined })),
    getLastNotificationResponseAsync: vi.fn(async () => null),
    clearLastNotificationResponse: vi.fn(),
    cancelScheduledNotificationAsync: vi.fn(async () => undefined),
    dismissNotificationAsync: vi.fn(async () => undefined),
    scheduleNotificationAsync: vi.fn(async () => 'id'),
    getPermissionsAsync: vi.fn(async () => ({ granted: false, canAskAgain: true, status: 'undetermined', ios: {} })),
    requestPermissionsAsync: vi.fn(async () => ({ granted: true, status: 'granted', ios: {} })),
  };
}

type Fake = ReturnType<typeof fakeNotifications>;
let fake: Fake;

async function load(os: 'ios' | 'android') {
  h.plat.OS = os;
  h.card.length = 0;
  vi.resetModules();
  const m = await import('@/tracker/services/workoutAlerts');
  fake = fakeNotifications();
  (m as unknown as { setIphoneNotificationsForTests?: (x: unknown) => void }).setIphoneNotificationsForTests?.(fake);
  return m;
}

type Req = { identifier: string; content: Record<string, unknown>; trigger: Record<string, unknown> };
const lastSchedule = (): Req => (fake.scheduleNotificationAsync.mock.calls.at(-1) as unknown[] | undefined)?.[0] as Req;

beforeEach(() => {
  h.prefs.sounds = true;
  h.prefs.restSound = 'forge';
  h.app.currentState = 'background';
});
afterEach(() => vi.restoreAllMocks());

describe('R-720 pure parts', () => {
  it('each rest sound has its iPhone file; Workout sounds off = the silent file (buzz only)', async () => {
    const { iphoneRestSoundFile } = (await import('@/tracker/services/restSounds')) as unknown as {
      iphoneRestSoundFile: (id: string, quiet: boolean) => string;
    };
    expect(iphoneRestSoundFile('forge', false)).toBe('forge_rest_done.wav');
    expect(iphoneRestSoundFile('bell', false)).toBe('forge_rest_bell.wav');
    expect(iphoneRestSoundFile('beep', false)).toBe('forge_rest_beep.wav');
    expect(iphoneRestSoundFile('whistle', false)).toBe('forge_rest_whistle.wav');
    expect(iphoneRestSoundFile('bell', true)).toBe('forge_rest_quiet.wav');
  });

  it('the words are the same as Android: Next, All sets done, Time for your next set', async () => {
    const m = (await load('ios')) as unknown as { restOverText: (n: string | null, d?: unknown) => string };
    expect(m.restOverText('Bench press · set 2')).toBe('Next: Bench press · set 2');
    expect(m.restOverText(null, null)).toBe('All sets done · Finish when ready');
    expect(m.restOverText(null)).toBe('Time for your next set');
  });

  it('the open app hides the banner only when its own timer rings for that same rest', async () => {
    const m = (await load('ios')) as unknown as {
      iphoneRestBanner: (alertEndsAt: unknown, appState: string, rest: { endsAt: number | null; overFrom: number | null }) => boolean;
    };
    const t = 1_700_000_000_000;
    expect(m.iphoneRestBanner(t, 'active', { endsAt: t, overFrom: null })).toBe(false);
    expect(m.iphoneRestBanner(t, 'active', { endsAt: null, overFrom: t })).toBe(false);
    // Control Centre pulled down: the in-app bell stays silent, so the banner must sound (G2 A1).
    expect(m.iphoneRestBanner(t, 'inactive', { endsAt: t, overFrom: null })).toBe(true);
    // Relaunched after the system closed the app: the timer is gone, the alert is the only one.
    expect(m.iphoneRestBanner(t, 'active', { endsAt: null, overFrom: null })).toBe(true);
    expect(m.iphoneRestBanner(t, 'background', { endsAt: t, overFrom: null })).toBe(true);
    // G5 review: +15 a moment before the end; the old alert lands while the timer still runs 15 s.
    expect(m.iphoneRestBanner(t, 'active', { endsAt: t + 15_000, overFrom: null })).toBe(false);
    // ...but with the app in the background the moved alert is still the member's only alert.
    expect(m.iphoneRestBanner(t, 'background', { endsAt: t + 15_000, overFrom: null })).toBe(true);
  });
});

describe('R-720 iPhone: one scheduled alert per rest', () => {
  it('a rest schedules "Rest is over" at its end, with the chosen sound, Time Sensitive', async () => {
    const m = await load('ios');
    h.prefs.restSound = 'whistle';
    const endsAt = Date.now() + 90_000;
    await m.scheduleRestEnd(endsAt, 'Squat · set 3');
    expect(fake.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    const r = lastSchedule();
    expect(r.identifier).toBe('forgeai-rest-end');
    expect(r.content.title).toBe('Rest is over');
    expect(r.content.body).toBe('Next: Squat · set 3');
    expect(r.content.sound).toBe('forge_rest_whistle.wav');
    expect(r.content.interruptionLevel).toBe('timeSensitive');
    expect((r.content.data as { kind: string; endsAt: number }).kind).toBe('rest');
    expect((r.content.data as { endsAt: number }).endsAt).toBe(endsAt);
    expect(r.trigger.type).toBe('date');
    expect(r.trigger.date).toBe(endsAt);
  });

  it('Workout sounds off: the silent file, so the iPhone only buzzes', async () => {
    const m = await load('ios');
    h.prefs.sounds = false;
    await m.scheduleRestEnd(Date.now() + 60_000, null);
    expect(lastSchedule().content.sound).toBe('forge_rest_quiet.wav');
  });

  it('-15 / +15 move the one alert and keep "All sets done" after the last set', async () => {
    const m = await load('ios');
    const start = Date.now();
    await m.scheduleRestEnd(start + 90_000, null, start, null);
    await m.scheduleRestEnd(start + 75_000, null, start);
    expect(fake.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    expect(lastSchedule().content.body).toBe('All sets done · Finish when ready');
    expect(lastSchedule().trigger.date).toBe(start + 75_000);
    expect(fake.cancelScheduledNotificationAsync).toHaveBeenCalledWith('forgeai-rest-end');
  });

  it('two quick taps: the newest time wins, never an older one scheduled last (G2 A3)', async () => {
    const m = await load('ios');
    let first = true;
    fake.cancelScheduledNotificationAsync.mockImplementation(async () => {
      if (first) {
        first = false;
        await new Promise((r) => setTimeout(r, 20));
      }
    });
    const now = Date.now();
    await Promise.all([m.scheduleRestEnd(now + 60_000, null), m.scheduleRestEnd(now + 45_000, null)]);
    expect(lastSchedule().trigger.date).toBe(now + 45_000);
    expect(fake.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });

  it('under 1 second left: nothing is scheduled, the old one is cancelled', async () => {
    const m = await load('ios');
    await m.scheduleRestEnd(Date.now() + 500, null);
    expect(fake.cancelScheduledNotificationAsync).toHaveBeenCalledWith('forgeai-rest-end');
    expect(fake.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('skip / finish / discard cancel the scheduled alert and clear a shown one', async () => {
    const m = await load('ios');
    await m.cancelRestEnd();
    expect(fake.cancelScheduledNotificationAsync).toHaveBeenCalledWith('forgeai-rest-end');
    expect(fake.dismissNotificationAsync).toHaveBeenCalledWith('forgeai-rest-end');
  });

  it('a tick with no rest after it cancels a stale iPhone alert (G2 A2)', async () => {
    const m = (await load('ios')) as unknown as { cancelIphoneRestAlert: () => Promise<void> };
    await m.cancelIphoneRestAlert();
    expect(fake.cancelScheduledNotificationAsync).toHaveBeenCalledWith('forgeai-rest-end');
    const store = fs.readFileSync(path.join(ROOT, 'src/tracker/store/restTimerStore.ts'), 'utf8');
    // The store's body, not its type line (which comes first and also says "afterTickRest:").
    const from = store.indexOf('afterTickRest: (sec, ');
    expect(from).toBeGreaterThan(0);
    const body = store.slice(from, from + 1500);
    expect(body).toContain('cancelIphoneRestAlert()');
  });

  it('the workout asks for iPhone notifications once, alerts and sound only', async () => {
    const m = (await load('ios')) as unknown as { ensureRestAlertPermission: () => Promise<void> };
    await m.ensureRestAlertPermission();
    await m.ensureRestAlertPermission();
    expect(fake.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(fake.requestPermissionsAsync).toHaveBeenCalledWith({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
    const screen = fs.readFileSync(path.join(ROOT, 'src/app/session/active.tsx'), 'utf8');
    expect(screen).toContain('ensureRestAlertPermission()');
  });

  it('the "Workout in progress" card stays Android only (G2 A4)', async () => {
    const m = await load('ios');
    await m.showWorkoutOngoing('Push day', '2 sets done');
    await m.clearWorkoutOngoing();
    expect(fake.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(fake.dismissNotificationAsync).not.toHaveBeenCalled();
  });
});

describe('R-720 Android side: unchanged', () => {
  it('a rest on Android takes Android\'s own rest card and never reaches the iPhone module', async () => {
    const m = await load('android');
    await m.scheduleRestEnd(Date.now() + 90_000, 'Row · set 1');
    await m.cancelRestEnd();
    // G5 review A3: silence from the iPhone fake alone cannot fail (its loader returns nothing on
    // Android). So also prove the Android path really ran: its rest card was shown, then cleared.
    expect(h.card).toEqual(['show', 'clear']);
    expect(fake.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(fake.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    expect(fake.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('a rest on iPhone never touches Android\'s rest card', async () => {
    const m = await load('ios');
    await m.scheduleRestEnd(Date.now() + 90_000, 'Row · set 1');
    await m.cancelRestEnd();
    expect(h.card).toEqual([]);
    expect(fake.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });
});

describe('R-720 the build carries it', () => {
  it('app.json: Time Sensitive entitlement and the 5 sound files in the notifications plugin', () => {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')).expo;
    expect(cfg.ios.entitlements['com.apple.developer.usernotifications.time-sensitive']).toBe(true);
    const plugin = (cfg.plugins as unknown[]).find((p) => Array.isArray(p) && p[0] === 'expo-notifications') as [string, { sounds: string[] }];
    const names = plugin[1].sounds.map((s) => path.basename(s)).sort();
    expect(names).toEqual(['forge_rest_beep.wav', 'forge_rest_bell.wav', 'forge_rest_done.wav', 'forge_rest_quiet.wav', 'forge_rest_whistle.wav']);
    for (const s of plugin[1].sounds) expect(fs.existsSync(path.join(ROOT, s))).toBe(true);
    // The quiet file is a real, silent 16-bit WAV (iOS would play its default chime for a bad file).
    const quiet = fs.readFileSync(path.join(ROOT, plugin[1].sounds.find((s) => s.endsWith('forge_rest_quiet.wav'))!));
    expect(quiet.subarray(0, 4).toString()).toBe('RIFF');
    expect(quiet.subarray(8, 12).toString()).toBe('WAVE');
    const data = quiet.subarray(44);
    expect(data.length).toBeGreaterThan(0);
    expect(data.every((b) => b === 0)).toBe(true);
  });

  it('Settings no longer says rest alerts outside the app are missing on iPhone', async () => {
    const { NOT_ON_IPHONE_YET } = await import('@/components/settings/settingsLines');
    expect(NOT_ON_IPHONE_YET).not.toContain('rest alerts');
  });
});

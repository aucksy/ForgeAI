/**
 * R-775 (D-66, tracker T125): a plank or other timed set counts down in a sheet whose JS timer stops
 * when the phone locks or another app comes to the front, so nothing rang at zero. Now the sheet
 * schedules ONE system alert "Time's up" for the end of the countdown, on both phones: Android
 * through expo-notifications on the rest sound's channel, iPhone through R-720's loader (the rest
 * sound file, Time Sensitive). The alert shows only when MettleUp is not fully open; open, the
 * sheet's own bell rings. Each sheet owns its alert (an owner token), a leftover one from a killed
 * app is cancelled at start, and nothing is scheduled while a past workout is being edited.
 * Design: docs/designs/R-775.md. Platform sides: every alert case runs with Platform.OS 'ios' and
 * 'android'.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  plat: { OS: 'android' as string },
  app: { currentState: 'background' as string, addEventListener: () => ({ remove: () => undefined }) },
  prefs: { sounds: true, restSound: 'forge' as string },
  card: { has: true },
  correcting: { on: false },
}));

vi.mock('react-native', () => ({ Platform: h.plat, AppState: h.app }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({
  useTrackerPrefs: { getState: () => h.prefs, subscribe: () => () => undefined },
}));
vi.mock('@/shop/gymPopup', () => ({ frontPushPost: () => null, gymPopupPlan: () => null }));
vi.mock('@/tracker/phone/liveWorkout', () => ({ liveWorkout: () => null }));
vi.mock('@/tracker/services/restCard', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/restCard');
  return { ...real, showRestCard: () => false, hasRestCard: () => h.card.has, clearRestCard: () => undefined };
});
vi.mock('@/tracker/store/activeWorkoutStore', () => ({
  isCorrecting: () => h.correcting.on,
  useActiveWorkout: { getState: () => ({ editingSessionId: null, pastLog: false }) },
}));

function fakeNotifications() {
  return {
    SchedulableTriggerInputTypes: { DATE: 'date' },
    AndroidImportance: { HIGH: 4, LOW: 2 },
    AndroidNotificationVisibility: { PUBLIC: 1 },
    setNotificationHandler: vi.fn(),
    setNotificationChannelAsync: vi.fn(async () => null),
    addNotificationReceivedListener: vi.fn(() => ({ remove: () => undefined })),
    addNotificationResponseReceivedListener: vi.fn(() => ({ remove: () => undefined })),
    getLastNotificationResponseAsync: vi.fn(async () => null),
    clearLastNotificationResponse: vi.fn(),
    cancelScheduledNotificationAsync: vi.fn(async () => undefined),
    dismissNotificationAsync: vi.fn(async () => undefined),
    scheduleNotificationAsync: vi.fn(async () => 'id'),
    getPresentedNotificationsAsync: vi.fn(async (): Promise<Array<{ request: { identifier: string } }>> => []),
    getPermissionsAsync: vi.fn(async () => ({ granted: true, canAskAgain: true, status: 'granted', ios: {} })),
    requestPermissionsAsync: vi.fn(async () => ({ granted: true, status: 'granted', ios: {} })),
  };
}

type Fake = ReturnType<typeof fakeNotifications>;
let fake: Fake;

type Hold = {
  HOLD_ID: string;
  holdChannel: (o: { hasCard: boolean; quiet: boolean; restSound: string }) => string;
  holdAlertWords: (name: string, goalSec: number) => { title: string; body: string };
  scheduleHoldEnd: (owner: object, endsAt: number, name: string, goalSec: number) => Promise<void>;
  cancelHoldEnd: (owner: object, dismiss?: boolean) => Promise<void>;
  ringHoldEndNow: (owner: object, endsAt: number, name: string, goalSec: number) => Promise<void>;
  setupWorkoutAlerts: () => Promise<void>;
};

async function load(os: 'ios' | 'android'): Promise<Hold> {
  h.plat.OS = os;
  vi.resetModules();
  const m = (await import('@/tracker/services/workoutAlerts')) as unknown as Record<string, unknown>;
  fake = fakeNotifications();
  (m.setIphoneNotificationsForTests as ((x: unknown) => void) | undefined)?.(fake);
  (m.setNotificationsForTests as ((x: unknown) => void) | undefined)?.(fake);
  return m as unknown as Hold;
}

type Req = { identifier: string; content: Record<string, unknown>; trigger: Record<string, unknown> };
const holdSchedules = (): Req[] =>
  (fake.scheduleNotificationAsync.mock.calls as unknown as [Req][]).map((c) => c[0]).filter((r) => r.identifier === 'forgeai-hold-end');

type Handler = { handleNotification: (n: unknown) => Promise<{ shouldShowBanner: boolean; shouldPlaySound: boolean }> };
async function handle(kind: string): Promise<{ shouldShowBanner: boolean; shouldPlaySound: boolean }> {
  const set = fake.setNotificationHandler.mock.calls as unknown as [Handler][];
  const hd = set.at(-1)![0];
  return hd.handleNotification({ request: { identifier: 'x', content: { data: { kind, endsAt: Date.now() } } } });
}

beforeEach(() => {
  h.prefs.sounds = true;
  h.prefs.restSound = 'forge';
  h.app.currentState = 'background';
  h.card.has = true;
  h.correcting.on = false;
});
afterEach(() => vi.restoreAllMocks());

describe('R-775 hold alert: pure parts', () => {
  it('words: "Time\'s up", the exercise and the seconds; never "done" or "Tap to rest"', async () => {
    const m = await load('android');
    const w = m.holdAlertWords('Plank', 60);
    expect(w.title).toBe("Time's up");
    expect(w.body).toBe('Plank: your 60 s hold is over.');
    expect(`${w.title} ${w.body}`).not.toMatch(/done|Tap to rest/i);
  });

  it('channel: the member\'s rest sound; Workout sounds off = buzz only; no rest card = the old rest channel', async () => {
    const m = await load('android');
    expect(m.holdChannel({ hasCard: true, quiet: false, restSound: 'forge' })).toBe('rest-over-sound');
    expect(m.holdChannel({ hasCard: true, quiet: false, restSound: 'bell' })).toBe('rest-over-sound-bell');
    expect(m.holdChannel({ hasCard: true, quiet: true, restSound: 'bell' })).toBe('rest-over-open');
    expect(m.holdChannel({ hasCard: false, quiet: false, restSound: 'bell' })).toBe('rest-timer');
  });

  it('holdEndedAt: the real end is start + goal - paused time (examples table)', async () => {
    const r = (await import('@/tracker/services/holdTimerRules')) as unknown as {
      holdEndedAt: (startedAt: number, pausedMs: number, goalSec: number) => number;
      holdEndSound: (appState: string, now: number, endedAt: number) => boolean;
    };
    const t = 1_700_000_000_000;
    // goal, paused, -> end ; the sheet's own clock (timerElapsedMs) reaches the goal at that moment.
    const table: Array<[number, number, number]> = [
      [60, 0, t + 60_000],
      [60, 15_000, t + 75_000],
      [30, 0, t + 30_000],
      [90, 120_000, t + 210_000],
    ];
    for (const [goal, paused, end] of table) expect(r.holdEndedAt(t, paused, goal)).toBe(end);
  });

  it('holdEndSound: the in-app bell only in front AND within 2 s of the real end (no bell on return)', async () => {
    const r = (await import('@/tracker/services/holdTimerRules')) as unknown as {
      holdEndSound: (appState: string, now: number, endedAt: number) => boolean;
    };
    const end = 1_700_000_000_000;
    expect(r.holdEndSound('active', end + 200, end)).toBe(true);
    expect(r.holdEndSound('active', end + 1_900, end)).toBe(true);
    // Back in the app 40 s after the alert rang: the save happens silently.
    expect(r.holdEndSound('active', end + 40_000, end)).toBe(false);
    // Control Centre down or a call banner: the system alert rings, the bell does not.
    expect(r.holdEndSound('inactive', end + 200, end)).toBe(false);
    expect(r.holdEndSound('background', end + 200, end)).toBe(false);
  });
});

describe.each(['android', 'ios'] as const)('R-775 hold alert on %s', (os) => {
  it('a countdown schedules ONE "Time\'s up" at its end, with the rest sound', async () => {
    const m = await load(os);
    h.prefs.restSound = 'bell';
    const owner = {};
    const endsAt = Date.now() + 60_000;
    await m.scheduleHoldEnd(owner, endsAt, 'Plank', 60);
    const all = holdSchedules();
    expect(all).toHaveLength(1);
    const r = all[0]!;
    expect(r.content.title).toBe("Time's up");
    expect(r.content.body).toBe('Plank: your 60 s hold is over.');
    expect((r.content.data as { kind: string }).kind).toBe('hold');
    expect(r.trigger.type).toBe('date');
    expect(r.trigger.date).toBe(endsAt);
    if (os === 'ios') {
      expect(r.content.sound).toBe('forge_rest_bell.wav');
      expect(r.content.interruptionLevel).toBe('timeSensitive');
    } else {
      expect(r.content.sound).toBe('default');
      expect(r.trigger.channelId).toBe('rest-over-sound-bell');
    }
  });

  it('Workout sounds off: buzz only (Android: the buzz channel, no sound; iPhone: the silent file)', async () => {
    const m = await load(os);
    h.prefs.sounds = false;
    await m.scheduleHoldEnd({}, Date.now() + 30_000, 'Wall sit', 30);
    const r = holdSchedules()[0]!;
    if (os === 'ios') expect(r.content.sound).toBe('forge_rest_quiet.wav');
    else {
      expect(r.content.sound).toBe(false);
      expect(r.trigger.channelId).toBe('rest-over-open');
    }
  });

  it('pause / save / close cancel only the sheet\'s own alert; another sheet\'s cancel does nothing', async () => {
    const m = await load(os);
    const mine = {};
    const other = {};
    await m.scheduleHoldEnd(mine, Date.now() + 45_000, 'Plank', 45);
    fake.cancelScheduledNotificationAsync.mockClear();
    await m.cancelHoldEnd(other);
    expect(fake.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('forgeai-hold-end');
    await m.cancelHoldEnd(mine);
    expect(fake.cancelScheduledNotificationAsync).toHaveBeenCalledWith('forgeai-hold-end');
    expect(fake.dismissNotificationAsync).toHaveBeenCalledWith('forgeai-hold-end');
  });

  // G5 review, finding 1: the sheet's clock can reach zero with the phone locked before a late (inexact) alarm.
  it('zero reached away from the app before the alarm: it rings now, and the save does not cancel it', async () => {
    const m = await load(os);
    const owner = {};
    const endsAt = Date.now() + 60_000;
    await m.scheduleHoldEnd(owner, endsAt, 'Plank', 60);
    fake.scheduleNotificationAsync.mockClear();
    fake.cancelScheduledNotificationAsync.mockClear();
    const ring = m.ringHoldEndNow(owner, endsAt, 'Plank', 60);
    // The sheet saves the set in the same moment; its cancel must pass the alert by.
    await m.cancelHoldEnd(owner, false);
    await ring;
    expect(fake.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
    const all = holdSchedules();
    expect(all).toHaveLength(1);
    expect(all[0]!.content.title).toBe("Time's up");
    expect(all[0]!.content.body).toBe('Plank: your 60 s hold is over.');
    if (os === 'ios') expect(all[0]!.trigger).toBeNull();
    else expect(all[0]!.trigger).toEqual({ channelId: 'rest-over-sound' });
  });

  it('zero reached away after the alert already rang: no second ring', async () => {
    const m = await load(os);
    const owner = {};
    const endsAt = Date.now() + 60_000;
    await m.scheduleHoldEnd(owner, endsAt, 'Plank', 60);
    fake.scheduleNotificationAsync.mockClear();
    fake.getPresentedNotificationsAsync.mockResolvedValueOnce([{ request: { identifier: 'forgeai-hold-end' } }]);
    await m.ringHoldEndNow(owner, endsAt, 'Plank', 60);
    expect(holdSchedules()).toHaveLength(0);
    // Another sheet's ring does nothing either.
    await m.ringHoldEndNow({}, endsAt, 'Plank', 60);
    expect(holdSchedules()).toHaveLength(0);
  });

  it('a leftover alert from a killed app is cancelled when the alerts are set up', async () => {
    const m = await load(os);
    await m.setupWorkoutAlerts();
    expect(fake.cancelScheduledNotificationAsync).toHaveBeenCalledWith('forgeai-hold-end');
  });

  it('editing a past workout (isCorrecting): no alert', async () => {
    const m = await load(os);
    h.correcting.on = true;
    await m.scheduleHoldEnd({}, Date.now() + 60_000, 'Plank', 60);
    expect(holdSchedules()).toHaveLength(0);
  });

  it('an end less than a second away: no alert (the sheet\'s bell rings)', async () => {
    const m = await load(os);
    await m.scheduleHoldEnd({}, Date.now() + 500, 'Plank', 60);
    expect(holdSchedules()).toHaveLength(0);
  });

  it('shown when MettleUp is not fully open; hidden when open (the sheet rings itself)', async () => {
    const m = await load(os);
    await m.setupWorkoutAlerts();
    h.app.currentState = 'background';
    expect((await handle('hold')).shouldShowBanner).toBe(true);
    expect((await handle('hold')).shouldPlaySound).toBe(true);
    h.app.currentState = 'inactive';
    expect((await handle('hold')).shouldShowBanner).toBe(true);
    h.app.currentState = 'active';
    expect((await handle('hold')).shouldShowBanner).toBe(false);
    expect((await handle('hold')).shouldPlaySound).toBe(false);
  });
});

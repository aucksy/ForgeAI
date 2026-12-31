/**
 * R-1136, part 2: the alerts are heard, and the app says which kind of alert the phone blocks. The rules are in
 * openspec/changes/alerts-and-changes-in-time (specs/alerts-heard, design D8 to D13). restCard.ts and workoutAlerts.ts
 * are the real ones, with no native part; expo-notifications is a stand-in that says what the phone allows.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// 'test' while the files load (as in every other test of the workout store); beforeEach makes it an Android phone.
const phone = vi.hoisted(() => ({ OS: 'test', heard: [] as string[] }));
// vitest aliases react-native, async-storage and the expo parts to ONE stub file: this one stand-in carries them all.
vi.mock('@react-native-async-storage/async-storage', () => {
  const fixed: Record<string, unknown> = {
    default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
    Platform: {
      get OS() {
        return phone.OS;
      },
      select: (o: Record<string, unknown>) => o.android ?? o.default,
    },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    AccessibilityInfo: { announceForAccessibility: () => undefined },
  };
  return new Proxy(
    {},
    {
      has: () => true,
      get(_t, k) {
        if (k === '__esModule') return true;
        if (k === 'then' || typeof k === 'symbol') return undefined;
        if (k in fixed) return fixed[k];
        return () => {
          throw new Error(`native ${String(k)} in a unit test`);
        };
      },
    },
  ) as Record<string, unknown>;
});
vi.mock('@/tracker/services/workoutSounds', () => ({
  playWorkoutSound: (kind: string) => {
    phone.heard.push(kind);
  },
}));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, tap: () => undefined, thud: () => undefined, warn: () => undefined }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: async () => undefined,
}));

import { notificationsLine } from '@/components/settings/settingsLines';
import { GYM_MESSAGES_CHANNEL } from '@/shop/gymPopup';
import { NOTICE_SWITCH_TITLE } from '@/shop/noticeAlertWords';
import { reminderCaption, remindersBlocked, remindersBlockedBy, setRemindersModuleForTest } from '@/tracker/phone/reminders';
import { alertKindFrom, alertKindNote, readAlertKind, setAlertKindModuleForTest, type AlertKind, type AlertKindState } from '@/tracker/services/alertKind';
import { ONE_REST_ALERT_OFF, openFixFor, restAlertStatus, showAlertStatus, statusText } from '@/tracker/services/restAlertAccess';
import { clearRestCard, phoneMayRing, ringerMode, setRestNativeForTest, showRestCard } from '@/tracker/services/restCard';
import { afterTick } from '@/tracker/services/tickFollowUp';
import { setNotificationsForTests } from '@/tracker/services/workoutAlerts';
import { useActiveWorkout, type DraftExercise } from '@/tracker/store/activeWorkoutStore';
import { useRestTimer } from '@/tracker/store/restTimerStore';
import { useWorkoutUi } from '@/tracker/store/workoutUiStore';

const SRC = join(__dirname, '..', '..', 'src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8').replace(/\r\n/g, '\n');

/** expo's own numbers (not Android's 0, 2, 3, 4). */
const IMP = { NONE: 2, LOW: 4, DEFAULT: 5, HIGH: 6 };
const LOUD = { importance: IMP.DEFAULT, sound: 'default' as string | null, enableVibrate: false };

/** What the phone allows: all notifications, and each kind that was made (one that is not here was never made). */
const allows = { granted: true, kinds: {} as Record<string, typeof LOUD> };
const library = {
  AndroidImportance: IMP,
  getPermissionsAsync: async () => ({ granted: allows.granted }),
  getNotificationChannelAsync: async (id: string) => allows.kinds[id] ?? null,
};

beforeEach(() => {
  phone.OS = 'android';
  allows.granted = true;
  allows.kinds = {};
  setNotificationsForTests(library);
  setRemindersModuleForTest(library);
  setAlertKindModuleForTest(library);
  setRestNativeForTest(null);
});

describe('what the phone allows for one kind of alert (D8)', () => {
  const ch = (importance: number, hasSound: boolean, vibrates = false) => ({ importance, hasSound, vibrates });

  it('all notifications off, or not known, comes first', () => {
    expect(alertKindFrom(false, ch(IMP.NONE, false), IMP, false, false)).toBe('all-off');
    expect(alertKindFrom(false, null, IMP, true, true)).toBe('all-off');
    expect(alertKindFrom(null, ch(IMP.NONE, false), IMP, false, false)).toBeNull();
  });

  it('a kind that was never made is ok', () => {
    expect(alertKindFrom(true, null, IMP, false, false)).toBe('ok');
    expect(alertKindFrom(true, null, IMP, true, true)).toBe('ok');
  });

  it('switched off, or lowered under the normal importance', () => {
    expect(alertKindFrom(true, ch(IMP.NONE, true), IMP, false, false)).toBe('kind-off');
    expect(alertKindFrom(true, ch(IMP.NONE, false), IMP, true, true)).toBe('kind-off');
    expect(alertKindFrom(true, ch(IMP.LOW, true, true), IMP, false, false)).toBe('silent');
    expect(alertKindFrom(true, ch(IMP.LOW, false), IMP, true, true)).toBe('silent');
  });

  it('a sound, or a buzz only, is ok', () => {
    expect(alertKindFrom(true, ch(IMP.DEFAULT, true), IMP, false, true)).toBe('ok');
    expect(alertKindFrom(true, ch(IMP.HIGH, true), IMP, true, true)).toBe('ok');
    expect(alertKindFrom(true, ch(IMP.DEFAULT, false, true), IMP, false, true)).toBe('ok');
  });

  it('no sound: the app rings for a gym message on a phone that takes the sound; a reminder is silent on both', () => {
    for (const vibrates of [false, true]) {
      expect(alertKindFrom(true, ch(IMP.DEFAULT, false, vibrates), IMP, true, true)).toBe('app-rings');
      expect(alertKindFrom(true, ch(IMP.DEFAULT, false, vibrates), IMP, true, false)).toBe('ok');
    }
    expect(alertKindFrom(true, ch(IMP.DEFAULT, false), IMP, false, true)).toBe('silent');
    expect(alertKindFrom(true, ch(IMP.DEFAULT, false), IMP, false, false)).toBe('silent');
  });

  it('is read from the phone each time', async () => {
    expect(await readAlertKind('workout-reminders', false)).toBe('ok');
    allows.kinds['workout-reminders'] = { ...LOUD, importance: IMP.NONE };
    expect(await readAlertKind('workout-reminders', false)).toBe('kind-off');
    expect(await readAlertKind('gym-reminders', false)).toBe('ok');
    allows.kinds['workout-reminders'] = { ...LOUD, sound: null };
    expect(await readAlertKind('workout-reminders', false)).toBe('silent');
    allows.kinds['workout-reminders'] = { ...LOUD, sound: null, enableVibrate: true };
    expect(await readAlertKind('workout-reminders', false)).toBe('ok');
    allows.granted = false;
    expect(await readAlertKind('workout-reminders', false)).toBe('all-off');
  });

  it('asks the phone itself too, and knows a phone that takes the sound', async () => {
    allows.kinds['gym-messages'] = { ...LOUD, sound: null };
    setRestNativeForTest({ phoneTakesSound: () => true });
    expect(await readAlertKind('gym-messages', true)).toBe('app-rings');
    setRestNativeForTest({ phoneTakesSound: () => false });
    expect(await readAlertKind('gym-messages', true)).toBe('ok');
    // The permission still says yes, but the phone holds every notification of the app.
    setRestNativeForTest({ phoneTakesSound: () => true, notificationsEnabled: () => false });
    expect(await readAlertKind('gym-messages', true)).toBe('all-off');
  });

  it('an iPhone, a build with no notifications, and a phone that does not answer say nothing', async () => {
    allows.kinds['gym-reminders'] = { ...LOUD, importance: IMP.NONE };
    phone.OS = 'ios';
    expect(await readAlertKind('gym-reminders', false)).toBeNull();
    phone.OS = 'android';
    setAlertKindModuleForTest(null);
    expect(await readAlertKind('gym-reminders', false)).toBeNull();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    setAlertKindModuleForTest({
      ...library,
      getNotificationChannelAsync: async () => {
        throw new Error('gone');
      },
    });
    expect(await readAlertKind('gym-reminders', false)).toBeNull();
    expect(warn.mock.calls.length).toBe(1);
    warn.mockRestore();
  });
});

describe('the line about one kind of alert (D8)', () => {
  const ROWS: [AlertKind, string, string][] = [
    ['gym-messages', "Messages from your gym are off in your phone's settings", 'Messages from your gym make no sound on this phone'],
    ['gym-reminders', "Reminders from your gym are off in your phone's settings", 'Reminders from your gym make no sound on this phone'],
    ['workout-reminders', "Workout reminders are off in your phone's settings", 'Workout reminders make no sound on this phone'],
  ];

  it('names the kind, and says what a tap does', () => {
    for (const [kind, off, silent] of ROWS) {
      expect(alertKindNote(kind, true, 'kind-off')).toEqual({ row: { title: off, sub: 'Tap to turn them on.' } });
      expect(alertKindNote(kind, true, 'silent')).toEqual({ row: { title: silent, sub: 'Tap to turn the sound on.' } });
    }
  });

  it('a phone that takes the sound: one text and no row, with the name of the switch as the page has it', () => {
    expect(NOTICE_SWITCH_TITLE).toBe('Messages from my gym');
    expect(alertKindNote('gym-messages', true, 'app-rings')).toEqual({
      text: 'MettleUp can play the sound for these messages itself, even if you choose "None" in your phone\'s settings. To stop the sound and the pop-ups, turn off "Messages from my gym".',
    });
  });

  it('nothing when all is well, when the lines for all notifications speak, and when it is not known', () => {
    for (const [kind] of ROWS) for (const s of ['ok', 'all-off', null] as AlertKindState[]) expect(alertKindNote(kind, true, s)).toBeNull();
  });

  it("nothing when the member's own switch is off", () => {
    for (const [kind] of ROWS) for (const s of ['kind-off', 'silent', 'app-rings'] as AlertKindState[]) expect(alertKindNote(kind, false, s)).toBeNull();
  });

  it('stands under each of the three switches and opens the page of this kind, never a question', () => {
    const row = read('components/settings/AlertKindRow.tsx');
    expect(row).toContain('if (openChannelSettings(kind)) return;');
    expect(row).toContain('Linking.openSettings()');
    expect(row).toContain("readAlertKind(kind, kind === 'gym-messages')");
    expect(row).toMatch(/if \(st === 'active'\) read\(\);/);
    expect(row).toContain('testID="alert-kind-app-rings"');
    expect(row).toContain('testID={`alert-kind-${kind}`}');
    expect(row + read('tracker/services/alertKind.ts')).not.toMatch(/ensureAlertPermission|requestPermissions/);
    const gym = read('components/settings/GymSettings.tsx');
    const messages = gym.slice(gym.indexOf('export function GymMessagesSwitch('), gym.indexOf('export function GymRemindersSwitch('));
    expect(messages.indexOf('<AlertKindRow kind="gym-messages" on={on} />')).toBeGreaterThan(messages.indexOf('testID="gym-messages-blocked"'));
    const reminders = gym.slice(gym.indexOf('export function GymRemindersSwitch('));
    expect(reminders.indexOf('<AlertKindRow kind="gym-reminders" on={on} />')).toBeGreaterThan(reminders.indexOf('title="Notifications are off for MettleUp"'));
    expect(read('tracker/phone/PhoneCard.tsx')).toMatch(/<ToggleRow icon="clock" title="Workout reminders"[^\n]*\n\s*<AlertKindRow kind="workout-reminders" on=\{on\} \/>/);
  });

  it('each kind is the id of the channel that the app makes', () => {
    expect(GYM_MESSAGES_CHANNEL).toBe('gym-messages');
    expect(read('shop/gymReminders.ts')).toContain("export const GYM_CHANNEL = 'gym-reminders';");
    expect(read('tracker/phone/reminders.ts')).toContain("const CHANNEL = 'workout-reminders';");
  });
});

describe('workout reminders: all off, or only this kind (D8)', () => {
  it('says what blocks them', async () => {
    expect(await remindersBlockedBy()).toBeNull();
    allows.kinds['workout-reminders'] = LOUD;
    expect(await remindersBlockedBy()).toBeNull();
    allows.kinds['workout-reminders'] = { ...LOUD, importance: IMP.NONE };
    expect(await remindersBlockedBy()).toBe('kind');
    allows.granted = false;
    expect(await remindersBlockedBy()).toBe('all');
    allows.kinds = {};
    expect(await remindersBlockedBy()).toBe('all');
    // The permission still says yes, but the phone holds every notification of the app.
    allows.granted = true;
    setRestNativeForTest({ notificationsEnabled: () => false });
    expect(await remindersBlockedBy()).toBe('all');
  });

  it('another kind that is off does not block them, and a phone that is not known says nothing', async () => {
    allows.kinds['gym-reminders'] = { ...LOUD, importance: IMP.NONE };
    expect(await remindersBlockedBy()).toBeNull();
    setRemindersModuleForTest(null);
    expect(await remindersBlockedBy()).toBeNull();
  });

  it('the caption says which', () => {
    const o = { on: true, blocked: true, next: 'Mon 6:00 pm', days: 3 };
    expect(reminderCaption({ ...o, kindOnly: true })).toBe('This switch is on, but your phone blocks workout reminders, so you will not get any.');
    expect(reminderCaption({ ...o, kindOnly: false })).toBe('Notifications are off for MettleUp, so no reminder can arrive.');
    expect(reminderCaption(o)).toBe('Notifications are off for MettleUp, so no reminder can arrive.');
    // Not blocked, or the switch is off: as before.
    expect(reminderCaption({ ...o, blocked: false, kindOnly: true })).toMatch(/^Next: Mon 6:00 pm\./);
    expect(reminderCaption({ ...o, on: false, kindOnly: true })).toMatch(/^A quiet reminder/);
  });

  it('"Turn on notifications" shows only when all of them are off; "Try again" keeps its rule', () => {
    const card = read('tracker/phone/PhoneCard.tsx');
    expect(card).toMatch(/\{on && blockedBy === 'all' \? \(\s*<View[^>]*>\s*<GhostButton\s*label="Turn on notifications"/);
    expect(card).toContain("kindOnly: blockedBy === 'kind',");
    expect(card).toContain('{on && failed && !blocked && days.length > 0 ? (');
    expect(card).toContain('const blocked = blockedBy !== null;');
    expect(card).not.toMatch(/setBlocked\(/);
  });
});

describe('Settings tells the truth about reminders (D10)', () => {
  it('says that the phone blocks them, and promises no time', () => {
    expect(notificationsLine(true, '6:00 pm', true)).toBe('Reminders on, but your phone blocks them');
  });

  it('every other line is as before', () => {
    expect(notificationsLine(true, '6:00 pm', false)).toBe('Reminders on, 6:00 pm');
    expect(notificationsLine(true, '6:00 pm')).toBe('Reminders on, 6:00 pm');
    expect(notificationsLine(false, '6:00 pm', true)).toBe('Reminders off');
    expect(notificationsLine(false, '6:00 pm')).toBe('Reminders off');
  });

  it('reads the phone at each visit and each return; only a sure yes counts', async () => {
    const page = read('app/settings/index.tsx');
    const state = page.slice(page.indexOf('const readState = useCallback('), page.indexOf('useFocusEffect('));
    expect(state).toMatch(/remindersBlocked\(\)\s*\.then\(\(b\) => setRemindersStopped\(b === true\)\)/);
    expect(page).toContain('notificationsLine(remindersOn, fmtReminderTime(reminderMinutes), remindersStopped)');
    allows.kinds['workout-reminders'] = { ...LOUD, importance: IMP.NONE };
    expect(await remindersBlocked()).toBe(true);
    setRemindersModuleForTest(null); // an iPhone: not known
    expect(await remindersBlocked()).toBeNull();
  });
});

describe('the workout says it when only the rest alert is off (D11)', () => {
  const on = { notifications: true, exact: true, restricted: false } as const;

  it("a rest alert's own switch is told apart from all off; a muted one is neither (the app rings for the rest itself)", () => {
    expect(restAlertStatus({ ...on, channel: 'blocked' })).toBe('one-off');
    expect(restAlertStatus({ ...on, notifications: false, channel: 'ok' })).toBe('off');
    expect(restAlertStatus({ ...on, notifications: false, channel: 'blocked' })).toBe('off');
    expect(restAlertStatus({ ...on, channel: 'silenced' })).toBe('silenced');
    expect(restAlertStatus({ ...on, channel: 'ok' })).toBe('on-time');
  });

  it('the words say one alert, never that no alert comes', () => {
    expect(ONE_REST_ALERT_OFF).toBe("One rest alert is off in your phone's settings.");
    expect(showAlertStatus('one-off')).toBe(true);
    expect(statusText('one-off')).toEqual({
      title: 'Rest alerts: One is off — tap to fix',
      caption: "One rest alert is off in your phone's settings. Tap to turn it on",
    });
    expect(statusText('off').title).toBe('Rest alerts: Off — notifications are blocked');
    const bar = read('tracker/components/RestTimerBar.tsx');
    expect(bar).toContain(`off: { text: "Alerts off — your phone won't buzz when rest is over.", a11y: 'Rest alerts are off. Turn on notifications' },`);
    expect(bar).toContain("'one-off': { text: ONE_REST_ALERT_OFF, a11y: `${ONE_REST_ALERT_OFF} Turn it on` },");
  });

  it('"Turn on" opens the page of the blocked alert; with all of them off, the notification page of the app', () => {
    const opened: string[] = [];
    const page = (name: string) => () => {
      opened.push(name);
      return true;
    };
    setRestNativeForTest({ openAlertChannelSettings: page('this alert'), openNotificationSettings: page('all notifications') });
    openFixFor('one-off');
    expect(opened).toEqual(['this alert']);
    openFixFor('off');
    expect(opened).toEqual(['this alert', 'all notifications']);
    const bar = read('tracker/components/RestTimerBar.tsx');
    expect(bar).toContain('if (checks.alertsOff) openFixFor(checks.alertsOff);');
    expect(bar).not.toContain("openFixFor('off')");
  });

  it('the rest bar asks this rule, once in each workout', () => {
    const bar = read('tracker/components/RestTimerBar.tsx');
    const checks = bar.slice(bar.indexOf('function useAlertChecks('), bar.indexOf('export function RestTimerBar('));
    expect(checks).toContain('const status = restAlertStatus(a);');
    expect(checks).toContain("if (status === 'off' || status === 'one-off') {");
    expect(checks).not.toContain('a.notifications === false');
    expect(checks).toContain('const first = prefs.alertsHintFor !== key;');
  });
});

describe('no loud sound on a silent phone (D12)', () => {
  /** A set of 80 kg against a best of 75 kg is ticked; no rest follows it. Answers with the sounds that played. */
  function tickRecord(): string[] {
    phone.heard.length = 0;
    useWorkoutUi.setState({ record: null });
    useRestTimer.setState({ endsAt: null, startedAt: null, source: null, defaultSec: 0 });
    const ex = {
      key: 'a',
      exerciseId: 'bench',
      name: 'Bench Press',
      muscleGroup: 'chest',
      equipment: 'barbell',
      previousSets: [],
      restSec: 0,
      bests: { weightKg: 75, e1rm: 85 },
      sets: [{ key: 's1', weightKg: 80, reps: 5, isWarmup: false, done: true, doneAt: Date.now() }],
    } as unknown as DraftExercise;
    useActiveWorkout.setState({
      active: true,
      hydrated: true,
      committing: false,
      startedAt: Date.now() - 600_000,
      editingSessionId: null,
      pastLog: false,
      easyWeek: false,
      exercises: [ex],
    } as never);
    afterTick('a', 's1');
    return [...phone.heard];
  }

  /** The phone's native part: its own alert rings for a rest ('native'); `ringer` is 0 silent, 1 vibrate, 2 normal. */
  function phoneWithRinger(ringer: number): void {
    setRestNativeForTest({ show: () => true, clear: () => true, restBell: () => 'native', ringerMode: () => ringer });
    expect(showRestCard(Date.now(), Date.now() + 90_000, null)).toBe(true);
  }

  afterEach(() => {
    clearRestCard(true);
    useActiveWorkout.setState({ active: false, exercises: [] } as never);
    phone.heard.length = 0;
  });

  it('a ringing phone plays the record sound one time, also after a rest that the phone rang for', () => {
    phoneWithRinger(2);
    expect(ringerMode()).toBe('silent'); // the answer for the rest bell, never the one for a record
    expect(phoneMayRing()).toBe(true);
    expect(tickRecord()).toEqual(['record']);
    expect(useWorkoutUi.getState().record?.exercise).toBe('Bench Press');
  });

  it('a phone on silent or on vibrate stays quiet, and the record still shows', () => {
    for (const ringer of [0, 1]) {
      phoneWithRinger(ringer);
      expect(phoneMayRing()).toBe(false);
      expect(tickRecord()).toEqual([]);
      expect(useWorkoutUi.getState().record?.exercise).toBe('Bench Press');
    }
  });

  it("the phone's alert rings only for a rest that its card holds: with no such rest the app rings the bell", () => {
    phoneWithRinger(2);
    clearRestCard(true);
    expect(ringerMode()).toBe('normal');
  });

  it('no native part (an iPhone, an old build): the sound plays as before', () => {
    expect(phoneMayRing()).toBe(true);
    expect(tickRecord()).toEqual(['record']);
  });

  it('the end of a plank: the sound asks the phone, the buzz does not; a sound tried in Settings asks nothing', () => {
    expect(read('tracker/components/HoldTimerSheet.tsx')).toMatch(/\n\s+success\(\);\n\s+if \(phoneMayRing\(\)\) playWorkoutSound\('rest'\);/);
    const sounds = read('tracker/services/workoutSounds.ts');
    expect(sounds.slice(sounds.indexOf('export function previewRestSound('))).not.toMatch(/phoneMayRing|ringerMode/);
  });
});

describe('Undo stays long enough in a workout (D13)', () => {
  it('"Set removed" is drawn by the Undo bar that every other place uses, with its clock', () => {
    const page = read('app/session/active.tsx');
    expect(page).toMatch(/<UndoBarSpot key=\{lastDeleted\.set\.key\} message="Set removed" onAction=\{undoDelete\} onDismiss=\{dismissUndo\} \/>/);
    expect(page).not.toContain('4000');
    expect(page).not.toContain('active-undo'); // old words on purpose
  });

  it('the bar asks the phone once how long to stay, and an iPhone reads it out', () => {
    const bar = read('components/ui/UndoBar.tsx');
    expect(bar).toContain('AccessibilityInfo.isScreenReaderEnabled()');
    expect(bar).toContain('AccessibilityInfo.getRecommendedTimeoutMillis(UNDO_MIN_MS)');
    expect(bar).toContain('if (onIphone()) AccessibilityInfo.announceForAccessibility(message);');
    expect(bar).toContain('accessibilityLiveRegion="polite"');
  });
});

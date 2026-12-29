/**
 * Phase 2, packet D — a rest timer you never miss (RT-02 … RT-11, LW-29, owner decision D8 = A).
 * Each test fails on the code before this packet.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = { schedule: [] as unknown[][], cancel: 0, sound: 0, haptic: 0 };
let ringer: 'normal' | 'vibrate' | 'silent' | null = 'normal';
let metaFails = false;
vi.mock('@/tracker/services/workoutAlerts', () => ({
  scheduleRestEnd: async (...a: unknown[]) => {
    calls.schedule.push(a);
  },
  cancelRestEnd: async () => {
    calls.cancel += 1;
  },
}));
vi.mock('@/tracker/services/restCard', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/restCard');
  return { ...real, ringerMode: () => ringer };
});
vi.mock('@/tracker/services/workoutSounds', () => ({
  playWorkoutSound: () => {
    calls.sound += 1;
  },
}));
vi.mock('@/lib/haptics', () => ({
  success: () => {
    calls.haptic += 1;
  },
}));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: async () => {
    if (metaFails) throw new Error('disk full');
  },
}));
// react-native and the other native packages share one stub file, so this stands in for all of
// them: the app is on screen; anything else behaves like the stub (a function that throws).
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = { AppState: { currentState: 'active' }, Platform: { OS: 'test' } };
  const stub: unknown = new Proxy(
    {},
    {
      has: () => true,
      get(_t, k) {
        if (k === 'default') return stub;
        if (k === '__esModule') return true;
        if (k === 'then' || typeof k === 'symbol') return undefined;
        if (k in fixed) return fixed[k];
        return () => {
          throw new Error(`native ${String(k)} in a unit test`);
        };
      },
    },
  );
  return stub as Record<string, unknown>;
});

import { REST_CHOICES, parseCustomRest } from '@/tracker/services/restRules';
import { EXACT_ASK, EXACT_ASK_COOLDOWN_MS, restAlertStatus, shouldAskExact, statusText } from '@/tracker/services/restAlertAccess';
import { clockTime, ongoingText } from '@/tracker/services/workoutPresence';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import type { DraftExercise, DraftSet } from '@/tracker/store/activeWorkoutStore';
import { useRestTimer } from '@/tracker/store/restTimerStore';

function set(key: string, patch: Partial<DraftSet> = {}): DraftSet {
  return { key, weightKg: 60, reps: 8, isWarmup: false, done: false, ...patch };
}
function bench(sets: DraftSet[]): DraftExercise {
  return { key: 'e1', exerciseId: 'bench', name: 'Bench', muscleGroup: 'chest', equipment: 'barbell', previousSets: [], sets };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  calls.schedule = [];
  calls.cancel = 0;
  calls.sound = 0;
  calls.haptic = 0;
  ringer = 'normal';
  metaFails = false;
  useRestTimer.setState({ endsAt: null, startedAt: null, defaultSec: 90, loaded: true, durationSec: 90, source: null });
  useActiveWorkout.setState({ active: true, startedAt: 1_000_000, editingSessionId: null, exercises: [] });
});
afterEach(() => vi.useRealTimers());

describe('RT-03 / LW-29: unticking the set that started the rest', () => {
  it('cancels that rest', () => {
    useActiveWorkout.setState({ exercises: [bench([set('s1'), set('s2')])] });
    const st = useActiveWorkout.getState();
    st.toggleDone('e1', 's1');
    useRestTimer.getState().start(90, 'Bench, set 2');
    expect(useRestTimer.getState().endsAt).not.toBeNull();
    st.toggleDone('e1', 's1'); // untick
    expect(useRestTimer.getState().endsAt).toBeNull();
    expect(calls.cancel).toBe(1);
  });

  it('a quick double tap leaves no rest running', () => {
    useActiveWorkout.setState({ exercises: [bench([set('s1')])] });
    const st = useActiveWorkout.getState();
    st.toggleDone('e1', 's1');
    useRestTimer.getState().start(90, null);
    st.toggleDone('e1', 's1'); // second tap of the double tap
    expect(useRestTimer.getState().endsAt).toBeNull();
    vi.advanceTimersByTime(100_000);
    expect(calls.sound).toBe(0);
  });

  it('unticking a different set leaves the rest alone', () => {
    useActiveWorkout.setState({ exercises: [bench([set('s1', { done: true }), set('s2')])] });
    const st = useActiveWorkout.getState();
    st.toggleDone('e1', 's2');
    useRestTimer.getState().start(90, null);
    st.toggleDone('e1', 's1'); // an older set
    expect(useRestTimer.getState().endsAt).not.toBeNull();
  });
});

describe('R-674: a rest from a watch Done starts at the Done time', () => {
  it('start and afterTickRest take the watch Done time, so both clocks end together', () => {
    useRestTimer.getState().start(120, null, null, 1_000_000 - 4_000);
    expect(useRestTimer.getState().startedAt).toBe(996_000);
    expect(useRestTimer.getState().endsAt).toBe(996_000 + 120_000);
    useRestTimer.getState().afterTickRest(90, null, null, 1_000_000 - 2_000);
    expect(useRestTimer.getState().endsAt).toBe(998_000 + 90_000);
  });

  it('no time, or a time after now, starts the rest now (as before)', () => {
    useRestTimer.getState().start(120, null, null);
    expect(useRestTimer.getState().startedAt).toBe(1_000_000);
    useRestTimer.getState().start(120, null, null, 1_000_000 + 5_000);
    expect(useRestTimer.getState().startedAt).toBe(1_000_000);
  });

  it('the set that started it still cancels it when unticked', () => {
    useActiveWorkout.setState({ exercises: [bench([set('s1'), set('s2')])] });
    const st = useActiveWorkout.getState();
    st.toggleDone('e1', 's1');
    useRestTimer.getState().start(90, null, null, 1_000_000 - 4_000);
    st.toggleDone('e1', 's1'); // untick
    expect(useRestTimer.getState().endsAt).toBeNull();
  });
});

describe('RT-04: −15 with less than 15 s left', () => {
  it('ends the rest quietly — no bell, no haptic, no "Rest is over"', () => {
    useRestTimer.getState().start(30, null);
    vi.advanceTimersByTime(20_000);
    useRestTimer.getState().addSec(-15);
    expect(useRestTimer.getState().endsAt).toBeNull();
    vi.advanceTimersByTime(1_000);
    expect(calls.sound).toBe(0);
    expect(calls.haptic).toBe(0);
    expect(calls.cancel).toBe(1); // card and alarm cleared, nothing posted
    expect(calls.schedule).toHaveLength(1); // only the start; no re-post ending "now"
  });
});

describe('RT-08: the bell follows the ringer', () => {
  it('rings on normal, stays silent on vibrate and silent', () => {
    useRestTimer.getState().start(10, null);
    vi.advanceTimersByTime(10_000);
    expect(calls.sound).toBe(1);
    ringer = 'vibrate';
    useRestTimer.getState().start(10, null);
    vi.advanceTimersByTime(10_000);
    expect(calls.sound).toBe(1);
    expect(calls.haptic).toBe(2);
    ringer = 'silent';
    useRestTimer.getState().start(10, null);
    vi.advanceTimersByTime(10_000);
    expect(calls.sound).toBe(1);
  });
});

describe('RT-11: a default rest that cannot be saved says so', () => {
  it('reports failure instead of claiming it was kept', async () => {
    metaFails = true;
    await expect(useRestTimer.getState().setDefaultSec(120)).resolves.toBe(false);
    metaFails = false;
    await expect(useRestTimer.getState().setDefaultSec(150)).resolves.toBe(true);
    expect(useRestTimer.getState().defaultSec).toBe(150);
  });
});

describe('RT-09: longer rests and a custom length', () => {
  it('offers up to 10:00', () => {
    expect(REST_CHOICES).toEqual([0, 30, 45, 60, 90, 120, 150, 180, 210, 240, 300, 360, 480, 600]);
  });
  it('reads minutes and seconds typed by the member', () => {
    expect(parseCustomRest('7', '')).toBe(420);
    expect(parseCustomRest('2', '45')).toBe(165);
    expect(parseCustomRest('', '20')).toBe(20);
    expect(parseCustomRest('10', '30')).toBeNull(); // over 10:00
    expect(parseCustomRest('0', '3')).toBeNull(); // under 0:05
    expect(parseCustomRest('1', '75')).toBeNull();
    expect(parseCustomRest('a', '')).toBeNull();
    expect(parseCustomRest('', '')).toBeNull();
  });
});

describe('RT-05: one card during a rest, the phone\'s own clock', () => {
  const exercises = [{ sets: [{ done: true, isWarmup: false }, { done: false, isWarmup: false }] }];
  it('keeps the set count while the rest card shows the rest', () => {
    expect(ongoingText(exercises, null)).toBe('1 of 2 sets done');
  });
  it('uses the 24-hour clock when the phone does', () => {
    const at = new Date(2026, 9, 5, 18, 42).getTime();
    expect(clockTime(at, true)).toBe('18:42');
    expect(clockTime(new Date(2026, 9, 5, 0, 5).getTime(), true)).toBe('00:05');
    expect(ongoingText(exercises, at, true)).toBe('Rest · next set at 18:42');
    expect(ongoingText(exercises, at)).toBe('Rest · next set at 6:42 pm');
  });
});

describe('D8 / RT-02: rest alert status', () => {
  it('names the three states', () => {
    expect(restAlertStatus({ notifications: true, exact: true })).toBe('on-time');
    expect(restAlertStatus({ notifications: true, exact: false })).toBe('may-be-late');
    expect(restAlertStatus({ notifications: false, exact: false })).toBe('off');
    expect(restAlertStatus({ notifications: false, exact: true })).toBe('off');
    expect(restAlertStatus({ notifications: null, exact: null })).toBe('unknown');
  });
  it('rest-alert audit: a muted channel or a background restriction is named; the line hides while all works', async () => {
    const { showAlertStatus } = await import('@/tracker/services/restAlertAccess');
    const ok = { notifications: true, exact: true } as const;
    expect(restAlertStatus({ ...ok, channel: 'silenced' })).toBe('silenced');
    expect(restAlertStatus({ ...ok, channel: 'blocked' })).toBe('one-off');
    expect(restAlertStatus({ ...ok, restricted: true })).toBe('held-back');
    expect(restAlertStatus({ ...ok, channel: 'ok', restricted: false })).toBe('on-time');
    expect(restAlertStatus({ ...ok, channel: null, restricted: null })).toBe('on-time');
    // Notifications blocked outranks everything; a muted channel outranks a late alarm.
    expect(restAlertStatus({ notifications: false, exact: false, channel: 'silenced' })).toBe('off');
    expect(restAlertStatus({ notifications: true, exact: false, channel: 'silenced' })).toBe('silenced');
    expect(showAlertStatus('on-time')).toBe(false);
    expect(showAlertStatus('unknown')).toBe(false);
    for (const s of ['off', 'one-off', 'silenced', 'held-back', 'may-be-late'] as const) expect(showAlertStatus(s)).toBe(true);
  });
  it('[source-text check] 0.56.1 Play policy: NO USE_EXACT_ALARM anywhere in the phone app; an alarm-clock alarm first', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const path = require('node:path') as typeof import('node:path');
    const root = path.resolve(__dirname, '../..');
    const read = (...p: string[]): string => fs.readFileSync(path.join(root, ...p), 'utf8');
    // Declared nowhere (a remove entry is the only allowed mention in a manifest tag)...
    const declares = /<uses-permission[^>]*USE_EXACT_ALARM(?![^>]*tools:node="remove")/;
    const mod = read('modules/forge-rest/android/src/main/AndroidManifest.xml');
    expect(mod).not.toMatch(declares);
    expect(mod).toContain('android.permission.SCHEDULE_EXACT_ALARM');
    const app = read('android/app/src/main/AndroidManifest.xml');
    expect(app).not.toMatch(declares);
    // ...stripped from every library's merged manifest...
    expect(app).toMatch(/<uses-permission android:name="android\.permission\.USE_EXACT_ALARM" tools:node="remove"\s*\/>/);
    expect(read('app.json')).not.toContain('USE_EXACT_ALARM');
    // ...never approved, and the release check refuses it even if it were.
    expect(read('../../scripts/ci/approved-permissions.txt')).not.toMatch(/^android\.permission\.USE_EXACT_ALARM/m);
    expect(read('../../scripts/ci/release_checks.py')).toMatch(/FORBIDDEN = \{\s*"android\.permission\.USE_EXACT_ALARM"/);
    const kt = read('modules/forge-rest/android/src/main/java/com/forgeai/rest/RestCard.kt');
    expect(kt.indexOf('am.setAlarmClock(')).toBeGreaterThan(0);
    expect(kt.indexOf('am.setAlarmClock(')).toBeLessThan(kt.indexOf('am.setExactAndAllowWhileIdle('));
  });
  it('[source-text check] "Alarms & reminders" allowed mid-rest: the running rest is re-armed (exact)', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const path = require('node:path') as typeof import('node:path');
    const root = path.resolve(__dirname, '../..');
    const action = 'android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED';
    expect(fs.readFileSync(path.join(root, 'modules/forge-rest/android/src/main/AndroidManifest.xml'), 'utf8')).toContain(`<action android:name="${action}"/>`);
    const rx = fs.readFileSync(path.join(root, 'modules/forge-rest/android/src/main/java/com/forgeai/rest/RestBootReceiver.kt'), 'utf8');
    expect(rx).toContain(`"${action}"`);
    expect(rx).toMatch(/a == ACTION_EXACT_ALARM_ALLOWED\) \{\s*try \{\s*RestCard\.rearm\(/);
  });
  it('asks when alerts would be late: never asked, or the last ask is 7+ days old', () => {
    const day = 24 * 60 * 60 * 1000;
    const now = 100 * day;
    const late = { notifications: true, exact: false } as const;
    expect(EXACT_ASK_COOLDOWN_MS).toBe(7 * day);
    expect(shouldAskExact(late, null, now)).toBe(true);
    // "Not now" (or Allow with the switch left off): quiet for 7 days, then asked again.
    expect(shouldAskExact(late, now - 1000, now)).toBe(false);
    expect(shouldAskExact(late, now - 6 * day, now)).toBe(false);
    expect(shouldAskExact(late, now - 7 * day + 1, now)).toBe(false);
    expect(shouldAskExact(late, now - 7 * day, now)).toBe(true);
    expect(shouldAskExact(late, now - 30 * day, now)).toBe(true);
    // A clock set back before the last ask never makes it nag.
    expect(shouldAskExact(late, now + day, now)).toBe(false);
    // Nothing to ask: allowed, notifications off (timing changes nothing), or unknown.
    expect(shouldAskExact({ notifications: true, exact: true }, null, now)).toBe(false);
    expect(shouldAskExact({ notifications: false, exact: false }, null, now)).toBe(false);
    expect(shouldAskExact({ notifications: null, exact: false }, null, now)).toBe(false);
    expect(shouldAskExact({ notifications: null, exact: null }, null, now)).toBe(false);
  });
  it('the ask and the Settings line say where and what, in member words', () => {
    expect(EXACT_ASK.title).toBe('Hear "Rest is over" on time');
    expect(EXACT_ASK.body).toContain('"Alarms & reminders"');
    expect(EXACT_ASK.body).toContain('"Allow"');
    expect([EXACT_ASK.allow, EXACT_ASK.notNow]).toEqual(['Allow', 'Not now']);
    const row = statusText('may-be-late');
    // Phone tests find the row by this title (qa/xc-6-status.yaml).
    expect(row.title).toMatch(/^Rest alerts: May be late/);
    expect(row.caption).toContain('"Alarms & reminders"');
    for (const t of [EXACT_ASK.title, EXACT_ASK.body, row.title, row.caption]) expect(t).not.toMatch(/\b(volume|PR|session)\b/i);
  });
  it('[source-text check] the rest bar asks with the saved time of the last ask, and it is kept', () => {
    const fs = require('node:fs') as typeof import('node:fs');
    const path = require('node:path') as typeof import('node:path');
    const root = path.resolve(__dirname, '../..');
    const bar = fs.readFileSync(path.join(root, 'src/tracker/components/RestTimerBar.tsx'), 'utf8');
    expect(bar).toContain('shouldAskExact(a, prefs.exactAskedAt, Date.now())');
    expect(bar).toContain("openFixFor('may-be-late')");
    const store = fs.readFileSync(path.join(root, 'src/tracker/store/restAlertPrefsStore.ts'), 'utf8');
    expect(store).toMatch(/answerExact: \(exactAnswer, at = Date\.now\(\)\) => set\(\{ exactAsked: true, exactAskedAt: at, exactAnswer \}\)/);
    expect(store).toMatch(/partialize: \(s\) => \(\{[^}]*exactAskedAt: s\.exactAskedAt/);
  });
});

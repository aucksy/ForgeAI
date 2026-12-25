/**
 * R-1161 (openspec watch-and-phone-agree, N6): the two switches that the watch follows, "Open MettleUp on my watch"
 * and "Ring through Do Not Disturb", go into a backup file with the member's choice and come back from it on a new
 * phone. A real database and a real backup file; the phone's files are in memory. Made-up data.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp } from '../helpers/realDb';
import { MemIo } from './memIo';

vi.setConfig({ testTimeout: 60_000 });

// As backupRoundTrip.test.ts: AsyncStorage and the old file system share one stub module.
const store = vi.hoisted(() => ({ items: new Map<string, string>() }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false, size: 0 }),
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [],
  default: {
    getItem: async (k: string) => store.items.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.items.set(k, v),
    removeItem: async (k: string) => void store.items.delete(k),
  },
}));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.86.0', extra: {} } } }));

const MEMBER: OnboardingInput = {
  name: 'Aarav Mehta',
  phoneE164: '+919876500001',
  goal: 'strength',
  experience: 'advanced',
  age: 34,
  heightCm: 178,
  gymName: '',
  bodyWeightKg: 81.5,
  targets: { calorieTarget: 2800, proteinTargetG: 160, carbsTargetG: 320, fatTargetG: 80 },
};

/** A new phone: nothing saved. The app's modules are fresh, so they are imported after this. */
async function newPhone() {
  store.items.clear();
  await bootRealApp();
  const { useRestAlertPrefs } = await import('@/tracker/store/restAlertPrefsStore');
  const { deviceSettingsIo } = await import('@/backup/backupSettings');
  return { io: new MemIo(), prefs: useRestAlertPrefs, settings: deviceSettingsIo };
}

/** Saves a backup on a phone with these two switches, and restores it on a new phone. */
async function throughABackup(watchOpen: boolean, ringThroughDnd: boolean) {
  const old = await newPhone();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
  old.prefs.getState().setWatchOpen(watchOpen);
  old.prefs.getState().setRingThroughDnd(ringThroughDnd);
  const { saveBackupZip } = await import('@/backup/backupSave');
  const saved = await saveBackupZip(old.io, {
    app: 'MettleUp',
    appVersion: '0.86.0',
    units: 'metric',
    settings: await old.settings.read(),
    now: new Date(2026, 11, 23, 9, 0),
  });
  if (saved.kind !== 'saved') throw new Error(`not saved: ${saved.kind}`);
  const zip = old.io.files.get(saved.uri)!;

  const next = await newPhone();
  const before = { ...next.prefs.getState() };
  // The workout screen's own listener (workoutPresence) hears a change of the store and tells the watch.
  const heard: { watchOpen: boolean; ringThroughDnd: boolean }[] = [];
  const stop = next.prefs.subscribe((p) => heard.push({ watchOpen: p.watchOpen, ringThroughDnd: p.ringThroughDnd }));
  next.io.put('file:///cache/picked.zip', zip);
  const { openBackup } = await import('@/backup/backupOpen');
  const { restoreBackup } = await import('@/backup/backupRestore');
  const opened = await openBackup(next.io, 'file:///cache/picked.zip');
  if (!opened.ok) throw new Error(opened.why);
  const res = await restoreBackup(next.io, opened.backup, 'replace', { settings: next.settings });
  stop();
  expect(res.kind).toBe('restored');
  return { before, after: next.prefs.getState(), heard };
}

beforeEach(() => {
  store.items.clear();
});

describe('R-1161: the two watch switches in a backup', () => {
  it('N6: both away from their defaults: the new phone gets the choices of the old one, and hears the change', async () => {
    const { before, after, heard } = await throughABackup(false, true);
    // A new phone starts with the defaults, so the restore made the difference.
    expect([before.watchOpen, before.ringThroughDnd]).toEqual([true, false]);
    expect([after.watchOpen, after.ringThroughDnd]).toEqual([false, true]);
    expect(heard.at(-1)).toEqual({ watchOpen: false, ringThroughDnd: true });
  });

  it('N6: only one of them changed: the other keeps its own value', async () => {
    const { after } = await throughABackup(false, false);
    expect([after.watchOpen, after.ringThroughDnd]).toEqual([false, false]);
  });
});

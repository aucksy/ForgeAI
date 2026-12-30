/**
 * R-1301: lines that name a button or a page, read where the member reads them: the card of "Download my data" and the
 * workout sounds are drawn for real (test/helpers/draw.ts), and the reminders are set with a made-up phone library.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', () => ({ useFocusEffect: () => undefined }));
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/NewDot', () => ({ NewDot: () => null }));
vi.mock('@/components/settings/SettingsPage', () => ({ useHoldLeave: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, tap: () => undefined, warn: () => undefined }));
vi.mock('@/db', () => ({ getDb: () => ({}), getMeta: async () => null, setMeta: async () => undefined }));
// "Download my data": the file is made and the phone's save window closed. That window tells the app nothing more.
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.0.0' } } }));
vi.mock('expo-document-picker', () => ({}));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: async () => undefined }));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => false }));
vi.mock('@/backup/backupIo', () => ({ deviceBackupIo: {} }));
vi.mock('@/backup/backupSettings', () => ({ deviceSettingsIo: { read: async () => ({}) } }));
vi.mock('@/backup/backupRestore', () => ({}));
vi.mock('@/backup/backupSave', async (orig) => ({
  ...(await orig<object>()),
  saveBackupZip: async () => ({ kind: 'saved', uri: 'file:///cache/a.zip', name: 'a.zip', bytes: 2048, counts: { workouts: 3, photos: 1 }, photosLeftOut: 0 }),
}));
// Workout sounds: the sheets and the alert check of the same card are not part of this.
vi.mock('@/tracker/components/PrefChoiceSheet', () => ({ PrefChoiceSheet: () => null }));
vi.mock('@/tracker/components/RestPickerSheet', () => ({ RestPickerSheet: () => null }));
vi.mock('@/tracker/components/RestAlertsStatusRow', () => ({ RestAlertsStatusRow: () => null }));
// Reminders: no workout today and no plan.
vi.mock('@/db/repos/workoutRepo', async (orig) => ({ ...(await orig<object>()), getSessionsBetween: async () => [] }));
vi.mock('@/tracker/services/todayService', () => ({ getTodayPlan: async () => null }));

import { SaveBackupPanel } from '@/components/settings/BackupFilePanels';
import { RestPrefsCard } from '@/tracker/components/WorkoutPrefsCard';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { refreshReminders, setRemindersModuleForTest } from '@/tracker/phone/reminders';

import { draw, phone, type Drawn } from '../helpers/draw';

let page: Drawn | null = null;
beforeEach(() => phone.reset());
afterEach(() => {
  page?.unmount();
  page = null;
  setRemindersModuleForTest(undefined);
});

it('"Download my data": the ready note names the button that is on the card with it', async () => {
  const p = (page = draw(createElement(SaveBackupPanel)));
  await p.tap('backup-file-panels-save');
  await p.until(() => p.text().includes('Your file is ready'));
  const note = p.words().find((w) => w.startsWith('Your file is ready: a.zip')) ?? '';
  const named = note.match(/tap "([^"]+)" again\.$/)?.[1];
  expect(named).toBe('Save the backup file');
  expect(p.words()).toContain(named);
});

it('workout sounds: the rest sound is the one the member picked, so the row names no bell', async () => {
  const p = (page = draw(createElement(RestPrefsCard)));
  await p.settle();
  expect(p.words()).toContain('Workout sounds');
  expect(p.words()).toContain('A sound when rest is over, a chime for a new record');
});

it('workout reminders: the phone is told that the days and the time come from Settings → Reminders', async () => {
  const made: { id: string; description?: string }[] = [];
  const set: string[] = [];
  setRemindersModuleForTest({
    AndroidImportance: { DEFAULT: 5 },
    SchedulableTriggerInputTypes: { WEEKLY: 'weekly', DATE: 'date' },
    setNotificationChannelAsync: async (id: string, o: { description?: string }) => void made.push({ id, description: o.description }),
    getAllScheduledNotificationsAsync: async () => [],
    cancelScheduledNotificationAsync: async () => undefined,
    scheduleNotificationAsync: async (n: { identifier: string }) => void set.push(n.identifier),
  });
  usePhonePrefs.setState({ remindersOn: true, reminderDays: [0, 2], reminderMinutes: 18 * 60 });
  expect(await refreshReminders()).toEqual(expect.any(Number));
  expect(made).toEqual([{ id: 'workout-reminders', description: 'On the days and at the time you chose in Settings → Reminders' }]);
  expect(set).toHaveLength(2);
});

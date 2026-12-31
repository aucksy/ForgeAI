/**
 * R-1277 (D-68): what the two pages say while the phone has only the demo and no workout of the member. Both pages are
 * drawn for real (test/helpers/draw.ts) on the real test database with the app's own demo; before, only their numbers
 * were tested (demoStaysOutReal.test.ts). Made-up data.
 */
import { createElement, type ComponentType } from 'react';
// Loads the made-up phone once, before the app's modules are fresh again.
import 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { todayISO } from '@/lib/date';
import { draw, phone, type Drawn } from '../helpers/draw';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

const h = vi.hoisted(() => ({ written: 0, shared: 0 }));
// One stand-in file carries react-native, the phone's storage and its files (test/helpers/draw.ts).
vi.mock('react-native', async () =>
  (await import('../helpers/draw')).nativePart({
    cacheDirectory: 'file:///cache/',
    EncodingType: { UTF8: 'utf8' },
    readDirectoryAsync: async () => [],
    writeAsStringAsync: async () => void (h.written += 1),
  }),
);
// The other cards of the same file (Google Drive) are not on these pages.
vi.mock('@/store/backupStore', () => ({ undoRestoreBody: () => '', useBackup: () => null }));
vi.mock('@/store/chatStore', () => ({ useChat: () => null }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: () => null }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: () => null }));
vi.mock('@/shop/useTermsAgreement', () => ({ useTermsAgreement: () => null }));
vi.mock('@/backup/remindersAfterRestore', () => ({ askAboutRestoredReminders: async () => undefined }));
vi.mock('@/backup/renewPhotoCopies', () => ({ renewPhotoCopies: async () => undefined }));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: async () => void (h.shared += 1) }));
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return { useRouter: () => ({ push: () => undefined }), useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]) };
});
vi.mock('@/components/ui', async () => {
  const { createElement: el } = await import('react');
  const kit = (await import('../helpers/draw')).kitPart();
  return { ...kit, EmptyState: (p: { title: string; body: string }) => el('View', null, el('Text', null, p.title), el('Text', null, p.body)) };
});
vi.mock('@/components/settings/SettingsPage', async () => ({ SettingsPage: (await import('../helpers/draw')).kitPart().Screen }));
vi.mock('@/components/settings/PhotoBackupCard', () => ({ PhotoBackupCard: () => null }));
vi.mock('@/components/ui/InlineError', () => ({ InlineError: () => null }));
vi.mock('@/shop/JoinAgreement', () => ({ JoinAgreement: () => null }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, warn: () => undefined, tap: () => undefined }));

let db: RealDb;
let page: Drawn | null = null;
async function show(load: () => Promise<{ default: ComponentType }>): Promise<Drawn> {
  page?.unmount();
  page = draw(createElement((await load()).default));
  await page.settle();
  return page;
}
const askAi = (): Promise<Drawn> => show(() => import('@/app/settings/ask-ai'));
const spreadsheet = (): Promise<Drawn> => show(() => import('@/app/settings/export'));

/** One workout of the member's own. */
async function ownWorkout(): Promise<void> {
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const bench = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0].id;
  const start = new Date(`${todayISO()}T07:00:00`).getTime();
  const s = await createSession({ dateISO: todayISO(), dayType: 'push', notes: '', source: 'manual', startedAt: start, endedAt: start + 3_600_000 });
  await addSetsWithMeta(s.id, [{ exerciseId: bench, weightKg: 61, reps: 7 }]);
}

beforeEach(async () => {
  phone.reset();
  Object.assign(h, { written: 0, shared: 0 });
  db = await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).loadDemoData();
  expect(db.count('workout_sessions', "source = 'seed'")).toBeGreaterThan(10);
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('only the demo is on the phone', () => {
  it('"Ask an AI" says that there is no workout, and has no button to share', async () => {
    const p = await askAi();
    await p.until(() => p.words().includes('No workouts in the last 4 weeks'));
    expect(p.words()).toContain('Log a workout, then come back here to ask an AI about it.');
    expect(p.has('ask-ai-share-to-an-ai-app')).toBe(false);
  });

  it('"Save my history" says that there is nothing to save, and makes no file', async () => {
    const p = await spreadsheet();
    await p.tap('Save my history');
    await p.until(() => p.words().includes('Nothing to save yet — log a workout first.'));
    expect(h).toEqual({ written: 0, shared: 0 });
  });
});

describe('the demo and one own workout', () => {
  it('"Ask an AI" shows the text with that one workout, and its button', async () => {
    await ownWorkout();
    const p = await askAi();
    await p.until(() => p.has('ask-ai-share-to-an-ai-app'));
    expect(p.text()).toContain('61 kg');
    expect(p.words()).not.toContain('No workouts in the last 4 weeks');
  });

  it('"Save my history" makes the file and hands it over', async () => {
    await ownWorkout();
    const p = await spreadsheet();
    await p.tap('Save my history');
    await p.until(() => h.shared === 1);
    expect(h.written).toBeGreaterThan(0);
    expect(p.text()).not.toContain('Nothing to save yet');
  });
});

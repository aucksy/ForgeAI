/**
 * R-1303: the text of a shared routine says the rep ranges that the member sees on the routine's page. With "Rep range"
 * on anything but "Match my goal" the page showed the chosen range and the message the stored one. Real database; only
 * the phone's share list is a stand-in.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { bootRealApp } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

const h = vi.hoisted(() => ({ sent: [] as string[] }));
// React Native, the phone's storage and its files are one stub module (vitest.config.ts): one stand-in for all.
vi.mock('react-native', async () =>
  (await import('../helpers/draw')).nativePart({
    Share: { share: async (m: { message: string }) => void h.sent.push(m.message) },
    cacheDirectory: 'file:///cache/',
    documentDirectory: 'file:///docs/',
  }),
);
vi.mock('expo-document-picker', () => ({ getDocumentAsync: async () => ({ canceled: true }) }));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: async () => undefined }));
vi.mock('@/lib/shareOnce', () => ({ shareOnce: async (open: () => Promise<unknown>) => (await open(), true) }));

let ids: { bench: string; curl: string; plank: string };
let routineId: string;

beforeEach(async () => {
  h.sent.length = 0;
  const db = await bootRealApp();
  await (await import('@/tracker/catalog/catalogSync')).syncExerciseCatalog();
  const idOf = (name: string): string => db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [name])[0].id;
  ids = { bench: idOf('Barbell Bench Press'), curl: idOf('Dumbbell Curl'), plank: idOf('Plank') };
  const { createRoutine, addExerciseToRoutine } = await import('@/tracker/db/routineRepo');
  routineId = await createRoutine({ name: 'Upper A', dayType: 'upper' });
  await addExerciseToRoutine(routineId, ids.bench, { targetSets: 3, repRangeMin: 7, repRangeMax: 9 });
  await addExerciseToRoutine(routineId, ids.curl, { targetSets: 3, repRangeMin: 11, repRangeMax: 13 });
  await addExerciseToRoutine(routineId, ids.plank, { targetSets: 2, repRangeMin: 7, repRangeMax: 9 });
});

const routine = async () => (await (await import('@/tracker/db/routineRepo')).getRoutine(routineId))!;

describe('the rep ranges of a shared routine', () => {
  for (const choice of ['strength', 'muscle', 'higher'] as const) {
    it(`"Rep range" on ${choice}: the text has the range of the routine's page`, async () => {
      const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
      const { rangeForRow } = await import('@/tracker/engine/repRanges');
      const { shareRoutinesAsText } = await import('@/tracker/services/routineShare');
      useTrackerPrefs.setState({ repRange: choice });
      const r = await routine();
      await shareRoutinesAsText(null, [r]);
      expect(h.sent).toHaveLength(1);
      for (const pe of r.exercises.filter((x) => x.exerciseId !== ids.plank)) {
        const page = rangeForRow(pe, pe.exercise, choice);
        expect(page).not.toEqual({ repRangeMin: pe.repRangeMin, repRangeMax: pe.repRangeMax });
        expect(h.sent[0]).toContain(`${pe.exercise.name} — 3 × ${page.repRangeMin}–${page.repRangeMax}`);
      }
      expect(h.sent[0]).toContain('Plank — 2 sets');
    });
  }

  it('still works: "Match my goal" keeps the ranges of the routine', async () => {
    const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
    const { shareRoutinesAsText } = await import('@/tracker/services/routineShare');
    useTrackerPrefs.setState({ repRange: 'goal' });
    await shareRoutinesAsText(null, [await routine()]);
    expect(h.sent[0]).toContain('Barbell Bench Press — 3 × 7–9');
    expect(h.sent[0]).toContain('Dumbbell Curl — 3 × 11–13');
  });

  it('still works: the file keeps the ranges of the routine with every choice (the other phone has its own setting)', async () => {
    const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
    const { routineFileOf } = await import('@/tracker/services/plansService');
    for (const repRange of ['goal', 'strength', 'higher'] as const) {
      useTrackerPrefs.setState({ repRange });
      const file = await routineFileOf(null, [await routine()]);
      expect(file.routines[0].exercises.map((e) => [e.repMin, e.repMax])).toEqual([[7, 9], [11, 13], [7, 9]]);
    }
  });
});

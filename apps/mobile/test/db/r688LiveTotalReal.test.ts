/**
 * R-688 (F225, owner 18 Nov 2026): "exercises added to an empty workout show no session total or
 * overall total". Against REAL SQL (test/helpers/realDb.ts), the same kind of sets are logged three
 * ways the owner named, plus a body-weight lift:
 *   1. a routine's workout (Barbell Bench Press from a routine);
 *   2. an empty workout with a library exercise;
 *   3. an empty workout with a custom exercise the member made;
 *   4. an empty workout with chin-ups (body weight counts).
 * Each time, while the workout runs, the screen's running total (services/liveTotal) is worked out
 * from the open workout exactly as the screen does; after Finish, the saved totals (finish screen,
 * workout detail / history, the Profile chart's per-workout totals) must say the same kg and sets.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: '+919876543210',
  goal: 'muscle',
  experience: 'beginner',
  age: 30,
  heightCm: 175,
  gymName: 'Test Gym',
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

let db: RealDb;
let bench: string;
let chin: string;

beforeEach(async () => {
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
  const { setDisplayUnits } = await import('@/lib/units');
  setDisplayUnits('metric');
  bench = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0].id;
  chin = db.all<{ id: string }>("SELECT id FROM exercises WHERE catalog_key = 'chin_up'")[0].id;
  expect(bench).toBeTruthy();
  expect(chin).toBeTruthy();
});

async function store() {
  return (await import('@/tracker/store/activeWorkoutStore')).useActiveWorkout;
}
async function exercise(id: string) {
  const { getExerciseById } = await import('@/db/repos/exerciseRepo');
  return (await getExerciseById(id))!;
}

/** Type and tick `sets` on the card of `exerciseId` (adding rows when it has fewer). */
async function tick(exerciseId: string, sets: { w: number | null; r: number }[]): Promise<void> {
  const aw = await store();
  const card = aw.getState().exercises.find((e) => e.exerciseId === exerciseId)!;
  for (let i = card.sets.filter((r) => !r.isWarmup).length; i < sets.length; i++) aw.getState().addSet(card.key);
  // Working rows only: a routine may open with warm-up rows on top.
  const rows = aw.getState().exercises.find((e) => e.key === card.key)!.sets.filter((r) => !r.isWarmup);
  sets.forEach((s, i) => {
    aw.getState().updateSet(card.key, rows[i].key, { weightKg: s.w, reps: s.r });
    aw.getState().toggleDone(card.key, rows[i].key);
  });
}

/**
 * What the workout screen shows now: the running total, worked out as LiveTotal.tsx does. `shown`
 * is false (the line is hidden, its row kept blank) until the first working set is ticked.
 */
async function screenTotal() {
  const aw = await store();
  const s = aw.getState();
  const lt = await import('@/tracker/services/liveTotal');
  const { isCorrecting } = await import('@/tracker/store/activeWorkoutStore');
  const { rules, bw } = await lt.loadLiveRules(s.exercises.map((e) => e.exerciseId));
  const total = lt.liveTotal(s.exercises, rules, lt.liveBodyweight(bw, lt.liveTotalDateISO(s.startedAt ?? Date.now(), s.editDateISO)), {
    correcting: isCorrecting(s),
  });
  return { ...total, shown: lt.liveTotalShown(total), text: lt.liveTotalText(total, 'metric') };
}

/** Finish, then every saved total of that workout. */
async function finishAndRead() {
  const aw = await store();
  const id = await aw.getState().finish(null);
  expect(id).toBeTruthy();
  const { getSessionSummary, finishHeadline } = await import('@/tracker/services/finishSummary');
  const { getSessionDetailWithVolume, getSessionTotalsBetween } = await import('@/tracker/services/volumeService');
  const summary = (await getSessionSummary(id!))!;
  const detail = (await getSessionDetailWithVolume(id!))!;
  const chart = (await getSessionTotalsBetween(detail.dateISO, detail.dateISO)).find((t) => t.sessionId === id)!;
  return {
    finishKg: summary.totalVolumeKg,
    finishSets: summary.workingSetCount,
    finishLine: finishHeadline(summary),
    historyKg: detail.totalVolumeKg,
    chartKg: chart.volumeKg,
    chartSets: chart.sets,
  };
}

describe('R-688: the running total agrees with every saved total, three ways', () => {
  it('1. a routine workout: 60x10 + 60x8 + 65x6 = 1,470 kg, 3 sets', async () => {
    const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
    const plan = await createFolderWithRoutines('Gym', [
      { name: 'Push', dayType: 'push', exercises: [{ exerciseId: bench, sets: 3, repMin: 6, repMax: 10 }] },
    ]);
    const day = db.all<{ id: string }>('SELECT id FROM plan_days WHERE plan_id = ?', [plan])[0].id;
    const aw = await store();
    await aw.getState().startFromPlanDay(day);
    // At the start the line is hidden: no "0 kg lifted · 0 sets".
    expect((await screenTotal()).shown).toBe(false);
    await tick(bench, [{ w: 60, r: 10 }, { w: 60, r: 8 }, { w: 65, r: 6 }]);
    const live = await screenTotal();
    expect(live).toMatchObject({ kg: 1470, sets: 3, text: '1,470 kg lifted · 3 sets' });
    const saved = await finishAndRead();
    expect(saved).toEqual({
      finishKg: 1470,
      finishSets: 3,
      finishLine: live.text,
      historyKg: 1470,
      chartKg: 1470,
      chartSets: 3,
    });
  });

  it('2. an empty workout with a library exercise: 2 x (60 x 10) = 1,200 kg, 2 sets', async () => {
    const aw = await store();
    aw.getState().startEmpty();
    expect((await screenTotal()).shown).toBe(false);
    await aw.getState().addExercise(await exercise(bench));
    await tick(bench, [{ w: 60, r: 10 }, { w: 60, r: 10 }]);
    const live = await screenTotal();
    expect(live).toMatchObject({ kg: 1200, sets: 2, text: '1,200 kg lifted · 2 sets' });
    const saved = await finishAndRead();
    expect(saved).toEqual({ finishKg: 1200, finishSets: 2, finishLine: live.text, historyKg: 1200, chartKg: 1200, chartSets: 2 });
  });

  it('3. an empty workout with a custom exercise: 3 x (20 x 12) = 720 kg, 3 sets', async () => {
    const { createCustomExercise } = await import('@/tracker/db/customExercise');
    const custom = await createCustomExercise(
      {
        // A name the library does not have (exercise names are unique).
        name: 'My Test Press',
        logType: 'weight_reps',
        muscles: { primary: ['front_delts'], secondary: ['triceps'] },
        equipment: 'barbell',
        isCompound: true,
        incrementKg: 2.5,
        countsBodyweight: false,
      },
      { uri: null, type: null },
    );
    const aw = await store();
    aw.getState().startEmpty();
    await aw.getState().addExercise(await exercise(custom));
    await tick(custom, [{ w: 20, r: 12 }, { w: 20, r: 12 }, { w: 20, r: 12 }]);
    const live = await screenTotal();
    expect(live).toMatchObject({ kg: 720, sets: 3, text: '720 kg lifted · 3 sets' });
    const saved = await finishAndRead();
    expect(saved).toEqual({ finishKg: 720, finishSets: 3, finishLine: live.text, historyKg: 720, chartKg: 720, chartSets: 3 });
  });

  it('4. an empty workout with chin-ups: body weight 78 kg x 8 reps x 2 sets = 1,248 kg', async () => {
    const aw = await store();
    aw.getState().startEmpty();
    await aw.getState().addExercise(await exercise(chin));
    await tick(chin, [{ w: null, r: 8 }, { w: null, r: 8 }]);
    const live = await screenTotal();
    expect(live).toMatchObject({ kg: 1248, sets: 2, text: '1,248 kg lifted · 2 sets' });
    const saved = await finishAndRead();
    expect(saved).toEqual({ finishKg: 1248, finishSets: 2, finishLine: live.text, historyKg: 1248, chartKg: 1248, chartSets: 2 });
  });

  it('a warm-up and an unticked row never reach the running total (as Finish leaves them out)', async () => {
    const aw = await store();
    aw.getState().startEmpty();
    await aw.getState().addExercise(await exercise(bench));
    const card = aw.getState().exercises[0];
    aw.getState().addSet(card.key);
    aw.getState().addSet(card.key);
    const rows = aw.getState().exercises[0].sets;
    // Row 0: a warm-up, ticked. Row 1: a working set, ticked. Row 2: typed, never ticked.
    aw.getState().toggleWarmup(card.key, rows[0].key);
    aw.getState().updateSet(card.key, rows[0].key, { weightKg: 40, reps: 10 });
    aw.getState().toggleDone(card.key, rows[0].key);
    aw.getState().updateSet(card.key, rows[1].key, { weightKg: 60, reps: 10 });
    aw.getState().toggleDone(card.key, rows[1].key);
    aw.getState().updateSet(card.key, rows[2].key, { weightKg: 60, reps: 10 });
    expect(await screenTotal()).toMatchObject({ kg: 600, sets: 1, text: '600 kg lifted · 1 set' });
  });
});

describe('R-688 G5 fix: correcting a saved workout, the line equals history after Save', () => {
  it('a typed but unticked 60 kg x 10 added while correcting is in the line and in history: 1,200 kg, 2 sets', async () => {
    const aw = await store();
    aw.getState().startEmpty();
    await aw.getState().addExercise(await exercise(bench));
    await tick(bench, [{ w: 60, r: 10 }]);
    const id = await aw.getState().finish(null);
    expect(id).toBeTruthy();
    const { getSessionDetail } = await import('@/db/repos/workoutRepo');
    await aw.getState().startEditingSession((await getSessionDetail(id!))!);
    const card = aw.getState().exercises.find((e) => e.exerciseId === bench)!;
    aw.getState().addSet(card.key);
    const added = aw.getState().exercises.find((e) => e.key === card.key)!.sets.at(-1)!;
    // Typed, never ticked: Save keeps it ("Type a set to save").
    aw.getState().updateSet(card.key, added.key, { weightKg: 60, reps: 10 });
    const live = await screenTotal();
    expect(live).toMatchObject({ kg: 1200, sets: 2, text: '1,200 kg lifted · 2 sets' });
    await aw.getState().saveEdits();
    const { getSessionDetailWithVolume, getSessionTotalsBetween } = await import('@/tracker/services/volumeService');
    const detail = (await getSessionDetailWithVolume(id!))!;
    const chart = (await getSessionTotalsBetween(detail.dateISO, detail.dateISO)).find((t) => t.sessionId === id)!;
    expect({ historyKg: detail.totalVolumeKg, chartKg: chart.volumeKg, chartSets: chart.sets }).toEqual({ historyKg: 1200, chartKg: 1200, chartSets: 2 });
  });
});

/**
 * F649 (R-1406): the real Workout tab (src/app/(tabs)/workout.tsx) drawn (test/helpers/draw.ts) on the real test
 * database: which card stands on top when a read fails, when the gym's plan arrives under an open tab, and after three
 * finished workouts without a routine. The cards that do not decide this are left out. Made-up data.
 */
import { createElement } from 'react';
// Loads the made-up phone once, before the app's modules are fresh again: `phone` below is then the phone of the page.
import 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import type { GymLink } from '@/shop/types';
import { draw, phone, type Drawn } from '../helpers/draw';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@react-native-async-storage/async-storage', async () => (await import('../helpers/draw')).nativePart());
vi.mock('react-native-svg', () => ({ default: 'View', Path: () => null }));
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  const none = (): void => undefined;
  const router = { push: none, replace: none, dismissTo: none, back: none };
  return { useRouter: () => router, useLocalSearchParams: () => ({}), useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]) };
});
vi.mock('@/components/ui', async () => {
  const { createContext, createElement: el } = await import('react');
  const Chip = (p: { label: string; onPress?: () => void }) => el('Pressable', { onPress: p.onPress } as object, el('Text', null, p.label));
  const kit = (await import('../helpers/draw')).kitPart();
  return { ...kit, Chip, ScreenReveal: createContext(null), LoadError: () => null, Skeleton: () => null, askConfirm: async () => false };
});
vi.mock('@/components/ui/InlineError', () => ({ InlineError: () => null }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/components/LookBadge', () => ({ Badge: () => null }));
vi.mock('@/components/DangerLink', () => ({ DangerLink: () => null }));
vi.mock('@/components/GymBrandMark', () => ({ GymBrandMark: () => null }));
vi.mock('@/components/brand/BrandCorner', () => ({ BrandCorner: () => null }));
vi.mock('@/components/brand/PlanLabel', () => ({ PlanLabel: () => null, usePlanLabelShown: () => false }));
vi.mock('@/components/UndoBarSpot', () => ({ UndoBarSpot: () => null }));
// The notices above Up next: none has something to say.
vi.mock('@/components/UpdateLine', () => ({ UpdateLine: () => null }));
vi.mock('@/components/WhatsNewCard', () => ({ WhatsNewCard: () => null }));
vi.mock('@/components/BackupMovedCard', () => ({ BackupMovedCard: () => null }));
vi.mock('@/components/BackupStoppedCard', () => ({ BackupStoppedCard: () => null }));
vi.mock('@/components/SafekeepNudgeCard', () => ({ SafekeepNudgeCard: () => null }));
vi.mock('@/components/WatchInstallCard', () => ({ WatchInstallCard: () => null }));
vi.mock('@/onboarding/components/StraightInNoteCard', () => ({ StraightInNoteCard: () => null }));
vi.mock('@/shop/PlanEndsCard', () => ({ PlanEndsCard: () => null }));
vi.mock('@/shop/GymAddedYouCard', () => ({ GymAddedYouCard: () => null }));
vi.mock('@/shop/VerifiedNoteCard', () => ({ VerifiedNoteCard: () => null }));
// No server: whatever asks for it gets an error, as with no internet.
vi.mock('@/cloud/client', () => ({
  RENEW_MS: 15_000,
  NO_SIGNAL_MS: 30_000,
  hasSupabase: () => false,
  dropSupabase: () => undefined,
  getSupabase: () => {
    throw new Error('no server in this test');
  },
}));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, thud: () => undefined, tap: () => undefined, select: () => undefined }));
vi.mock('@/lib/reportCaught', () => ({ reportCaught: () => undefined }));
vi.mock('@/tracker/components/GymWodCard', () => ({ GymWodCard: () => null }));
vi.mock('@/tracker/components/FirstWorkoutVideo', () => ({ FirstWorkoutVideo: () => null }));
vi.mock('@/tracker/components/SavedWorkoutCard', () => ({ SavedWorkoutCard: () => null }));
vi.mock('@/tracker/components/BodyPartArt', () => ({ BodyPartArt: () => null }));
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/tracker/components/ExerciseThumb', () => ({ ExerciseThumb: () => null }));
vi.mock('@/tracker/components/WhyIcon', () => ({ WhyIcon: () => null }));
vi.mock('@/tracker/components/DragGrip', () => ({ DragGrip: () => null }));
vi.mock('@/tracker/components/DragList', () => ({ DragList: () => null }));
vi.mock('@/tracker/components/NameSheet', () => ({ NameSheet: () => null }));
vi.mock('@/tracker/components/FolderPickerSheet', () => ({ FolderPickerSheet: () => null }));
vi.mock('@/tracker/components/ShareRoutineSheet', () => ({ ShareRoutineSheet: () => null }));
vi.mock('@/tracker/components/TrackerSheet', () => ({ TrackerSheet: () => null, SheetRow: () => null }));

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: null,
  goal: 'strength',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: '',
  bodyWeightKg: null,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};
const LINK: GymLink = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: 'Test Gym', joinCode: 'ABC123', name: 'Test Member', brand: null };
/** The mark of a QA build (shop/gymNoteStandIn.ts): only such a build takes a made-up gym answer. */
const QA = { qaStandIns: ['gymNote'] };
const PLAN_CARD = 'make-plan-card-open';
const OLD_HEADING = 'Which body parts do you want to train?';
const UNDER_PLAN_HEADING = 'Or pick the body parts to train';
const START = Date.parse('2026-12-28T10:00:00+05:30');
const MIN = 60_000;
let db: RealDb;
let page: Drawn;
let open: Drawn[] = [];

async function showTab(): Promise<void> {
  const { default: Tab } = await import('@/app/(tabs)/workout');
  page = draw(createElement(Tab));
  open.push(page);
  await page.settle();
}
/** A finished workout that started from no routine, this many days ago. */
function finishedWorkout(daysAgo: number): void {
  const at = START - daysAgo * 24 * 60 * MIN;
  db.raw.run("INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source) VALUES (?, ?, ?, ?, 'full', 'tracker')", [
    `w${daysAgo}`,
    new Date(at).toISOString().slice(0, 10),
    at,
    at + 40 * MIN,
  ]);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: START });
  phone.reset();
  db = await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  await (await import('@/tracker/catalog/catalogSync')).syncExerciseCatalog();
  for (const t of ['plan_exercises', 'plan_days', 'workout_plans']) db.raw.run(`DELETE FROM ${t}`);
});
afterEach(() => {
  for (const p of open) p.unmount();
  open = [];
  vi.useRealTimers();
});

describe('the Workout tab: "We make your workout plan" or the body-part card', () => {
  it('the read of the finished workouts fails: the full body-part card with its old heading, no plan card', async () => {
    const read = db.getFirstAsync.bind(db);
    let failed = 0;
    db.getFirstAsync = (async (sql: string, ...values: never[]) => {
      if (sql.includes('COUNT(*) AS total') && sql.includes('AS week')) {
        failed += 1;
        throw new Error('database is locked');
      }
      return read(sql, ...values);
    }) as typeof db.getFirstAsync;
    await showTab();
    await page.until(() => page.words().includes(OLD_HEADING));
    // The first try and the 3 after it: the card is there because the read gave up.
    expect(failed).toBe(4);
    expect(page.has(PLAN_CARD)).toBe(false);
    expect(page.words()).not.toContain(UNDER_PLAN_HEADING);
    for (const id of ['body-part-chest', 'body-part-start-empty', 'body-part-next']) expect(page.has(id), id).toBe(true);
  });

  it('the plan of the gym arrives while the plan card is up: the card goes and the plan of the gym shows', async () => {
    const sync = await import('@/tracker/services/gymPlansSync');
    const { gymPlanFromRow } = await import('@/shop/gymPlans');
    const { useGymShop } = await import('@/shop/gymStore');
    const answer = (plans: unknown[]) =>
      sync.setGymPlansAnswerForQa({ ok: true, gymId: 'g1', gymName: 'Test Gym', plans: plans.map((p) => gymPlanFromRow(p)!) }, QA);
    sync.resetGymPlansSyncForTests();
    // The gym has no plan for this member yet.
    expect(answer([])).toBe(true);
    useGymShop.setState({ link: LINK });
    await showTab();
    await page.until(() => page.has(PLAN_CARD));
    expect(page.words()).toContain(UNDER_PLAN_HEADING);

    // The trainer sends one; the member comes back to the app after the 10 minutes between two looks.
    const exercises = [{ name: 'Bench Press (Barbell)', sets: 3, repMin: 8, repMax: 12, primary: ['chest'] }];
    expect(answer([{ id: 'p1', version: 1, name: 'Plan of Ravi', byName: 'Ravi', routines: [{ name: 'Push of Ravi', dayType: 'push', exercises }] }])).toBe(true);
    vi.setSystemTime(START + 11 * MIN);
    phone.front('active');
    await page.until(() => !page.has(PLAN_CARD) && page.text().includes('Push of Ravi'));
    await page.settle();
    expect(page.has(PLAN_CARD)).toBe(false);
    expect(page.words()).not.toContain(UNDER_PLAN_HEADING);
    expect(page.words()).not.toContain(OLD_HEADING);
    expect(db.all('SELECT name FROM plan_days')).toEqual([{ name: 'Push of Ravi' }]);
  });

  it('three finished workouts without a routine: the old heading, no plan card (with two, the plan card)', async () => {
    finishedWorkout(5);
    finishedWorkout(3);
    await showTab();
    await page.until(() => page.has(PLAN_CARD));
    page.unmount();
    open = [];
    finishedWorkout(1);
    await showTab();
    await page.until(() => page.words().includes(OLD_HEADING));
    expect([db.count('workout_sessions'), db.count('plan_days')]).toEqual([3, 0]);
    expect(page.has(PLAN_CARD)).toBe(false);
    expect(page.words()).not.toContain(UNDER_PLAN_HEADING);
  });
});

describe('R-1300: the second "Not now" on a smart suggestion, with the real tab and the saved choices', () => {
  const DAY = 24 * 60 * MIN;
  const iso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

  /** A plan of four days that trains no calves. Each routine was done one time, more than 14 days ago; Legs is next. */
  async function planWithoutCalves(): Promise<void> {
    const { createFolder } = await import('@/tracker/db/folderRepo');
    const { addExerciseToRoutine, createRoutine } = await import('@/tracker/db/routineRepo');
    const folderId = await createFolder('Four days');
    const days = [
      ['Push', 'push', ['barbell_bench_press', 'incline_dumbbell_press', 'cable_fly', 'lateral_raise', 'triceps_pushdown']],
      ['Pull 1', 'pull', ['lat_pulldown', 'seated_cable_row', 'face_pull', 'dumbbell_curl']],
      ['Pull 2', 'pull', ['barbell_row', 'lat_pulldown', 'dumbbell_curl']],
      ['Legs', 'legs', ['barbell_back_squat', 'leg_press', 'romanian_deadlift', 'lying_leg_curl', 'plank']],
    ] as const;
    const ids: string[] = [];
    for (const [name, dayType, keys] of days) {
      const id = await createRoutine({ name, dayType, folderId });
      for (const key of keys) {
        const row = db.all<{ id: string }>(`SELECT id FROM exercises WHERE catalog_key = '${key}'`)[0];
        expect(row, key).toBeTruthy();
        await addExerciseToRoutine(id, row!.id, { targetSets: 3 });
      }
      ids.push(id);
    }
    // The oldest is Legs, then Push, Pull 1 and Pull 2.
    [ids[3]!, ids[0]!, ids[1]!, ids[2]!].forEach((id, i) => {
      const at = START - (20 - i) * DAY;
      db.raw.run("INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source, routine_id) VALUES (?, ?, ?, ?, 'full', 'tracker', ?)", [`s${i}`, iso(at), at, at + 40 * MIN, id]);
    });
  }

  it('first "Not now"; four weeks later the same suggestion has "Don\'t show again", and after that tap it stays away', async () => {
    await planWithoutCalves();
    await showTab();
    await page.until(() => page.has('muscle-tip-note-not-now'));
    expect(page.text()).toContain('calves');
    expect(page.words()).toContain('Not now');
    expect(page.words()).not.toContain("Don't show again");
    await page.tap('muscle-tip-note-not-now');
    await page.until(() => !page.has('muscle-tip-note-not-now'));
    page.unmount();
    open = [];

    vi.setSystemTime(START + 29 * DAY);
    await showTab();
    await page.until(() => page.has('muscle-tip-note-not-now'));
    expect(page.text()).toContain('calves');
    expect(page.words()).toContain("Don't show again");
    expect(page.words()).not.toContain('Not now');
    await page.tap('muscle-tip-note-not-now');
    await page.until(() => !page.has('muscle-tip-note-not-now'));
    page.unmount();
    open = [];

    vi.setSystemTime(START + 90 * DAY);
    await showTab();
    await page.until(() => page.text().includes('Legs'));
    await page.settle();
    expect(page.text()).not.toContain('calves');
  });
});

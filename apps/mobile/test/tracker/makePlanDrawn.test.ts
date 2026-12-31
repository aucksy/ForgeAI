/**
 * F649 (R-1406): "Make my plan" and the full plan maker behind "Change my answers", drawn for real (test/helpers/draw.ts)
 * on the real test database with the app's own save. A slow save, a save that fails, a workout that does not open, the
 * limit on Basic, leaving half way, and what a new answer in the full plan maker does. Made-up data.
 */
import { createElement } from 'react';
// Loads the made-up phone once, before the app's modules are fresh again: `phone` below is then the phone of the page.
import 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { draw, phone, type Drawn } from '../helpers/draw';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

const h = vi.hoisted(() => ({
  params: {} as Record<string, string>,
  went: [] as string[],
  asked: [] as { title: string; body?: string; confirmLabel: string; cancelLabel?: string }[],
  /** The save waits for this in the database; null = it goes at once. */
  hold: null as Promise<void> | null,
  /** How often a plan was written. */
  saves: 0,
  basic: false,
}));
vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@react-native-async-storage/async-storage', async () => (await import('../helpers/draw')).nativePart());
vi.mock('react-native-svg', () => ({ default: 'View', Path: () => null }));
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  const say = (how: string) => (to: unknown) => void h.went.push(`${how} ${typeof to === 'string' ? to : JSON.stringify(to)}`);
  const router = { push: say('push'), replace: say('replace'), dismissTo: say('dismissTo'), back: () => void h.went.push('back') };
  return { useRouter: () => router, useLocalSearchParams: () => h.params, useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]) };
});
vi.mock('@/components/ui', async () => {
  const { createElement: el } = await import('react');
  type P = { label: string; onPress?: () => void; disabled?: boolean; loading?: boolean; selected?: boolean; testID?: string };
  // As the kit's own buttons: a button that works is off and says that it is busy.
  const Button = (p: P) => el('Pressable', { testID: p.testID, onPress: p.onPress, disabled: Boolean(p.disabled || p.loading), accessibilityState: { busy: Boolean(p.loading) }, accessibilityLabel: p.label } as object, el('Text', null, p.label));
  const Chip = (p: P) => el('Pressable', { testID: `chip-${p.label}`, onPress: p.onPress, accessibilityState: { checked: Boolean(p.selected) } } as object, el('Text', null, p.label));
  const kit = (await import('../helpers/draw')).kitPart();
  // The kit's page has no line under its title; these two pages say their answers there.
  const Screen = (p: { subtitle?: string }) => el('View', null, p.subtitle ? el('Text', null, p.subtitle) : null, el(kit.Screen as string, p as object));
  return { ...kit, Screen, PrimaryButton: Button, GhostButton: Button, Chip };
});
vi.mock('@/components/ui/Chip', () => ({ CHIP_TOUCH_SLOP: 4 }));
vi.mock('@/components/ui/confirmStore', () => ({
  askConfirm: async (q: (typeof h.asked)[number]) => {
    h.asked.push(q);
    return false;
  },
}));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/components/LookBadge', () => ({ Badge: () => null }));
vi.mock('@/components/settings/SettingRow', () => ({ ToggleRow: () => null }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, thud: () => undefined, tap: () => undefined, select: () => undefined }));
vi.mock('@/lib/reportCaught', () => ({ reportCaught: () => undefined }));
vi.mock('@/plan/memberPlanStore', async (real) => ({ ...(await real<object>()), memberAccessNow: () => ({ all: !h.basic }) }));
vi.mock('@/tracker/components/ExerciseThumb', () => ({ ExerciseThumb: () => null }));
vi.mock('@/tracker/components/InfoHeading', () => ({ InfoHeading: () => null }));
// The swap list: its title and the names in it.
vi.mock('@/tracker/components/SwapSheet', async () => {
  const { createElement: el } = await import('react');
  return {
    SwapSheet: (p: { visible: boolean; name: string; options: readonly { key: string; name: string }[] }) =>
      p.visible ? el('View', null, el('Text', null, `Swap ${p.name}`), ...p.options.map((o) => el('Text', { key: o.key }, `swap for: ${o.name}`))) : null,
  };
});
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));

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
const START = Date.parse('2026-12-28T10:00:00+05:30');
let now = START;
let db: RealDb;
let page: Drawn;
let open: Drawn[] = [];

/** The guards against a double tap look at the clock: a person takes a second. */
function aSecond(): void {
  now += 1000;
  vi.setSystemTime(now);
}
async function tap(id: string): Promise<void> {
  aSecond();
  await page.tap(id);
}
async function show(which: 'make' | 'build', params: Record<string, string> = {}): Promise<void> {
  h.params = params;
  const { default: Page } = which === 'make' ? await import('@/app/plan/make') : await import('@/app/plan/build');
  page = draw(createElement(Page));
  open.push(page);
  await page.settle();
}
async function makePlan(...answers: string[]): Promise<void> {
  await show('make');
  await page.until(() => page.has(`make-plan-answer-${answers[0]}`));
  for (const a of answers) await tap(`make-plan-answer-${a}`);
  expect(page.words()).toContain('Your plan is ready');
}
/** "Change my answers", then the page that it opens, on the answers of this one. */
async function change(): Promise<void> {
  await tap('make-plan-change');
  const to = h.went.at(-1)!;
  expect(to).toMatch(/^replace \{"pathname":"\/plan\/build"/);
  page.unmount();
  open = [];
  await show('build', JSON.parse(to.slice('replace '.length)).params);
}
const chosen = (label: string): boolean => (page.byId(`chip-${label}`).accessibilityState as { checked: boolean }).checked;
const busy = (id: string): unknown => (page.byId(id).accessibilityState as { busy: boolean }).busy;
const plan = async () => (await import('@/tracker/store/planBuilderStore')).usePlanBuilder.getState().plan;
const saved = (): { plans: number; workouts: number; exercises: number; followed: number } => ({
  plans: db.count('workout_plans'),
  workouts: db.count('plan_days'),
  exercises: db.count('plan_exercises'),
  followed: db.count('workout_plans', 'is_active = 1'),
});
const profile = (): unknown => db.all('SELECT goal, experience FROM user_profile')[0];
const NOTHING = { plans: 0, workouts: 0, exercises: 0, followed: 0 };

beforeEach(async () => {
  now = START;
  vi.useFakeTimers({ toFake: ['Date'], now });
  phone.reset();
  Object.assign(h, { params: {}, went: [], asked: [], hold: null, saves: 0, basic: false });
  db = await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  await (await import('@/tracker/catalog/catalogSync')).syncExerciseCatalog();
  for (const t of ['plan_exercises', 'plan_days', 'workout_plans']) db.raw.run(`DELETE FROM ${t}`);
  const write = db.runAsync.bind(db);
  db.runAsync = async (sql, ...values) => {
    if (sql.startsWith('INSERT INTO workout_plans')) {
      h.saves += 1;
      await h.hold;
    }
    return write(sql, ...values);
  };
});
afterEach(() => {
  for (const p of open) p.unmount();
  open = [];
  vi.useRealTimers();
});

describe('"Start workout 1"', () => {
  // An iPhone picture of 29 Dec 2026 showed 4 rows for a plan of 3 sets (a tap of the test tool on "Allow" had also pressed "Add set").
  it.each(['beginner', 'intermediate'] as const)('%s: every exercise opens with the number of sets that the plan shows', async (experience) => {
    await (await import('@/db/repos/userRepo')).updateProfile({ goal: 'muscle', experience });
    await makePlan('3', 'gym');
    const shown = (await plan())!.routines[0].exercises.map((x) => `${x.name} ${x.sets}`);
    await tap('make-plan-start');
    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    await page.until(() => useActiveWorkout.getState().exercises.length > 0);
    expect(useActiveWorkout.getState().exercises.map((x) => `${x.name} ${x.sets.length}`)).toEqual(shown);
  });
});

describe('an exercise that the member hid (R-1277)', () => {
  const keys = async (): Promise<string[]> => (await plan())!.routines.flatMap((r) => r.exercises.map((x) => x.key));

  it('is not in the plan of "Make my plan", and not in the plan after "Change my answers"', async () => {
    await makePlan('3', 'gym');
    // The first exercise of the plan with nothing hidden: hide exactly that one, as "Hide" on its page does.
    const [key] = await keys();
    page.unmount();
    open = [];
    const id = db.all<{ id: string }>('SELECT id FROM exercises WHERE catalog_key = ?', [key])[0]!.id;
    await (await import('@/tracker/db/exerciseManage')).setExerciseHidden(id, true);
    await makePlan('3', 'gym');
    expect(await keys()).not.toContain(key);
    await change();
    for (let i = 0; i < 4; i += 1) await tap('build-next');
    await tap('build-build-my-plan');
    expect(await keys()).not.toContain(key);
  });

  it('is not in the swap list of the plan, where it stood before it was hidden', async () => {
    /** The full plan maker on its finished plan, with the swap list of the first exercise open. */
    const swapList = async (): Promise<string[]> => {
      await makePlan('3', 'gym');
      await change();
      for (let i = 0; i < 4; i += 1) await tap('build-next');
      await tap('build-build-my-plan');
      aSecond();
      const { name } = (await plan())!.routines[0].exercises[0];
      // One "Swap" button for each exercise: the first one, as a finger does.
      (page.byId('build-swap').onPress as () => void)();
      await page.settle();
      expect(page.words()).toContain(`Swap ${name}`);
      const names = page.words().filter((w) => w.startsWith('swap for: '));
      page.unmount();
      open = [];
      return names;
    };
    const before = await swapList();
    expect(before.length).toBeGreaterThan(1);
    const hidden = before[0].slice('swap for: '.length);
    const [row] = db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [hidden]);
    await (await import('@/tracker/db/exerciseManage')).setExerciseHidden(row.id, true);
    const after = await swapList();
    expect(after).not.toContain(before[0]);
    expect(after).toContain(before[1]);
  });
});

describe('"Change my answers": the split follows a new place and new days', () => {
  it.each([5, 6])('home with no equipment and %s days, then "Full gym": as many workouts as days', async (days) => {
    await makePlan(String(days), 'none');
    expect((await plan())!.routines).toHaveLength(3);
    await change();
    await tap('build-next');
    expect([chosen(String(days)), chosen('Full body')]).toEqual([true, true]);
    await tap('build-next');
    await tap('chip-Full gym');
    await tap('build-next');
    await tap('build-next');
    await tap('build-build-my-plan');
    expect((await plan())!.routines).toHaveLength(days);
  });

  it('fewer days bring the best split back, and more days at home the 3 full-body workouts', async () => {
    await makePlan('6', 'none');
    await change();
    await tap('build-next');
    await tap('chip-4');
    expect([chosen('Best for my days'), chosen('Full body')]).toEqual([true, false]);
    await tap('chip-5');
    expect([chosen('Best for my days'), chosen('Full body')]).toEqual([false, true]);
  });

  it('negative: a split that the member chose stays with every later answer', async () => {
    await makePlan('6', 'none');
    await change();
    await tap('build-next');
    await tap('chip-Upper / Lower');
    await tap('chip-5');
    expect(chosen('Upper / Lower')).toBe(true);
    await tap('build-next');
    await tap('chip-Full gym');
    await tap('Back');
    expect(chosen('Upper / Lower')).toBe(true);
  });

  it('still works: "Build a plan" from "Find a plan" starts with the Profile, 3 days and "Full gym", and its split stays', async () => {
    await makePlan('6', 'none');
    page.unmount();
    open = [];
    await show('build');
    expect([chosen('Get stronger'), chosen('Intermediate')]).toEqual([true, true]);
    await tap('build-next');
    expect([chosen('3'), chosen('Best for my days')]).toEqual([true, true]);
    await tap('build-next');
    expect(chosen('Full gym')).toBe(true);
    await tap('chip-No equipment');
    await tap('Back');
    await tap('chip-6');
    expect(chosen('Best for my days')).toBe(true);
  });
});

describe('"Start workout 1" and "Save, start later"', () => {
  /** A tap in the same moment as the one before: the page is not drawn again yet. */
  const press = (id: string): void => (page.byId(id).onPress as () => void)();
  const active = async () => (await import('@/tracker/store/activeWorkoutStore')).useActiveWorkout;

  it('a slow save: a second tap, the other button, "Change my answers" and Back do nothing, and one plan is saved', async () => {
    let letGo = (): void => undefined;
    h.hold = new Promise<void>((go) => (letGo = go));
    await makePlan('3', 'gym');
    aSecond();
    press('make-plan-start');
    press('make-plan-start');
    press('make-plan-save-later');
    press('make-plan-change');
    await page.settle();
    expect([busy('make-plan-start'), busy('make-plan-save-later')]).toEqual([true, false]);
    for (const id of ['make-plan-start', 'make-plan-save-later', 'make-plan-change']) expect(page.byId(id).disabled, id).toBe(true);
    // Still slow, a second later: the same taps, the page's Back and the phone's Back.
    aSecond();
    press('make-plan-start');
    press('make-plan-save-later');
    press('make-plan-change');
    press('screen-back');
    expect(phone.back()).toBe(true);
    await page.settle();
    expect(page.words()).toContain('Your plan is ready');
    expect([h.saves, h.went, saved()]).toEqual([1, [], NOTHING]);
    letGo();
    await page.until(() => h.went.length > 0);
    expect(h.went).toEqual(['replace /session/active']);
    expect(h.saves).toBe(1);
    expect(saved()).toMatchObject({ plans: 1, workouts: 3, followed: 1 });
    const w = (await active()).getState();
    expect(w.active).toBe(true);
    expect(db.all('SELECT name FROM plan_days WHERE id = ?', [w.planDayId])).toEqual([{ name: 'Full Body A' }]);
  });

  it('a save that fails half way: the message, still on the plan, nothing kept, and the next tap saves one plan', async () => {
    await makePlan('3', 'gym');
    // The phone's disk is full after the first 7 exercises: workout 2 is half written.
    db.raw.run("CREATE TRIGGER full BEFORE INSERT ON plan_exercises WHEN (SELECT COUNT(*) FROM plan_exercises) >= 7 BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await tap('make-plan-start');
    await page.until(() => h.asked.length > 0);
    await page.settle();
    expect(h.asked.map((q) => [q.title, q.body])).toEqual([['Could not save the plan', 'Please try again.']]);
    expect(page.words()).toContain('Your plan is ready');
    expect([busy('make-plan-start'), page.byId('make-plan-start').disabled, h.went]).toEqual([false, false, []]);
    expect(saved()).toEqual(NOTHING);
    db.raw.run('DROP TRIGGER full');
    await tap('make-plan-save-later');
    await page.until(() => h.went.length > 0);
    expect(h.went).toEqual(['dismissTo /workout']);
    expect(h.asked).toHaveLength(1);
    expect(saved()).toMatchObject({ plans: 1, workouts: 3, followed: 1 });
  });

  it('the plan is saved but workout 1 does not open: the message, then the Workout tab, and one plan', async () => {
    await makePlan('3', 'gym');
    (await active()).setState({
      startFromPlanDay: async () => {
        throw new Error('disk full');
      },
    });
    await tap('make-plan-start');
    await page.until(() => h.went.length > 0);
    expect(h.asked.map((q) => [q.title, q.body])).toEqual([['Couldn’t start the workout', 'You can start it from the Workout tab.']]);
    expect(h.went).toEqual(['dismissTo /workout']);
    expect(saved()).toMatchObject({ plans: 1, workouts: 3, followed: 1 });
    // The page is on its way out: one more tap makes no second plan.
    aSecond();
    press('make-plan-start');
    await page.settle();
    expect([h.saves, saved().plans]).toEqual([1, 1]);
    // "Up next" on the tab is workout 1.
    const { getTodayPlan } = await import('@/tracker/services/todayService');
    const { upNextToday } = await import('@/tracker/services/upNextService');
    const { todayISO } = await import('@/lib/date');
    expect(upNextToday(await getTodayPlan(todayISO()))).toMatchObject({ status: 'next', nextName: 'Full Body A' });
  });

  it('2 questions leave the goal and the experience of the Profile alone', async () => {
    await makePlan('3', 'gym');
    await tap('make-plan-save-later');
    await page.until(() => h.went.length > 0);
    expect(profile()).toEqual({ goal: 'strength', experience: 'intermediate' });
  });

  it('4 questions: the asked goal and experience land in the Profile, and the line "We set you up" is over', async () => {
    db.raw.run("UPDATE user_profile SET goal = 'muscle', experience = 'beginner'");
    const note = await import('@/onboarding/straightInNote');
    await note.markStraightInNote('due');
    expect(await note.readStraightInNote()).toBe(true);
    await makePlan('strength', 'intermediate', '3', 'gym');
    expect(profile()).toEqual({ goal: 'muscle', experience: 'beginner' });
    await tap('make-plan-save-later');
    await page.until(() => h.went.length > 0);
    expect(profile()).toEqual({ goal: 'strength', experience: 'intermediate' });
    expect(await note.readStraightInNote()).toBe(false);
  });

  it('leaving on the finished plan of the 4 questions saves nothing and changes nothing', async () => {
    db.raw.run("UPDATE user_profile SET goal = 'muscle', experience = 'beginner'");
    await (await import('@/onboarding/straightInNote')).markStraightInNote('due');
    await makePlan('strength', 'intermediate', '3', 'gym');
    page.unmount();
    open = [];
    expect([saved(), profile(), h.saves]).toEqual([NOTHING, { goal: 'muscle', experience: 'beginner' }, 0]);
  });
});

describe('Basic', () => {
  it('5 days from "Change my answers": the message, "Not now", still on the plan, nothing saved', async () => {
    h.basic = true;
    await makePlan('4', 'gym');
    expect(page.has('make-plan-answer-5')).toBe(false);
    await change();
    await tap('build-next');
    await tap('chip-5');
    for (let i = 0; i < 3; i += 1) await tap('build-next');
    await tap('build-build-my-plan');
    await tap('build-save-and-follow');
    await page.settle();
    expect(h.asked.map((q) => [q.confirmLabel, q.cancelLabel])).toEqual([['See your plan', 'Not now']]);
    expect(h.asked[0].body).toContain('5 routines');
    expect(page.has('build-save-and-follow')).toBe(true);
    expect((await plan())!.routines).toHaveLength(5);
    expect([h.saves, saved(), h.went.filter((w) => !w.startsWith('replace'))]).toEqual([0, NOTHING, []]);
  });
});

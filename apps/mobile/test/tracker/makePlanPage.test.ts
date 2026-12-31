/**
 * F649 (R-1406): the plans that "Make my plan" can give (every answer, with the real plan maker), and the wiring of its
 * page, the full plan maker and the Workout tab, read from the source as f438PlanB.test.ts does.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { catalogEntry } from '@/tracker/catalog/exerciseCatalog';
import { GOAL_ROWS, LEVEL_ROWS, PLACE_ROWS, splitForPlace } from '@/tracker/lib/makePlan';
import { buildPlan, type BuiltPlan } from '@/tracker/plans/builder';
import { fitsEquipment } from '@/tracker/plans/fit';
import { DEFAULT_INPUT } from '@/tracker/store/planBuilderStore';

const read = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');
const make = read('app/plan/make.tsx');
const build = read('app/plan/build.tsx');
const tab = read('app/(tabs)/workout.tsx');
const routines = read('tracker/components/WorkoutRoutines.tsx');

/** Each text stands in the source, after the one before it. */
function inOrder(src: string, ...parts: string[]): void {
  let at = -1;
  for (const p of parts) {
    const next = src.indexOf(p, at + 1);
    expect(next, p).toBeGreaterThan(at);
    at = next;
  }
}

const every: { days: number; place: (typeof PLACE_ROWS)[number]['id']; name: string; plan: BuiltPlan }[] = [];
for (const goal of GOAL_ROWS) for (const level of LEVEL_ROWS) for (const place of PLACE_ROWS) for (const days of [2, 3, 4, 5, 6]) {
  const plan = buildPlan({ ...DEFAULT_INPUT, goal: goal.id, level: level.id, days, equipment: place.id, split: splitForPlace(place.id, days) });
  every.push({ days, place: place.id, name: `${goal.id} ${level.id} ${place.id} ${days}`, plan });
}

describe('every answer gives a whole plan', () => {
  it('180 answers, and every workout has at least 4 exercises', () => {
    expect(every).toHaveLength(180);
    const thin = every.flatMap((e) => e.plan.routines.filter((r) => r.exercises.length < 4).map((r) => `${e.name}: ${r.name} has ${r.exercises.length}`));
    expect(thin).toEqual([]);
  });

  it('the number of workouts: as many as the days, and 3 that repeat at home with no equipment for 5 and 6 days', () => {
    for (const e of every) expect(e.plan.routines.length, e.name).toBe(e.place === 'none' && e.days >= 5 ? 3 : e.days);
    const home6 = every.find((e) => e.place === 'none' && e.days === 6)!;
    expect(home6.plan.routines.map((r) => r.name)).toEqual(['Full Body A', 'Full Body B', 'Full Body C']);
  });

  it('home with no equipment: no weight, no bar, no machine, and the note about the back', () => {
    for (const e of every.filter((x) => x.place === 'none')) {
      for (const x of e.plan.routines.flatMap((r) => r.exercises)) {
        const entry = catalogEntry(x.key)!;
        expect(entry.equipment, `${e.name}: ${x.key}`).toBe('bodyweight');
        expect(fitsEquipment(entry, 'none'), `${e.name}: ${x.key}`).toBe(true);
      }
      expect(e.plan.notes.join(' '), e.name).toContain('With no equipment your back gets');
    }
  });

  it('no exercise stands twice in one workout, and workout names differ (both are list keys on the page)', () => {
    for (const e of every) {
      expect(new Set(e.plan.routines.map((r) => r.name)).size, e.name).toBe(e.plan.routines.length);
      for (const r of e.plan.routines) expect(new Set(r.exercises.map((x) => x.key)).size, e.name).toBe(r.exercises.length);
    }
  });
});

describe('the page', () => {
  it('saves in one order: the limit, the asked answers, the plan (followed), then the tab is told', () => {
    inOrder(
      make,
      'await roomForRoutines(plan.routines.length, openPlan',
      'if (askGoal) await keepAskedAnswers(',
      'await saveBuiltPlan(plan, input, { follow: true, easyWeeks: s.easyWeeks })',
      'useSavedPlan.getState().saved(folderId, true)',
      'forgetWorkoutFolders();',
      'useFolderOpen.getState().setOpen(folderId, true)',
      "tell('Could not save the plan', 'Please try again.')",
      "if (how === 'later')",
      'await firstRoutineOf(folderId)',
      "(await askAboutOpenWorkout()) === 'resume'",
      'startShownWorkout(router, first',
      "tell('Couldn’t start the workout', 'You can start it from the Workout tab.')",
      "router.dismissTo('/workout')",
    );
  });

  it('one save call in one handler: a second tap, the link and Back do nothing while it runs', () => {
    expect(make.match(/saveBuiltPlan\(/g)).toHaveLength(1);
    expect(make).toContain("onSave('start')");
    expect(make).toContain("onSave('later')");
    // Both ways out of the finished plan also wait PLAN_GUARD_MS: a double tap on the last answer lands on them.
    expect(make.match(/if \(saving\.current \|\| tooSoon\(planShownAt\.current, Date\.now\(\), PLAN_GUARD_MS\)\) return;/g)).toHaveLength(2);
    expect(make).toContain('if (saving.current) return true;');
    expect(make).toContain('disabled={busy != null}');
  });

  it('every page of it keeps room for the Help button', () => {
    const screens = make.match(/<Screen\b/g) ?? [];
    expect(screens).toHaveLength(3);
    expect(make.match(/<BubbleRoom \/>\n\s*<\/Screen>/g)).toHaveLength(screens.length);
  });

  it('a row looks chosen only after a tap on this page', () => {
    expect(make).toContain('if (!answered.has(question)) return false;');
  });

  it('each hidden test name is there', () => {
    for (const id of ['make-plan-start', 'make-plan-save-later', 'make-plan-change']) expect(make).toContain(`testID="${id}"`);
    expect(make).toContain('testID={`make-plan-answer-${r.id}`}');
    expect(make).toContain('testID={`make-plan-answer-${d}`}');
    expect(make).toContain('testID={`make-plan-workout-${n}`}');
    expect(read('tracker/components/MakePlanCard.tsx')).toContain('testID="make-plan-card-open"');
  });

  it('the agreed words', () => {
    const words = `${make}${read('tracker/components/MakePlanCard.tsx')}${read('tracker/components/BodyPartCard.tsx')}`;
    for (const w of ['We make your workout plan', 'Make my plan', 'Or pick the body parts to train', 'What is your goal?', 'How much experience do you have?', 'How many days a week?', 'Good for a start', 'Where do you train?', 'Your plan is ready', 'Workout 1: ', 'Start workout 1', 'Save, start later', 'Change my answers']) {
      expect(words, w).toContain(w);
    }
  });
});

describe('the full plan maker', () => {
  it('keeps the answers only when it is told to, and resets them on every other way in', () => {
    inOrder(build, "if (answers === 'kept') return undefined;", 'getProfile()', 'start({ goal: p?.goal ?? null, level: p?.experience ?? null, hidden })');
    expect(make).toContain("params: askGoal ? { answers: 'kept', asked: '1' } : { answers: 'kept' }");
    // still works: Build a plan from Find a plan opens it with no word about answers.
    expect(read('app/programs/index.tsx')).toMatch(/push\('\/plan\/build'\)/);
  });

  it('puts asked answers in the Profile after the limit check and before the plan, and tells the tab', () => {
    inOrder(build, 'await roomForRoutines(', "if (asked === '1') await keepAskedAnswers(", 'await saveBuiltPlan(plan, input, { follow,', 'useSavedPlan.getState().saved(folderId, follow)');
  });
});

describe('the Workout tab', () => {
  it('reads the count and the goal with its other reads, and a failure has an end', () => {
    expect(tab).toContain('setFinished(c.total)');
    expect(tab).toContain("setFinished('failed')");
    inOrder(tab, 'readWithRetry(readMakePlanStart, retry)', "reportCaught('workout/make-plan-read', e)", 'setMakeStart(MAKE_PLAN_START_FAILED)');
    expect(tab).toContain("router.push('/plan/make')");
  });

  it('the plan card stands above the body-part card, which changes only its heading', () => {
    inOrder(routines, "makeCard === 'wait' ? null : fullSize", "{makeCard === 'show' && makePlan.start ? (", '<MakePlanCard', '<BodyPartCard size={bodySize}', "underPlan={makeCard === 'show'}");
    expect(read('tracker/components/BodyPartCard.tsx')).toContain('{underPlan ? UNDER_PLAN_HEADING : HEADING}');
  });
});

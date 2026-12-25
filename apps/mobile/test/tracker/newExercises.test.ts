/**
 * F597: the new library exercises, what search answers, and every place that reads a library exercise by name, muscle
 * or key (openspec exercises-and-pictures, design D1 to D7 and D14). NEW_KEYS and LIBRARY_SIZE stand in test/helpers/libraryV2.ts.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CREDITS } from '@/lib/credits';
import { CATALOG, catalogEntry } from '@/tracker/catalog/exerciseCatalog';
import type { Muscle } from '@/tracker/catalog/muscles';
import { demoFrames, thumbChoice } from '@/tracker/catalog/pictureChoice';
import { bestFor } from '@/tracker/engine/balanceBlock';
import { muscleLevels } from '@/tracker/engine/bodyMap';
import { muscleSets } from '@/tracker/engine/volume';
import { inUseKit } from '@/tracker/lib/inUse';
import * as builder from '@/tracker/plans/builder';
import { soreAreasOf, type FitContext, type SoreArea } from '@/tracker/plans/fit';
import { guessFromName } from '@/tracker/services/exerciseGuess';
import { filterExercises } from '@/tracker/services/exerciseSearch';
import { suggestFor } from '@/tracker/services/importMatch';
import { LIBRARY_SIZE, NEW_KEYS } from '../helpers/libraryV2';

const SRC = resolve(__dirname, '../../src');
const NECK = 'behind_the_neck_lat_pulldown';
const GYM: FitContext = { equipment: 'gym', sore: [], avoid: [] };

const LIBRARY = CATALOG.map((e) => ({
  id: e.key,
  key: e.key,
  name: e.name,
  aliases: [...e.aliases],
  equipment: e.equipment,
  muscles: { primary: [...e.primary], secondary: [...e.secondary] },
  catalogKey: e.key,
  logType: e.type,
}));

const entry = (key: string) => {
  const e = catalogEntry(key);
  if (!e) throw new Error(`not in the library: ${key}`);
  return e;
};
const search = (query: string): string[] => filterExercises(LIBRARY, { query, muscle: null, equipment: null }).map((e) => e.name);
const swaps = (key: string, exclude: string[] = [], max?: number) =>
  builder.alternativesFor(key, { level: 'intermediate', exclude, ...GYM }, max);
/** One working set of a library exercise, as the muscle totals read it. */
const oneSet = (key: string) => {
  const e = entry(key);
  return muscleSets([
    {
      dateISO: '2026-12-24',
      exercises: [
        {
          exercise: { id: key, logType: e.type, loadMode: e.loadMode ?? 'one', bwShare: e.bwShare ?? 0, muscles: { primary: [...e.primary], secondary: [...e.secondary] } },
          sets: [{ weightKg: 20, reps: 10, isWarmup: false }],
        },
      ],
    },
  ]);
};

describe('the new rows', () => {
  it(`has ${LIBRARY_SIZE} exercises and the ${NEW_KEYS.length} new keys`, () => {
    expect(CATALOG).toHaveLength(LIBRARY_SIZE);
    expect(NEW_KEYS.filter((k) => !catalogEntry(k))).toEqual([]);
  });

  it('Standing T-Bar Row Machine: the steps say to stand and never name a chest pad', () => {
    const e = entry('plate_loaded_t_bar_row');
    expect(e).toMatchObject({ name: 'Standing T-Bar Row Machine', type: 'weight_reps', equipment: 'machine', incrementKg: 5, loadMode: 'one', primary: ['upper_back'], secondary: ['lats', 'biceps', 'rear_delts'] });
    const text = e.steps.join(' ');
    expect(text).toContain('stand on the platform');
    expect(text).not.toMatch(/\bpad\b|chest[- ]support|lie face down/i);
  });

  it('Single-Arm Machine Row: weight and reps, 5 kg step, upper back', () => {
    expect(entry('single_arm_machine_row')).toMatchObject({ name: 'Single-Arm Machine Row', type: 'weight_reps', incrementKg: 5, loadMode: 'side', primary: ['upper_back'] });
  });

  it('no new exercise has more than 3 helping muscles', () => {
    for (const key of NEW_KEYS) expect(entry(key).secondary.length, key).toBeLessThanOrEqual(3);
  });

  it('the five new Smith machine rows name the safety stops, then "unhook", and hook the bar back', () => {
    const smith = NEW_KEYS.filter((k) => k.startsWith('smith_machine_'));
    expect(smith).toHaveLength(5);
    for (const key of smith) {
      const steps = entry(key).steps;
      const text = steps.join(' ');
      const stops = text.search(/safety stops/i);
      expect(stops, key).toBeGreaterThanOrEqual(0);
      expect(text.search(/unhook/i), key).toBeGreaterThan(stops);
      const end = steps[steps.length - 1];
      if (key === 'smith_machine_bulgarian_split_squat') expect(end).toBe('Finish the reps and hook the bar back. Then change legs.');
      else expect(end.endsWith('Hook the bar back when you finish.'), key).toBe(true);
    }
  });

  it('V-Squat Machine and Pendulum Squat: "Stand up tall, then release" and at the end "Lock the safety before you step off."', () => {
    for (const key of ['v_squat_machine', 'pendulum_squat']) {
      const steps = entry(key).steps;
      expect(steps.some((s) => s.includes('Stand up tall, then release')), key).toBe(true);
      expect(steps[steps.length - 1].endsWith('Lock the safety before you step off.'), key).toBe(true);
    }
  });

  it('Plate-Loaded Decline Chest Press: step 2 starts with "Fasten the seat belt if there is one."', () => {
    expect(entry('plate_loaded_decline_chest_press').steps[1].startsWith('Fasten the seat belt if there is one.')).toBe(true);
  });

  it('Behind-the-Neck Lat Pulldown: the first step is the warning', () => {
    expect(entry(NECK).steps[0].startsWith('Choose a light weight.')).toBe(true);
  });
});

describe('search', () => {
  it('each new exercise is first for its name and every alias', () => {
    for (const key of NEW_KEYS) {
      const e = entry(key);
      for (const q of [e.name, ...e.aliases]) expect(search(q)[0], q).toBe(e.name);
    }
  });

  it('machine words open the right exercise', () => {
    const TABLE: Record<string, string[]> = {
      'Chest-Supported T-Bar Row': ['t bar row machine', 't bar machine', 'plate loaded', 'plate loaded t bar row', 'chest supported', 'chest supported t bar row', 'chest supported row machine'],
      'Chest-Supported Dumbbell Row': ['chest supported row'],
      'Standing T-Bar Row Machine': ['standing t bar row machine', 'standing t bar row'],
      'T-Bar Row': ['t bar row'],
      'Neutral-Grip Lat Pulldown': ['neutral grip pulldown'],
      'Close-Grip Lat Pulldown': ['close grip pulldown'],
      'Hack Squat': ['plate loaded hack squat'],
      'Leg Press': ['plate loaded leg press'],
      'Iso-Lateral High Row': ['plate loaded high row'],
      'Iso-Lateral Low Row': ['plate loaded low row'],
      'Iso-Lateral Row': ['plate loaded row'],
      'Behind-the-Neck Lat Pulldown': ['behind the neck pulldown'],
      'Smith Machine Romanian Deadlift': ['smith rdl'],
      'Smith Machine Front Squat': ['smith front squat'],
      'Cable Fly': ['high to low cable fly', 'decline cable fly'],
    };
    const wrong = Object.entries(TABLE).flatMap(([name, words]) => words.filter((w) => search(w)[0] !== name).map((w) => `${w}: ${search(w)[0]}`));
    expect(wrong).toEqual([]);
  });

  it('the first two answers for the T-bar words', () => {
    const two = (q: string) => search(q).slice(0, 2);
    expect(two('plate load')).toEqual(['Plate-Loaded Decline Chest Press', 'Plate-Loaded Incline Chest Press']);
    expect(two('plate loaded')).toEqual(['Chest-Supported T-Bar Row', 'Plate-Loaded Decline Chest Press']);
    expect(search('plate loaded t bar')).toEqual(['Chest-Supported T-Bar Row']);
    expect(two('t bar')).toEqual(['T-Bar Row', 'Chest-Supported T-Bar Row']);
    expect(two('t bar row')).toEqual(['T-Bar Row', 'Chest-Supported T-Bar Row']);
    expect(two('t bar row machine')).toEqual(['Chest-Supported T-Bar Row', 'Standing T-Bar Row Machine']);
    expect(search('standing t bar')).toEqual(['Standing T-Bar Row Machine']);
  });

  it('unchanged first results', () => {
    // The answers of the search on the library before this change (402 rows).
    const BEFORE: Record<string, string> = {
      back: 'Lat Pulldown', chest: 'Barbell Bench Press', legs: 'Barbell Squat', core: 'Plank', squat: 'Barbell Squat', row: 'Barbell Row', 'lat pulldown': 'Lat Pulldown', 'leg curl': 'Lying Leg Curl', 'hack squat': 'Hack Squat',
      rdl: 'Romanian Deadlift', 'shoulder press': 'Overhead Press', 'front squat': 'Front Squat', 'cable fly': 'Cable Fly',
    };
    expect(Object.fromEntries(Object.keys(BEFORE).map((q) => [q, search(q)[0]]))).toEqual(BEFORE);
  });
});

describe('muscles', () => {
  it('muscle totals: one set of Single-Arm Machine Row is 1 for the upper back and 0.5 for lats, biceps and rear delts', () => {
    const totals = (key: string) => Object.fromEntries(oneSet(key).map((s) => [s.muscle, s.sets]));
    expect(totals('single_arm_machine_row')).toEqual({ upper_back: 1, lats: 0.5, biceps: 0.5, rear_delts: 0.5 });
    expect(totals('barbell_bench_press')).toEqual({ chest: 1, triceps: 0.5, front_delts: 0.5 });
  });

  it('body map: that one set lights the upper back, lats, biceps and rear delts at level 1 and nothing else', () => {
    const lit = [...muscleLevels(oneSet('single_arm_machine_row'))].filter(([, level]) => level > 0).sort() as [Muscle, number][];
    expect(lit).toEqual([['biceps', 1], ['lats', 1], ['rear_delts', 1], ['upper_back', 1]]);
  });
});

describe('what the app suggests', () => {
  it('soreAreasOf: the ten new entries', () => {
    const PAIRS: [SoreArea, string][] = [
      ['shoulder', 'plate_loaded_shoulder_press'],
      ['shoulder', 'single_arm_machine_shoulder_press'],
      ['shoulder', 'ez_bar_upright_row'],
      ['shoulder', NECK],
      ['elbow', 'smith_machine_close_grip_bench_press'],
      ['wrist', 'smith_machine_front_squat'],
      ['lower_back', 'plate_loaded_t_bar_row'],
      ['lower_back', 'smith_machine_romanian_deadlift'],
      ['knee', 'smith_machine_reverse_lunge'],
      ['knee', 'smith_machine_bulgarian_split_squat'],
    ];
    for (const [area, key] of PAIRS) expect(soreAreasOf(key), key).toEqual([area]);
  });

  it('five swap lists of 4 without Behind-the-Neck Lat Pulldown', () => {
    expect(catalogEntry(NECK)).not.toBeNull();
    for (const key of ['close_grip_lat_pulldown', 'kneeling_cable_pulldown', 'reverse_grip_lat_pulldown', 'single_arm_cable_row', 'single_arm_lat_pulldown']) {
      const list = swaps(key).map((a) => a.key);
      expect(list, key).toHaveLength(4);
      expect(swaps(key, [], 500).map((a) => a.key), key).not.toContain(NECK);
    }
  });

  it('swap list of T-Bar Row still has 4 exercises', () => {
    expect(swaps('t_bar_row')).toHaveLength(4);
  });

  it('bestFor lats never gives Behind-the-Neck Lat Pulldown', () => {
    expect(catalogEntry(NECK)).not.toBeNull();
    const best = bestFor('lats', 'intermediate', GYM, [], 500).map((b) => b.key);
    expect(best).toContain('neutral_grip_lat_pulldown');
    expect(best).not.toContain(NECK);
  });

  // Read by name, so that this file also loads on the code before the change.
  const keysInUse = (rows: readonly { catalogKey?: string | null; name: string }[]): string[] =>
    (builder as unknown as { keysInUse: (r: typeof rows) => string[] }).keysInUse(rows);
  const notOffered = (screen: string): void => {
    const exclude = keysInUse([{ catalogKey: 'hack_squat', name: 'Hack Squat' }, { catalogKey: null, name: 'pendulum squat' }, { catalogKey: null, name: 'My Row' }]);
    expect(exclude).toEqual(['hack_squat', 'pendulum_squat']);
    expect(swaps('hack_squat', [], 500).map((a) => a.key)).toContain('pendulum_squat');
    expect(swaps('hack_squat', exclude, 500).map((a) => a.key)).not.toContain('pendulum_squat');
    expect(readFileSync(resolve(SRC, screen), 'utf8')).toContain('keysInUse(');
  };
  it('swap list in a routine: an own "Pendulum Squat" that is there is not offered again', () => notOffered('app/routines/[id].tsx'));
  it('swap list in a workout: an own "Pendulum Squat" that is there is not offered again', () => notOffered('tracker/components/ExerciseLogCard.tsx'));
});

describe('the other places that read an exercise', () => {
  it('live workout card: a picture for smith_machine_romanian_deadlift, none for single_leg_seated_leg_curl', () => {
    expect(thumbChoice('smith_machine_romanian_deadlift')).toMatchObject({ drawing: false });
    expect(demoFrames('smith_machine_romanian_deadlift')?.frames[1]).not.toBeNull();
    expect(thumbChoice('single_leg_seated_leg_curl')).toBeNull();
    expect(demoFrames('single_leg_seated_leg_curl')).toBeNull();
  });

  it('In use names the new machines: Machine, Cable, EZ bar', () => {
    const kit = (key: string) => inUseKit({ name: entry(key).name, key, equipment: entry(key).equipment });
    expect(['plate_loaded_t_bar_row', 'neutral_grip_lat_pulldown', 'ez_bar_upright_row'].map(kit)).toEqual(['Machine', 'Cable', 'EZ bar']);
  });

  it('import suggests Pendulum Squat for "Pendulum Squat (Machine)" and still Seated Cable Row for "Seated Cable Row - V Grip (Cable)"', () => {
    expect(suggestFor('Pendulum Squat (Machine)', LIBRARY)?.name).toBe('Pendulum Squat');
    expect(suggestFor('Seated Cable Row - V Grip (Cable)', LIBRARY)?.name).toBe('Seated Cable Row');
  });

  it('the New exercise form guesses quads and machine for "pendulum squat", and abs and time for "Wall Plank Hold"', () => {
    expect(guessFromName('pendulum squat')).toMatchObject({ muscle: 'quads', equipment: 'machine', logType: 'weight_reps' });
    expect(guessFromName('Wall Plank Hold')).toMatchObject({ muscle: 'abs', equipment: 'bodyweight', logType: 'time' });
  });

  it('the credits say "Exercise pictures" and "Resized and recoloured for the app."', () => {
    expect(CREDITS.find((c) => c.id === 'repdb')).toMatchObject({ what: 'Exercise pictures', changes: 'Resized and recoloured for the app.' });
  });

  it('a failed library update is logged', () => {
    expect(readFileSync(resolve(SRC, 'onboarding/store/onboardingStore.ts'), 'utf8')).toContain('[ForgeErr] library update failed');
  });
});

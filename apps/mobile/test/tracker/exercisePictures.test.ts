/**
 * F20: the start and end pictures from RepDB — every match points at a real exercise and two
 * bundled files, the generated module agrees with the reviewable match list, and an exercise
 * without a match (or with a clip, or with the member's own photo) shows nothing new.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { REPDB_CREDIT, REPDB_URL, CREDITS } from '@/lib/credits';
import { CATALOG, catalogEntry } from '@/tracker/catalog/exerciseCatalog';
import { mediaFor } from '@/tracker/catalog/media';
import { demoFrames, pictureChoice, thumbChoice } from '@/tracker/catalog/pictureChoice';
import { OWN_PICTURES } from '@/tracker/catalog/ownPictures';
import { EXERCISE_PICTURES, PICTURE_SOURCE_IDS, picturesFor } from '@/tracker/catalog/pictures';
import { CLIP_VERSIONS } from '@/tracker/clips/clipManifest';
import { LIBRARY_SIZE } from '../helpers/libraryV2';

const MOBILE = resolve(__dirname, '../..');
const ASSETS = resolve(MOBILE, 'assets/exercise-pictures');
const MATCH = resolve(MOBILE, '../../docs/exercise-library/repdb-match.json');
const PICTURES_TS = resolve(MOBILE, 'src/tracker/catalog/pictures.ts');

const match = JSON.parse(readFileSync(MATCH, 'utf8')) as {
  matches: Record<string, { repdb: string; swap?: boolean; doubt?: string; single?: boolean; moving?: boolean }>;
  dropped: Record<string, string>;
};

describe('the RepDB match list', () => {
  const keys = Object.keys(match.matches);

  it('is not empty and matches the generated module exactly', () => {
    expect(keys.length).toBeGreaterThan(200);
    expect({ ...PICTURE_SOURCE_IDS }).toEqual(Object.fromEntries(keys.map((k) => [k, match.matches[k].repdb])));
    expect(Object.keys(EXERCISE_PICTURES).sort()).toEqual([...keys].sort());
  });

  it('every entry is a real library exercise', () => {
    for (const key of keys) expect(catalogEntry(key)?.key, key).toBe(key);
  });

  // The files of one exercise: start, the list close-up and end (a hold has no end picture).
  const filesOf = (k: string): string[] => (match.matches[k].single ? ['start', 'thumb'] : ['start', 'thumb', 'end']);

  it('every entry points to its bundled pictures that exist and are not empty', () => {
    const src = readFileSync(PICTURES_TS, 'utf8');
    for (const key of keys) {
      for (const end of filesOf(key)) {
        const file = resolve(ASSETS, `${key}__${end}.webp`);
        expect(existsSync(file), file).toBe(true);
        // The 144 px list close-up is small (about 0.9 KB and up); a blank WebP is under 100 bytes.
        expect(statSync(file).size, file).toBeGreaterThan(end === 'thumb' ? 400 : 1000);
        expect(src).toContain(`require('../../../assets/exercise-pictures/${key}__${end}.webp')`);
      }
    }
  });

  it('bundles only matched pictures (nothing else ships from the set)', () => {
    const files = readdirSync(ASSETS).sort();
    expect(files).toEqual(keys.flatMap((k) => filesOf(k).map((f) => `${k}__${f}.webp`)).sort());
  });

  it('a dropped exercise is not matched (our own picture may fill the gap; a RepDB one never does)', () => {
    for (const key of Object.keys(match.dropped)) expect(picturesFor(key), key).toBe(OWN_PICTURES[key] ?? null);
  });
});

// F597, F603 (openspec exercises-and-pictures, design D11): both T-bar pictures are late, so 397 and 24. One of
// them ready: the chest-supported one gives 398 and 23, the standing one (a new exercise) 398 and 24; both 399 and 23.
const WITH_PICTURE = 397;
const WITHOUT_PICTURE = 24;
/** The 21 more own pictures of design D10: each one had no picture before. */
const PART_2 = [
  'barbell_spider_curl', 'cable_hip_adduction', 'cable_preacher_curl', 'cable_shrug', 'cable_side_bend',
  'cable_skull_crusher', 'cable_woodchop', 'chest_supported_reverse_fly', 'curtsy_lunge',
  'incline_bench_preacher_curl', 'incline_y_raise', 'kneeling_cable_pulldown', 'kneeling_cable_triceps_extension',
  'lying_cable_curl', 'neutral_grip_lat_pulldown', 'single_arm_cable_preacher_curl', 'single_arm_machine_row',
  'single_arm_overhead_cable_extension', 'single_arm_rope_pushdown', 'straight_bar_cable_row', 'zottman_curl',
];
/** The 19 more own pictures of design D11: each one had no picture before. */
const PART_3 = [
  'behind_the_head_skull_crusher', 'iso_lateral_chest_press', 'iso_lateral_high_row', 'jm_press', 'meadows_row',
  'pendulum_squat', 'plate_loaded_decline_chest_press', 'plate_loaded_incline_chest_press',
  'plate_loaded_shoulder_press', 'reverse_grip_bench_press', 'reverse_preacher_curl', 'seated_dumbbell_calf_raise',
  'smith_machine_close_grip_bench_press', 'smith_machine_deadlift', 'smith_machine_good_morning',
  'smith_machine_incline_press', 'standing_barbell_overhead_extension', 'trap_bar_shrug', 'v_squat_machine',
];
/** One picture of a moving exercise (design D6): "During the exercise", never "Hold". */
const MOVING = ['air_bike', 'battle_ropes', 'elliptical', 'high_knees', 'hiking', 'jump_rope', 'outdoor_cycling', 'outdoor_run', 'treadmill_run', 'walking'];

describe('F597: how many exercises have a picture, and what one picture is called', () => {
  const moving = (k: string): boolean => (picturesFor(k) as { moving?: true } | null)?.moving === true;
  const component = (name: string): string => readFileSync(resolve(MOBILE, `src/tracker/components/${name}.tsx`), 'utf8');

  it(`${WITH_PICTURE} of ${LIBRARY_SIZE} exercises have a picture and ${WITHOUT_PICTURE} have none`, () => {
    expect(CATALOG).toHaveLength(LIBRARY_SIZE);
    const have = CATALOG.filter((e) => picturesFor(e.key) != null).length;
    expect([have, CATALOG.length - have]).toEqual([WITH_PICTURE, WITHOUT_PICTURE]);
  });

  it(`${WITHOUT_PICTURE} without: 6 keep the old line drawing and 18 show steps only`, () => {
    const without = CATALOG.filter((e) => picturesFor(e.key) == null);
    const drawn = without.filter((e) => mediaFor(e.key) != null).length;
    expect([drawn, without.length - drawn]).toEqual([6, 18]);
    for (const e of without) expect(e.steps.length, e.key).toBeGreaterThan(0);
  });

  it('exactly 10 single pictures are moving: "During the exercise"', () => {
    expect(CATALOG.map((e) => e.key).filter(moving).sort()).toEqual(MOVING);
    expect(Object.keys(match.matches).filter((k) => match.matches[k].moving).sort()).toEqual(MOVING);
    for (const k of MOVING) expect(picturesFor(k)?.end, k).toBeNull();
    const src = component('ExercisePictures');
    expect(src).toContain("'During the exercise'");
    expect(src).toContain('`${name}, during the exercise`');
  });

  it('dead_hang, copenhagen_plank, rkc_plank, plank and our own holds say "Hold"', () => {
    for (const k of ['dead_hang', 'copenhagen_plank', 'rkc_plank', 'plank', 'hollow_hold', 'knee_plank', 'l_sit', 'side_plank', 'wall_sit']) {
      expect(picturesFor(k), k).not.toBeNull();
      expect(picturesFor(k)?.end, k).toBeNull();
      expect(moving(k), k).toBe(false);
    }
    expect(component('ExercisePictures')).toContain("'Hold'");
    expect(component('ExercisePictures')).toContain('`Hold position of ${name}`');
  });

  it('one frame is "Picture of the exercise", two frames "Moving demo of the exercise"', () => {
    const src = component('ExerciseDemoSheet');
    expect(src).toContain("frames[1] ? 'Moving demo of the exercise'");
    expect(src).toContain("'Picture of the exercise'");
  });
});

describe('what the exercise page shows', () => {
  it('an exercise with no match gets no pictures: the page is unchanged', () => {
    // swimming: no RepDB match and none of our own pictures (until 25 Dec 2026: iso_lateral_chest_press, which has one now).
    expect(catalogEntry('swimming')?.key).toBe('swimming');
    expect(picturesFor('swimming')).toBeNull();
    expect(picturesFor('no_such_exercise')).toBeNull();
    expect(picturesFor(null)).toBeNull();
    expect(picturesFor(undefined)).toBeNull();
    expect(picturesFor('')).toBeNull();
    expect(pictureChoice('swimming')).toBeNull();
    expect(pictureChoice(null)).toBeNull();
    // A custom exercise has no library key at all.
    expect(pictureChoice(undefined)).toBeNull();
  });

  // 25 Dec 2026: Iso-Lateral Chest Press and V-Squat Machine got our picture, so two phone tests had to move to other
  // exercises. When this is red, take an exercise that still has no picture for that part of the flow.
  it('the phone tests of "no picture frame" use exercises that still have no picture', () => {
    const flow = (name: string): string => readFileSync(resolve(MOBILE, `qa/${name}.yaml`), 'utf8').replace(/\r\n/g, '\n');
    const own = /text: "View ([^"]+)"(?:(?!text: "View )[\s\S])*?rel-pics-05-no-picture/.exec(flow('uat-rel-pics-own'))?.[1];
    // Treadmill Run has one picture with other words ("during the exercise"), so "Start position" is rightly not there.
    const hidden = [...flow('uat-rel-new-exercises').matchAll(/assertNotVisible: "Start position of ([^"]+)"/g)]
      .map((m) => m[1]).filter((n) => n !== 'Treadmill Run');
    expect(own).toBeDefined();
    expect(new Set(hidden).size).toBeGreaterThan(1);
    for (const name of [own, ...hidden]) {
      const key = CATALOG.find((e) => e.name === name)?.key;
      expect(key, name).toBeDefined();
      expect(picturesFor(key), name).toBeNull();
    }
  });

  it('does not treat object keys as exercises', () => {
    expect(picturesFor('constructor')).toBeNull();
    expect(picturesFor('__proto__')).toBeNull();
  });

  it('a matched exercise gets its start and end pictures', () => {
    const p = pictureChoice('barbell_bench_press');
    expect(p).not.toBeNull();
    expect(p?.start).toBeDefined();
    expect(p?.end).toBeDefined();
    expect(p?.start).not.toBe(p?.end);
  });

  it('a hold (plank) has one picture: no end picture', () => {
    const p = pictureChoice('plank');
    expect(p?.start).toBeDefined();
    expect(p?.thumb).toBeDefined();
    expect(p?.end).toBeNull();
    for (const [k, m] of Object.entries(match.matches)) expect(picturesFor(k)?.end === null, k).toBe(Boolean(m.single));
  });

  it('the pictures are recoloured to the app theme in the build (R-280)', () => {
    const script = readFileSync(resolve(MOBILE, 'scripts/build-exercise-pictures.py'), 'utf8');
    expect(script).toContain('im = recolour(Image.open(src)');
    expect(script).toContain('SURFACE = np.array([0x10, 0x13, 0x1C])');
    const action = readFileSync(resolve(MOBILE, '../../.github/actions/exercise-pictures/action.yml'), 'utf8');
    expect(action).toContain('install --quiet pillow numpy scipy');
  });

  it("the member's own photo wins: no pictures", () => {
    expect(pictureChoice('barbell_bench_press', { hidden: true })).toBeNull();
    expect(pictureChoice('barbell_bench_press', { hidden: true, asFallback: true })).toBeNull();
  });

  it('an exercise with a moving clip shows the clip; the pictures only stand in when it fails', () => {
    const withClip = Object.keys(CLIP_VERSIONS).filter((k) => picturesFor(k));
    expect(withClip.length).toBeGreaterThan(0);
    for (const key of withClip) {
      expect(pictureChoice(key), key).toBeNull();
      expect(pictureChoice(key, { asFallback: true }), key).toBe(picturesFor(key));
    }
  });
});

describe('our own pictures (the drawn man of the main set, for exercises RepDB has no picture of)', () => {
  const OWN = resolve(MOBILE, 'assets/exercise-pictures-own');
  // Every exercise that passed the picture review (tools/exercise-anim/qa.json), look D (13 Nov 2026, R-490: the
  // grey 3D look A was retired and every picture re-made as the drawn man in the orange tank top). Add keys here
  // when a run adds them.
  const EXPECTED = [
    'alternating_dumbbell_curl', 'alternating_hammer_curl', 'barbell_step_up', 'behind_the_back_cable_curl',
    'behind_the_back_wrist_curl', 'bent_over_cable_rear_delt_raise', 'bodyweight_triceps_extension',
    'cable_concentration_curl', 'cable_front_raise', 'cable_hip_abduction', 'cable_pullover', 'cable_reverse_curl',
    'cable_y_raise', 'cross_body_cable_extension', 'decline_ez_bar_skull_crusher', 'decline_leg_raise',
    'decline_sit_up', 'dumbbell_step_up', 'farmers_walk', 'flat_bench_cable_fly', 'hanging_leg_raise', 'hollow_hold',
    'incline_barbell_skull_crusher', 'incline_cable_fly', 'incline_cable_triceps_extension',
    'incline_dumbbell_skull_crusher', 'incline_machine_fly', 'incline_neutral_grip_dumbbell_press',
    'incline_treadmill_walk', 'iso_lateral_low_row', 'iso_lateral_row', 'kettlebell_clean_and_press', 'knee_plank',
    'l_sit', 'landmine_squat', 'low_to_high_cable_fly', 'lying_rope_triceps_extension', 'machine_lat_pulldown',
    'overhead_cable_curl', 'plate_curl', 'plate_front_raise', 'plate_reverse_curl', 'reverse_barbell_wrist_curl',
    'reverse_grip_triceps_pushdown', 'reverse_hyperextension', 'rope_cable_curl', 'rope_triceps_pushdown',
    'seated_barbell_calf_raise', 'seated_cable_rear_delt_fly', 'seated_hammer_curl', 'seated_rear_delt_fly',
    'side_plank', 'single_arm_cable_curl', 'single_arm_cable_fly', 'single_arm_cable_hammer_curl',
    'single_arm_cable_reverse_fly', 'single_arm_dumbbell_curl', 'single_arm_dumbbell_lateral_raise',
    'single_arm_dumbbell_upright_row', 'single_arm_dumbbell_wrist_curl', 'single_arm_high_cable_curl',
    'single_arm_lying_dumbbell_extension', 'single_arm_reverse_grip_pushdown', 'single_leg_calf_raise',
    'sissy_squat', 'sled_push', 'stability_ball_back_extension', 'stability_ball_crunch', 'stair_climber',
    'stationary_bike', 'suitcase_carry', 'tate_press', 'toe_touch_crunch', 'two_arm_dumbbell_kickback', 'wall_sit',
    'weighted_chin_up', 'weighted_crunch', 'weighted_decline_crunch', 'weighted_sissy_squat',
    'wide_grip_barbell_curl', 'wide_grip_ez_bar_curl',
    // Part 2 of openspec exercises-and-pictures (design D10, 25 Dec 2026).
    ...PART_2,
    // Part 3 (design D11, 25 Dec 2026).
    ...PART_3,
  ];
  // Holds: one picture, no end picture.
  const HOLDS = ['hollow_hold', 'knee_plank', 'l_sit', 'side_plank', 'wall_sit'];
  const filesOf = (k: string): string[] => (HOLDS.includes(k) ? ['start', 'thumb'] : ['start', 'thumb', 'end']);

  it('lists exactly the reviewed exercises, each a real library exercise without a RepDB picture', () => {
    expect(Object.keys(OWN_PICTURES).sort()).toEqual([...EXPECTED].sort());
    for (const key of EXPECTED) {
      expect(catalogEntry(key)?.key, key).toBe(key);
      expect(PICTURE_SOURCE_IDS[key], key).toBeUndefined();
    }
  });

  it('the folder holds exactly their files, none empty', () => {
    expect(readdirSync(OWN).sort()).toEqual(EXPECTED.flatMap((k) => filesOf(k).map((f) => `${k}__${f}.webp`)).sort());
    for (const key of EXPECTED) {
      for (const f of filesOf(key)) {
        expect(statSync(resolve(OWN, `${key}__${f}.webp`)).size, `${key} ${f}`).toBeGreaterThan(f === 'thumb' ? 400 : 1000);
      }
    }
  });

  it('the exercise page shows them: start and end, a hold has one picture, a clip still wins', () => {
    for (const key of EXPECTED) {
      const p = pictureChoice(key);
      expect(p, key).toBe(OWN_PICTURES[key]);
      expect(p?.start, key).toBeDefined();
      expect(p?.thumb, key).toBeDefined();
      expect(p?.end === null, key).toBe(HOLDS.includes(key));
    }
  });

  it('a RepDB picture is never replaced by ours', () => {
    for (const key of Object.keys(EXERCISE_PICTURES)) expect(picturesFor(key), key).toBe(EXERCISE_PICTURES[key]);
  });
});

describe.each([
  { part: 'part 2: 21 more own pictures (design D10)', keys: PART_2, count: 21 },
  { part: 'part 3: 19 more own pictures (design D11)', keys: PART_3, count: 19 },
])('F597 $part', ({ keys, count }) => {
  /** Width and height from the head of a lossy WebP file (the 'VP8 ' block), as export_pictures.py writes them. */
  const sizeOf = (file: string): [number, number] => {
    const b = readFileSync(file);
    expect([b.toString('latin1', 0, 4), b.toString('latin1', 8, 16)], file).toEqual(['RIFF', 'WEBPVP8 ']);
    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  };
  const file = (key: string, pose: string): string => resolve(MOBILE, `assets/exercise-pictures-own/${key}__${pose}.webp`);

  it(`the list has ${count} different exercises`, () => {
    expect([keys.length, new Set(keys).size]).toEqual([count, count]);
  });

  it.each(keys)('%s: start and end 384 x 384, list picture 144 x 144', (key) => {
    expect(sizeOf(file(key, 'start'))).toEqual([384, 384]);
    expect(sizeOf(file(key, 'end'))).toEqual([384, 384]);
    expect(sizeOf(file(key, 'thumb'))).toEqual([144, 144]);
  });

  it.each(keys)('%s: two different frames, so the pop-up says "Moving demo of the exercise"', (key) => {
    expect(readFileSync(file(key, 'start')).equals(readFileSync(file(key, 'end')))).toBe(false);
    const own = OWN_PICTURES[key];
    expect(own).toBeDefined();
    expect(own.end).not.toBeNull();
    // drawing: false = the old line drawing and its credit are gone from the list, the pop-up and the How to card.
    expect(demoFrames(key)).toEqual({ frames: [own.start, own.end], drawing: false });
    expect(thumbChoice(key)).toEqual({ source: own.thumb, drawing: false });
  });
});

describe('the exercise page (source check: the screen is device-only)', () => {
  it('shows the pictures on Summary and How to, the clip falls back to them, and the 1-rep max link stays', () => {
    const page = readFileSync(resolve(MOBILE, 'src/app/exercise/[id].tsx'), 'utf8');
    expect(page.match(/<ExercisePictures catalogKey=\{ex\.catalogKey\}[^>]*hidden=\{Boolean\(ex\.mediaUri\)\}/g)).toHaveLength(2);
    expect(page.match(/<ExerciseClip [^>]*fallback=\{clipStandIn\}/g)).toHaveLength(2);
    expect(page).toMatch(/<ExercisePictures [^>]*asFallback/);
    expect(page).toContain('1-rep max and % calculator');
  });
});

describe('the RepDB credit', () => {
  it('uses the licence wording exactly and links to repdb.co', () => {
    expect(REPDB_CREDIT).toBe('Exercise data by RepDB (repdb.co)');
    expect(REPDB_URL).toBe('https://repdb.co');
    expect(CREDITS.find((c) => c.id === 'repdb')?.source).toBe(REPDB_CREDIT);
  });

  it('is on the About screen', () => {
    const about = readFileSync(resolve(MOBILE, 'src/app/settings/about.tsx'), 'utf8');
    expect(about).toContain('REPDB_CREDIT');
    expect(about).toContain('Linking.openURL(REPDB_URL)');
  });
});

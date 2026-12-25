/**
 * F20: the start and end pictures from RepDB — every match points at a real exercise and two
 * bundled files, the generated module agrees with the reviewable match list, and an exercise
 * without a match (or with a clip, or with the member's own photo) shows nothing new.
 */
import { createHash } from 'node:crypto';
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

// F597, F603 (openspec exercises-and-pictures, design D14): both T-bar pictures came in on 25 Dec 2026.
const WITH_PICTURE = 406;
const WITHOUT_PICTURE = 16;
/** The own pictures of design D10, each had no picture before: 21, less zottman_curl, which design D13 took out again. */
const PART_2 = [
  'barbell_spider_curl', 'cable_hip_adduction', 'cable_preacher_curl', 'cable_shrug', 'cable_side_bend',
  'cable_skull_crusher', 'cable_woodchop', 'chest_supported_reverse_fly', 'curtsy_lunge',
  'incline_bench_preacher_curl', 'incline_y_raise', 'kneeling_cable_pulldown', 'kneeling_cable_triceps_extension',
  'lying_cable_curl', 'neutral_grip_lat_pulldown', 'single_arm_cable_preacher_curl', 'single_arm_machine_row',
  'single_arm_overhead_cable_extension', 'single_arm_rope_pushdown', 'straight_bar_cable_row',
];
/** The 19 more own pictures of design D11: each one had no picture before. */
const PART_3 = [
  'behind_the_head_skull_crusher', 'iso_lateral_chest_press', 'iso_lateral_high_row', 'jm_press', 'meadows_row',
  'pendulum_squat', 'plate_loaded_decline_chest_press', 'plate_loaded_incline_chest_press',
  'plate_loaded_shoulder_press', 'reverse_grip_bench_press', 'reverse_preacher_curl', 'seated_dumbbell_calf_raise',
  'smith_machine_close_grip_bench_press', 'smith_machine_deadlift', 'smith_machine_good_morning',
  'smith_machine_incline_press', 'standing_barbell_overhead_extension', 'trap_bar_shrug', 'v_squat_machine',
];
/** Design D13 (a): older exercises that had only the line drawing or only steps. */
const PART_5_NEW = [
  'burpee', 'decline_dumbbell_skull_crusher', 'decline_oblique_crunch', 'dumbbell_leg_curl', 'handstand_push_up',
  'plank_shoulder_tap', 'toes_to_bar', 'waiter_curl',
];
/** Design D13 (b): the RepDB picture showed another movement or left the weight out, so ours takes its place. */
const PART_5_NOT_REPDB = [
  'arnold_press', 'barbell_sumo_squat', 'dumbbell_triceps_kickback', 'fire_hydrant', 'rear_delt_fly',
  'seated_leg_press', 'single_arm_cable_pushdown', 'weighted_back_extension', 'weighted_push_up',
];
/** Design D14: the two T-bar machines. The chest-supported one had steps only; the standing one is new. */
const T_BAR = ['chest_supported_t_bar_row', 'plate_loaded_t_bar_row'];
const PART_5 = [...PART_5_NEW, ...PART_5_NOT_REPDB];
/** Design D13 (c): our own picture was wrong and is drawn again. The value is the SHA-256 of the old start picture. */
const PART_5_REDRAWN: Record<string, string> = {
  behind_the_back_wrist_curl: '3970b3f99e8f187af618c9c94a6ece288a38d8ba9aa67040974035dd7089f369',
  iso_lateral_low_row: '59476d8ee143e6a895cf55e52c5d258da84a1fe0a3fbf1f927e95a7a4da71e87',
  kettlebell_clean_and_press: 'd4393c67ea18a705164b859053c9be748830ac133ab87e5dc5944dc4a76bc668',
  curtsy_lunge: 'a75fb1f5db22ecae6b35caaa1978ad5b8a0b9b6ca6b2ae9629b371b2fec03cbc',
  knee_plank: '0aedad4fd5762d27cf98df12b5ed730fe350bf0906481e5949e8b6d7de25d670',
  lying_cable_curl: '3fff8de079c193675843ab5e093cbfaaa480dfec6f7c5337e2e13e46278aa7c7',
  meadows_row: 'ff368b41705ca8669236077a6982085c487607e733a67415d2b13aa4f7daf21f',
  seated_cable_rear_delt_fly: 'f92c30198798b9787754cd53bda5425c735cf08e77eacfdfcbf23fc423d277b3',
  single_arm_machine_row: '3180e0e37a6e00766b49f784fd3dfdb8ebc1e1b86b4b2459f8130b56c26a4d1a',
  standing_barbell_overhead_extension: '1e6f172eaf2200454b714b9173c7548fafa55c97d7aec68ebec6ee0a56c47455',
  weighted_chin_up: 'ba7e318f44648e3300266ec20742d51d29eec15e79cf6d5c7a152ad260fea9c8',
  weighted_sissy_squat: 'ec1daf96137e8415a53091ffe3e19ff71130a0fcf98430c253b81806eae8b082',
  wide_grip_ez_bar_curl: 'a587d1d983b4d5d94ee47c0cf145bcd1dbc4a82e3fdcfea87b981f78d71ab556',
};
/** Design D13 (d): RepDB draws the end first, so its two pictures change places. */
const PART_5_SWAPPED = ['barbell_hip_thrust', 'seated_knee_tuck'];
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

  it(`${WITHOUT_PICTURE} without: 5 keep the old line drawing and 11 show steps only`, () => {
    const without = CATALOG.filter((e) => picturesFor(e.key) == null);
    const drawn = without.filter((e) => mediaFor(e.key) != null).length;
    expect([drawn, without.length - drawn]).toEqual([5, 11]);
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
    expect(hidden).toContain('Single-Leg Seated Leg Curl');
    for (const name of [own, ...hidden]) {
      const key = CATALOG.find((e) => e.name === name)?.key;
      expect(key, name).toBeDefined();
      expect(picturesFor(key), name).toBeNull();
    }
  });

  it('the phone tests of the new exercises see Start and End of both T-bar machines', () => {
    const flow = (name: string): string => readFileSync(resolve(MOBILE, `qa/${name}.yaml`), 'utf8');
    for (const name of ['Chest-Supported T-Bar Row', 'Standing T-Bar Row Machine']) {
      for (const pose of ['Start', 'End']) expect(flow('uat-rel-new-exercises'), name).toMatch(new RegExp(`isible: "${pose} position of ${name}"`));
      expect(flow('uat-rel-new-exercises'), name).not.toContain(`assertNotVisible: "Start position of ${name}"`);
    }
    expect(flow('ios-r985-whole-words')).toMatch(/isible: "Start position of Chest-Supported T-Bar Row"/);
    expect(flow('ios-r985-whole-words')).not.toContain('assertNotVisible: "Start position of Chest-Supported T-Bar Row"');
  });

  it('the phone test of our own pictures opens exercises that show our own picture', () => {
    const flow = readFileSync(resolve(MOBILE, 'qa/uat-rel-pics-own.yaml'), 'utf8');
    const opened = [...flow.matchAll(/visible: "(?:Start|Hold) position of ([^"]+)"/g)].map((m) => m[1]);
    expect(opened).toEqual(expect.arrayContaining(['Decline Oblique Crunch', 'Arnold Press', 'Weighted Chin-Up']));
    for (const name of opened) {
      const key = CATALOG.find((e) => e.name === name)?.key ?? '';
      expect(key, name).not.toBe('');
      // Barbell Curl is the regression step of the flow: a RepDB exercise keeps its RepDB picture.
      expect(picturesFor(key), name).toBe(name === 'Barbell Curl' ? EXERCISE_PICTURES[key] : OWN_PICTURES[key]);
      expect(picturesFor(key), name).not.toBeNull();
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
    // Part 5 (design D13, 25 Dec 2026).
    ...PART_5,
    // The two T-bar machines (design D14, 25 Dec 2026).
    ...T_BAR,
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

/** Width and height from the head of a lossy WebP file (the 'VP8 ' block), as export_pictures.py writes them. */
const sizeOf = (file: string): [number, number] => {
  const b = readFileSync(file);
  expect([b.toString('latin1', 0, 4), b.toString('latin1', 8, 16)], file).toEqual(['RIFF', 'WEBPVP8 ']);
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
};
const ownFile = (key: string, pose: string): string => resolve(MOBILE, `assets/exercise-pictures-own/${key}__${pose}.webp`);

describe.each([
  { part: 'part 2: 20 more own pictures (design D10)', keys: PART_2, count: 20 },
  { part: 'part 3: 19 more own pictures (design D11)', keys: PART_3, count: 19 },
  { part: 'part 5: 17 more own pictures (design D13)', keys: PART_5, count: 17 },
  { part: 'the two T-bar machines (design D14)', keys: T_BAR, count: 2 },
])('F597 $part', ({ keys, count }) => {
  it(`the list has ${count} different exercises`, () => {
    expect([keys.length, new Set(keys).size]).toEqual([count, count]);
  });

  it.each(keys)('%s: start and end 384 x 384, list picture 144 x 144', (key) => {
    expect(sizeOf(ownFile(key, 'start'))).toEqual([384, 384]);
    expect(sizeOf(ownFile(key, 'end'))).toEqual([384, 384]);
    expect(sizeOf(ownFile(key, 'thumb'))).toEqual([144, 144]);
  });

  it.each(keys)('%s: two different frames, so the pop-up says "Moving demo of the exercise"', (key) => {
    expect(readFileSync(ownFile(key, 'start')).equals(readFileSync(ownFile(key, 'end')))).toBe(false);
    const own = OWN_PICTURES[key];
    expect(own).toBeDefined();
    expect(own.end).not.toBeNull();
    // drawing: false = the old line drawing and its credit are gone from the list, the pop-up and the How to card.
    expect(demoFrames(key)).toEqual({ frames: [own.start, own.end], drawing: false });
    expect(thumbChoice(key)).toEqual({ source: own.thumb, drawing: false });
  });
});

describe('F597 part 5: pictures that showed the exercise wrongly (design D13)', () => {
  it.each(PART_5_NOT_REPDB)('%s: the RepDB picture is out, with a reason, and ours shows', (key) => {
    expect(match.matches[key]).toBeUndefined();
    expect((match.dropped[key] ?? '').length).toBeGreaterThan(20);
    expect(readFileSync(PICTURES_TS, 'utf8')).not.toContain(`/${key}__`);
    expect(OWN_PICTURES[key]).toBeDefined();
    expect(picturesFor(key)).toBe(OWN_PICTURES[key]);
  });

  it('13 own pictures are drawn again', () => {
    expect(Object.keys(PART_5_REDRAWN)).toHaveLength(13);
  });

  it.each(Object.entries(PART_5_REDRAWN))('%s: a new start picture in the right size, not the old file', (key, oldSha) => {
    expect(createHash('sha256').update(readFileSync(ownFile(key, 'start'))).digest('hex')).not.toBe(oldSha);
    expect(sizeOf(ownFile(key, 'start'))).toEqual([384, 384]);
    expect(sizeOf(ownFile(key, 'thumb'))).toEqual([144, 144]);
    if (OWN_PICTURES[key].end !== null) expect(sizeOf(ownFile(key, 'end'))).toEqual([384, 384]);
  });

  it.each(PART_5_SWAPPED)('%s: the two RepDB pictures change places', (key) => {
    expect(match.matches[key]?.swap).toBe(true);
  });

  it('zottman_curl shows the old line drawing again', () => {
    expect(picturesFor('zottman_curl')).toBeNull();
    expect(thumbChoice('zottman_curl')).toEqual({ source: mediaFor('zottman_curl')!.thumb, drawing: true });
    expect(demoFrames('zottman_curl')?.drawing).toBe(true);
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

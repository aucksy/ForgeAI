/**
 * F153 Gym feed, task 2.1: a workout becomes the text of a post and is read back (design D1.2).
 * Serves "body weight exercises", "very long workout", "workout with no done set", "the hour stays private".
 */
import { describe, expect, it } from 'vitest';

import { buildBody, buildMuscles, feedItemFrom, feedKg, feedName, feedSetCount, readBody, readMuscles } from '@/shop/feed/feedText';
import type { FeedWorkout, FeedWorkoutExercise, FeedWorkoutSet } from '@/shop/feed/feedTypes';
import { MUSCLES } from '@/tracker/catalog/muscles';
import type { LogType } from '@/tracker/engine/logTypes';

/** The server's test of one line, as in the design. */
const SERVER_LINE = /^[^\t\n]{1,60}\t[A-Za-z0-9_.-]{0,64}\t[wrtd]\t[ud]?[+-]?[0-9.]{1,7}(x[0-9]{1,4})?(,[ud]?[+-]?[0-9.]{1,7}(x[0-9]{1,4})?){0,29}$/u;

const set = (weightKg: number, reps: number, more: Partial<FeedWorkoutSet> = {}): FeedWorkoutSet => ({ weightKg, reps, isWarmup: false, ...more });
const time = (durationSec: number): FeedWorkoutSet => set(0, 0, { durationSec });
const ex = (name: string, logType: LogType, sets: FeedWorkoutSet[], more: Partial<FeedWorkoutExercise> = {}): FeedWorkoutExercise => ({
  name,
  key: 'some_key',
  logType,
  loadMode: 'one',
  muscles: { primary: ['chest'], secondary: ['triceps'] },
  sets,
  ...more,
});
const workout = (exercises: FeedWorkoutExercise[], more: Partial<FeedWorkout> = {}): FeedWorkout => ({
  id: 'w1',
  day: '2026-12-28',
  name: 'Push 1',
  minutes: 52,
  records: 2,
  exercises,
  ...more,
});
const none = { mark: null, load: 'none', kg: 0, reps: 0, sec: 0, metres: 0 };

describe('a workout to text and back, for each kind of set', () => {
  const cases: [string, FeedWorkoutExercise, string, object[]][] = [
    [
      'weight and reps, with a warm-up and a drop set',
      ex('Bench Press', 'weight_reps', [set(20, 12, { isWarmup: true }), set(12.5, 10), set(10, 8, { isDrop: true })]),
      'w\tu20x12,12.5x10,d10x8',
      [
        { ...none, mark: 'warmup', load: 'bar', kg: 20, reps: 12 },
        { ...none, load: 'bar', kg: 12.5, reps: 10 },
        { ...none, mark: 'drop', load: 'bar', kg: 10, reps: 8 },
      ],
    ],
    [
      'pull-ups with a belt and at body weight',
      ex('Pull Up', 'weighted', [set(10, 8), set(0, 12)]),
      'w\t+10x8,0x12',
      [
        { ...none, load: 'added', kg: 10, reps: 8 },
        { ...none, reps: 12 },
      ],
    ],
    ['pull-ups with help from a machine', ex('Assisted Pull Up', 'assisted', [set(-20, 8)]), 'w\t-20x8', [{ ...none, load: 'help', kg: 20, reps: 8 }]],
    [
      'reps only',
      ex('Push Up', 'reps', [set(0, 12), set(0, 10)]),
      'r\t12,10',
      [
        { ...none, reps: 12 },
        { ...none, reps: 10 },
      ],
    ],
    ['a hold', ex('Plank', 'time', [time(60)]), 't\t60', [{ ...none, sec: 60 }]],
    ['a distance', ex('Sled Push', 'distance', [set(0, 0, { distanceM: 500 })]), 'd\t500', [{ ...none, metres: 500 }]],
    ['a run with distance and time', ex('Run', 'time_distance', [set(0, 0, { distanceM: 5000, durationSec: 1500 })]), 'd\t5000', [{ ...none, metres: 5000 }]],
    ['a ride with only a time', ex('Bike', 'time_distance', [time(1200)]), 't\t1200', [{ ...none, sec: 1200 }]],
  ];
  for (const [title, exercise, text, sets] of cases) {
    it(title, () => {
      const body = buildBody([exercise]);
      expect(body).toBe(`${exercise.name}\tsome_key\t${text}`);
      expect(body).toMatch(SERVER_LINE);
      expect(readBody(body)).toEqual([{ name: exercise.name, key: 'some_key', kind: text[0], sets }]);
    });
  }

  it("the member's own exercise has no key; tabs and line feeds in a name become a space", () => {
    const body = buildBody([ex(' My\town\nmove ', 'reps', [set(0, 5)], { key: null })]);
    expect(body).toBe('My own move\t\tr\t5');
    expect(readBody(body)[0]!.key).toBeNull();
  });

  it('a name of 60 letters outside the basic plane passes the server and is read back whole', () => {
    const body = buildBody([ex('💪'.repeat(70), 'reps', [set(0, 5)])]);
    expect(body).toMatch(SERVER_LINE);
    expect(readBody(body)[0]!.name).toBe('💪'.repeat(60));
  });

  it('weights have at most 2 decimals', () => {
    expect(buildBody([ex('Curl', 'weight_reps', [set(22.6796185, 10)])])).toMatch(/\t22\.68x10$/);
  });
});

describe('the item of a post', () => {
  it('has these fields and no other: no start, no end, no hour', () => {
    expect(feedItemFrom(workout([ex('Bench Press', 'weight_reps', [set(60, 8)])]))).toEqual({
      id: 'w1',
      day: '2026-12-28',
      name: 'Push 1',
      min: 52,
      kg: 480,
      rec: 2,
      mus: 'chest:2,triceps:1',
      ex: 'Bench Press\tsome_key\tw\t60x8',
    });
  });

  it('a name the app gave by the time of day becomes "Workout"; other names stay', () => {
    for (const n of ['Morning workout', 'Afternoon workout', 'Evening workout', 'Night workout', '  ']) expect(feedName(n), n).toBe('Workout');
    expect(feedName(' Push  1 ')).toBe('Push 1');
  });

  it('more than 1,440 minutes or 60,000 kg: the most that the server takes', () => {
    const w = workout([ex('Leg Press', 'weight_reps', Array.from({ length: 30 }, () => set(900, 100)))], { minutes: 2000 });
    expect(feedItemFrom(w)).toMatchObject({ min: 1440, kg: 60000 });
  });

  it('no done set: no post', () => {
    expect(feedItemFrom(workout([]))).toBeNull();
    expect(feedItemFrom(workout([ex('Bench Press', 'weight_reps', [set(60, 0)])]))).toBeNull();
  });
});

describe('kg lifted', () => {
  it('pull-ups count only the weight added; help never counts below 0; warm-ups are out; two dumbbells count two times', () => {
    expect(feedKg([ex('Pull Up', 'weighted', [set(10, 8), set(0, 12)])])).toBe(80);
    expect(feedKg([ex('Assisted Dip', 'assisted', [set(-20, 8)])])).toBe(0);
    expect(feedKg([ex('Bench Press', 'weight_reps', [set(20, 12, { isWarmup: true }), set(60, 5)])])).toBe(300);
    expect(feedKg([ex('Dumbbell Press', 'weight_reps', [set(20, 10)], { loadMode: 'both' })])).toBe(400);
    expect(feedKg([ex('Dumbbell Press', 'weight_reps', [set(20, 10, { loadMode: 'one' })], { loadMode: 'both' })])).toBe(200);
  });
});

describe('a very long workout', () => {
  it('41 exercises become 40, 31 sets become 30, and kg lifted still counts them all', () => {
    const many = Array.from({ length: 41 }, (_, i) => ex(`Move ${i + 1}`, 'weight_reps', [set(20, 10)]));
    const item = feedItemFrom(workout(many))!;
    expect(readBody(item.ex)).toHaveLength(40);
    expect(readBody(item.ex)[39]!.name).toBe('Move 40');
    expect(item.kg).toBe(41 * 200);
    expect(readBody(buildBody([ex('Row', 'reps', Array.from({ length: 31 }, () => set(0, 10)))]))[0]!.sets).toHaveLength(30);
  });

  it('the text stays under 6,000 bytes, with whole lines', () => {
    const sets = Array.from({ length: 30 }, () => set(100.25, 12));
    const body = buildBody(Array.from({ length: 40 }, () => ex('क'.repeat(60), 'weight_reps', sets)));
    expect(Buffer.byteLength(body, 'utf8')).toBeLessThanOrEqual(6000);
    expect(body.split('\n').length).toBeGreaterThan(5);
    for (const line of body.split('\n')) expect(line).toMatch(SERVER_LINE);
  });
});

describe('muscles', () => {
  it('a main muscle of one exercise wins over "also" of another; the text is read back', () => {
    const a = ex('Bench Press', 'weight_reps', [set(60, 8)]);
    const b = ex('Pushdown', 'weight_reps', [set(20, 12)], { muscles: { primary: ['triceps'], secondary: ['forearms'] } });
    const text = buildMuscles([a, b]);
    expect(text).toBe('chest:2,triceps:2,forearms:1');
    expect([...readMuscles(text)]).toEqual([
      ['chest', 2],
      ['triceps', 2],
      ['forearms', 1],
    ]);
  });

  it('a run has none; all muscles stay under 120 letters; an unknown muscle is left out', () => {
    expect(buildMuscles([ex('Run', 'time', [time(600)], { muscles: { primary: ['cardio'], secondary: [] } })])).toBe('');
    const all = buildMuscles([ex('All', 'reps', [set(0, 5)], { muscles: { primary: [...MUSCLES], secondary: [] } })]);
    expect(all.length).toBeLessThanOrEqual(120);
    expect(all).toMatch(/^([a-z_]+:2,)+[a-z_]+:2$/);
    expect([...readMuscles('tail:2,chest:3,lats:1')]).toEqual([['lats', 1]]);
  });
});

describe('text that is not right', () => {
  it('a broken line is left out, the others stay', () => {
    expect(readBody('')).toEqual([]);
    expect(readBody('no tabs at all\nRow\t\tw\t50x8\nRow\t\tw\tabc').map((e) => e.name)).toEqual(['Row']);
  });

  it('the short line counts sets without warm-ups, or the warm-ups when there is nothing else', () => {
    expect(feedSetCount(readBody('Row\t\tw\tu20x10,50x8,d40x8')[0]!)).toBe(2);
    expect(feedSetCount(readBody('Row\t\tw\tu20x10')[0]!)).toBe(1);
  });
});

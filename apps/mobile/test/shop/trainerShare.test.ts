/**
 * F109 trainer view, the pure half: the weekly summary that leaves the phone (and what never does), the gym's
 * answers read defensively, and the member's words.
 */
import { describe, expect, it } from 'vitest';

import {
  TRAINER_WORDS,
  mondayOf,
  trainerFrom,
  trainerHelpFrom,
  trainerStatusFrom,
  trainerSummaryFrom,
  type TrainerRecordRow,
  type TrainerSetRow,
} from '@/shop/trainerShare';

// A Wednesday.
const TODAY = '2026-11-04';
const row = (workoutId: string, dateISO: string, exerciseId: string, name: string, weightKg: number, reps: number): TrainerSetRow => ({
  workoutId,
  dateISO,
  exerciseId,
  name,
  weightKg,
  reps,
  kg: weightKg * reps,
});

const record = (exerciseId: string, name: string, weightKg: number, reps: number, dateISO: string): TrainerRecordRow => ({ exerciseId, name, weightKg, reps, dateISO });

describe('weeks', () => {
  it('mondayOf finds the Monday; the summary starts 11 weeks before this one', () => {
    expect(mondayOf('2026-11-04')).toBe('2026-11-02');
    expect(mondayOf('2026-11-02')).toBe('2026-11-02');
    expect(mondayOf('2026-11-08')).toBe('2026-11-02');
    expect(trainerFrom(TODAY)).toBe('2026-08-17');
  });

  it('12 weeks newest first, empty weeks kept, workouts counted once, kg = the counted kg of the sets', () => {
    const s = trainerSummaryFrom(
      [
        row('w1', '2026-11-02', 'lp', 'Leg press', 100, 10),
        row('w1', '2026-11-02', 'lp', 'Leg press', 100, 8),
        row('w2', '2026-11-04', 'pu', 'Pull-up', 0, 10),
        row('w3', '2026-10-20', 'lp', 'Leg press', 90, 10),
        row('old', '2026-08-10', 'lp', 'Leg press', 500, 10),
      ],
      [],
      TODAY,
    );
    expect(s.weeks).toHaveLength(12);
    expect(s.weeks[0]).toEqual({ w: '2026-11-02', n: 2, kg: 1800 });
    expect(s.weeks[1]).toEqual({ w: '2026-10-26', n: 0, kg: 0 });
    expect(s.weeks[2]).toEqual({ w: '2026-10-19', n: 1, kg: 900 });
    expect(s.weeks[11]!.w).toBe('2026-08-17');
    expect(s.last).toBe('2026-11-04');
  });

  it('no workouts: every week empty and no last day', () => {
    const s = trainerSummaryFrom([], [], TODAY);
    expect(s.weeks.every((w) => w.n === 0 && w.kg === 0)).toBe(true);
    expect(s).toMatchObject({ best: [], records: [], last: null });
  });
});

describe('best sets', () => {
  it('the 5 most-done exercises, each with its heaviest set (most reps on a tie)', () => {
    const rows: TrainerSetRow[] = [];
    const names = ['Squat', 'Bench press', 'Row', 'Curl', 'Dip', 'Plank'];
    names.forEach((n, i) => {
      for (let k = 0; k <= 5 - i; k++) rows.push(row(`w${k}`, '2026-10-30', n.toLowerCase(), n, 50 + k, 5));
    });
    rows.push(row('w0', '2026-10-30', 'squat', 'Squat', 55, 8));
    const s = trainerSummaryFrom(rows, [], TODAY);
    expect(s.best.map((b) => b.n)).toEqual(['Squat', 'Bench press', 'Row', 'Curl', 'Dip']);
    expect(s.best[0]).toEqual({ n: 'Squat', w: 55, r: 8, t: 6 });
  });

  it('never sends an empty set or a long name', () => {
    const s = trainerSummaryFrom([row('w', '2026-11-03', 'x', '  A   very long exercise name that goes on and on forever ', 0, 0)], [], TODAY);
    expect(s.best).toEqual([]);
    const t = trainerSummaryFrom([row('w', '2026-11-03', 'x', '  A   very long exercise name that goes on and on forever ', 10, 5)], [], TODAY);
    expect(t.best[0]!.n.length).toBeLessThanOrEqual(40);
    expect(t.best[0]!.n.startsWith('A very long')).toBe(true);
  });
});

describe('new bests', () => {
  it("the phone's records: the newest one per exercise, newest day first", () => {
    const s = trainerSummaryFrom(
      [row('a', '2026-10-20', 'lp', 'Leg press', 110, 10), row('b', '2026-11-03', 'lp', 'Leg press', 120, 12)],
      [
        record('lp', '  Leg   press ', 120, 12, '2026-11-03'),
        record('sq', 'Squat', 90, 5, '2026-10-25'),
        record('lp', 'Leg press', 110, 10, '2026-10-20'),
      ],
      TODAY,
    );
    expect(s.records).toEqual([
      { n: 'Leg press', w: 120, r: 12, d: '2026-11-03' },
      { n: 'Squat', w: 90, r: 5, d: '2026-10-25' },
    ]);
  });

  it('at most 5; no record on the phone, or one with no weight or no name, is no new best', () => {
    const many = ['A', 'B', 'C', 'D', 'E', 'F'].map((x, i) => record(x, x, 50, 5, `2026-11-0${1 + (i % 3)}`));
    expect(trainerSummaryFrom([], many, TODAY).records.map((r) => r.n)).toEqual(['C', 'F', 'B', 'E', 'A']);
    const rows = [row('a', '2026-11-03', 'new', 'Hack squat', 100, 10), row('b', '2026-09-01', 'lp', 'Leg press', 200, 10)];
    expect(trainerSummaryFrom(rows, [], TODAY).records).toEqual([]);
    expect(trainerSummaryFrom(rows, [record('x', 'Dip', 0, 10, '2026-11-03'), record('y', '  ', 20, 10, '2026-11-03')], TODAY).records).toEqual([]);
  });
});

describe('what never leaves the phone', () => {
  it('the summary has only weeks, best sets, new bests and the last day', () => {
    const s = trainerSummaryFrom([row('a', '2026-11-03', 'lp', 'Leg press', 100, 10)], [], TODAY);
    expect(Object.keys(s).sort()).toEqual(['best', 'last', 'records', 'weeks']);
    expect(JSON.stringify(s)).not.toMatch(/weight|photo|note|food|bodyWeight/i);
  });
});

describe("the gym's answers", () => {
  it('status', () => {
    expect(trainerStatusFrom({ ok: true, shared: true, trainer: ' Rohit ' })).toEqual({ shared: true, trainer: 'Rohit' });
    expect(trainerStatusFrom([{ ok: true, shared: false, trainer: null }])).toEqual({ shared: false, trainer: null });
    expect(trainerStatusFrom({ shared: true })).toBeNull();
    expect(trainerStatusFrom('nope')).toBeNull();
  });
  it('help', () => {
    expect(trainerHelpFrom({ ok: true, already: false })).toBe('sent');
    expect(trainerHelpFrom({ ok: true, already: true })).toBe('already');
    expect(trainerHelpFrom(null)).toBeNull();
  });
});

describe('member words', () => {
  const BANNED = /\b(volume|sessions?|PRs?|sync(ing|ed)?)\b/i;
  it('plain words, none of the banned ones, one short line each', () => {
    const lines = [
      TRAINER_WORDS.joinNote,
      TRAINER_WORDS.shareSwitch,
      TRAINER_WORDS.shareCaption,
      TRAINER_WORDS.yourTrainer('Rohit'),
      TRAINER_WORDS.helpButton,
      TRAINER_WORDS.helpSent,
      TRAINER_WORDS.helpAlready,
      TRAINER_WORDS.helpFailed,
    ];
    for (const l of lines) {
      expect(l, l).not.toMatch(BANNED);
      // R-296: the caption names "your gym and your trainer". 5 Dec 2026: the caption's last sentence is the
      // owner's exact approved line ("Yes to new line": MettleUp deletes it once the phone is online), 266
      // characters in all; it sits under a switch on its own page (gym-sees.tsx), so that one line may be longer.
      expect(l.length, l).toBeLessThanOrEqual(l === TRAINER_WORDS.shareCaption ? 270 : 190);
    }
    expect(TRAINER_WORDS.shareCaption).toMatch(/If you switch this off or leave the gym, MettleUp deletes what your trainers can see as soon as your phone is online\.$/);
    expect(TRAINER_WORDS.shareCaptionRecent).toMatch(/If you switch this off or leave the gym, MettleUp deletes what your trainers can see as soon as your phone is online\.$/);
    expect(`${TRAINER_WORDS.shareCaption} ${TRAINER_WORDS.shareCaptionRecent}`).not.toMatch(/the gym deletes it/);
    expect(TRAINER_WORDS.joinNote).toBe('Your gym and your trainer see your workouts, so they can help you progress.');
  });
});

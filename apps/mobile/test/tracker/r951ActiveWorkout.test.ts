/**
 * R-951 (9 Dec 2026), three owner finds on the active workout screen:
 *  F350 (R-938): "Same routine" PREVIOUS showed 26 Dec 2024 (3 x 105 kg) though he did the lift on Tue 1 Dec 2026 in
 *        another workout. The fallback to "last time anywhere" ran only when the routine had NOTHING; age was never
 *        checked. Now `preferAnywhere`: a routine record over 8 weeks old gives way to a newer one anywhere.
 *  F349 (R-937): "Previous total: 980 kg · Today's target: 1,000 kg" wrapped onto two lines on his phone. Now
 *        "Previous 980 kg · Target 1,000 kg", one line (the card shrinks it before it would wrap).
 *  F230: the exercise you are doing now stands out; the same rule as the watch and the notification (`liveFrom`).
 */
import fs from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { preferAnywhere, scopeIsStale, STALE_SCOPE_DAYS, STALE_SCOPE_RULE, PREVIOUS_FROM_CHOICES } from '@/tracker/db/historyScope';
import { BOX_TITLE, kgProgress, liveBox, liveBoxLine, spokenBox, type KgPlan, type KgRow } from '@/tracker/lib/kgTarget';
import { currentExerciseKey, liveCardContent } from '@/tracker/services/liveCard';
import type { DraftExercise, DraftSet } from '@/tracker/store/activeWorkoutStore';

const read = (p: string): string => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8');
const NB = String.fromCharCode(160);
const kg = (s: string): string => s.replace(/(\d) (kg|reps)/g, `$1${NB}$2`);

// R-961 (owner, card 96, 10 Dec 2026 09:35): "the only thing that I want to go to backlog is the previous numbers
// issue". F350 is switched OFF for the release (STALE_SCOPE_RULE.on = false); F349 and F230 ship. The rule stays
// proven below with the switch turned on inside the test, so it is ready when he picks F350 again.
const ROUTINE_LINE_0820 =
  'Previous, Target and notes come from the previous time you did the exercise in this routine. The first time in a routine, Previous and Target come from your latest other workout. Applies from your next workout.';
describe('F350 held back (R-961): with the switch off, the released 0.82.0 rule', () => {
  it('the switch is off', () => {
    expect(STALE_SCOPE_RULE.on).toBe(false);
  });
  it('his case keeps the routine record (fall back only when the routine has none, R-727)', () => {
    expect(preferAnywhere('2024-12-26', '2026-12-01', '2026-12-08')).toBe(false);
    expect(scopeIsStale('2024-12-26', '2026-12-08')).toBe(false);
    expect(preferAnywhere(null, '2026-12-01', '2026-12-08')).toBe(true);
    expect(scopeIsStale(null, '2026-12-08')).toBe(true);
    expect(preferAnywhere(null, null, '2026-12-08')).toBe(false);
  });
  it('the "Same routine" line is the 0.82.0 words, with no 8 weeks', () => {
    const line = PREVIOUS_FROM_CHOICES.find((c) => c.value === 'routine')!.line;
    expect(line).toBe(ROUTINE_LINE_0820);
    expect(line).not.toMatch(/8 weeks/);
  });
});

describe('F350: PREVIOUS never keeps a routine record much older than your latest time (switch on)', () => {
  beforeEach(() => {
    STALE_SCOPE_RULE.on = true;
  });
  afterEach(() => {
    STALE_SCOPE_RULE.on = false;
  });
  it('his case: routine record 26 Dec 2024, latest anywhere Tue 1 Dec 2026, today 8 Dec 2026 -> anywhere', () => {
    expect(preferAnywhere('2024-12-26', '2026-12-01', '2026-12-08')).toBe(true);
  });
  it('a routine record 3 weeks old still wins over a newer workout elsewhere', () => {
    expect(preferAnywhere('2026-11-17', '2026-12-01', '2026-12-08')).toBe(false);
  });
  it('nothing in this routine yet: anywhere (the R-727 rule, unchanged)', () => {
    expect(preferAnywhere(null, '2026-12-01', '2026-12-08')).toBe(true);
  });
  it('nothing anywhere newer: the old routine record stays (never swap for an older or the same workout)', () => {
    expect(preferAnywhere('2024-12-26', '2024-12-26', '2026-12-08')).toBe(false);
    expect(preferAnywhere('2024-12-26', '2024-06-01', '2026-12-08')).toBe(false);
    expect(preferAnywhere('2024-12-26', null, '2026-12-08')).toBe(false);
  });
  it('the line is 8 weeks: exactly 56 days old stays, 57 days old gives way', () => {
    expect(STALE_SCOPE_DAYS).toBe(56);
    expect(scopeIsStale('2026-10-13', '2026-12-08')).toBe(false);
    expect(scopeIsStale('2026-10-12', '2026-12-08')).toBe(true);
    expect(scopeIsStale(null, '2026-12-08')).toBe(true);
  });
  it('a past workout uses its own day as the reference, never today', () => {
    // Logging 1 Feb 2025: a routine record from 26 Dec 2024 is 5 weeks old then, so it stays.
    expect(preferAnywhere('2024-12-26', '2025-01-20', '2025-02-01')).toBe(false);
  });
  it('the four places that pick PREVIOUS or the Target all use the helper (no "is it empty" check left)', () => {
    const store = read('src/tracker/store/activeWorkoutStore.ts');
    expect(store.match(/preferAnywhere\(/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(read('src/tracker/services/coachTargets.ts')).toMatch(/preferAnywhere\(/);
  });
  it('the "Same routine" setting says so', () => {
    const line = PREVIOUS_FROM_CHOICES.find((c) => c.value === 'routine')!.line;
    expect(line).toMatch(/not done it in this routine for 8 weeks/);
  });
});

describe('F349: the Previous / Target line is short enough for one line', () => {
  const plan = (o: Partial<KgPlan> = {}): KgPlan => ({ last: 980, total: 1000, sets: [], ...o }) as unknown as KgPlan;
  const row = (weightKg: number | null, reps: number | null, hintKg = 50, hintReps = 10): KgRow =>
    ({ weightKg, reps, done: weightKg != null, isWarmup: false, hintKg, hintReps }) as KgRow;
  const total = (n: number): string => `${n.toLocaleString('en-US')} kg`;
  it('kilos: "Previous 980 kg · Target 1,000 kg"', () => {
    const p = plan();
    expect(liveBox(p, kgProgress(p, [row(null, null), row(null, null)]), total).head).toBe(kg('Previous 980 kg · Target 1,000 kg'));
  });
  it('reps: "Previous 39 reps · Target 40 reps"', () => {
    const p = plan({ last: 39, total: 40, reps: true } as Partial<KgPlan>);
    expect(liveBox(p, kgProgress(p, [row(null, null)]), total).head).toBe(kg('Previous 39 reps · Target 40 reps'));
  });
  it('no previous: "Target 880 kg"', () => {
    const p = plan({ last: null, total: 880 } as Partial<KgPlan>);
    expect(liveBox(p, kgProgress(p, [row(null, null)]), total).head).toBe(kg('Target 880 kg'));
  });
  it('his line is at most 34 characters (was 50)', () => {
    const p = plan();
    expect(liveBox(p, kgProgress(p, [row(null, null)]), total).head.length).toBeLessThanOrEqual(34);
  });
  it('R-1047: the card draws the box head at full size, never shrunk; it wraps only after the colon or at the "·"', () => {
    const card = read('src/tracker/components/ExerciseLogCard.tsx');
    expect(card).not.toMatch(/adjustsFontSizeToFit=\{oneLineHead\}/);
    expect(card).toContain('liveBoxLine(kgLine.box.head).words');
    const NB = String.fromCharCode(160);
    const l = liveBoxLine('Previous 980 kg · Target 1,000 kg');
    expect(l.title).toBe('TOTAL OF ALL SETS:');
    expect(l.words).toBe(`Previous${NB}980${NB}kg${NB}· Target${NB}1,000${NB}kg`);
    // The only ordinary space left is the one after the "·", so a line can break there and nowhere else.
    expect(l.words.split(' ')).toHaveLength(2);
    expect(liveBoxLine('Target 40 reps').words).toBe(`Target${NB}40${NB}reps`);
  });
});

describe('F230: the exercise you are doing now', () => {
  const set = (key: string, o: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: 50, reps: 10, isWarmup: false, done: false, ...o });
  const ex = (key: string, sets: DraftSet[], o: Partial<DraftExercise> = {}): DraftExercise =>
    ({ key, exerciseId: `id-${key}`, name: key, muscleGroup: 'chest', equipment: 'barbell', previousSets: [], sets, ...o }) as DraftExercise;
  const fill = () => ({ weightKg: 50, reps: 10 });

  it('no tick yet: the first exercise with a set left', () => {
    expect(currentExerciseKey([ex('A', [set('a1'), set('a2')]), ex('B', [set('b1')])])).toBe('A');
  });
  it('a set of A ticked, A has sets left: still A', () => {
    expect(currentExerciseKey([ex('A', [set('a1', { done: true, doneAt: 1 }), set('a2')]), ex('B', [set('b1')])])).toBe('A');
  });
  it('every set of A ticked: moves on to B by itself', () => {
    expect(currentExerciseKey([ex('A', [set('a1', { done: true, doneAt: 1 })]), ex('B', [set('b1')])])).toBe('B');
  });
  it('a set ticked on C while A has sets left: the mark follows the member to C', () => {
    const w = [ex('A', [set('a1'), set('a2')]), ex('B', [set('b1')]), ex('C', [set('c1', { done: true, doneAt: 5 }), set('c2')])];
    expect(currentExerciseKey(w)).toBe('C');
  });
  it('a superset: after a tick on A the mark goes to its partner B, as the rest timer does', () => {
    const w = [ex('A', [set('a1', { done: true, doneAt: 1 }), set('a2')], { supersetGroup: 1 }), ex('B', [set('b1'), set('b2')], { supersetGroup: 1 })];
    expect(currentExerciseKey(w)).toBe('B');
  });
  it('the same exercise the notification and the watch show', () => {
    const w = [ex('A', [set('a1', { done: true, doneAt: 1 })]), ex('B', [set('b1')]), ex('C', [set('c1')])];
    expect(currentExerciseKey(w)).toBe(liveCardContent({ startedAt: 0, exercises: w }, fill, 'metric').exKey);
  });
  it('never shown: one exercise only, or every set done', () => {
    expect(currentExerciseKey([ex('A', [set('a1')])])).toBeNull();
    expect(currentExerciseKey([ex('A', [set('a1', { done: true, doneAt: 1 })]), ex('B', [set('b1', { done: true, doneAt: 2 })])])).toBeNull();
    expect(currentExerciseKey([])).toBeNull();
  });
  it('only warm-ups left on A does not hold the mark there', () => {
    const w = [ex('A', [set('w', { isWarmup: true }), set('a1', { done: true, doneAt: 1 })]), ex('B', [set('b1')])];
    expect(currentExerciseKey(w)).toBe('B');
  });
});

describe('R-951 family fix: the spoken box and the box name an iPhone test can read', () => {
  it('a screen reader hears the box heading first and "target" once, never "Target" twice', () => {
    expect(spokenBox(kg('Previous 980 kg · Target 1,000 kg'), true)).toBe(kg('Total of all sets: Previous 980 kg · target 1,000 kg'));
    expect(spokenBox(kg('Target 880 kg'), true)).toBe(kg('Total of all sets: target 880 kg'));
    expect(spokenBox('Previous total beaten! +40 kg', false)).toBe('Previous total beaten! +40 kg');
  });
  it('the card speaks the box through spokenBox and names the box per exercise (target-box-<name>)', () => {
    const card = read('src/tracker/components/ExerciseLogCard.tsx');
    // R-957: every state of the box is spoken with its heading (was: only while a set is open).
    expect(card).toMatch(/spokenBox\(kgLine\.text\.split\(GREEN_LINE_BREAK\)\.join\('\. '\), true\)/);
    expect(card).toContain('testID={`target-box-${exercise.name}`}');
  });
  it('the box says its numbers are every set added up (feel review, 10 Dec 2026)', () => {
    expect(BOX_TITLE).toBe('Total of all sets');
    const card = read('src/tracker/components/ExerciseLogCard.tsx');
    // R-957: the heading is the shared TotalHead (BOX_TITLE), drawn in every state of the box. R-1047: in the live
    // box it opens the head's own sentence ("TOTAL OF ALL SETS: Previous ..."), from the same BOX_TITLE.
    expect(card).toMatch(/\{kgLine != null && !oneLineHead \? <TotalHead \/> : null\}/);
    expect(card).toContain('{liveBoxLine(kgLine.box.head).title}');
    expect(read('src/tracker/components/TotalHead.tsx')).toContain('BOX_TITLE.toUpperCase()');
  });
});

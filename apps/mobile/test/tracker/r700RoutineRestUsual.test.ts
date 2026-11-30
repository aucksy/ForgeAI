/**
 * R-700 (C-83, FIX-QUEUE #159; R-637 review point 8): the routine editor's rest picker names the rest the exercise
 * really uses when the routine sets none. A workout started from a routine rests the routine's own rest, else the
 * exercise's own saved rest, else the member's default (activeWorkoutStore: routine.restSec ?? the saved rest).
 * The picker was handed the member's default only, so with Leg Extension saved at 2:30 it marked 1:30 "Default"
 * and said "Now: 1:30, the default", a rest the workout never runs.
 * Tests first: each `it.fails` here fails on the code before the fix; the fix turns them into plain tests.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as rest from '@/tracker/lib/restButton';

const read = (p: string): string => readFileSync(join(__dirname, '../..', p), 'utf8').replace(/\r\n/g, '\n');
const routine = read('src/app/routines/[id].tsx');
const picker = read('src/tracker/components/RestPickerSheet.tsx');

type Usual = { sec: number; word: 'Usual' | 'Default' };
const usualOf = (saved: number | null | undefined, def: number): Usual =>
  (rest as unknown as { routineUsualRest: (s: number | null | undefined, d: number) => Usual }).routineUsualRest(saved, def);
const usualLine = (value: number | null, sec: number): string =>
  (rest as unknown as { restUsualNowLine: (v: number | null, d: number) => string }).restUsualNowLine(value, sec);

describe('C-83: what a routine exercise with no rest of its own really rests', () => {
  it.fails('its own saved rest comes first, named "Usual"', () => {
    expect(usualOf(150, 90)).toEqual({ sec: 150, word: 'Usual' });
    expect(usualOf(180, 120)).toEqual({ sec: 180, word: 'Usual' });
  });
  it.fails('a saved "off" is its usual too (0 = no timer)', () => {
    expect(usualOf(0, 90)).toEqual({ sec: 0, word: 'Usual' });
  });
  it.fails('no saved rest (or one that could not be read): the member\'s default, named "Default"', () => {
    expect(usualOf(null, 120)).toEqual({ sec: 120, word: 'Default' });
    expect(usualOf(undefined, 90)).toEqual({ sec: 90, word: 'Default' });
  });
});

describe('C-83: the line above the choices names it', () => {
  it.fails('"Now: 2:30, this exercise's usual" when the routine sets none and the exercise has its own', () => {
    expect(usualLine(null, 150)).toBe("Now: 2:30, this exercise's usual");
    expect(usualLine(null, 0)).toBe("Now: rest timer off, this exercise's usual");
  });
  it.fails('a rest set in the routine itself reads as before', () => {
    expect(usualLine(120, 150)).toBe('Now: 2:00');
    expect(usualLine(0, 150)).toBe('Now: rest timer off');
  });
  it('the default's line is unchanged', () => {
    expect(rest.restNowLine(null, 90)).toBe('Now: 1:30, the default');
    expect(rest.restNowLine(120, 90)).toBe('Now: 2:00');
  });
});

describe('C-83 family guard: the routine editor hands the picker the exercise\'s real rest', () => {
  it.fails('it reads every exercise\'s own saved rest and passes the usual, with its word, to the picker', () => {
    expect(routine).toContain('getExerciseRestSecs(');
    expect(routine).toContain('routineUsualRest(');
    expect(routine).toMatch(/<RestPickerSheet(?:(?!\/>)[\s\S])*?\bdefaultWord=\{[^}]+\}/);
  });
  it.fails('the picker draws its caption and spoken words from the word it is given, never a fixed "Default"', () => {
    expect(picker).toContain('defaultWord');
    expect(picker).not.toMatch(/caption=\{[^}]*\? 'Default'/);
    expect(picker).toContain('`Rest ${fmtRest(s)}, usual`');
    expect(picker).toContain("'Rest timer off, usual'");
    expect(picker).toContain('restUsualNowLine(value, defaultSec)');
  });
  it('the live card and Settings pickers keep the member\'s default (no exercise rest there)', () => {
    const card = read('src/tracker/components/ExerciseLogCard.tsx');
    expect(card).toContain('defaultSec={defaultRest}');
    expect(card).not.toContain('defaultWord=');
    const prefs = read('src/tracker/components/WorkoutPrefsCard.tsx');
    expect(prefs).toContain('<RestPickerSheet');
    expect(prefs).not.toMatch(/<RestPickerSheet(?:(?!\/>)[\s\S])*?\bdefault(?:Sec|Word)=/);
  });
});

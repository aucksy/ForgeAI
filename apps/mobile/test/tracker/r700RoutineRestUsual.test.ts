/**
 * R-700 (C-83, FIX-QUEUE #159; R-637 review point 8): the routine editor's rest picker names the rest the exercise
 * really uses when the routine sets none. A workout started from a routine rests the routine's own rest, else the
 * exercise's own saved rest, else the member's default (activeWorkoutStore: routine.restSec ?? the saved rest).
 * The picker was handed the member's default only, so with Leg Extension saved at 2:30 it marked 1:30 "Default"
 * and said "Now: 1:30, the default", a rest the workout never runs.
 * Tests first (commit e78d623b6): these checks were `it.fails` there, failing on the code before the fix.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { restNowLine, restUsualNowLine, routineUsualRest } from '@/tracker/lib/restButton';

const read = (p: string): string => readFileSync(join(__dirname, '../..', p), 'utf8').replace(/\r\n/g, '\n');
const routine = read('src/app/routines/[id].tsx');
const picker = read('src/tracker/components/RestPickerSheet.tsx');

const usualOf = routineUsualRest;
const usualLine = restUsualNowLine;

describe('C-83: what a routine exercise with no rest of its own really rests', () => {
  it('its own saved rest comes first, named "Usual"', () => {
    expect(usualOf(150, 90)).toEqual({ sec: 150, word: 'Usual' });
    expect(usualOf(180, 120)).toEqual({ sec: 180, word: 'Usual' });
  });
  it('a saved "off" is its usual too (0 = no timer)', () => {
    expect(usualOf(0, 90)).toEqual({ sec: 0, word: 'Usual' });
  });
  it('no saved rest (or one that could not be read): the member\'s default, named "Default"', () => {
    expect(usualOf(null, 120)).toEqual({ sec: 120, word: 'Default' });
    expect(usualOf(undefined, 90)).toEqual({ sec: 90, word: 'Default' });
  });
});

describe('C-83: the line above the choices names it', () => {
  it("'Now: 2:30, this exercise's usual' when the routine sets none and the exercise has its own", () => {
    expect(usualLine(null, 150)).toBe("Now: 2:30, this exercise's usual");
    expect(usualLine(null, 0)).toBe("Now: rest timer off, this exercise's usual");
  });
  it('a rest set in the routine itself reads as before', () => {
    expect(usualLine(120, 150)).toBe('Now: 2:00');
    expect(usualLine(0, 150)).toBe('Now: rest timer off');
  });
  it("the default's line is unchanged", () => {
    expect(restNowLine(null, 90)).toBe('Now: 1:30, the default');
    expect(restNowLine(120, 90)).toBe('Now: 2:00');
  });
});

describe('C-83 family guard: the routine editor hands the picker the exercise\'s real rest', () => {
  it('it reads every exercise\'s own saved rest and passes the usual, with its word, to the picker', () => {
    expect(routine).toContain('getExerciseRestSecs(');
    expect(routine).toContain('routineUsualRest(');
    expect(routine).toMatch(/<RestPickerSheet(?:(?!\/>)[\s\S])*?\bdefaultWord=\{[^}]+\}/);
  });
  it('the picker draws its caption and spoken words from the word it is given, never a fixed "Default"', () => {
    expect(picker).toContain('defaultWord');
    expect(picker).not.toMatch(/caption=\{[^}]*\? 'Default'/);
    expect(picker).toContain('`Rest ${fmtRest(s)}, usual`');
    expect(picker).toContain("'Rest timer off, usual'");
    expect(picker).toContain('restUsualNowLine(value, defaultSec)');
  });
  it('G5 review: until an exercise\'s saved rest is read (or when the read fails), no cell is marked usual', () => {
    // A tap on a wrongly marked "Default" saved "use the usual" for a rest the screen never named.
    expect(routine).toContain('read: new Set(restIds)');
    expect(routine).toMatch(/savedRests\.read\.has\(exerciseId\) \? routineUsualRest\(/);
    expect(routine).toContain('const restDefault = restUsual?.sec;');
    expect(routine).toMatch(/<RestPickerSheet(?:(?!\/>)[\s\S])*?\bdefaultSec=\{restDefault\}/);
  });
  it('G5 review: the closing sheet keeps its exercise, so its marked cell does not jump while it slides away', () => {
    expect(routine).toContain('if (restFor != null) restShownRef.current = restFor;');
    expect(routine).toMatch(/<RestPickerSheet(?:(?!\/>)[\s\S])*?\bvalue=\{restExercise\?\.restSec \?\? null\}/);
  });
  it('G5 review: a row with no routine rest says the same word as its picker, never "the exercise\'s own"', () => {
    expect(routine).not.toContain("the exercise\\'s own");
    expect(routine).toContain("usualOf(exerciseId)?.word ?? 'Usual'");
    expect(routine).toContain(': rowRestWord(pe.exerciseId)}');
    // Spoken with its time ("Rest for Leg Extension: usual, 2:30"), so a screen-reader user hears the rest itself.
    expect(routine).toContain(': rowRestSpoken(pe.exerciseId)}');
    expect(routine).toContain("`${u.word.toLowerCase()}, ${u.sec > 0 ? fmtRest(u.sec) : 'timer off'}`");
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

/** F438 part A, task 4.2: what "Pick exercises" lists, and its load error (the screen's data). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CATALOG } from '@/tracker/catalog/exerciseCatalog';
import { partExercises } from '@/tracker/lib/partExercises';
import { pickSections, pickStartLabel, readPickData } from '@/tracker/lib/pickScreenData';

const LIBRARY = CATALOG.map((e) => ({
  id: e.key,
  name: e.name,
  muscles: { primary: [...e.primary], secondary: [...e.secondary] },
  catalogKey: e.key,
}));

describe('pickStartLabel (F438 task 4.4, owner 18 Dec 2026: "Yes, same fix")', () => {
  it('no pick: the button reads "Start workout" (the screen greys it out and turns it off)', () => {
    expect(pickStartLabel(0)).toBe('Start workout');
  });
  it('with picks it counts them: 1 exercise, 4 exercises', () => {
    expect(pickStartLabel(1)).toBe('Start workout (1 exercise)');
    expect(pickStartLabel(4)).toBe('Start workout (4 exercises)');
  });
  it('NEGATIVE: the old hint words never come back, and a pick never shows the bare words', () => {
    for (const n of [0, 1, 2, 7]) expect(pickStartLabel(n)).not.toMatch(/Pick exercises to start/);
    expect(pickStartLabel(1)).not.toBe('Start workout');
    expect(pickStartLabel(Number.NaN)).toBe('Start workout');
  });
  it('the Pick screen uses these words and keeps the button off with no pick', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'src/app/session/pick.tsx'), 'utf8');
    expect(src).toMatch(/const long = pickStartLabel\(n\);/);
    expect(src).toMatch(/disabled=\{n === 0\}/);
    expect(src).not.toMatch(/Pick exercises to start/);
  });
});

describe('pickSections', () => {
  it('several body parts: Chest and Arms, in body order, 5 rows each with See all', () => {
    const s = pickSections(LIBRARY, new Set(), ['arm', 'chest'], new Set());
    expect(s.map((x) => x.part)).toEqual(['chest', 'arm']);
    expect(s.every((x) => x.data.length === 5 && x.more)).toBe(true);
  });
  it('add a part on the exercise screen: Back sits between Chest and Arms', () => {
    expect(pickSections(LIBRARY, new Set(), ['chest', 'back', 'arm'], new Set()).map((x) => x.part)).toEqual(['chest', 'back', 'arm']);
  });
  it('every chip off: all 6 sections show, each with its 5 most common', () => {
    const s = pickSections(LIBRARY, new Set(), [], new Set());
    expect(s.map((x) => x.part)).toEqual(['chest', 'back', 'shoulder', 'arm', 'leg', 'core']);
    expect(s.every((x) => x.data.length === 5)).toBe(true);
  });
  it('see all: the section shows every exercise of the part and the link goes', () => {
    const [chest] = pickSections(LIBRARY, new Set(), ['chest'], new Set(['chest']));
    expect(chest.data.length).toBe(partExercises(LIBRARY, 'chest', new Set()).length);
    expect(chest.more).toBe(false);
  });
});

describe('readPickData (exercises cannot be read)', () => {
  it('a failed hidden read counts as none hidden', async () => {
    const d = await readPickData({ all: async () => [1, 2], hidden: async () => Promise.reject(new Error('no')) });
    expect(d.all).toEqual([1, 2]);
    expect(d.hidden.size).toBe(0);
  });
  it('negative: a failed exercise read throws (the screen shows "Couldn\'t load your exercises" with Try again)', async () => {
    await expect(readPickData({ all: async () => Promise.reject(new Error('storage')), hidden: async () => new Set<string>() })).rejects.toThrow('storage');
  });
});

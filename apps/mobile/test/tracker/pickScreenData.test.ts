/** F438 part A, task 4.2: what "Pick exercises" lists, and its load error (the screen's data). */
import { describe, expect, it } from 'vitest';

import { CATALOG } from '@/tracker/catalog/exerciseCatalog';
import { partExercises } from '@/tracker/lib/partExercises';
import { pickSections, readPickData } from '@/tracker/lib/pickScreenData';

const LIBRARY = CATALOG.map((e) => ({
  id: e.key,
  name: e.name,
  muscles: { primary: [...e.primary], secondary: [...e.secondary] },
  catalogKey: e.key,
}));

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

/**
 * F438 part A, task 1.3 and 4.2: the exercises of a body part on "Pick exercises", most common first, with the
 * real library.
 */
import { describe, expect, it } from 'vitest';

import { CATALOG } from '@/tracker/catalog/exerciseCatalog';
import { homePart, partExercises } from '@/tracker/lib/partExercises';

const LIBRARY = CATALOG.map((e) => ({
  id: e.key,
  name: e.name,
  muscles: { primary: [...e.primary], secondary: [...e.secondary] },
  catalogKey: e.key,
}));
const names = (part: Parameters<typeof partExercises>[1], hidden = new Set<string>()) => partExercises(LIBRARY, part, hidden).map((e) => e.name);
const byName = (n: string) => LIBRARY.find((e) => e.name === n)!;

describe('partExercises', () => {
  it('most common first: the Chest section opens on the 5 staples, in order', () => {
    expect(names('chest').slice(0, 5)).toEqual(['Barbell Bench Press', 'Dumbbell Bench Press', 'Incline Dumbbell Press', 'Incline Barbell Press', 'Push-Up']);
  });
  it('a hidden exercise: hiding Push-Up makes Pec Deck Fly the 5th', () => {
    const hidden = new Set([byName('Push-Up').id]);
    const five = names('chest', hidden).slice(0, 5);
    expect(five).not.toContain('Push-Up');
    expect(five[4]).toBe('Pec Deck Fly');
  });
  it('negative: deadlift is a back exercise, not a leg one', () => {
    expect(homePart(byName('Deadlift'))).toBe('back');
    expect(names('back')).toContain('Deadlift');
    expect(names('leg')).not.toContain('Deadlift');
  });
  it('see all: after the common ones, the rest are A to Z', () => {
    const all = names('chest');
    const rest = all.slice(10);
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b)));
    expect(all.length).toBeGreaterThan(5);
  });
  it('cardio and exercises with no main muscle belong to no part', () => {
    expect(homePart({ muscles: { primary: [], secondary: [] } })).toBeNull();
    expect(homePart({ muscles: { primary: ['cardio'], secondary: [] } })).toBeNull();
  });
});

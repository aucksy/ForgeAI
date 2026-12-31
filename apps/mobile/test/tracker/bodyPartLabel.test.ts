import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bodyPartLabel } from '@/tracker/lib/bodyPartLabel';
import { CATALOG } from '@/tracker/catalog/catalogData';

// Picture review of 25 Dec 2026 (R-1133): one treadmill said "Quads" in the routine and "Cardio" in the workout.
describe('the body-part tag says the same in a routine and in a workout', () => {
  it('a treadmill is Cardio, whatever its old group says', () => {
    const run = CATALOG.find((e) => e.key === 'treadmill_run');
    expect(run?.primary[0]).toBe('cardio');
    expect(bodyPartLabel(run?.primary[0], 'quads')).toBe('Cardio');
  });

  it('an exercise with no main muscle keeps its plain group', () => {
    expect(bodyPartLabel(undefined, 'quads')).toBe('Quads');
    expect(bodyPartLabel(null, 'chest')).toBe('Chest');
    expect(bodyPartLabel(null, '')).toBe('');
  });

  it('the routine page asks this rule and no longer writes the old group itself', () => {
    const page = readFileSync(resolve(__dirname, '../../src/app/routines/[id].tsx'), 'utf8');
    expect(page).toContain('bodyPartLabel(v.muscles.primary[0], v.muscleGroup)');
    expect(page).not.toMatch(/Badge label=\{cap\(/);
  });
});

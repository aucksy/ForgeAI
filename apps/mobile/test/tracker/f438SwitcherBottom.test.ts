/** F438 (owner, 18 Dec 2026, Preview test): "Coming from Hevy or Strong?" sits at the bottom of the Workout tab. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '..', '..', 'src/app/(tabs)/workout.tsx'), 'utf8');

describe('Workout tab: the Hevy/Strong card is last', () => {
  it('comes after the routines', () => {
    const card = src.indexOf('<SwitcherCard');
    const routines = src.indexOf('<WorkoutRoutines');
    expect(card).toBeGreaterThan(-1);
    expect(routines).toBeGreaterThan(-1);
    expect(card).toBeGreaterThan(routines);
  });
  it('NEGATIVE: it is drawn once, and still only when the import is offered', () => {
    expect(src.split('<SwitcherCard').length - 1).toBe(1);
    expect(src).toMatch(/\{importOffer \? <SwitcherCard onPick=\{openImport\} \/> : null\}/);
  });
});

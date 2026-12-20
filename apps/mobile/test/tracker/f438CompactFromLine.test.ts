/**
 * F438 part B (helper find, run 50523124479, picture rel-f438b-c1-tab-push-day): a routine saved from a workout
 * showed "Push day" on the Workout tab's short routine rows without its line "You did these exercises on Sunday.".
 * Only the bigger card behind "See folders" drew it. Fails on the old code: CompactRoutine had no fromLine.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { savedFromLine } from '@/tracker/services/routineFromWorkout';

const tab = readFileSync(join(__dirname, '../../src/tracker/components/WorkoutRoutines.tsx'), 'utf8');
const compact = tab.slice(tab.indexOf('function CompactRoutine('), tab.indexOf('function RoutineCard('));

describe('F438 part B: the short routine row shows the saved-from line', () => {
  it('his case: the short row draws the line and the tab passes it in', () => {
    expect(compact).toContain('fromLine?: string | null;');
    expect(compact).toContain('color: color.inkSecondary }}>{fromLine}</Text>');
    expect(tab).toContain('onStart={() => onStartRoutine(r)}\n              fromLine={savedFrom[r.id] ? savedFromLine(savedFrom[r.id], todayISO()) : null}');
  });

  it('a screen reader hears the line on the short row and on the bigger card', () => {
    expect(compact).toContain('accessibilityLabel={fromLine ? `${routineA11y(r, null)}. ${fromLine}` : routineA11y(r, null)}');
    expect(tab).toContain('accessibilityLabel={fromLine ? `${routineA11y(r, tag)}. ${fromLine}` : routineA11y(r, tag)}');
  });

  it('negative: no line without a saved day; the words follow the rule', () => {
    expect(compact).toContain('{fromLine ? (');
    expect(savedFromLine('2026-12-20', '2026-12-21')).toMatch(/^You did these exercises on [A-Z][a-z]+day\.$/);
  });
  it('the "New routine" button has its own id, apart from a routine called "New routine"', () => {
    expect(tab).toContain('label="New routine" icon="list" onPress={onNewRoutineButton} testID="workout-new-routine"');
  });
});

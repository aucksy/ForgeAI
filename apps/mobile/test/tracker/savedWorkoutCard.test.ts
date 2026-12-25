/**
 * R-1132 (D7b): the words of "Your earlier workout is saved" on the Workout tab, one case for each line of the design,
 * and where the card sits.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { savedWorkoutCard } from '@/tracker/lib/savedWorkoutCard';

const src = (f: string): string => readFileSync(resolve(__dirname, '../../src', f), 'utf8').replace(/\r\n/g, '\n');
const title = 'Your earlier workout is saved';

describe('savedWorkoutCard', () => {
  it('it could not be read, no workout open: "Try again"', () => {
    expect(savedWorkoutCard('unread', false, false, false)).toEqual({
      title,
      line: 'MettleUp could not open the workout you were doing. It is still on this phone.',
      failed: false,
      button: 'Try again',
    });
  });

  it('try again fails too: close MettleUp fully; the button stays', () => {
    expect(savedWorkoutCard('unread', false, false, true)).toEqual({
      title,
      line: 'MettleUp still could not open it. Your workout is still on this phone. Close MettleUp fully, then open it again.',
      failed: true,
      button: 'Try again',
    });
  });

  it.each(['unread', 'kept'] as const)('a workout is open (%s): finish it first, no button', (state) => {
    for (const failedAgain of [false, true]) {
      expect(savedWorkoutCard(state, true, false, failedAgain)).toEqual({
        title,
        line: 'It is still on this phone. Finish the workout you are doing now. Then you can open the earlier one here.',
        failed: false,
        button: null,
      });
    }
  });

  it('set aside, no workout open: "Open earlier workout"', () => {
    expect(savedWorkoutCard('kept', false, false, false)).toEqual({
      title,
      line: 'It is still on this phone. You can open it now.',
      failed: false,
      button: 'Open earlier workout',
    });
    expect(savedWorkoutCard('kept', false, false, true)).toMatchObject({ failed: true, button: 'Open earlier workout' });
  });

  it('NEGATIVE: nothing saved, or a saved workout is open for editing: no card', () => {
    expect(savedWorkoutCard('none', false, false, false)).toBeNull();
    expect(savedWorkoutCard('none', true, false, true)).toBeNull();
    expect(savedWorkoutCard('unread', true, true, false)).toBeNull();
    expect(savedWorkoutCard('kept', true, true, false)).toBeNull();
  });
});

describe('the card on the Workout tab', () => {
  it('sits right above Up next, opens the workout as Resume does, and is no notice', () => {
    expect(src('app/(tabs)/workout.tsx')).toMatch(/<SavedWorkoutCard onOpen=\{goActive\} \/> : null\}\n\n[^\n]*\n {10}\{view\.upNext === 'grey' \? <Skeleton [^\n]*\n {10}\{view\.upNext === 'card' && card\.kind !== 'none' \? \(\n {12}<UpNextCard/);
    expect(src('lib/workoutNotices.ts')).not.toMatch(/savedWorkout/i);
  });

  it('the button is busy while it works, and a second tap does nothing', () => {
    const card = src('tracker/components/SavedWorkoutCard.tsx');
    expect(card).toContain('if (running.current) return;');
    expect(card).toMatch(/loading=\{busy\}.*testID="saved-workout-open"/);
    expect(card).toContain('testID="saved-workout-card"');
  });
});

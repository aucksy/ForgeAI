/**
 * R-1088 (main chat, 19 Dec 2026; preview run 50444776220): a member tapped "New routine" and read the routine page's
 * big "No exercises yet" as "the app has no exercises". The page's only "Add exercise" button sat at the bottom edge,
 * cut in half by the round Help button. Fails on the old code: the empty message had no button, said
 * "No exercises yet", and the button below showed even with no exercises.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '../../../src/app/routines/[id].tsx'), 'utf8');

/** The JSX of the empty branch: from "exercises.length === 0 ? (" to its ") : (". */
function emptyBranch(): string {
  const start = src.indexOf('{routine.exercises.length === 0 ? (');
  expect(start).toBeGreaterThan(-1);
  const end = src.indexOf(') : (', start);
  expect(end).toBeGreaterThan(start);
  return src.slice(start, end);
}

describe('R-1088: a new, empty routine page', () => {
  it('his case: the empty message holds the "Add exercise" button itself', () => {
    const branch = emptyBranch();
    expect(branch).toContain('testID="routines-empty"');
    expect(branch).toContain('label="Add exercise"');
    expect(branch).toContain('testID="routines-empty-add-exercise"');
    expect(branch).toContain('onPress={onAddExercise}');
  });

  it('the words name this routine (member-words), never "No exercises yet"', () => {
    expect(src).toContain("const ROUTINE_EMPTY_TITLE = 'This routine is empty';");
    expect(src).toContain("const ROUTINE_EMPTY_BODY = 'Pick one or more exercises to add to this routine.';");
    expect(emptyBranch()).toContain('{ROUTINE_EMPTY_TITLE}');
    expect(src).not.toContain('title="No exercises yet"');
  });

  it('negative: the "Add exercise" button below shows only when the routine has exercises (one button, never two)', () => {
    const at = src.indexOf('testID="routines-add-exercise"');
    expect(at).toBeGreaterThan(-1);
    const before = src.slice(Math.max(0, at - 260), at);
    expect(before).toContain('{routine.exercises.length > 0 ? (');
    expect(src.match(/label="Add exercise"/g)?.length).toBe(2);
  });

  it('still works: both buttons keep a pending rename and open the same exercise list', () => {
    const fn = src.slice(src.indexOf('const onAddExercise = (): void => {'), src.indexOf('/** RP-08: the copy goes where'));
    expect(fn).toContain('commitName();');
    expect(fn).toContain('router.push(`/routines/add-exercise?dayId=${id}`);');
    expect(src).toContain('<BubbleRoom />');
  });
});

/**
 * R-702 (No Gaps, Full lane, family C-63): Save on "New exercise" works again after the own-exercise limit pop-up.
 * Design: docs/designs/R-702.md (FN-A5-phone-screens-1-2-02, FN-A5-phone-tracker-components-2-4-01; G2 picks A, B, E, G).
 * G3: written before the build. G3 marked the checks that failed on the old code `it.fails`; G4 (the build) turned them back to `it`.
 * Checks that hold today are plain `it` and must keep holding.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as E from '@/tracker/exerciseSaveEnd';

const SRC = join(__dirname, '../../src');
const SCREEN = readFileSync(join(SRC, 'app/library/new.tsx'), 'utf8');

/** The body of onSave, from its first line to the line that defines the screen title after it. */
function onSaveBody(): string {
  const start = SCREEN.indexOf('const onSave = async');
  const end = SCREEN.indexOf('const title =', start);
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return SCREEN.slice(start, end);
}

/** The own-exercise limit branch: from the limit question to the first return after it. */
function limitBranch(): string {
  const body = onSaveBody();
  const at = body.indexOf("reachedLimit('customExercises')");
  expect(at).toBeGreaterThan(-1);
  const ret = body.indexOf('return;', at);
  expect(ret).toBeGreaterThan(at);
  return body.slice(at, ret);
}

describe('R-702 the end of a save attempt, as one pure rule (picks B and G)', () => {
  it('limit pop-up closed: busy clears, no "Could not save", the screen stays', () => {
    const { saveEnd } = E;
    expect(saveEnd({ saved: false, error: false, limit: true })).toEqual({
      clearBusy: true,
      tellCouldNotSave: false,
      log: false,
      leaveBack: false,
      tellSavedNotAdded: false,
    });
  });

  it('a failure before the exercise is created: busy clears, "Could not save", and the error is logged', () => {
    const { saveEnd } = E;
    expect(saveEnd({ saved: false, error: true, limit: false })).toEqual({
      clearBusy: true,
      tellCouldNotSave: true,
      log: true,
      leaveBack: false,
      tellSavedNotAdded: false,
    });
  });

  it('a failure AFTER the exercise is created: busy stays, never "Could not save", logged, leaves like a save', () => {
    const { saveEnd } = E;
    expect(saveEnd({ saved: true, error: true, limit: false })).toEqual({
      clearBusy: false,
      tellCouldNotSave: false,
      log: true,
      leaveBack: true,
      tellSavedNotAdded: false,
    });
  });

  it('saved and the screen left by itself: busy stays on (a second tap can never save twice)', () => {
    const { saveEnd } = E;
    expect(saveEnd({ saved: true, error: false, limit: false })).toEqual({
      clearBusy: false,
      tellCouldNotSave: false,
      log: false,
      leaveBack: false,
      tellSavedNotAdded: false,
    });
  });

  it('closing the screen: a saved exercise keeps its picked photo or video; a visit that saved nothing deletes them', () => {
    const { dropPickedOnClose } = E;
    expect(dropPickedOnClose(true, false)).toBe(false);
    expect(dropPickedOnClose(false, false)).toBe(true);
  });

  // R-702 G5 code review (3 Dec 2026), finding 1: back pressed while a save still runs must not delete the photo the
  // save is about to use (the exercise would point at a missing file).
  it('closing while a save still runs keeps the picked photo or video', () => {
    const { dropPickedOnClose } = E;
    expect(dropPickedOnClose(false, true)).toBe(false);
  });

  // G5 code review finding 2: made from a workout, saved, but adding it to the workout failed: say so (as the routine
  // path does), never leave silently for the picker.
  it('saved from a workout but not added to it: "Saved, but not added" is said', () => {
    const { saveEnd } = E;
    expect(saveEnd({ saved: true, error: true, limit: false, forWorkout: true })).toMatchObject({
      leaveBack: true,
      tellSavedNotAdded: true,
    });
    expect(saveEnd({ saved: false, error: true, limit: false, forWorkout: true })).toMatchObject({
      tellSavedNotAdded: false,
      tellCouldNotSave: true,
    });
  });
});

describe('R-702 New exercise screen source (picks A, B, G)', () => {
  it('the limit branch waits for the pop-up to close (Save stays busy while it is open)', () => {
    expect(limitBranch()).toMatch(/await\s+explainLimit\(/);
  });

  it('the limit branch clears the busy state before it returns', () => {
    expect(limitBranch()).toMatch(/savingRef\.current\s*=\s*false|saveEnd\(/);
  });

  it('a saved mark is set right after the exercise is created', () => {
    expect(onSaveBody()).toMatch(/await\s+createCustomExercise\([^)]*\);\s*savedRef\.current\s*=\s*true/);
  });

  // G5 code review finding 1: the clean-up reads the saved mark AND whether a save is still running.
  it('the clean-up on closing reads the saved mark and the running save', () => {
    const clean = SCREEN.slice(SCREEN.indexOf('Leaving without saving'), SCREEN.indexOf('Leaving without saving') + 400);
    expect(clean).toContain('pickedHere.current');
    expect(clean).toMatch(/dropPickedOnClose\(savedRef\.current,\s*savingRef\.current\)/);
  });

  // G5 words (member-words with Gemini, 3 Dec 2026): the body says it is not in the workout yet and which button adds it.
  it('"Saved, but not added" from a workout says it is not in the workout yet', () => {
    expect(onSaveBody()).toContain('is in your library, but it is not in your workout yet. Tap "Add exercise" to add it.');
  });

  // G5 code review finding 3: a saved exercise whose later step failed leaves even with no screen to go back to
  // (opened from a link): it opens the exercise instead of spinning for good.
  it('a saved exercise whose later step failed leaves even with nothing to go back to', () => {
    const body = onSaveBody();
    // The save's own catch (after the try), not the small one inside it around router.back().
    const at = body.indexOf('} catch (err)');
    expect(at).toBeGreaterThan(-1);
    expect(body.slice(at)).toContain('router.canGoBack()');
    expect(body.slice(at)).toMatch(/pathname: '\/exercise\/\[id\]'/);
  });

  it('the "Could not save" path logs the error', () => {
    const body = onSaveBody();
    const at = body.indexOf('} catch (err)');
    expect(body.slice(at)).toContain('Could not save');
    expect(body.slice(at)).toMatch(/console\.(warn|error)\(/);
  });

  it('holds today: "Already in your library" clears the busy state before its pop-up', () => {
    const body = onSaveBody();
    const clash = body.indexOf('if (clash)');
    const clear = body.indexOf('savingRef.current = false', clash);
    const ask = body.indexOf('askConfirm(', clash);
    expect(clash).toBeGreaterThan(-1);
    expect(clear).toBeGreaterThan(clash);
    expect(ask).toBeGreaterThan(clear);
  });

  it('holds today: a second tap while a save runs is refused at the top of onSave', () => {
    expect(onSaveBody()).toMatch(/^const onSave = async \(\): Promise<void> => \{\s*if \(savingRef\.current\) return;/);
  });

  it('holds today: the limit is asked only for a new exercise, never for an edit', () => {
    const body = onSaveBody();
    const edit = body.indexOf('await updateCustomExercise(');
    const limit = body.indexOf("reachedLimit('customExercises')");
    const elseAt = body.indexOf('} else {', edit);
    expect(edit).toBeGreaterThan(-1);
    expect(limit).toBeGreaterThan(elseAt);
  });
});

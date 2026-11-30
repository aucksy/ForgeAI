/**
 * R-702 (No Gaps, Full lane, family C-63): Save on "New exercise" works again after the own-exercise limit pop-up.
 * Design: docs/designs/R-702.md (FN-A5-phone-screens-1-2-02, FN-A5-phone-tracker-components-2-4-01; G2 picks A, B, E, G).
 * G3: written before the build. Checks that fail on today's code are `it.fails`; the G4 build turns them back to `it`.
 * Checks that hold today are plain `it` and must keep holding.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '../../src');
const SCREEN = readFileSync(join(SRC, 'app/library/new.tsx'), 'utf8');
const PURE = join(SRC, 'tracker/exerciseSaveEnd.ts');

type SaveEnd = (s: { saved: boolean; error: boolean; limit: boolean }) => {
  clearBusy: boolean;
  tellCouldNotSave: boolean;
  log: boolean;
  leaveBack: boolean;
};
type Pure = { saveEnd?: SaveEnd; dropPickedOnClose?: (saved: boolean) => boolean };

/** The pure function file is new at G4; today it is missing, so these checks fail. */
async function pure(): Promise<Pure> {
  if (!existsSync(PURE)) return {};
  const path = '@/tracker/' + 'exerciseSaveEnd';
  return (await import(/* @vite-ignore */ path)) as Pure;
}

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
  it.fails('limit pop-up closed: busy clears, no "Could not save", the screen stays', async () => {
    const { saveEnd } = await pure();
    expect(saveEnd?.({ saved: false, error: false, limit: true })).toEqual({
      clearBusy: true,
      tellCouldNotSave: false,
      log: false,
      leaveBack: false,
    });
  });

  it.fails('a failure before the exercise is created: busy clears, "Could not save", and the error is logged', async () => {
    const { saveEnd } = await pure();
    expect(saveEnd?.({ saved: false, error: true, limit: false })).toEqual({
      clearBusy: true,
      tellCouldNotSave: true,
      log: true,
      leaveBack: false,
    });
  });

  it.fails('a failure AFTER the exercise is created: busy stays, never "Could not save", logged, leaves like a save', async () => {
    const { saveEnd } = await pure();
    expect(saveEnd?.({ saved: true, error: true, limit: false })).toEqual({
      clearBusy: false,
      tellCouldNotSave: false,
      log: true,
      leaveBack: true,
    });
  });

  it.fails('saved and the screen left by itself: busy stays on (a second tap can never save twice)', async () => {
    const { saveEnd } = await pure();
    expect(saveEnd?.({ saved: true, error: false, limit: false })).toEqual({
      clearBusy: false,
      tellCouldNotSave: false,
      log: false,
      leaveBack: false,
    });
  });

  it.fails('closing the screen: a saved exercise keeps its picked photo or video; a visit that saved nothing deletes them', async () => {
    const { dropPickedOnClose } = await pure();
    expect(dropPickedOnClose?.(true)).toBe(false);
    expect(dropPickedOnClose?.(false)).toBe(true);
  });
});

describe('R-702 New exercise screen source (picks A, B, G)', () => {
  it.fails('the limit branch waits for the pop-up to close (Save stays busy while it is open)', () => {
    expect(limitBranch()).toMatch(/await\s+explainLimit\(/);
  });

  it.fails('the limit branch clears the busy state before it returns', () => {
    expect(limitBranch()).toMatch(/savingRef\.current\s*=\s*false|saveEnd\(/);
  });

  it.fails('a saved mark is set right after the exercise is created', () => {
    expect(onSaveBody()).toMatch(/await\s+createCustomExercise\([^)]*\);\s*savedRef\.current\s*=\s*true/);
  });

  it.fails('the clean-up on closing reads the saved mark, not the busy flag', () => {
    const clean = SCREEN.slice(SCREEN.indexOf('Leaving without saving'), SCREEN.indexOf('Leaving without saving') + 300);
    expect(clean).toContain('pickedHere.current');
    expect(clean).not.toContain('savingRef');
    expect(clean).toMatch(/savedRef|dropPickedOnClose/);
  });

  it.fails('the "Could not save" path logs the error', () => {
    const body = onSaveBody();
    const at = body.lastIndexOf('catch');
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

/**
 * R-1088 (F438 parts A and B, R-874 hidden names): the new controls of the Pick screen, the Workout tab's "not
 * saved" card and the summary's routine card carry fixed hidden test names, so the phone tests (tasks 6.1 and 6.2
 * of openspec/changes/first-workout-to-routine) find them by id, never by words or place. Source checks, as in
 * test/r874HiddenNames.test.ts: each id sits on its control, beside the words the spec gives it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const src = (f: string): string => readFileSync(join(__dirname, '../../src', f), 'utf8');

describe('R-1088 the summary routine card names its controls', () => {
  const t = src('tracker/components/RoutineSaveCard.tsx');
  it('"Try again" is finish-routine-retry and shows only when a retry can help', () => {
    expect(t).toMatch(/canRetry \? <GhostButton label=\{SAVE_FIRST_ROUTINE\.retry\} onPress=\{onRetry\} testID="finish-routine-retry" \/> : null/);
  });
  it('the saved card: finish-routine-saved-name, finish-routine-rename, finish-routine-name, finish-routine-rename-save', () => {
    expect(t).toMatch(/testID="finish-routine-saved-name"[^]*?\{name\}/);
    expect(t).toMatch(/label=\{SAVE_FIRST_ROUTINE\.rename\}[^]*?testID="finish-routine-rename"/);
    expect(t).toMatch(/onSubmitEditing=\{saveName\}[^]*?testID="finish-routine-name"/);
    expect(t).toMatch(/<PrimaryButton label=\{SAVE_FIRST_ROUTINE\.save\} icon="check" onPress=\{saveName\} disabled=\{!draft\.trim\(\) \|\| busy\} testID="finish-routine-rename-save" \/>/);
  });
  it('the ask card: finish-routine-ask-name, finish-routine-save (off while saving or with no name), finish-routine-not-now', () => {
    expect(t).toMatch(/onChangeText=\{onNameChange\}[^]*?testID="finish-routine-ask-name"/);
    expect(t).toMatch(/label=\{SAVE_FIRST_ROUTINE\.button\} icon="plus" onPress=\{onSave\} disabled=\{saving \|\| !name\.trim\(\)\} loading=\{saving\} testID="finish-routine-save"/);
    expect(t).toMatch(/label=\{SAVE_FIRST_ROUTINE\.notNow\} onPress=\{onNotNow\} disabled=\{saving\} testID="finish-routine-not-now"/);
  });
  it('the words on those controls are the spec words', () => {
    const w = src('tracker/services/saveFirstRoutine.ts');
    for (const line of ["button: 'Save as routine',", "notNow: 'Not now',", "rename: 'Rename',", "save: 'Save',", "retry: 'Try again',"]) {
      expect(w).toContain(line);
    }
  });
  it('a failed rename turns "Save" on again (busy off in a finally) and keeps the box open', () => {
    expect(t).toMatch(/setBusy\(true\);\s+try \{\s+await onRename\(next\);\s+setRenaming\(false\);\s+\} catch \(e\) \{[^]*?\} finally \{\s+setBusy\(false\);\s+\}/);
  });
});

describe('R-1088 the Workout tab "not saved" card names its controls', () => {
  const t = src('tracker/components/NotSavedCard.tsx');
  it('pictures are workout-not-saved-picture; "Do it again" and "Save as routine" have their ids', () => {
    expect(t).toMatch(/<ExerciseThumb [^>]*testID="workout-not-saved-picture" \/>/);
    expect(t).toMatch(/<PrimaryButton label="Do it again" icon="dumbbell" onPress=\{onStartEmpty\} testID="workout-not-saved-again" \/>/);
    expect(t).toMatch(/<GhostButton label="Save as routine" icon="plus" onPress=\{\(\) => void save\(\)\} testID="workout-not-saved-save" \/>/);
  });
});

describe('R-1088 the Pick screen row names its controls', () => {
  const t = src('tracker/components/PickRow.tsx');
  it('the row is a checkbox named pick-row; its picture opens how-to with the shared thumb id (said out loud, as the lint cannot see a default)', () => {
    expect(t).toMatch(/accessibilityRole="checkbox"[^]*?testID="pick-row"/);
    expect(t).toMatch(/<ExerciseThumb [^]*?onPress=\{\(\) => onDemo\(ex\)\} testID="exercise-thumb-show-how-to-do" \/>/);
  });
});

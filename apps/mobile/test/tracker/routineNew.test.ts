/** F420 (first-day-fixes, 21 Dec 2026): a new routine shows "Save routine" first. */
import { describe, expect, it } from 'vitest';

import { forgetNewRoutine, isNewRoutine, looksNew, markNewRoutine, saveNewRoutine } from '@/tracker/lib/routineNew';

describe('F420: which routine counts as new', () => {
  it('a routine just made by "New routine" (that name, no exercises) is new', () => {
    expect(looksNew({ name: 'New routine', exercises: [] })).toBe(true);
  });
  it('negative: a named routine is not new', () => {
    expect(looksNew({ name: 'Push day', exercises: [] })).toBe(false);
  });
  it('negative: "New routine" with 1 exercise (an existing routine) is not new', () => {
    expect(looksNew({ name: 'New routine', exercises: [{}] })).toBe(false);
  });
  it('the mark survives a re-read (Add exercise and back) and goes when forgotten (Swipe back clears the new mark)', () => {
    expect(isNewRoutine('r1')).toBe(false);
    markNewRoutine('r1');
    expect(isNewRoutine('r1')).toBe(true);
    expect(isNewRoutine('r2')).toBe(false);
    forgetNewRoutine('r1');
    expect(isNewRoutine('r1')).toBe(false);
  });
});

describe('F420: Save routine', () => {
  function rig(opts: { fail?: boolean } = {}) {
    const calls: string[] = [];
    const pending: Promise<unknown>[] = [];
    let failed = false;
    return {
      calls,
      deps: {
        commitNotes: () => {
          calls.push('notes');
          // A typed note's save starts here, before the pending list is read.
          pending.push(
            new Promise<void>((resolve) =>
              setTimeout(() => {
                calls.push('note saved');
                if (opts.fail) failed = true;
                resolve();
              }, 5),
            ),
          );
        },
        commitName: () => calls.push('name'),
        pending: () => {
          calls.push('wait');
          return [...pending];
        },
        failed: () => failed,
        leave: () => calls.push('leave'),
      },
    };
  }

  it('Save a new routine: notes, name, wait for the saves, then go back', async () => {
    const r = rig();
    expect(await saveNewRoutine(r.deps)).toBe('left');
    expect(r.calls).toEqual(['notes', 'name', 'wait', 'note saved', 'leave']);
  });

  it('A typed note is kept by Save: its save is waited for before leaving', async () => {
    const r = rig();
    await saveNewRoutine(r.deps);
    expect(r.calls.indexOf('notes')).toBeLessThan(r.calls.indexOf('wait'));
    expect(r.calls.indexOf('note saved')).toBeLessThan(r.calls.indexOf('leave'));
  });

  it('Save fails: the editor stays (its "Couldn\'t save" line shows) and does not go back', async () => {
    const r = rig({ fail: true });
    expect(await saveNewRoutine(r.deps)).toBe('stayed');
    expect(r.calls).not.toContain('leave');
  });
});

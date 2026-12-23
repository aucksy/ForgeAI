/**
 * F420 (his test, 17 Dec 2026; R-1133): a new routine shows "Save routine" first, and a change that could not be saved
 * is never forgotten: "Save routine" stays and "Try again" saves what the page shows now.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { RoutineFull } from '@/tracker/db/folderRepo';
import type { RoutineExercisePatch } from '@/tracker/db/routineRepo';
import {
  forgetNewRoutine,
  isNewRoutine,
  keepFailed,
  looksNew,
  markNewRoutine,
  retryWrites,
  rowKeys,
  saveNewRoutine,
  trackSave,
} from '@/tracker/lib/routineNew';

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

/** One routine with rows "a" and "b": what the page shows, what the phone holds, and writes that can be made to fail. */
function editor() {
  const start = {
    id: 'r1',
    name: 'New routine',
    dayType: 'push',
    exercises: ['a', 'b'].map((id) => ({ id, targetSets: 3, repRangeMin: 8, repRangeMax: 12, sets: null, restSec: null, supersetGroup: null, note: null })),
  } as unknown as RoutineFull;
  const e = {
    page: start,
    phone: structuredClone(start),
    failed: new Set<string>(),
    broken: false,
    writes: [] as string[],
    row: (r: RoutineFull, id: string): RoutineFull['exercises'][number] => r.exercises.find((x) => x.id === id)!,
    write: async (rowId: string | null, patch: object): Promise<void> => {
      e.writes.push(`${rowId ?? 'routine'} ${JSON.stringify(patch)}`);
      if (e.broken) throw new Error('database is locked');
      Object.assign(rowId == null ? e.phone : e.row(e.phone, rowId), patch);
    },
    /** The member changes one exercise: on the page at once, then saved. */
    change: (rowId: string, patch: RoutineExercisePatch): Promise<void> => {
      e.page = { ...e.page, exercises: e.page.exercises.map((x) => (x.id === rowId ? { ...x, ...patch } : x)) } as RoutineFull;
      return trackSave(e.failed, rowKeys(rowId, patch), () => e.write(rowId, patch));
    },
    rename: (name: string): Promise<void> => {
      e.page = { ...e.page, name };
      return trackSave(e.failed, ['name'], () => e.write(null, { name }));
    },
    tryAgain: async (): Promise<void> => {
      e.writes = [];
      await Promise.all(retryWrites(e.failed, e.page).map((w) => trackSave(e.failed, w.keys, () => e.write(w.rowId, w.patch))));
    },
  };
  return e;
}

describe('R-1133: a change that could not be saved is never forgotten', () => {
  it('note fails, name saves, page stays', async () => {
    const e = editor();
    const calls: string[] = [];
    const saves: Promise<void>[] = [];
    const out = await saveNewRoutine({
      commitNotes: () => {
        e.broken = true;
        saves.push(e.change('a', { note: 'Slow down' }));
        e.broken = false;
      },
      commitName: () => {
        saves.push(e.rename('Push day'));
      },
      pending: () => saves,
      failed: () => e.failed.size > 0,
      leave: () => calls.push('leave'),
    });
    expect(out).toBe('stayed');
    expect(calls).toEqual([]);
    expect(e.phone.name).toBe('Push day');
    await e.tryAgain();
    expect(e.row(e.phone, 'a').note).toBe('Slow down');
    expect(e.failed.size).toBe(0);
  });

  it('Try again saves every failed change, with one write for each exercise', async () => {
    const e = editor();
    e.broken = true;
    await e.rename('Push day');
    await e.change('a', { note: 'Slow down' });
    await e.change('a', { restSec: 90 });
    await e.change('b', { repRangeMin: 6, repRangeMax: 8 });
    e.broken = false;
    await e.tryAgain();
    expect(e.phone).toEqual(e.page);
    expect(e.writes).toHaveLength(3);
    expect(e.failed.size).toBe(0);
  });

  it('Try again that fails again keeps the change', async () => {
    const e = editor();
    e.broken = true;
    await e.change('a', { note: 'Slow down' });
    await e.tryAgain();
    expect([...e.failed]).toEqual(['a:note']);
  });

  it('a newer name replaces a failed older name', async () => {
    const e = editor();
    e.broken = true;
    await e.rename('Push day');
    await e.rename('Chest day');
    e.broken = false;
    await e.tryAgain();
    expect(e.writes).toEqual(['routine {"name":"Chest day"}']);
    expect(e.phone.name).toBe('Chest day');
  });

  it('sets A fails, sets B is saved, Try again: the phone still holds B', async () => {
    const e = editor();
    const b = [{ type: 'warmup' as const }, { type: 'normal' as const }];
    e.broken = true;
    await e.change('a', { sets: [{ type: 'warmup' }] });
    await e.change('b', { note: 'Slow down' });
    e.broken = false;
    await e.change('a', { sets: b });
    await e.tryAgain();
    expect(e.row(e.phone, 'a').sets).toEqual(b);
    expect(e.writes).toEqual(['b {"note":"Slow down"}']);
  });

  it('a removed row is not saved again', async () => {
    const e = editor();
    e.broken = true;
    await e.change('a', { note: 'Slow down' });
    e.broken = false;
    e.page = { ...e.page, exercises: e.page.exercises.filter((x) => x.id !== 'a') };
    await e.tryAgain();
    expect(e.writes).toEqual([]);
    expect(e.failed.size).toBe(0);
  });

  it('after "Add exercise" and back, the page still shows the failed note, and Try again saves it', async () => {
    const e = editor();
    e.broken = true;
    await e.change('a', { note: 'Slow down' });
    e.broken = false;
    await e.change('b', { restSec: 60 });
    // The page reads the phone again; another part of the app changed row b meanwhile.
    e.row(e.phone, 'b').targetSets = 5;
    e.page = keepFailed(structuredClone(e.phone), e.page, e.failed);
    expect(e.row(e.page, 'a').note).toBe('Slow down');
    expect(e.row(e.page, 'b').targetSets).toBe(5);
    await e.tryAgain();
    expect(e.row(e.phone, 'a').note).toBe('Slow down');
  });

  it('negative: another routine never takes over a failed change', async () => {
    const e = editor();
    e.broken = true;
    await e.rename('Push day');
    const copy = { ...structuredClone(e.phone), id: 'r2', name: 'New routine (copy)' };
    expect(keepFailed(copy, e.page, e.failed).name).toBe('New routine (copy)');
  });
});

describe('F420: the buttons of the editor (source check)', () => {
  const src = readFileSync(join(__dirname, '..', '..', 'src/app/routines/[id].tsx'), 'utf8').replace(/\r\n/g, '\n');
  const at = src.indexOf('{isNew ? (');
  const block = src.slice(at, src.indexOf('<InlineError message={startError} />', at));
  it('a new routine: "Save routine" is above "Start routine", and both are off with no exercises', () => {
    const [forNew] = block.split(') : (');
    expect(at).toBeGreaterThan(0);
    expect(forNew.indexOf('routines-save-routine')).toBeGreaterThan(0);
    expect(forNew.indexOf('routines-save-routine')).toBeLessThan(forNew.indexOf('routines-start-routine'));
    expect(forNew.match(/ disabled=\{routine\.exercises\.length === 0\}/g)).toHaveLength(2);
  });
  it('a change that failed is told above "Save routine" too, with Try again (review, 23 Dec 2026)', () => {
    const [forNew, forOld] = block.split(') : (');
    expect(src).toContain("const saveErrorLine = saveError ? (");
    expect(forNew.indexOf('{saveErrorLine}')).toBeGreaterThan(0);
    expect(forNew.indexOf('{saveErrorLine}')).toBeLessThan(forNew.indexOf('routines-save-routine'));
    expect(forOld).not.toContain('{saveErrorLine}');
    expect(src.split('{saveErrorLine}')).toHaveLength(3);
  });
  it('still works: edit an existing routine: only "Start routine"', () => {
    const [, forOld] = block.split(') : (');
    expect(forOld).toContain('routines-start-routine');
    expect(forOld).not.toContain('routines-save-routine');
  });
});

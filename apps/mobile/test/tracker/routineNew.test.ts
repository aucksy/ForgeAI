/**
 * F420 (his test, 17 Dec 2026; R-1133): a new routine shows "Save routine" first, and a change that could not be saved
 * is never forgotten: "Save routine" stays and "Try again" saves what the page shows now.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import type { RoutineFull } from '@/tracker/db/folderRepo';
import type { RoutineExercisePatch } from '@/tracker/db/routineRepo';
import {
  forgetNewRoutine,
  forgetRow,
  inOrderOf,
  isNewRoutine,
  keepFailed,
  looksNew,
  markNewRoutine,
  openNote,
  retryWrites,
  rowKeys,
  saveNewRoutine,
  startRoutine,
  trackSave,
  unsavedKeys,
} from '@/tracker/lib/routineNew';
import { RoutineGoneError, goneWords } from '@/tracker/lib/routineGone';
import { cleanOpenMap, isFolderOpen } from '@/tracker/lib/workoutTab';

// For the one test that starts a workout in the real store: a phone with nothing saved.
vi.mock('@/db', () => ({
  getDb: () => ({
    runAsync: async () => undefined,
    getFirstAsync: async () => null,
    getAllAsync: async () => [],
    withTransactionAsync: async (fn: () => Promise<void>) => fn(),
  }),
  getMeta: async () => null,
  setMeta: async () => undefined,
}));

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
  function rig(opts: { fail?: boolean; away?: boolean; folder?: () => Promise<string | null> } = {}) {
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
        folder: opts.folder ?? (async () => 'mine'),
        inFront: () => !opts.away,
        openFolder: (folderId: string) => {
          calls.push(`open ${folderId}`);
        },
        leave: () => calls.push('leave'),
      },
    };
  }

  it('Save a new routine: notes, name, wait for the saves, then go back', async () => {
    const r = rig();
    expect(await saveNewRoutine(r.deps)).toBe('left');
    expect(r.calls).toEqual(['notes', 'name', 'wait', 'note saved', 'open mine', 'leave']);
  });

  it('The saved routine shows for a member with a plan: its folder is open, every other folder stays as it was', async () => {
    // What the Workout tab keeps: she shut "Old lifts" on another day and never touched the others.
    let kept: Record<string, boolean> = { old: false };
    const up = { folderId: 'plan', nextId: 'push' };
    const shown = (): string[] =>
      ['plan', 'old', 'mine', 'other'].filter((id) => isFolderOpen(kept, { id, following: id === 'plan' }, up, 4));
    expect(shown()).toEqual(['plan']);
    const r = rig();
    await saveNewRoutine({ ...r.deps, openFolder: (id: string) => void (kept = cleanOpenMap({ ...kept, [id]: true })) });
    expect(shown()).toEqual(['plan', 'mine']);
    expect(kept).toEqual({ old: false, mine: true });
  });

  it('negative: a save that fails, or a member on another page, opens no folder', async () => {
    for (const opts of [{ fail: true }, { away: true }]) {
      const r = rig(opts);
      await saveNewRoutine(r.deps);
      expect(r.calls.filter((c) => c.startsWith('open'))).toEqual([]);
    }
  });

  it('negative: the folder is not known, or cannot be read: the page still goes back, and no folder opens', async () => {
    const unread = async (): Promise<string | null> => {
      throw new Error('database is locked');
    };
    for (const folder of [async () => null, unread]) {
      const r = rig({ folder });
      expect(await saveNewRoutine(r.deps)).toBe('left');
      expect(r.calls).toEqual(['notes', 'name', 'wait', 'note saved', 'leave']);
    }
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

  it('a slow save, and the member went on to another page: nothing goes back, or that page would close (review 2)', async () => {
    const r = rig({ away: true });
    expect(await saveNewRoutine(r.deps)).toBe('stayed');
    expect(r.calls).toContain('note saved');
    expect(r.calls).not.toContain('leave');
  });
});

describe('R-1133: a slow "Start routine" never opens over the next page (review 3)', () => {
  /** `leaveAt`: the member goes to another page while this step runs. */
  function rig(opts: { leaveAt?: 'saves' | 'ask' | 'start'; answer?: 'none' | 'resume' | 'replaced' } = {}) {
    const calls: string[] = [];
    let front = true;
    const step = (name: string): Promise<void> =>
      new Promise((done) =>
        setTimeout(() => {
          calls.push(name);
          if (opts.leaveAt === name) front = false;
          done();
        }, 1),
      );
    return {
      calls,
      deps: {
        pending: () => [step('saves')],
        hydrate: async () => undefined,
        ask: async () => {
          await step('ask');
          return opts.answer ?? ('none' as const);
        },
        start: async (wanted: () => boolean) => {
          await step('start');
          if (!wanted()) return false;
          calls.push('workout made');
          return true;
        },
        inFront: () => front,
        show: () => void calls.push('show'),
      },
    };
  }

  it('the page is in front all the time: the saves, the question, the workout, then its page', async () => {
    const r = rig();
    expect(await startRoutine(r.deps)).toBe('left');
    expect(r.calls).toEqual(['saves', 'ask', 'start', 'workout made', 'show']);
  });
  it('she left while the save ran: no question, no workout, no page, and the button is free again', async () => {
    const r = rig({ leaveAt: 'saves' });
    expect(await startRoutine(r.deps)).toBe('stayed');
    expect(r.calls).toEqual(['saves']);
  });
  it('she left later, while the workout was made: none is made and left behind, and nothing opens', async () => {
    for (const leaveAt of ['ask', 'start'] as const) {
      const r = rig({ leaveAt });
      expect(await startRoutine(r.deps)).toBe('stayed');
      expect(r.calls).not.toContain('workout made');
      expect(r.calls).not.toContain('show');
    }
  });
  it('still works: "Resume" opens the open workout and makes no new one', async () => {
    const r = rig({ answer: 'resume' });
    expect(await startRoutine(r.deps)).toBe('left');
    expect(r.calls).toEqual(['saves', 'ask', 'show']);
  });
  it('the store makes no workout when the page is left while the routine is read', async () => {
    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    let front = true;
    const run = useActiveWorkout.getState().startFromPlanDay('r1', () => front);
    front = false;
    expect(await run).toBe(false);
    expect(useActiveWorkout.getState().active).toBe(false);
    expect(await useActiveWorkout.getState().startFromPlanDay('r1', () => true)).toBe(true);
    expect(useActiveWorkout.getState().active).toBe(true);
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
    writeOrder: async (ids: readonly string[]): Promise<void> => {
      e.writes.push(`order ${ids.join(' ')}`);
      if (e.broken) throw new Error('database is locked');
      e.phone = { ...e.phone, exercises: inOrderOf(e.phone.exercises, ids) };
    },
    /** "Move up" or "Move down": the new order is on the page at once, then saved. */
    move: (ids: readonly string[]): Promise<void> => {
      e.page = { ...e.page, exercises: inOrderOf(e.page.exercises, ids) };
      return trackSave(e.failed, ['order'], () => e.writeOrder(ids));
    },
    tryAgain: async (): Promise<void> => {
      e.writes = [];
      await Promise.all(
        retryWrites(e.failed, e.page).map((w) =>
          trackSave(e.failed, w.keys, () => ('order' in w ? e.writeOrder(w.order) : e.write(w.rowId, w.patch))),
        ),
      );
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
      folder: async () => 'mine',
      inFront: () => true,
      openFolder: () => calls.push('open'),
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

  it('a move that could not be saved holds "Save routine", and Try again saves the order on the page (review 3)', async () => {
    const e = editor();
    e.broken = true;
    const saves = [e.move(['b', 'a'])];
    const calls: string[] = [];
    const out = await saveNewRoutine({
      commitNotes: () => undefined,
      commitName: () => undefined,
      pending: () => saves,
      failed: () => e.failed.size > 0,
      folder: async () => 'mine',
      inFront: () => true,
      openFolder: () => calls.push('open'),
      leave: () => calls.push('leave'),
    });
    expect(out).toBe('stayed');
    expect(calls).toEqual([]);
    e.broken = false;
    await e.tryAgain();
    expect(e.writes).toEqual(['order b a']);
    expect(e.phone.exercises.map((x) => x.id)).toEqual(['b', 'a']);
    expect(e.failed.size).toBe(0);
  });

  it('after "Add exercise" and back, a move that is not saved stays on the page, with the new exercise at the end (review 3)', async () => {
    const e = editor();
    e.broken = true;
    await e.move(['b', 'a']);
    e.broken = false;
    const read = structuredClone(e.phone);
    read.exercises.push({ ...read.exercises[0], id: 'c' });
    expect(keepFailed(read, e.page, new Set()).exercises.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    e.page = keepFailed(read, e.page, e.failed);
    expect(e.page.exercises.map((x) => x.id)).toEqual(['b', 'a', 'c']);
    await e.tryAgain();
    expect(e.writes).toEqual(['order b a c']);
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

  it('a removed exercise takes its failed change along, and only its own (review 2)', async () => {
    const e = editor();
    e.broken = true;
    await e.change('a', { note: 'Slow down', restSec: 90 });
    await e.change('b', { note: 'Pause' });
    forgetRow(e.failed, 'a');
    expect([...e.failed]).toEqual(['b:note']);
    forgetRow(e.failed, 'b');
    expect(e.failed.size).toBe(0);
  });

  it('"Sets +" fails, then a set list with its count is saved: nothing is left to save (review 2)', async () => {
    const e = editor();
    e.broken = true;
    await e.change('a', { targetSets: 4 });
    await e.change('b', { targetSets: 5 });
    e.broken = false;
    await e.change('a', { sets: [{ type: 'warmup' }, { type: 'normal' }] });
    expect([...e.failed]).toEqual(['b:targetSets']);
  });

  it('negative: a set count that is saved never hides a set list that failed', async () => {
    const e = editor();
    e.broken = true;
    await e.change('a', { sets: [{ type: 'warmup' }] });
    e.broken = false;
    await e.change('a', { targetSets: 4 });
    expect([...e.failed]).toEqual(['a:sets']);
  });

  it('a save that runs while the page is read again keeps its value; when it fails, Try again saves the newest (review 2)', async () => {
    const e = editor();
    await e.change('a', { note: 'Old' });
    const keys = rowKeys('a', { note: 'New' });
    e.page = { ...e.page, exercises: e.page.exercises.map((x) => (x.id === 'a' ? { ...x, note: 'New' } : x)) };
    let fail = (): void => undefined;
    const run = trackSave(e.failed, keys, () => new Promise<void>((_, no) => (fail = () => no(new Error('database is locked')))));
    const saving = new Map([[run, keys]]);
    e.page = keepFailed(structuredClone(e.phone), e.page, unsavedKeys(e.failed, saving));
    expect(e.row(e.page, 'a').note).toBe('New');
    fail();
    await run;
    await e.tryAgain();
    expect(e.row(e.phone, 'a').note).toBe('New');
  });

  it('a typed note: saved when it differs from the row, trimmed; an emptied note is removed', () => {
    const r = editor().page;
    expect(openNote({ a: ' Slow down ' }, r, 'a')).toEqual({ note: 'Slow down' });
    expect(openNote({ a: '  ' }, r, 'a')).toBeNull();
    expect(openNote({}, r, 'a')).toBeNull();
    expect(openNote({ gone: 'Slow down' }, r, 'gone')).toBeNull();
    const noted = { ...r, exercises: r.exercises.map((x) => ({ ...x, note: 'Slow down' })) };
    expect(openNote({ a: 'Slow down ' }, noted, 'a')).toBeNull();
    expect(openNote({ a: '' }, noted, 'a')).toEqual({ note: null });
  });

  it('negative: another routine never takes over a failed change', async () => {
    const e = editor();
    e.broken = true;
    await e.rename('Push day');
    const copy = { ...structuredClone(e.phone), id: 'r2', name: 'New routine (copy)' };
    expect(keepFailed(copy, e.page, e.failed).name).toBe('New routine (copy)');
  });
});

describe('R-1133: the page itself uses these rules (source check, review 2)', () => {
  const src = readFileSync(join(__dirname, '..', '..', 'src/app/routines/[id].tsx'), 'utf8').replace(/\r\n/g, '\n');
  /** The page's text from `from` to the next `to`; both must be there. */
  const part = (from: string, to: string): string => {
    const at = src.indexOf(from);
    const end = src.indexOf(to, at + from.length);
    expect(at, from).toBeGreaterThan(-1);
    expect(end, to).toBeGreaterThan(-1);
    return src.slice(at, end);
  };
  const inOrder = (text: string, words: readonly string[]): void => {
    let at = -1;
    for (const w of words) {
      const next = text.indexOf(w, at + 1);
      expect(next, w).toBeGreaterThan(at);
      at = next;
    }
  };

  it('a second read keeps the failed changes and the ones being saved, before and after the read', () => {
    const read = part('const reload = useCallback(', '}, [id]);');
    inOrder(read, [
      'const unsavedBefore = unsavedKeys(failedKeys.current, pendingSaves.current);',
      'getRoutine(id)',
      'new Set([...unsavedBefore, ...unsavedKeys(failedKeys.current, pendingSaves.current)])',
      'keepFailed(r, routineRef.current, unsaved)',
      'setRoutine(shown)',
    ]);
    expect(part('const save = (', '\n  };')).toContain('pendingSaves.current.set(run, keys);');
  });

  it('"Try again" saves what the page shows, and is off while it runs, in both places of the line', () => {
    const retry = part('const retrySaves = ', '\n  };');
    inOrder(retry, ['retrying.current) return;', 'setRetryBusy(true);', 'retryWrites(failedKeys.current, shown)', 'await Promise.all(', 'finally', 'setRetryBusy(false);']);
    expect(part('const saveErrorLine = ', ') : null;')).toMatch(/label="Try again" disabled=\{retryBusy\} onPress=\{\(\) => void retrySaves\(\)\} testID="routines-save-try-again"/);
  });

  it('Start, Add exercise and Back save the typed notes and the name; Start waits for the saves', () => {
    expect(src).toContain('const commitNotes = (): void => Object.keys(notes).forEach(commitNote);');
    inOrder(part('const onStart = ', '\n  };'), ['commitNotes();', 'commitName();', 'startRoutine({', 'pending: () => [...pendingSaves.current.keys()],', 'startFromPlanDay(id, wanted)']);
    inOrder(part('label="Add exercise"', '/>'), ['commitNotes();', 'commitName();', 'router.push(']);
    inOrder(part('onBack={() => {', '}}'), ['commitNotes();', 'commitName();', 'goBack(router']);
  });

  it('a swipe or Android Back saves a typed note too', () => {
    inOrder(part('const pendingNotes = useRef(', '[id],'), ['openNote(pendingNotes.current, routineRef.current, rowId)', 'updateRoutineExercise(rowId, patch)']);
  });

  it('"Save routine" runs once, and goes back only while this page is in front', () => {
    const onSave = part('const onSaveNew = ', '\n  };');
    inOrder(onSave, ['runGuarded(', 'savingRoutine,', 'inFront: () => onPage.current && !starting.current,', "goBack(router, '/workout');", "=== 'left'", 'setSavingNew(false);']);
    expect(part("addListener('beforeRemove'", '[navigation]')).toContain('onPage.current = false;');
    inOrder(part('useFocusEffect(\n    useCallback(', '}, []),'), ['onPage.current = true;', 'return () => {', 'onPage.current = false;']);
    expect(part('const onStart = ', '\n  };').match(/onPage\.current = false;\n\s*showActiveWorkout\(router\);/g)).toHaveLength(1);
    expect(part('label="Add exercise"', '/>')).toContain('testID="routines-add-exercise"');
    expect(part('label="Add exercise"', '/>')).toMatch(/onPage\.current = false;\n\s*router\.push\(/);
    expect(part('onBack={() => {', '}}')).toMatch(/onPage\.current = false;\n\s*goBack\(/);
  });

  it('"Start routine" stops when this page is not in front, and then its lock goes (review 3)', () => {
    inOrder(part('const onStart = ', '\n  };'), ['starting,', 'await startRoutine({', 'inFront: () => onPage.current,', "if (outcome === 'left') return 'left' as const;", 'return undefined;']);
  });

  it('"Move up" and "Move down" are saved like every other change (review 3)', () => {
    const move = part('const onMove = ', '\n  };');
    inOrder(move, ['changeRoutine(', "save(['order'], () => reorderRoutineExercises(id, ids));"]);
    expect(move).not.toContain('reload()');
    expect(part('const retrySaves = ', '\n  };')).toContain('reorderRoutineExercises(shown.id, w.order)');
  });

  it('"Save routine" opens the folder that holds the routine, the way the Workout tab keeps it', () => {
    inOrder(part('const onSaveNew = ', '\n  };'), [
      'folder: async () => (await folderOfRoutine(id))?.id ?? null,',
      'openFolder: (folderId) => useFolderOpen.getState().setOpen(folderId, true),',
      'leave: () => {',
    ]);
    expect(src.match(/setOpen\(/g)).toHaveLength(1);
  });

  it('"Duplicate routine" saves the typed notes and the name before the copy is made', () => {
    inOrder(part('const onDuplicateTo = ', '\n  };'), ['commitNotes();', 'commitName();', 'duplicateRoutineTo(id, folderId)']);
  });

  it('a removed exercise drops its failed change and the line is read again', () => {
    inOrder(part('const onRemove = ', '\n  };'), ['removeRoutineExercise(peId)', 'forgetRow(failedKeys.current, peId);', 'showUnsaved();', '.catch(']);
  });
});

describe('R-1136: a new version of the gym plan took the exercise away while the routine is open', () => {
  it('its change leaves nothing to try again, and the member is told', async () => {
    const failed = new Set(['a:targetSets', 'b:note']);
    const told: RoutineGoneError[] = [];
    await trackSave(failed, ['a:targetSets'], () => Promise.reject(new RoutineGoneError('exercise', 'a')), (e) => told.push(e));
    expect([[...failed], told.map((e) => [e.what, e.id])]).toEqual([['b:note'], [['exercise', 'a']]]);
  });
  it('negative: a save that failed for another reason stays to try again, and nobody is told that it is gone', async () => {
    const failed = new Set<string>();
    let told = 0;
    await trackSave(failed, ['a:targetSets'], () => Promise.reject(new Error('database is locked')), () => (told += 1));
    expect([[...failed], told]).toEqual([['a:targetSets'], 0]);
  });
  it('the words: with the name, without it, after leaving the page, and for a whole routine', () => {
    const why = 'This routine changed while you had it open, and';
    const next = 'You now see the newest version. To put the exercise back, tap "Add exercise".';
    expect(goneWords('exercise', 'Barbell Squat', true)).toEqual({ title: 'Your last change was not saved', body: `${why} Barbell Squat is no longer in it. ${next}` });
    expect(goneWords('exercise', null, true).body).toBe(`${why} that exercise is no longer in it. ${next}`);
    expect(goneWords('exercise', 'Barbell Squat', false).body).toBe(`${why} Barbell Squat is no longer in it.`);
    expect(goneWords('routine', null, true).body).toBe('This routine was removed while you had it open.');
  });
  it('the page: every save, the open note, the open name and a swap tell it; a routine that the member deleted does not', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'src', 'app', 'routines', '[id].tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(src).toContain('trackSave(failedKeys.current, keys, job, onGone)');
    expect(src).toContain('updateRoutine(id, { name: trimmed }).catch(tellGone);');
    expect(src).toContain('if (!tellGone(e)) console.warn(');
    expect(src).toContain('if (e instanceof RoutineGoneError) return onGone(e);');
    expect(src).toContain('if (deletedHere.current) return;');
    expect(src).toMatch(/deletedHere\.current = true;\n\s+void deleteRoutine\(id\)/);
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

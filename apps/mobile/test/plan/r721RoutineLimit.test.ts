/**
 * R-721: the 4-routine limit on Basic (docs/designs/R-721.md sections 2B, 4 and 6).
 * - The count: routines in folders that did not come from a gym (the backup's own test: settings carry "fromGym";
 *   a gym folder the gym removed still carries it).
 * - "Adding": counted by the folder a routine LANDS in (a new or duplicated routine in a gym folder adds 0; a
 *   routine moved out of a gym folder into the member's own adds 1; an import into the same folder adds only what
 *   it grew by).
 * - The family walk: every file in src that calls a routine-making function also uses the pop-up helper (or is on
 *   the short named list: the repos and services that pass the error up, the gym sync and the restore).
 * Tests first (G3): it.fails until the build; new names are read through dynamic imports.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const SRC = join(__dirname, '..', '..', 'src');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.d\.ts$/.test(name)) out.push(p);
  }
  return out;
}

/** Every function that adds routines a member owns (section 2B, items 1-13). */
const MAKERS = [
  'createRoutine',
  'duplicateRoutine',
  'duplicateRoutineTo',
  'createRoutineFromWorkout',
  'saveFirstRoutine',
  'addProgram',
  'saveBuiltPlan',
  'pickAndImportRoutineFile',
  'importRoutineFile',
  'saveImportedRoutines',
  'saveLinkedRoutines',
  'moveRoutine',
  'createFolderWithRoutines',
  'saveImportedFolder',
  'refillOrCreate',
  'saveAppFolder',
  'saveLinkFolder',
  'refillFolder',
];
const CALLS = new RegExp(`\\b(${MAKERS.join('|')})\\(`);
/** A screen or tool that stops before writing, or shows the pop-up when the store refuses. */
const GUARD = /\b(roomForRoutines|showIfRoutineLimit|isRoutineLimitError)\b/;

/**
 * Files that call a maker but are not where a member starts it: the store (which refuses), the services that pass
 * the refusal up to the screen, the gym's own plans and workout of the day (never limited), the restore (never
 * limited), and the limit itself.
 */
const NAMED = new Set(
  [
    'tracker/db/routineRepo.ts',
    'tracker/db/folderRepo.ts',
    'tracker/services/routineMerge.ts',
    'tracker/services/routineImport.ts',
    'tracker/services/plansService.ts',
    'tracker/services/firstRoutineGuide.ts',
    'tracker/services/saveFirstRoutine.ts',
    'tracker/services/routineShare.ts',
    'tracker/services/gymPlansSync.ts',
    'tracker/services/gymWodSync.ts',
    'cloud/copyLocal.ts',
    'backup/backupRestore.ts',
    'plan/routineLimit.ts',
  ].map((p) => p.split('/').join(sep)),
);

describe('R-721 the routine count and what counts as adding', () => {
  it.fails('a folder from the gym never counts (a gym folder the gym removed neither)', async () => {
    const L: Any = await import('@/plan/routineLimit');
    expect(L.isGymFolder('{"fromGym":{"gymId":"g1","planId":"p1"}}')).toBe(true);
    expect(L.isGymFolder('{"fromGym":{"gymId":"g1","gone":true}}')).toBe(true);
    expect(L.isGymFolder(null)).toBe(false);
    expect(L.isGymFolder('')).toBe(false);
    expect(L.isGymFolder('{}')).toBe(false);
    expect(L.isGymFolder('{"source":"hevy"}')).toBe(false);
  });

  it.fails('adding is counted by the folder a routine lands in', async () => {
    const L: Any = await import('@/plan/routineLimit');
    expect(L.routinesAdded({ kind: 'new', into: 'own' })).toBe(1);
    expect(L.routinesAdded({ kind: 'new', into: 'gym' })).toBe(0);
    expect(L.routinesAdded({ kind: 'folder', routines: 5 })).toBe(5);
    expect(L.routinesAdded({ kind: 'folder', routines: 0 })).toBe(0);
    expect(L.routinesAdded({ kind: 'update', before: 3, after: 5 })).toBe(2);
    expect(L.routinesAdded({ kind: 'update', before: 5, after: 3 })).toBe(0);
    expect(L.routinesAdded({ kind: 'move', from: 'gym', to: 'own' })).toBe(1);
    expect(L.routinesAdded({ kind: 'move', from: 'own', to: 'gym' })).toBe(0);
    expect(L.routinesAdded({ kind: 'move', from: 'own', to: 'own' })).toBe(0);
    expect(L.routinesAdded({ kind: 'move', from: 'gym', to: 'gym' })).toBe(0);
  });

  it.fails('the store refuses with a named error the screens can recognise', async () => {
    const L: Any = await import('@/plan/routineLimit');
    const e = new L.RoutineLimitError(4, 1);
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe('RoutineLimitError');
    expect([e.have, e.adding]).toEqual([4, 1]);
    expect(L.isRoutineLimitError(e)).toBe(true);
    expect(L.isRoutineLimitError(new Error('x'))).toBe(false);
    expect(L.isRoutineLimitError(null)).toBe(false);
  });
});

describe('R-721 the family: every way to make a routine respects the limit', () => {
  it.fails('every file that calls a routine-making function uses the pop-up helper, or is on the named list', () => {
    const missing: string[] = [];
    for (const file of walk(SRC)) {
      const rel = relative(SRC, file);
      if (NAMED.has(rel)) continue;
      const text = readFileSync(file, 'utf8');
      if (CALLS.test(text) && !GUARD.test(text)) missing.push(rel);
    }
    expect(missing).toEqual([]);
    // The walk must see the screens it is about (a renamed folder would make it pass with nothing checked).
    expect(read('tracker/components/WorkoutRoutines.tsx')).toMatch(CALLS);
  });

  it.fails('the store itself refuses (a path nobody remembered cannot slip past)', () => {
    expect(read('tracker/db/routineRepo.ts')).toMatch(/RoutineLimitError/);
    expect(read('tracker/db/folderRepo.ts')).toMatch(/RoutineLimitError/);
  });

  it.fails('the coach tool says it could not make the routine (never that it did)', () => {
    expect(read('ai/tools.ts')).toMatch(/isRoutineLimitError/);
  });

  it('the gym sync, workout of the day and restore never ask about the limit (holds today)', () => {
    for (const p of ['tracker/services/gymPlansSync.ts', 'tracker/services/gymWodSync.ts', 'cloud/copyLocal.ts', 'backup/backupRestore.ts']) {
      expect([p, GUARD.test(read(p))]).toEqual([p, false]);
    }
  });
});

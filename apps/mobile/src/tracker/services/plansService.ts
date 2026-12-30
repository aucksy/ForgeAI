/**
 * Folders from a ready program, the plan builder or a shared file — Phase 4. Each becomes a
 * routine folder in one transaction; "follow" makes it the plan "Today" comes from.
 */
import { eraseMark } from '@/db/eraseMark';
import type { PlanDayFull } from '@/db/repos/planRepo';
import { getProfile } from '@/db/repos/userRepo';
import { todayISO } from '@/lib/date';
import { exerciseQuestionFor, type ExerciseQuestion } from '@/plan/exerciseLimit';
import { refuseIfOverUnqueued, routinesAdded } from '@/plan/routineLimit';

import { catalogEntryByName } from '../catalog/exerciseCatalog';
import { coarseOf, type MuscleMap } from '../catalog/muscles';
import { createCustomExercise } from '../db/customExercise';
import { getTrackerExercisesByIds } from '../db/exerciseInfo';
import { getHiddenExerciseIds } from '../db/exerciseManage';
import {
  createFolderWithRoutines,
  exerciseIdsByName,
  exerciseIdsForKeys,
  fileFolder,
  folderOfRoutine,
  followedFolder,
  followFolder,
  programFolder,
  setFolderSettings,
  type Folder,
  type FolderSettings,
  type NewRoutine,
  type RoutineFull,
} from '../db/folderRepo';
import { rangeForRow, type RepRangeChoice } from '../engine/repRanges';
import type { BuilderInput, BuiltPlan, Level } from '../plans/builder';
import { PLAN_EQUIPMENT, SORE_AREAS, type FitContext, type PlanEquipment, type SoreArea } from '../plans/fit';
import { EASY_EVERY } from '../plans/easyWeek';
import { programByKey, programRoutines, type ProgramEquipment } from '../plans/programs';
import { fileFingerprint, makeRoutineFile, type RoutineFile, type SharedRoutine } from '../plans/routineFile';
import { saveImportedFolder } from './routineMerge';

const easySchedule = (on: boolean): FolderSettings['easy'] => (on ? { every: EASY_EVERY, base: 0 } : null);

/** Routines of library keys → rows with the member's exercise ids (unknown keys left out). */
async function withIds(routines: readonly { name: string; dayType: NewRoutine['dayType']; exercises: { key: string; sets: number; repMin: number; repMax: number }[] }[]): Promise<NewRoutine[]> {
  const ids = await exerciseIdsForKeys(routines.flatMap((r) => r.exercises.map((x) => x.key)));
  return routines.map((r) => ({
    name: r.name,
    dayType: r.dayType,
    exercises: r.exercises.flatMap((x) => {
      const exerciseId = ids.get(x.key);
      return exerciseId ? [{ exerciseId, sets: x.sets, repMin: x.repMin, repMax: x.repMax }] : [];
    }),
  }));
}

/**
 * RP-18: what to do when the folder is already in the member's routines — "update" rewrites that
 * folder in place (its routines keep their ids; followed when asked), "copy" adds a second one.
 */
export type ExistingChoice = 'update' | 'copy';

/** RP-18: the folder this program was added as before, or null. */
export function existingProgramFolder(key: string): Promise<Omit<Folder, 'routines'> | null> {
  return programFolder(key);
}

/**
 * Add a ready program as a folder; returns its id. Already in the routines (RP-18): updated in
 * place unless the member chose to add a copy — the same program never silently makes two
 * folders.
 */
export async function addProgram(key: string, opts: { follow: boolean; easyWeeks: boolean; existing?: ExistingChoice }): Promise<string> {
  const p = programByKey(key);
  if (!p) throw new Error('That program is not in this version of MettleUp.');
  const routines = await withIds(programRoutines(p));
  // RP-06: the plan remembers its days a week (3 for a 3-day program of 2 routines).
  const settings: FolderSettings = { program: p.key, easy: easySchedule(opts.easyWeeks), daysPerWeek: p.daysPerWeek };
  const before = opts.existing === 'copy' ? null : await programFolder(p.key);
  if (before) {
    // 16 Oct 2026 audit (C3-21): already in his routines — following it ONLY follows it (and sets
    // the easy-week switch). Refilling it from the program's stock rows wiped every change he had
    // made to its routines (sets, swaps, notes, added exercises) with no warning.
    // An easy-week rhythm already running keeps its count.
    const easy = opts.easyWeeks ? (before.settings.easy ?? settings.easy) : null;
    await setFolderSettings(before.id, { ...before.settings, easy });
    if (opts.follow && !before.following) await followFolder(before.id, todayISO());
    return before.id;
  }
  return createFolderWithRoutines(opts.existing === 'copy' ? `${p.name} (copy)` : p.name, routines, {
    source: 'program',
    settings,
    follow: opts.follow,
    todayISO: todayISO(),
  });
}

/** Save what the plan builder made as a folder (followed: it is the member's plan). */
export async function saveBuiltPlan(plan: BuiltPlan, input: BuilderInput, opts: { follow: boolean; easyWeeks: boolean }): Promise<string> {
  const routines = await withIds(plan.routines);
  return createFolderWithRoutines(plan.name, routines, {
    source: 'builder',
    settings: { builder: { ...input }, easy: easySchedule(opts.easyWeeks), daysPerWeek: Math.max(1, Math.min(7, Math.round(input.days))) },
    follow: opts.follow,
    todayISO: todayISO(),
  });
}

/**
 * The routines as a share file / text: names, library keys, sets, rep ranges, main muscles. `choice`: the "Rep range"
 * setting, for the text. The file keeps the routine's own ranges: the phone that opens it has its own setting.
 */
export async function sharedRoutinesOf(routines: readonly (PlanDayFull | RoutineFull)[], choice: RepRangeChoice = 'goal'): Promise<SharedRoutine[]> {
  const infos = await getTrackerExercisesByIds(routines.flatMap((r) => r.exercises.map((pe) => pe.exerciseId)));
  // R-1303: the text says the ranges of the routine's page (routines/view). A timed hold has none; its row stays.
  const rangeOf = (pe: (PlanDayFull | RoutineFull)['exercises'][number]) =>
    infos.get(pe.exerciseId)?.logType === 'time' ? pe : rangeForRow(pe, pe.exercise, choice);
  return routines.map((r) => ({
    name: r.name,
    dayType: r.dayType,
    exercises: r.exercises.map((pe) => {
      const info = infos.get(pe.exerciseId);
      return {
        name: pe.exercise.name,
        catalogKey: info?.catalogKey ?? null,
        logType: info?.logType ?? 'weight_reps',
        sets: pe.targetSets,
        repMin: rangeOf(pe).repRangeMin,
        repMax: rangeOf(pe).repRangeMax,
        primary: info ? [...info.muscles.primary] : [],
        // RP-19: the routine's set types, rest, superset and note travel with it.
        ...('sets' in pe && pe.sets ? { setList: pe.sets } : {}),
        ...('restSec' in pe && pe.restSec != null ? { restSec: pe.restSec } : {}),
        ...('supersetGroup' in pe && pe.supersetGroup != null ? { supersetGroup: pe.supersetGroup } : {}),
        ...('note' in pe && pe.note ? { note: pe.note } : {}),
      };
    }),
  }));
}

export async function routineFileOf(folder: string | null, routines: readonly (PlanDayFull | RoutineFull)[]): Promise<RoutineFile> {
  return makeRoutineFile(folder, await sharedRoutinesOf(routines));
}

/** A ready program's kit as the builder's equipment (home programs assume a pull-up bar). */
const PROGRAM_KIT: Record<ProgramEquipment, PlanEquipment> = { gym: 'gym', dumbbells: 'dumbbells_bench', home: 'bar' };

/** The catalogue keys of the exercises the member hid. A failed read: none, with a log line. */
export async function hiddenKeys(): Promise<string[]> {
  try {
    const ids = [...(await getHiddenExerciseIds())];
    if (ids.length === 0) return [];
    return [...(await getTrackerExercisesByIds(ids)).values()].flatMap((x) => (x.catalogKey ? [x.catalogKey] : []));
  } catch (e) {
    console.warn('[ForgeErr] swap: the hidden exercises could not be read', e);
    return [];
  }
}

/**
 * What a swap must respect for a routine (or, with no routine, the plan the member follows):
 * the equipment, sore areas and "never" list from the plan builder's answers when the folder
 * came from it, a ready program's own kit, else a full gym and nothing to avoid; the level
 * from the profile. R-1143: an exercise the member hid is always on the "never" list (swaps, Quick
 * workout and the muscle tips all ask here).
 */
export async function swapContextFor(dayId: string | null): Promise<{ level: Level } & FitContext> {
  const [folder, profile, hidden] = await Promise.all([
    (dayId ? folderOfRoutine(dayId) : followedFolder()).catch(() => null),
    getProfile().catch(() => null),
    hiddenKeys(),
  ]);
  const b = folder?.settings.builder ?? {};
  const program = programByKey(folder?.settings.program);
  const equipment = PLAN_EQUIPMENT.includes(b.equipment as PlanEquipment)
    ? (b.equipment as PlanEquipment)
    : program
      ? PROGRAM_KIT[program.equipment]
      : 'gym';
  const sore = Array.isArray(b.sore) ? (b.sore as unknown[]).filter((a): a is SoreArea => SORE_AREAS.includes(a as SoreArea)) : [];
  const avoid = Array.isArray(b.avoid) ? (b.avoid as unknown[]).filter((k): k is string => typeof k === 'string') : [];
  return { level: profile?.experience ?? 'intermediate', equipment, sore, avoid: [...avoid, ...hidden.filter((k) => !avoid.includes(k))] };
}

export interface ImportResult {
  folderId: string;
  /** Exercises the member did not have, added as their own. */
  added: string[];
  /** Exercises that could not be added (no muscles in the file). */
  skipped: string[];
  /** RP-18: the file was imported before and that folder was updated (no second folder). */
  updated?: boolean;
  /** C3-22: routines whose changes by the member were kept over the file's (updated only). */
  keptEdits?: string[];
  /** R-729: new exercises left out (over Basic's 7 of the member's own, after the member said "Add routines"). */
  overLimit?: string[];
}

/** RP-18: the folder this file was imported into before, or null. */
export function existingFileFolder(file: RoutineFile): Promise<Omit<Folder, 'routines'> | null> {
  return fileFolder(fileFingerprint(file));
}

/**
 * Import a shared file as a new folder. Each exercise lands on the member's library exercise
 * with the same library key, else the same name; one only the sender had is added as the
 * member's own (its name, how it is logged and its main muscles come with the file).
 *
 * R-729 (F293, 30 Nov 2026): the member's own file obeys Basic's limits like typing it by hand. First a NEW folder
 * past Basic's 4 routines is refused (RoutineLimitError, R-721), before any exercise is made. Then, when its new
 * exercises would pass Basic's 7, `askExercises` is asked BEFORE anything is written: false ("Not now") = nothing
 * added and null returned; true ("Add routines") = the routines with the new exercises that fit (file order), the
 * rest left out and named in `overLimit`. No `askExercises` = make what fits. Plus and the iPhone are never asked.
 */
export async function importRoutineFile(file: RoutineFile, opts?: { existing?: ExistingChoice }): Promise<ImportResult>;
export async function importRoutineFile(
  file: RoutineFile,
  opts: { existing?: ExistingChoice; askExercises: (q: ExerciseQuestion) => Promise<boolean> },
): Promise<ImportResult | null>;
export async function importRoutineFile(
  file: RoutineFile,
  opts: { existing?: ExistingChoice; askExercises?: (q: ExerciseQuestion) => Promise<boolean> } = {},
): Promise<ImportResult | null> {
  // RP-18: the same file again updates the folder it made (unless the member asked for a copy).
  const fromFile = fileFingerprint(file);
  const before = opts.existing === 'copy' ? null : await fileFolder(fromFile);
  // R-721: a new folder is judged before anything is made (a file updating its own folder is judged at its save).
  if (!before) await refuseIfOverUnqueued(routinesAdded({ kind: 'folder', routines: file.routines.length }));
  const question = await exerciseQuestionFor(await newSharedExercises(file));
  if (question && opts.askExercises && !(await opts.askExercises(question))) return null;
  const { routines, added, skipped, overLimit } = await resolveSharedRoutines(file, question ? { max: question.room } : {});
  const name = file.folder ?? (file.routines.length === 1 ? file.routines[0].name : 'Shared routines');
  // 16 Oct 2026 audit (C3-22): saved the way a Hevy link is (`saveImportedFolder`) — what was
  // copied is remembered per row, so opening the same file again merges: a row he changed keeps
  // his version, a row he deleted stays deleted, his own added rows stay; only rows still exactly
  // as imported take the file's values. Refilling wiped every edit.
  const saved = await saveImportedFolder(before, before ? before.name : opts.existing === 'copy' ? `${name} (copy)` : name, routines, { fromFile }, {
    follow: false,
    todayISO: todayISO(),
  });
  const over = overLimit.length > 0 ? { overLimit } : {};
  return before
    ? { folderId: saved.folderId, added, skipped, updated: true, keptEdits: saved.keptEdits, ...over }
    : { folderId: saved.folderId, added, skipped, ...over };
}

type SharedExercise = SharedRoutine['exercises'][number];

/**
 * How a file's exercises find the member's rows, without making any: by catalogue key, then by library name (or one
 * of its link names), then by the member's own name. null = not on this phone.
 */
async function sharedLookup(all: readonly SharedExercise[]): Promise<(e: SharedExercise) => string | null> {
  const byKey = await exerciseIdsForKeys(all.flatMap((e) => (e.catalogKey ? [e.catalogKey] : [])));
  // A name that is a library name (or one of its link names) lands on that library exercise.
  const libKeys = all.flatMap((e) => (byKey.has(e.catalogKey ?? '') ? [] : [catalogEntryByName(e.name)?.key ?? null])).filter((k): k is string => !!k);
  for (const [k, v] of await exerciseIdsForKeys(libKeys)) byKey.set(k, v);
  const byName = await exerciseIdsByName(all.map((e) => e.name));
  return (e) => {
    if (e.catalogKey && byKey.has(e.catalogKey)) return byKey.get(e.catalogKey)!;
    const lib = catalogEntryByName(e.name);
    if (lib && byKey.has(lib.key)) return byKey.get(lib.key)!;
    return byName.get(e.name) ?? null;
  };
}

/** R-729: the exercises a file would add as the member's own, in file order, once each (none made here). */
async function newSharedExercises(file: Pick<RoutineFile, 'routines'>): Promise<string[]> {
  const all = file.routines.flatMap((r) => r.exercises);
  const found = await sharedLookup(all);
  const seen = new Set<string>();
  const names: string[] = [];
  for (const e of all) {
    const norm = e.name.trim().toLowerCase();
    if (seen.has(norm) || found(e) != null || e.primary.length === 0) continue;
    seen.add(norm);
    names.push(e.name);
  }
  return names;
}

/**
 * A routine file's routines as this phone's routines: each exercise found by catalogue key, then by
 * library name, then by the member's own name, else made as a custom exercise (needs its muscles;
 * else skipped). Shared by the file import and the gym's plans (OWNER-INBOX #6).
 *
 * R-729 (F293, 30 Nov 2026): `max` = make at most this many new exercises (the member's own file, after they said
 * "Add routines"); the rest are left out of the routines and named in `overLimit`, in file order. The gym's plan and
 * workout of the day pass no `max` and open whole (R-702 18c kept): a gym routine's exercises never count toward the
 * 7 (src/plan/exerciseLimit.ts). Locked by test/plan/r729ExerciseLimit.test.ts and test/library/r702-plans-at-limit.test.ts.
 */
export async function resolveSharedRoutines(
  file: Pick<RoutineFile, 'routines'>,
  opts: { max?: number } = {},
): Promise<{ routines: NewRoutine[]; added: string[]; skipped: string[]; overLimit: string[] }> {
  const mark = eraseMark(); // R-1132: an erase from here on: no exercise is made after it
  const found = await sharedLookup(file.routines.flatMap((r) => r.exercises));
  const added: string[] = [];
  const skipped: string[] = [];
  const overLimit: string[] = [];
  const left = new Set<string>();
  const made = new Map<string, string>();

  const idFor = async (e: SharedExercise): Promise<string | null> => {
    const have = found(e);
    if (have) return have;
    const norm = e.name.trim().toLowerCase();
    if (made.has(norm)) return made.get(norm)!;
    if (e.primary.length === 0) {
      if (!skipped.includes(e.name)) skipped.push(e.name);
      return null;
    }
    if (left.has(norm)) return null;
    if (opts.max != null && added.length >= opts.max) {
      left.add(norm);
      overLimit.push(e.name);
      return null;
    }
    const muscles: MuscleMap = { primary: [...e.primary], secondary: [] };
    const id = await createCustomExercise(
      {
        name: e.name,
        logType: e.logType,
        muscles,
        equipment: e.logType === 'reps' || e.logType === 'time' ? 'bodyweight' : 'other',
        isCompound: coarseOf(muscles) !== 'biceps' && coarseOf(muscles) !== 'triceps' && coarseOf(muscles) !== 'forearms',
        incrementKg: 2.5,
        countsBodyweight: false,
      },
      { uri: null, type: null },
      mark,
    );
    made.set(norm, id);
    added.push(e.name);
    return id;
  };

  const routines: NewRoutine[] = [];
  for (const r of file.routines) {
    const exercises: NewRoutine['exercises'] = [];
    for (const e of r.exercises) {
      const exerciseId = await idFor(e);
      if (exerciseId) {
        exercises.push({
          exerciseId,
          sets: e.sets,
          repMin: e.repMin,
          repMax: e.repMax,
          setList: e.setList ?? null,
          restSec: e.restSec ?? null,
          supersetGroup: e.supersetGroup ?? null,
          note: e.note ?? null,
        });
      }
    }
    routines.push({ name: r.name, dayType: r.dayType, exercises });
  }
  return { routines, added, skipped, overLimit };
}

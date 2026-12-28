/**
 * F649 (R-1406) "Make my plan": what the card and its questions start from, and the two small writes and reads around
 * the plan's own save (plansService.saveBuiltPlan). The rules are in lib/makePlan.ts.
 */
import { updateProfile } from '@/db/queuedWrites';
import { getProfile } from '@/db/repos/userRepo';
import { markStraightInNote, readStraightInMark } from '@/onboarding/straightInNote';
import type { Goal } from '@/types/models';

import { listFolders } from '../db/folderRepo';
import { goalWasPickedForMember } from '../lib/makePlan';
import type { Level } from '../plans/builder';

export interface MakePlanStart {
  goal: Goal | null;
  level: Level | null;
  /** Goal and experience are asked too: the app picked both, or the Profile cannot be read. */
  askGoal: boolean;
}

/** The Profile or the mark could not be read: ask all 4 questions. */
export const MAKE_PLAN_START_FAILED: MakePlanStart = { goal: null, level: null, askGoal: true };

/** Throws when the Profile or the mark cannot be read (the caller reports it and takes MAKE_PLAN_START_FAILED). */
export async function readMakePlanStart(): Promise<MakePlanStart> {
  const [profile, mark] = await Promise.all([getProfile(), readStraightInMark()]);
  const { goal, experience: level } = profile;
  return { goal, level, askGoal: goalWasPickedForMember({ mark, goal, level }) };
}

/** The asked goal and experience go into the Profile, then the mark says that they were asked (never the other way round). */
export async function keepAskedAnswers(a: { goal: Goal; level: Level }): Promise<void> {
  await updateProfile({ goal: a.goal, experience: a.level });
  await markStraightInNote('asked');
}

/** The first routine of a folder that was just saved. Throws when there is none. */
export async function firstRoutineOf(folderId: string): Promise<string> {
  const first = (await listFolders()).find((f) => f.id === folderId)?.routines[0];
  if (!first) throw new Error('make my plan: the saved plan has no routine');
  return first.id;
}

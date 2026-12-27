/**
 * OWNER-INBOX #6: what the gym's plans mean for the folders on the phone — PURE (the saving is
 * services/gymPlansSync.ts). The member's own folders are never touched.
 */
import type { GymPlan } from '@/shop/gymPlans';

import type { FolderSettings, FromGym } from '../db/folderRepo';

export interface FolderLite {
  id: string;
  name: string;
  settings: FolderSettings;
}

export type GymSyncStep<F extends FolderLite = FolderLite> = { kind: 'save'; plan: GymPlan; before: F | null } | { kind: 'gone'; folder: F; from: FromGym };

/**
 * F151: the plan id of the folder "Workouts of the day" (services/gymWodSync.ts). It is from the gym but is
 * not one of its plans, so the plans' sync never relabels or updates it.
 */
export const WOD_PLAN_ID = 'gym-wod';

/** The key a plan is remembered by on this phone ("this gym sent it once"). PURE. */
export function gymPlanKey(gymId: string, planId: string): string {
  return `${gymId}:${planId}`;
}

/**
 * R-1136: the print of a plan's routines (FNV-1a, 32 bit, and the length of the text). It says if a plan that the
 * member deleted changed since. Not the version: the gym's version also goes up when the trainer only gives the plan to
 * one more member. PURE.
 */
export function planPrint(plan: GymPlan): string {
  const text = JSON.stringify(plan.file.routines);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${h.toString(16).padStart(8, '0')}-${text.length}`;
}

/** The print kept for this plan in the known list ('<gym>:<plan>#<print>'), or null. PURE. */
export function printOf(known: ReadonlySet<string>, key: string): string | null {
  for (const k of known) {
    if (!k.startsWith(`${key}#`)) continue;
    const print = k.slice(key.length + 1);
    if (/^[0-9a-f]{8}-\d+$/.test(print)) return print;
  }
  return null;
}

/** The known list with this print of the plan, and no older one. PURE. */
export function withPrint(known: ReadonlySet<string>, key: string, print: string): Set<string> {
  const out = new Set(known);
  for (let old = printOf(out, key); old !== null; old = printOf(out, key)) out.delete(`${key}#${old}`);
  out.add(`${key}#${print}`);
  return out;
}

/** The plan's name as a folder keeps it. PURE. */
export function planTitle(plan: Pick<GymPlan, 'name'>): string {
  return plan.name.trim();
}

/**
 * R-1277: the name of the plan's folder after this version. The folder still has the name that the gym gave it: the gym's
 * name of now. Any other name is the member's own and stays, and so does a folder of an app that did not keep the gym's
 * name (nobody can know who gave it). PURE.
 */
export function folderNameFor(before: FolderLite | null, plan: Pick<GymPlan, 'name'>): string {
  if (!before) return planTitle(plan);
  return before.name === before.settings.fromGym?.planName ? planTitle(plan) : before.name;
}

/**
 * R-1277: the folders of this gym that an app of before saved (no planName), in the plan's version of now and with the
 * plan's name: that name came from the gym, so the next rename may reach them. PURE.
 */
export function namesToRemember(gymId: string, plans: readonly GymPlan[], folders: readonly FolderLite[]): { folderId: string; planName: string }[] {
  return folders.flatMap((f) => {
    const from = f.settings.fromGym;
    if (!from || from.gymId !== gymId || from.gone || from.planName !== undefined) return [];
    const plan = plans.find((p) => p.id === from.planId && p.version === from.version);
    return plan && planTitle(plan) !== '' && f.name === planTitle(plan) ? [{ folderId: f.id, planName: planTitle(plan) }] : [];
  });
}

/**
 * What to do with this gym's plans and the folders already on the phone. PURE.
 * Release review fixes: `known` holds the plans this phone already made a folder for; one whose
 * folder is gone now was deleted by the member. R-1136: it comes back only after a tap on the pop-up
 * of its change (`tapped`), and at most one plan at a time: the pop-up does not say which plan it
 * means, so it is the plan that the gym changed most recently. A folder from another gym
 * (the member switched gyms) is relabelled "No longer sent", as it gets no more updates.
 */
export function gymSyncSteps<F extends FolderLite>(
  gymId: string,
  plans: readonly GymPlan[],
  folders: readonly F[],
  known: ReadonlySet<string> = new Set(),
  tapped = false,
): GymSyncStep<F>[] {
  const mine = folders.filter((f) => f.settings.fromGym?.gymId === gymId && f.settings.fromGym.planId !== WOD_PLAN_ID);
  const steps: GymSyncStep<F>[] = [];
  // `version` is one counter for the whole gym: the highest one is the newest change.
  const newest = plans.reduce<GymPlan | null>((top, p) => (top === null || p.version > top.version ? p : top), null);
  for (const plan of plans) {
    const before = mine.find((f) => f.settings.fromGym?.planId === plan.id) ?? null;
    const key = gymPlanKey(gymId, plan.id);
    if (!before && known.has(key)) {
      const deleted = printOf(known, key);
      // No tap; or another plan is the newest change; or deleted before R-1136 (nobody can know if it changed); or the
      // plan has the routines that the member deleted: it stays away.
      if (!tapped || plan !== newest || deleted === null || deleted === planPrint(plan)) continue;
    }
    const was = before?.settings.fromGym;
    if (was && was.version === plan.version && !was.gone) continue;
    steps.push({ kind: 'save', plan, before });
  }
  for (const f of mine) {
    const from = f.settings.fromGym!;
    if (!from.gone && !plans.some((p) => p.id === from.planId)) steps.push({ kind: 'gone', folder: f, from });
  }
  steps.push(...leftGymSteps(folders, gymId));
  return steps;
}

/** Folders from gyms other than `gymId` (null: the member left), still labelled as sent: relabel. PURE. */
export function leftGymSteps<F extends FolderLite>(folders: readonly F[], gymId: string | null): GymSyncStep<F>[] {
  return folders.flatMap((f) => {
    const from = f.settings.fromGym;
    return from && !from.gone && from.gymId !== gymId ? [{ kind: 'gone' as const, folder: f, from }] : [];
  });
}

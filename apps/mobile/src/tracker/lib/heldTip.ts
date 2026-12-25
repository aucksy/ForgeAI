/**
 * R-1287 (design 3.6): a muscle tip that was worked out, with the routines it was worked out for. It may be drawn at a
 * later visit than the one that asked for it, so it says itself what it belongs to. PURE.
 */
import type { Folder } from '../db/folderRepo';
import type { BalanceGroup } from '../engine/muscleBalance';
import type { MuscleTip } from '../services/muscleTips';

export interface HeldTip {
  routineId: string;
  /** `tipSignature` of the folders at that moment. */
  sig: string;
  tip: MuscleTip;
}

/** All her routines with their exercises, in order: another text = the tip may not be true any more. */
export function tipSignature(folders: readonly Pick<Folder, 'id' | 'routines'>[]): string {
  return folders.map((f) => `${f.id}(${f.routines.map((r) => `${r.id}:${r.exercises.map((x) => x.exerciseId).join(',')}`).join(';')})`).join('|');
}

/**
 * The tip to draw now, or null: only on the routine that is up next, only while her routines are the ones it was worked
 * out for (`sig` null = not known), and never for a muscle she put away.
 */
export function tipFor(held: HeldTip | null, now: { nextId: string | null; sig: string | null; quiet: (group: BalanceGroup) => boolean }): MuscleTip | null {
  if (!held || held.routineId !== now.nextId || held.sig !== now.sig || now.quiet(held.tip.group)) return null;
  return held.tip;
}

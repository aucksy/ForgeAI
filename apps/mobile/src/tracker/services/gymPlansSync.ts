/**
 * Workout plans from the gym → folders of routines (OWNER-INBOX #6, 18 Oct 2026; plan:
 * docs/overhaul/plans/gym-workout-plans.md). Asked when the Workout tab opens, at most every 10
 * minutes, and at once after the gym's pop-up said that a plan changed (R-1136, shop/gymFresh.ts). Each plan is one folder marked `fromGym` ("From <gym> · <trainer>" under its name):
 *  - a new plan becomes a new folder (never followed by itself: the member chooses);
 *  - a changed plan (a new version) updates it the way a shared file does (saveImportedFolder): rows
 *    the member changed keep the member's version, the others take the trainer's; the folder takes the plan's new name
 *    while it still has the name that the gym gave it (R-1277);
 *  - a plan no longer sent (withdrawn, or no longer for this member, or the member left or switched
 *    gyms) keeps its folder — workouts point at its routines — relabelled "No longer sent by <gym>",
 *    and is no longer updated;
 *  - a folder the member deleted comes back on this phone only after a tap on the pop-up of its change (GYM_PLANS_KNOWN_KEY).
 * Offline, an older server (no 0024) or a "see the desk" answer change nothing.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { hasFeature } from '@forgeai/theme';

import { todayISO } from '@/lib/date';
import { apiGymPlans } from '@/shop/gymApi';
import { freshCovered, freshNumber, freshWanted, planTapGym } from '@/shop/gymFresh';
import { hasGymNoteStandIn } from '@/shop/gymNoteStandIn';
import { beginGymJob, GymJobStopped } from '@/shop/gymJob';
import type { GymPlan, GymPlansAnswer } from '@/shop/gymPlans';
import type { GymLink } from '@/shop/types';

import { listFolders, rememberPlanName, setFolderSettings, type FromGym } from '../db/folderRepo';
import { folderNameFor, gymPlanKey, gymSyncSteps, leftGymSteps, namesToRemember, planPrint, planTitle, printOf, withPrint, type FolderLite, type GymSyncStep } from '../lib/gymPlanSteps';
import { resolveSharedRoutines } from './plansService';
import { saveImportedFolder } from './routineMerge';
import { forgetTrainerVideos, saveTrainerVideos } from './trainerVideos';
import { forgetWorkoutFolders } from './workoutFolders';

/** At most this often (ms) on its own; a pull to refresh can ask sooner. */
export const GYM_PLANS_EVERY_MS = 10 * 60 * 1000;
let lastAsked: { key: string; at: number } | null = null;
let running: Promise<boolean> | null = null;
/** The member key `running` reads for; null = it relabels the folders after a leave. */
let runningKey: string | null = null;
/** Which start owns `running`: only that one clears it. */
let runId = 0;
/** How often the member left a gym in this app run: a look that waited for a read asks no old gym (R-1136). */
let retires = 0;
/** QA builds only: a made-up gym answer in the place of the server's; null in every store build. */
let qaAnswer: GymPlansAnswer | null = null;

/**
 * The gym plans this phone made a folder for, as gymPlanKey()s, and beside each one the print of its routines (R-1136:
 * '<gym>:<plan>#<print>'), so a deleted one comes back only after a tap and only when it changed. Erase all data removes it.
 */
export const GYM_PLANS_KNOWN_KEY = 'forgeai-gym-plans-known';

async function readKnown(): Promise<Set<string>> {
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(GYM_PLANS_KNOWN_KEY)) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((k): k is string => typeof k === 'string') : []);
  } catch (e) {
    console.warn('[ForgeErr] gym plans: reading the known list', e);
    return new Set();
  }
}

/** Relabel folders as "No longer sent" (gone) and forget the cached list. */
async function markGone(steps: readonly GymSyncStep<FolderLite>[]): Promise<void> {
  for (const step of steps) {
    if (step.kind === 'gone') await setFolderSettings(step.folder.id, { ...step.folder.settings, fromGym: { ...step.from, gone: true } });
  }
}

/**
 * The member left their gym (or the gym removed them): its folders stay (workouts point at them) as
 * "No longer sent". Queued behind a sync already running with the old link, and new syncs save only
 * after it, so a late save never undoes the label (release review). Never throws.
 */
export function retireGymFolders(): Promise<boolean> {
  retires += 1;
  const before = running;
  const id = ++runId;
  const mine: Promise<boolean> = (async () => {
    try {
      if (before) await before;
      const steps = leftGymSteps(await listFolders(), null);
      await markGone(steps);
      // F148: the old gym's video links go with it.
      await forgetTrainerVideos();
      if (steps.length > 0) forgetWorkoutFolders();
      return steps.length > 0;
    } catch (e) {
      console.warn('[ForgeErr] gym plans: relabelling after leaving', e);
      return false;
    } finally {
      if (runId === id) running = null;
    }
  })();
  running = mine;
  runningKey = null;
  return mine;
}

/**
 * Ask the gym and save what changed. True when a folder was added, updated or relabelled. Never throws.
 * One read per gym key: a second look waits for the first. A new gym starts its own at once (R-1132), and saves only
 * when the one before it has ended.
 */
export function syncGymPlans(link: GymLink | null, opts: { force?: boolean; now?: number } = {}): Promise<boolean> {
  if (!link) return Promise.resolve(false);
  // T66: trainer plans are Pro; plans already on the phone stay (always allowed while PLAN_GATE_ON is off).
  if (!hasFeature(link, 'trainerPlans')) return Promise.resolve(false);
  const now = opts.now ?? Date.now();
  // R-1136: the gym's pop-up said that a plan changed after the newest answer: the 10 minutes do not count.
  const wanted = freshWanted('workout_plan');
  if (!opts.force && !wanted && lastAsked?.key === link.memberKey && now - lastAsked.at < GYM_PLANS_EVERY_MS) return Promise.resolve(false);
  if (running && runningKey === link.memberKey) {
    if (!wanted) return running;
    // The read on its way may be older than the pop-up: look once more after it (not when the member left the gym meanwhile).
    const left = retires;
    return running.then((a) => (retires === left ? syncGymPlans(link, opts).then((b) => a || b) : a));
  }
  const before = running;
  lastAsked = { key: link.memberKey, at: now };
  const id = ++runId;
  const n = freshNumber('workout_plan');
  const tap = planTapGym();
  const stillMine = beginGymJob(link.memberKey);
  const mine: Promise<boolean> = (async () => {
    try {
      const r = qaAnswer ? { ok: true as const, data: qaAnswer } : await apiGymPlans(link.memberKey);
      if (!r.ok) {
        if (!('missing' in r)) {
          // R-764 (D-46): no internet or no answer in time does not count as asked: the next look asks again.
          if (r.error.kind === 'offline' || r.error.kind === 'timeout') {
            if (id === runId) lastAsked = null;
            return false;
          }
          console.warn('[ForgeErr] gym plans', r.error);
        }
        // A server that said no is not asked at each look.
        freshCovered('workout_plan', n);
        return false;
      }
      // "See the desk" answers (no check-in yet, a name that doesn't match): nothing to save.
      if (!r.data.ok) {
        freshCovered('workout_plan', n);
        return false;
      }
      const { gymId, gymName, plans } = r.data;
      if (before) await before;
      await stillMine(); // R-1132: the phone, the account or the gym changed while the gym answered
      // F148: the trainer's video links in every plan sent now (a link taken off goes too).
      await saveTrainerVideos('plans', plans.flatMap((p) => p.videos));
      const folders = await listFolders();
      let known = await readKnown();
      const knownAtStart = [...known].sort().join('\n');
      // Folders already on the phone count as known (a phone that synced before this list existed).
      for (const f of folders) if (f.settings.fromGym) known.add(gymPlanKey(f.settings.fromGym.gymId, f.settings.fromGym.planId));
      // The gym of the ANSWER, never of the link: an old pop-up of another gym brings nothing back, on a cold start too.
      const tapped = tap !== null && (tap === '' || tap === gymId);
      const steps = gymSyncSteps(gymId, plans, folders, known, tapped);
      await markGone(steps);
      for (const step of steps) {
        if (step.kind === 'gone') continue;
        const { plan, before } = step;
        await stillMine(); // it makes the exercises that this phone does not have
        const { routines } = await resolveSharedRoutines(plan.file);
        if (routines.every((x) => x.exercises.length === 0)) continue;
        await stillMine();
        const fromGym: FromGym = { gymId, planId: plan.id, version: plan.version, gymName, byName: plan.byName, planName: planTitle(plan) };
        const name = folderNameFor(before, plan);
        // Only what the gym says: the save reads the folder's other settings itself, so a choice made meanwhile (Follow) stays.
        await saveImportedFolder(before, name, routines, { fromGym }, { follow: false, todayISO: todayISO(), noteKept: true, ...(before && before.name !== name ? { renameFrom: before.name } : {}) });
        known.add(gymPlanKey(gymId, plan.id));
        known = withPrint(known, gymPlanKey(gymId, plan.id), planPrint(plan));
      }
      for (const n of namesToRemember(gymId, plans, folders)) {
        await stillMine();
        await rememberPlanName(n.folderId, n.planName);
      }
      for (const plan of plans) {
        const key = gymPlanKey(gymId, plan.id);
        const from = folders.find((f) => f.settings.fromGym?.gymId === gymId && f.settings.fromGym.planId === plan.id)?.settings.fromGym;
        // On the phone in this version: its print. Deleted before R-1136 (no print): the print now, so its NEXT change can
        // come back. Deleted with a print: nothing, that print is the plan as the member deleted it.
        const print = from ? from.version === plan.version : known.has(key) && printOf(known, key) === null;
        if (print) known = withPrint(known, key, planPrint(plan));
      }
      if ([...known].sort().join('\n') !== knownAtStart) {
        await stillMine();
        // Its own catch: a failed write must not hide the folders just saved (forgetWorkoutFolders below).
        await AsyncStorage.setItem(GYM_PLANS_KNOWN_KEY, JSON.stringify([...known])).catch((e: unknown) => console.warn('[ForgeErr] gym plans: saving the known list', e));
      }
      if (steps.length > 0) forgetWorkoutFolders();
      // After the saves: an answer that could not be saved is asked for again at the next look.
      freshCovered('workout_plan', n);
      return steps.length > 0;
    } catch (e) {
      if (e instanceof GymJobStopped) {
        // The next look asks again; a folder that was already saved shows (a leave relabels it).
        if (id === runId) lastAsked = null;
        forgetWorkoutFolders();
        return false;
      }
      console.warn('[ForgeErr] gym plans: saving', e);
      return false;
    } finally {
      // The one before still waits (a relabel after a leave): the next look must find it, also when this read failed.
      if (before) await before;
      // A retire queued behind this sync owns `running` now: leave it.
      if (runId === id) running = null;
    }
  })();
  running = mine;
  runningKey = link.memberKey;
  return mine;
}

/** QA builds only (R-1136 D14, qaGymNote.ts): the gym's answer from now on. false = not a QA build, nothing changed. */
export function setGymPlansAnswerForQa(answer: GymPlansAnswer, extra: unknown): boolean {
  if (!hasGymNoteStandIn(extra)) return false;
  qaAnswer = answer;
  return true;
}

/** Tests only. */
export function resetGymPlansSyncForTests(): void {
  lastAsked = null;
  running = null;
  qaAnswer = null;
  runningKey = null;
}

/**
 * F109 "Trainers see their members' progress" on this phone: the real wiring of trainerShare.ts (what is sent)
 * and mateShare.ts's sharer (when). Nothing here is saved on the phone except the switch (phonePrefs); never
 * throws; a failure is one quiet '[trainer] ...' log line.
 *
 *  - Switch ON (the default): the weekly summary goes after a saved workout and when the switch is flipped on, at
 *    once; on app start and on coming back at most every 6 hours. Never with the sample (demo) data.
 *  - Switch OFF: the gym deletes the summary at once (kept and sent again with no signal).
 *  - A server without 0050 (not live yet): one log line, nothing is sent for the rest of this run, and the
 *    Settings switch, the join-screen line and the help button are not shown. Exactly as before.
 *  - R-319 (0053): with the server's member_trainer_share2 the phone also sends its recent workouts
 *    (trainerRecent.ts); without it, only the weekly summary, exactly as before. "Ask a trainer" lives here too.
 *  - R-537 / R-551 (0084 live 14 Nov 2026; the owner approved the words): with the server's member_trainer_share3
 *    the recent workouts cover up to 12 months. Without it (PGRST202, remembered for this run) the same list, cut
 *    to 3 months, goes the 0053 way. The phone reads its year once per share either way.
 *  - R-551 "since joining": nothing from before the day this member joined THIS gym leaves the phone, in the
 *    recent workouts or the weekly summary (sharingSince: the join day this phone kept, else its first share day).
 */
import { getDb } from '@/db';
import { addDays, todayISO } from '@/lib/date';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

import { termsPaused } from './termsReask';
import { askErrorWords, type AskChoices, type AskQuestion } from './askTrainer';
import { failedSend } from './gym';
import { hasGymNoteStandIn } from './gymNoteStandIn';
import {
  apiAskChoices,
  apiAskQuestions,
  apiAskTrainer,
  apiAskWithdraw,
  apiMemberJoinDay,
  apiTrainerHelp,
  apiTrainerShare,
  apiTrainerShare2,
  apiTrainerShare3,
  apiTrainerStatus,
  apiTrainerStop,
  type TrainerCall,
} from './gymApi';
import { beginGymJob, GymJobStopped } from './gymJob';
import { useGymShop } from './gymStore';
import { createMateSharer, type MateOutcome, type MateSendResult, type MateTrigger, type StillMine } from './mateShare';
import { ONE_YEAR, SHARE_A_YEAR, THREE_MONTHS, recentFrom, sharingSinceDay, threeMonthsOf, trainerRecentFrom, type RecentWorkout } from './trainerRecent';
import { TRAINER_RECORD_DAYS, trainerFrom, trainerSummaryFrom, type TrainerStatus, type TrainerSummary } from './trainerShare';
import type { GymLink } from './types';

let missing = false;

const asSend = (r: TrainerCall<true>): MateSendResult => {
  if (r.ok) return 'ok';
  if ('missing' in r) {
    missing = true;
    return 'missing';
  }
  if ('error' in r && r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[trainer] the gym did not accept it', r.error.kind);
  return 'failed';
};

/** F218: member_join_day (0092) not on the server: asked no more this run. */
let joinDayMissing = false;
/** F218: the member whose gym start date was already asked for this run (the answer had no day). */
let joinDayAskedFor: string | null = null;

/**
 * F218: the member's start date on the gym's own list, for a phone that kept no join day (joined before R-86). Kept on
 * the phone once the gym gives it. Without 0092, or with no day on the gym's list, or offline: null, and the share
 * goes exactly the 0.78.0 way (from the first day this phone shared). Throws only GymJobStopped (`stillMine`, R-1132:
 * nothing is kept then); never shows the member anything.
 */
async function gymJoinDay(memberId: string, memberKey: string | null, stillMine?: StillMine): Promise<string | null> {
  const { keepGymJoinDay, keptGymJoinDay } = await import('./gymReminders');
  const kept = await keptGymJoinDay(memberId);
  if (kept) return kept;
  if (!memberKey || joinDayMissing || joinDayAskedFor === memberId) return null;
  try {
    const r = await apiMemberJoinDay(memberKey);
    await stillMine?.();
    if (!r.ok) {
      if ('missing' in r) {
        joinDayMissing = true;
        console.log('[trainer] the gym server has no start dates yet (0092 not live); sharing from the first day this phone shared');
      } else if ('error' in r) {
        console.warn('[trainer] reading the gym start date failed; sharing from the first day this phone shared', r.error.kind);
      }
      return null;
    }
    joinDayAskedFor = memberId;
    if (!r.data) {
      console.log('[trainer] the gym has no start date for this member; sharing from the first day this phone shared');
      return null;
    }
    await keepGymJoinDay(memberId, r.data);
    return r.data;
  } catch (e) {
    if (e instanceof GymJobStopped) throw e;
    console.warn('[trainer] reading the gym start date failed; sharing from the first day this phone shared', e);
    return null;
  }
}

/**
 * R-551: the first day this phone may share with its gym: the day it joined this gym in the app, else (a phone that
 * joined before R-86 kept no day) F218 the member's start date on the gym's own list, else the first day it shared,
 * kept. No link: today. The 12-month cap still applies after this. Exported for its test (trainerJoinDay.test.ts).
 */
export async function sharingSince(today: string, stillMine?: StillMine): Promise<string> {
  const link = useGymShop.getState().link;
  const memberId = link?.memberId;
  if (!memberId) return today;
  const { appJoinedOn, shareFirstSeenOn } = await import('./gymReminders');
  const joined = await appJoinedOn(memberId);
  if (joined) return sharingSinceDay(joined, today, today);
  const gym = await gymJoinDay(memberId, link?.memberKey ?? null, stillMine);
  await stillMine?.();
  // The first share day is kept either way, so a later failed read never moves the start.
  return sharingSinceDay(null, await shareFirstSeenOn(memberId, today), today, gym);
}

/**
 * This phone's working sets of the last 12 weeks (never before `since`, R-551), and its new bests of the last 30
 * days: the phone's own "Heaviest weight" records (R-1143), so "Start records fresh", easy weeks and a first
 * workout count for the trainer as they do on the phone. The kg of a week is counted with `barSetKg`,
 * each set by its own counting. A failed read of the records or of the exercises stops this send.
 * Exported for its tests (r1143NewBests.test.ts, r1143SharedNumbers.test.ts).
 */
export async function buildSummary(since: string): Promise<TrainerSummary> {
  const today = todayISO();
  const from = since > trainerFrom(today) ? since : trainerFrom(today);
  const recordFrom = addDays(today, -(TRAINER_RECORD_DAYS - 1));
  const db = getDb();
  const rows = await db.getAllAsync<{ sid: string; date_iso: string; exercise_id: string; name: string; weight_kg: number; reps: number; load_mode: string | null }>(
    `SELECT ws.id AS sid, ws.date_iso, se.exercise_id, e.name, se.weight_kg, se.reps, se.load_mode
       FROM workout_sessions ws
       JOIN set_entries se ON se.session_id = ws.id AND se.is_warmup != 1
       JOIN exercises e ON e.id = se.exercise_id
      WHERE ws.date_iso >= ? AND ws.date_iso <= ?`,
    [from, today],
  );
  const bestsFrom = recordFrom > from ? recordFrom : from;
  const ids = [...new Set(rows.filter((r) => r.date_iso >= bestsFrom).map((r) => r.exercise_id))];
  const [{ getTrackerExercisesByIds }, { barSetKg }, { isLoadMode }] = await Promise.all([
    import('@/tracker/db/exerciseInfo'),
    import('@/tracker/engine/volume'),
    import('@/tracker/engine/logTypes'),
  ]);
  const infos = await getTrackerExercisesByIds(rows.map((r) => r.exercise_id));
  const { flattenEvents, getRecordsByExercise } = await import('@/tracker/services/recordsService');
  const events = ids.length > 0 ? flattenEvents(await getRecordsByExercise(ids)) : [];
  return trainerSummaryFrom(
    rows.map((r) => ({
      workoutId: r.sid,
      dateISO: r.date_iso,
      exerciseId: r.exercise_id,
      name: r.name,
      weightKg: r.weight_kg,
      reps: r.reps,
      kg: barSetKg(
        { weightKg: r.weight_kg, reps: r.reps, isWarmup: false, loadMode: isLoadMode(r.load_mode) ? r.load_mode : null },
        infos.get(r.exercise_id) ?? { logType: 'weight_reps', loadMode: 'one' },
      ),
    })),
    events.flatMap((e) =>
      e.kind === 'weight' && e.set != null && e.set.weightKg > 0 && e.dateISO >= bestsFrom && e.dateISO <= today
        ? [{ exerciseId: e.exerciseId, name: e.exerciseName, weightKg: e.set.weightKg, reps: e.set.reps, dateISO: e.dateISO }]
        : [],
    ),
    today,
  );
}

/**
 * R-319 item 11: the recent workouts (trainerRecent.ts), warm-ups left out, in the order done: the last 12 months
 * while the server may have 0084 (member_trainer_share3), else the last 92 days. Only built while the server has
 * 0053 (member_trainer_share2); otherwise nothing more leaves the phone.
 */
async function buildRecent(since: string): Promise<RecentWorkout[]> {
  const today = todayISO();
  const limits = SHARE_A_YEAR && !v3Missing ? ONE_YEAR : THREE_MONTHS;
  const rows = await getDb().getAllAsync<{ sid: string; date_iso: string; started_at: number; exercise_id: string; name: string; weight_kg: number; reps: number }>(
    `SELECT ws.id AS sid, ws.date_iso, ws.started_at, se.exercise_id, e.name, se.weight_kg, se.reps
       FROM workout_sessions ws
       JOIN set_entries se ON se.session_id = ws.id AND se.is_warmup != 1
       JOIN exercises e ON e.id = se.exercise_id
      WHERE ws.date_iso >= ? AND ws.date_iso <= ?
      ORDER BY ws.date_iso DESC, ws.started_at DESC, se.rowid`,
    [recentFrom(today, limits, since), today],
  );
  const { getWorkoutNames } = await import('@/tracker/db/workoutNames');
  const names = await getWorkoutNames(rows.map((r) => r.sid));
  return trainerRecentFrom(
    rows.map((r) => ({ workoutId: r.sid, dateISO: r.date_iso, startedAt: r.started_at, exerciseId: r.exercise_id, name: r.name, weightKg: r.weight_kg, reps: r.reps })),
    names,
    today,
    limits,
    since,
  );
}

/** 0053 not on the server: the summary goes the 0050 way, with no recent workouts. Remembered for this run. */
let v2Missing = false;
/** 0084 not on the server: 3 months the 0053 way. Remembered for this run. */
let v3Missing = false;

type TrainerShare = { summary: TrainerSummary; recent: RecentWorkout[] | null };

/** `stillMine` before each shorter share: the gym's answer came in between (the first one was looked at by the caller). */
async function sendShare(key: string, s: TrainerShare, stillMine: StillMine): Promise<MateSendResult> {
  if (SHARE_A_YEAR && !v3Missing && !v2Missing && s.recent) {
    const r3 = await apiTrainerShare3(key, s.summary, s.recent);
    if (!(!r3.ok && 'missing' in r3)) return asSend(r3);
    v3Missing = true;
    console.log('[trainer] the gym server has no 12-month progress yet (0084 not live); sending 3 months');
    await stillMine();
  }
  if (!v2Missing && s.recent) {
    const r = await apiTrainerShare2(key, s.summary, threeMonthsOf(s.recent, todayISO()));
    if (!(!r.ok && 'missing' in r)) return asSend(r);
    v2Missing = true;
    console.log('[trainer] the gym server has no recent-workouts view yet (0053 not live); sending the weekly summary only');
    await stillMine();
  }
  return asSend(await apiTrainerShare(key, s.summary));
}

const sharer = createMateSharer<TrainerShare>({
  tag: '[trainer]',
  now: () => Date.now(),
  memberKey: async () => {
    const s = useGymShop;
    if (!s.persist.hasHydrated()) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => resolve(), 5000);
        const unsub = s.persist.onFinishHydration(() => {
          clearTimeout(timer);
          unsub();
          resolve();
        });
      });
    }
    return s.getState().link?.memberKey ?? null;
  },
  isDemo: async () => {
    const { isDemoData } = await import('@/onboarding/db/dataActions');
    return isDemoData().catch(() => true);
  },
  shareOn: () => usePhonePrefs.getState().shareWithTrainers,
  pending: () => usePhonePrefs.getState().trainerSharePending,
  clearPending: () => usePhonePrefs.getState().setTrainerSharePending(false),
  begin: beginGymJob,
  build: async (stillMine) => {
    const since = await sharingSince(todayISO(), stillMine);
    const summary = await buildSummary(since);
    // A failed read of the recent workouts never stops the weekly summary.
    const recent = v2Missing ? null : await buildRecent(since).catch((e: unknown) => {
      console.warn('[trainer] reading the recent workouts failed', e);
      return null;
    });
    return { summary, recent };
  },
  send: sendShare,
  stop: async (key) => asSend(await apiTrainerStop(key)),
  log: (message, detail) => console.warn(message, detail ?? ''),
});

/** Send (or take back) the summary if the rules say so (mateShare.ts). Never throws. */
export function shareWithTrainers(trigger: MateTrigger): Promise<MateOutcome> {
  // R-630 3d: until the member ticks the new terms, nothing new is sent (it waits, marked pending); taking the
  // summary back after the switch goes off still runs.
  if (termsPaused() && usePhonePrefs.getState().shareWithTrainers) return Promise.resolve('busy');
  return sharer.share(trigger).catch((e: unknown) => {
    console.warn('[trainer] share could not run', e);
    return 'failed' as const;
  });
}

/** The gym's answer about sharing and the trainer; null when unknown (offline) or 0050 is not live. Never throws. */
export async function readTrainerStatus(link: GymLink): Promise<TrainerStatus | null> {
  if (missing) return null;
  try {
    const r = await apiTrainerStatus(link.memberKey);
    if (r.ok) return r.data;
    if ('missing' in r) {
      missing = true;
      console.log('[trainer] the gym server has no trainer view yet (0050 not live)');
      return null;
    }
    if ('error' in r && r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[trainer] could not read the status', r.error.kind);
    return null;
  } catch (e) {
    console.warn('[trainer] reading the status failed', e);
    return null;
  }
}

/**
 * Before joining (no member key yet): does the gym's server have the trainer view? A made-up key answers
 * BAD_KEY when it does, "no such function" when it does not. False when unknown (offline). Never throws.
 */
export async function trainerServerLive(): Promise<boolean> {
  if (missing) return false;
  try {
    const r = await apiTrainerStatus('probe-no-such-member');
    if ('missing' in r) {
      missing = true;
      return false;
    }
    return r.ok || ('error' in r && r.error.kind === 'BAD_KEY');
  } catch (e) {
    console.warn('[trainer] checking the server failed', e);
    return false;
  }
}

export type HelpOutcome = 'sent' | 'already' | 'off' | 'failed';

/** "Ask my trainer for help". Never throws. */
export async function askTrainerForHelp(link: GymLink): Promise<HelpOutcome> {
  try {
    const r = await apiTrainerHelp(link.memberKey);
    if (r.ok) return r.data;
    if ('notShared' in r || 'missing' in r) return 'off';
    if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[trainer] help was not accepted', r.error.kind);
    return 'failed';
  } catch (e) {
    console.warn('[trainer] asking for help failed', e);
    return 'failed';
  }
}

// ------------------------------------------------------------------ "Ask a trainer" (0053, R-319 item 1)

/** 0053 not on the server: "Ask a trainer" stays hidden for this run (the old help button shows instead). */
let askMissing = false;

/** Does the server have "Ask a trainer"? false until a read said so; never throws. */
export function askServerKnownMissing(): boolean {
  return askMissing;
}

/** The people to pick from; null when unknown (offline) or 0053 is not live. Never throws. */
export async function readAskChoices(link: GymLink): Promise<AskChoices | null> {
  if (askMissing) return null;
  try {
    const r = await apiAskChoices(link.memberKey);
    if (r.ok) return r.data;
    if ('missing' in r) {
      askMissing = true;
      console.log('[ask] the gym server has no "Ask a trainer" yet (0053 not live)');
      return null;
    }
    if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[ask] could not read the trainers', r.error.kind, r.message ?? '');
    return null;
  } catch (e) {
    console.warn('[ask] reading the trainers failed', e);
    return null;
  }
}

/** QA builds only (R-1136 D14, tracker/services/qaGymNote.ts): one made-up question beside the server's; null in every store build. */
let qaQuestion: AskQuestion | null = null;
export function setAskQuestionForQa(q: AskQuestion, extra: unknown): boolean {
  if (!hasGymNoteStandIn(extra)) return false;
  qaQuestion = q;
  return true;
}

/** The member's questions (newest first); null when unknown or not live. Never throws. */
export async function readAskQuestions(link: GymLink): Promise<AskQuestion[] | null> {
  if (askMissing) return null;
  try {
    const r = await apiAskQuestions(link.memberKey);
    if (r.ok) return qaQuestion ? [qaQuestion, ...r.data] : r.data;
    if ('missing' in r) {
      askMissing = true;
      return null;
    }
    if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[ask] could not read the questions', r.error.kind, r.message ?? '');
    return null;
  } catch (e) {
    console.warn('[ask] reading the questions failed', e);
    return null;
  }
}

/** `code` 'NO_PLAN' (R-505): the gym has no running plan for this member, so the page locks. */
export type AskSend = { ok: true; question: AskQuestion } | { ok: false; words: string; code?: 'NO_PLAN' };

/** Send one question. `staffId` null = any trainer. Never throws. */
export async function sendAskQuestion(link: GymLink, staffId: string | null, text: string): Promise<AskSend> {
  try {
    const r = await apiAskTrainer(link.memberKey, staffId, text);
    if (r.ok) return { ok: true, question: r.data };
    if ('missing' in r) return { ok: false, words: askErrorWords(undefined) };
    // R-505 (0074): no running paid plan at the gym (a pass member, no plan, or a plan that ended). Logged on its own
    // line, so a member who says "it would not send" can be told why from the log.
    if (r.message === 'NO_PLAN') {
      console.warn('[ask] refused NO_PLAN: the gym has no running plan for this member (R-505)', r.error.kind);
      return { ok: false, words: askErrorWords(r.message), code: 'NO_PLAN' };
    }
    if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[ask] the question was not accepted', r.error.kind, r.message ?? '');
    return { ok: false, words: askErrorWords(r.message, failedSend(r)) };
  } catch (e) {
    console.warn('[ask] sending failed', e);
    return { ok: false, words: askErrorWords(undefined) };
  }
}

/** Take back a question with no reply yet. True when it is gone. Never throws. */
export async function withdrawAskQuestion(link: GymLink, questionId: string): Promise<boolean> {
  try {
    const r = await apiAskWithdraw(link.memberKey, questionId);
    if (r.ok) return true;
    if (!('missing' in r) && r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn('[ask] take back was not accepted', r.error.kind, r.message ?? '');
    return false;
  } catch (e) {
    console.warn('[ask] taking back failed', e);
    return false;
  }
}

/** Tests only. */
export function resetTrainerSyncForTests(): void {
  missing = false;
  v2Missing = false;
  askMissing = false;
}

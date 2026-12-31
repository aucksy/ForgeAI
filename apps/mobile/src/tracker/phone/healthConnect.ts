/**
 * Health Connect (v0.27.0, tracker plan Phase 5): each finished workout and its estimated
 * calories go to Health Connect, which Google Health (the Fitbit app) and Samsung Health read. Workouts are
 * only written; weigh-ins and steps are read in healthRead.ts, each after its own yes (F55 / F62).
 *  - Off until the member taps "Connect" (Profile) and allows it on Health Connect's own screen.
 *  - Then every finished workout is sent; an edited one is sent again (it replaces the old
 *    copy — the native side keys each record on the workout id), a deleted one is taken out.
 *  - "Send past workouts" sends the member's own history. Demo data is never sent.
 * A failure never gets in the way of a workout, but it is never silent either (audit M2): it is
 * logged, and a refused workout is kept until "Send again" on the Health Connect page sends it.
 *
 * Audit Phase 6:
 *  - PH-03: "Send past workouts" says what really happened — "Sent 750 of 1,500" when Health
 *    Connect stops part-way, "Couldn't send: …" with the reason, "No workouts to send yet" —
 *    and the demo-data sentence only when the data really is the demo. The history goes in
 *    parts of SEND_PART workouts, so a failure part-way still counts what went in.
 *  - PH-12: each record uses the body weight logged nearest its day (on or before it; before
 *    the first one logged, the first), and the workout's own name (its title, else its
 *    routine's name, else its day).
 *  - IM-16: imported workouts are sent too (`sendWorkoutsToHealth`, from the import screen).
 *
 * MettleUp 0.56.0 (new Play ID com.mettleup.app): workouts the old ForgeAI app wrote to Health
 * Connect belong to com.forgeai.app, and MettleUp can neither read nor replace them (write-only
 * access). A member who brings their ForgeAI history over and taps "Send past workouts" would get
 * each one twice. So by default only workouts started after MettleUp first ran on this phone go
 * (`pastSince`, the `first_run_at` stamp in `meta`); "Send older workouts too" sends the rest on a yes.
 */
import { FIRST_RUN_KEY, getDb, getMeta } from '@/db';
import { clockTime, relativeDay, tinyDateWithYear, toISO, todayISO } from '@/lib/date';
import { fmtInt } from '@/lib/format';
import { keepOutbox, settleOutbox, type OutboxSendResult } from '@/lib/outbox';
import { isDemoData } from '@/onboarding/db/dataActions';

import { dayTypeLabel } from '../services/finishSummary';
import { activeKcal, endFor } from './calories';
import { phoneNative, type ForgePhone } from './native';
import { usePhonePrefs, type HealthLast } from './phonePrefs';

/** 'off' = not allowed yet; 'allowed' = allowed on Health Connect, sending switched off. */
export type HealthState = 'none' | 'unavailable' | 'update' | 'off' | 'allowed' | 'on';

/** Which of ForgeAI's two Health Connect permissions the member allowed. */
export interface HealthAccess {
  /** Add workouts (exercise sessions). Without it nothing can go. */
  exercise: boolean;
  /** Add calories burned. Without it the workouts still go, without their calories. */
  calories: boolean;
}

/** One look at Health Connect: 'error' = it could not be asked this time. */
export type HealthReading =
  | { status: 'none' }
  | { status: 'unavailable' | 'update' }
  | { status: 'available'; access: HealthAccess | 'error'; sending: boolean };

/** What Settings shows: the state, and whether calories go with the workouts. */
export interface HealthCheck {
  state: HealthState;
  calories: boolean;
}

/**
 * PURE (24 Oct 2026, owner: Health Connect "was just on and off"). What the Health Connect row
 * shows after one look, given what it showed before (`prev`, null on the first look):
 *  - workouts allowed = connected, even with calories refused (Health Connect has a switch for
 *    each; before, one switch off read as "nothing allowed": the row said Off while Health
 *    Connect listed ForgeAI as allowed, and every send failed);
 *  - Health Connect could not be asked (a passing error) = what it showed before, never Off.
 *    Before, any error read as "not allowed", so the row flipped to Off and back on its own.
 */
export function healthCheckFrom(r: HealthReading, prev: HealthCheck | null): HealthCheck {
  if (r.status === 'none') return { state: 'none', calories: false };
  if (r.status !== 'available') return { state: r.status, calories: false };
  if (r.access === 'error') {
    if (prev && (prev.state === 'on' || prev.state === 'allowed' || prev.state === 'off')) return prev;
    return { state: 'off', calories: false };
  }
  if (!r.access.exercise) return { state: 'off', calories: r.access.calories };
  return { state: r.sending ? 'on' : 'allowed', calories: r.access.calories };
}

/** Read each permission; an older build (no `healthAccess`) only knows "both or not". */
async function readAccess(n: ForgePhone): Promise<HealthAccess | 'error'> {
  try {
    if (n.healthAccess) return (await n.healthAccess()) ?? { exercise: false, calories: false };
    const both = await n.healthGranted();
    return { exercise: both, calories: both };
  } catch (e) {
    console.warn('[ForgeErr] health: Health Connect access could not be read', e);
    return 'error';
  }
}

/** What the row showed last (shared by Settings and the Health Connect page). */
let lastCheck: HealthCheck | null = null;

/** Where Health Connect stands on this phone, and whether calories go too. */
export async function healthCheck(): Promise<HealthCheck> {
  const n = phoneNative();
  if (!n) return { state: 'none', calories: false };
  const status = n.healthStatus();
  if (status !== 'available') {
    lastCheck = healthCheckFrom({ status }, lastCheck);
    return lastCheck;
  }
  let access = await readAccess(n);
  // Nothing shown yet to fall back on: one more try before calling it Off.
  if (access === 'error' && !lastCheck) access = await readAccess(n);
  // "Stop and remove MettleUp's access": Android 14+ may still report the permissions until the
  // app restarts, so the page shows Off until the member connects again.
  if (usePhonePrefs.getState().healthRevoked) access = { exercise: false, calories: false };
  // Read after the wait, so a choice saved meanwhile (and the saved choice at start-up) counts.
  lastCheck = healthCheckFrom({ status, access, sending: usePhonePrefs.getState().healthConnect }, lastCheck);
  return lastCheck;
}

/** Where Health Connect stands on this phone, for Settings. 'none' = this build has no native piece. */
export async function healthState(): Promise<HealthState> {
  return (await healthCheck()).state;
}

/** Can ForgeAI add workouts to Health Connect right now? (Why a send failed.) */
async function workoutsAllowed(n: ForgePhone): Promise<boolean> {
  const a = await readAccess(n);
  // Could not ask: not called a refusal.
  return a === 'error' ? true : a.exercise;
}

/** 24 Oct 2026: the line on the Health Connect page when calories are not allowed. */
export const HC_CALORIES_OFF =
  'Your workouts go to Health Connect, but not their calories. To send calories too, tap "Open Health Connect" below and turn on "Active calories burned".';

/** 24 Oct 2026: the line on the Health Connect page when sending is chosen but not allowed. */
export const HC_NOT_ALLOWED =
  'Health Connect isn\'t letting MettleUp add your workouts, so none are being sent. Tap "Connect" below and turn on "Exercise".';

/** Open Health Connect's permission screen. Profile re-checks when the app is back. */
export function askHealthConnect(): boolean {
  try {
    if (usePhonePrefs.getState().healthRevoked) usePhonePrefs.getState().setHealthRead({ healthRevoked: false });
  } catch (e) {
    console.warn('[ForgeErr] health: the removed-access mark could not be cleared', e);
  }
  return phoneNative()?.healthRequest() ?? false;
}

/** Can this build take back MettleUp's Health Connect access (an older native piece cannot)? */
export function canRemoveHealthAccess(): boolean {
  return typeof phoneNative()?.healthRevokeAll === 'function';
}

/** The question before "Stop and remove MettleUp's access". */
export const HC_REMOVE_ASK = {
  title: "Remove MettleUp's access to Health Connect?",
  body:
    'MettleUp will stop sending your workouts and stop reading your weight, steps and sleep. ' +
    'Workouts already sent stay in Health Connect. Weigh-ins already added stay in your body weight.',
  confirm: 'Remove access',
} as const;

/** The line after the access was removed. */
export const HC_REMOVED =
  "Removed. MettleUp can no longer use Health Connect. Health Connect may still list MettleUp until you close and reopen MettleUp. Workouts already sent stay there. To remove them, open Health Connect.";

/** The line when the access could not be removed. */
export const HC_REMOVE_FAILED =
  "Couldn't remove MettleUp's access. Open Health Connect, find MettleUp and turn off its access there.";

/**
 * "Stop and remove MettleUp's access": every Health Connect permission is taken back, and sending,
 * weight and steps are switched off here. True when Health Connect took it. Never throws.
 */
export async function removeHealthAccess(): Promise<boolean> {
  const n = phoneNative();
  let ok = false;
  try {
    ok = (await n?.healthRevokeAll?.()) === true;
  } catch (e) {
    console.warn('[ForgeErr] health: access could not be removed', e);
    ok = false;
  }
  if (!ok) {
    console.warn('[ForgeErr] health: Health Connect did not take the access back');
    return false;
  }
  const p = usePhonePrefs.getState();
  p.setHealthConnect(false);
  p.setHealthUnsent([]);
  p.setHealthRead({ healthWeightOn: false, healthStepsOn: false, healthRevoked: true });
  p.setSleepLink({ sleepLinkOn: false });
  return true;
}

/** Audit M1: what "Open Health Connect" says when nothing opened. */
export const HC_OPEN_FAILED = "Couldn't open Health Connect. Open your phone's Settings → Health Connect.";

/** Health Connect's own page (else its Play Store page). False when nothing could open. */
export function openHealthConnect(): boolean {
  return phoneNative()?.healthOpenSettings() ?? false;
}

interface Row {
  id: string;
  date_iso: string;
  started_at: number;
  ended_at: number | null;
  day_type: string;
  /** The workout's own name (schema v9), if any. */
  title?: string | null;
  /** The name of the routine it was started from, if that routine still exists. */
  routine_name?: string | null;
  sets: number;
  cardio: number;
}

export interface BodyWeightAt {
  dateISO: string;
  weightKg: number;
}

/**
 * PURE (PH-12). The body weight for a day: the one logged on it or most recently before it;
 * a day before the first one logged takes the first (closer than a guess). `weights` sorted
 * by date, oldest first. Null when none was ever logged.
 */
export function bodyWeightOn(dateISO: string, weights: readonly BodyWeightAt[]): number | null {
  if (weights.length === 0) return null;
  let lo = 0;
  let hi = weights.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (weights[mid].dateISO <= dateISO) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return weights[found >= 0 ? found : 0].weightKg;
}

/** PURE (PH-12). The record's name: the workout's title, else its routine's, else its day. */
export function healthTitle(r: { title?: string | null; routineName?: string | null; dayType: string }): string {
  return r.title?.trim() || r.routineName?.trim() || dayTypeLabel(r.dayType);
}

export interface HealthWorkout {
  id: string;
  title: string;
  startMs: number;
  endMs: number;
  kcal: number;
}

/**
 * The real moment a workout started. Audit IM-07: imported workouts (Hevy, Strong) used to keep
 * their clock time written as UTC and were turned back here; since Phase 4 every stored start is
 * the real moment (older imports were moved once at start-up, `importClockRepair`). PURE.
 */
export function realStart(startedAt: number, _dateISO?: string): number {
  return startedAt;
}

/** PURE: the records for Health Connect from the rows read (`weights` oldest first). */
export function healthPayload(rows: readonly Row[], weights: readonly BodyWeightAt[]): HealthWorkout[] {
  return rows.map((r) => {
    const shift = realStart(r.started_at, r.date_iso) - r.started_at;
    const w = {
      startedAt: r.started_at + shift,
      endedAt: r.ended_at != null ? r.ended_at + shift : null,
      sets: r.sets,
      cardioSec: r.cardio,
    };
    return {
      id: r.id,
      title: healthTitle({ title: r.title, routineName: r.routine_name, dayType: r.day_type }),
      startMs: w.startedAt,
      endMs: endFor(w),
      kcal: activeKcal(w, bodyWeightOn(r.date_iso, weights)),
    };
  });
}

async function readRows(where: string, args: (string | number)[]): Promise<Row[]> {
  return getDb().getAllAsync<Row>(
    `SELECT s.id, s.date_iso, s.started_at, s.ended_at, s.day_type, s.title,
       (SELECT pd.name FROM plan_days pd WHERE pd.id = s.routine_id) AS routine_name,
       (SELECT COUNT(*) FROM set_entries se WHERE se.session_id = s.id AND se.is_warmup = 0) AS sets,
       (SELECT COALESCE(SUM(CASE WHEN se.distance_m > 0 THEN se.duration_sec ELSE 0 END), 0)
          FROM set_entries se WHERE se.session_id = s.id) AS cardio
     FROM workout_sessions s
     WHERE s.source != 'seed' AND ${where}
     ORDER BY s.started_at`,
    args,
  );
}

/** How many workouts go to Health Connect in one call (2 records each, under its 1,000). */
export const SEND_PART = 200;

/** What "Send past workouts" did (PH-03). */
export type SendResult =
  | { kind: 'sent'; sent: number; total: number }
  | { kind: 'failed'; sent: number; total: number; reason: 'access' | 'unavailable' | 'error' }
  | { kind: 'none' }
  | { kind: 'demo' };

/** PURE (PH-03). The line under "Send past workouts". */
export function sendResultText(r: SendResult): string {
  const workouts = (n: number): string => `${fmtInt(n)} workout${n === 1 ? '' : 's'}`;
  switch (r.kind) {
    case 'demo':
      return 'Nothing sent. Workouts on demo data are never sent.';
    case 'none':
      return 'No workouts to send yet.';
    case 'sent':
      return `Sent ${workouts(r.sent)} to Health Connect.`;
    case 'failed':
    default: {
      if (r.sent > 0) return `Sent ${fmtInt(r.sent)} of ${workouts(r.total)}. Health Connect stopped taking them. Try again to send the rest.`;
      if (r.reason === 'access') return "Couldn't send: MettleUp isn't allowed to add workouts in Health Connect. Check its access there.";
      if (r.reason === 'unavailable') return "Couldn't send: Health Connect isn't available right now.";
      return "Couldn't send: Health Connect didn't take the workouts. Please try again.";
    }
  }
}

async function readWeights(): Promise<BodyWeightAt[]> {
  const rows = await getDb().getAllAsync<{ date_iso: string; weight_kg: number }>(
    'SELECT date_iso, weight_kg FROM body_weight ORDER BY date_iso ASC',
  );
  return rows.map((r) => ({ dateISO: r.date_iso, weightKg: r.weight_kg }));
}

/** R-72: how far "Send past workouts" is ("Sending… 200 of 480"). */
export type SendProgress = (sent: number, total: number) => void;

/** Send rows in parts; counts what went in, and why it stopped. */
async function send(rows: Row[], onProgress?: SendProgress): Promise<SendResult> {
  if (rows.length === 0) return { kind: 'none' };
  // Demo data (sample history, and workouts logged while it is loaded) never leaves the phone.
  if (await isDemoData().catch(() => true)) return { kind: 'demo' };
  const n = phoneNative();
  if (!n) return { kind: 'failed', sent: 0, total: rows.length, reason: 'unavailable' };
  const weights = await readWeights().catch(() => [] as BodyWeightAt[]);
  const payload = healthPayload(rows, weights);
  let sent = 0;
  onProgress?.(0, payload.length);
  for (let i = 0; i < payload.length; i += SEND_PART) {
    const part = payload.slice(i, i + SEND_PART);
    const written = await n.healthWrite(JSON.stringify(part)).catch(() => -1);
    // The native side answers -1 when Health Connect refused, 0 when it is not there at all
    // (every record here has a length — `endFor` — so a whole part is never skipped).
    if (written <= 0) {
      const reason: 'access' | 'unavailable' | 'error' =
        written === 0 ? 'unavailable' : (await workoutsAllowed(n)) ? 'error' : 'access';
      return { kind: 'failed', sent, total: payload.length, reason };
    }
    sent += written;
    onProgress?.(sent, payload.length);
  }
  return { kind: 'sent', sent, total: payload.length };
}

/** R-72: remember when workouts last went in (the row says it, so the member can see it works). */
function noteLastSent(count: number, past: boolean): void {
  if (count <= 0) return;
  try {
    usePhonePrefs.getState().setHealthLast({ at: Date.now(), count, past });
  } catch (e) {
    console.warn('[ForgeErr] health: the last-sent time could not be saved', e);
  }
}

/** R-72: what "Send past workouts" would send: how many, from which day to which. */
export interface PastSummary {
  count: number;
  firstISO: string | null;
  lastISO: string | null;
  demo: boolean;
  /** 0.56.0: workouts left out because they started before MettleUp first ran (0 = none). */
  older?: number;
}

/** PURE (0.56.0). The stored first-run time, or null when it is missing or unreadable. */
export function firstRunFrom(raw: string | null | undefined): number | null {
  const n = Number(raw);
  return raw != null && raw !== '' && Number.isFinite(n) && n > 0 ? n : null;
}

/** When MettleUp first ran on this phone (null = unknown: then every workout counts, as before). */
export async function pastSince(): Promise<number | null> {
  try {
    return firstRunFrom(await getMeta(FIRST_RUN_KEY));
  } catch (e) {
    console.warn('[ForgeErr] health: the first-run time could not be read', e);
    return null;
  }
}

/**
 * PURE (0.56.0). Which workouts "Send past workouts" reads: those started at or after `since`
 * (MettleUp's first run), or every one when `since` is null ("Send older workouts too", or unknown).
 */
export function pastWhere(since: number | null): { where: string; args: number[] } {
  return since != null && Number.isFinite(since) ? { where: 's.started_at >= ?', args: [since] } : { where: '1 = 1', args: [] };
}

/** `since` null = every workout; else only those started at or after it, and how many are older. */
export async function pastWorkoutsSummary(since: number | null = null): Promise<PastSummary> {
  const demo = await isDemoData().catch(() => true);
  const { where, args } = pastWhere(since);
  const r = await getDb().getFirstAsync<{ n: number; first: string | null; last: string | null }>(
    `SELECT COUNT(*) AS n, MIN(s.date_iso) AS first, MAX(s.date_iso) AS last FROM workout_sessions s WHERE s.source != 'seed' AND ${where}`,
    args,
  );
  let older = 0;
  if (since != null) {
    const o = await getDb().getFirstAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM workout_sessions s WHERE s.source != 'seed' AND s.started_at < ?",
      [since],
    );
    older = o?.n ?? 0;
  }
  return { count: r?.n ?? 0, firstISO: r?.first ?? null, lastISO: r?.last ?? null, demo, older };
}

/** 0.56.0: the line under "Send past workouts" when older workouts are left out. */
export const HC_OLDER_LEFT_OUT =
  'Only workouts logged in MettleUp are sent. If your old ForgeAI app sent its workouts to Health Connect, they are already there and would show twice.';

/** 0.56.0: the button that sends the older workouts too (after a yes). */
export const HC_SEND_OLDER = 'Send older workouts too';

/** 0.56.0: nothing logged in MettleUp yet, only older workouts. */
export const HC_NOTHING_NEW = 'No workouts logged in MettleUp to send yet. To send your older ones, tap "Send older workouts too".';

/** 0.56.0: the question before "Send older workouts too". PURE. */
export function olderSendAsk(
  s: PastSummary,
  today: string = todayISO(),
  calories = true,
): { notice: string } | { title: string; body: string; confirm: string } {
  const ask = pastSendAsk(s, today, calories);
  if ('notice' in ask) return ask;
  return {
    title: ask.title,
    body:
      ask.body.replace(' Sending again replaces them, so nothing is counted twice.', '') +
      ' If your old ForgeAI app already sent these workouts to Health Connect, they will show twice in Google Health and Samsung Health.',
    confirm: ask.confirm,
  };
}

/** R-72: the question before sending, or a plain notice when there is nothing to send. PURE. */
export function pastSendAsk(
  s: PastSummary,
  today: string = todayISO(),
  /** 24 Oct 2026: false when calories are not allowed in Health Connect (the workouts go without them). */
  calories = true,
): { notice: string } | { title: string; body: string; confirm: string } {
  if (s.demo) return { notice: 'Nothing to send: workouts on demo data never leave your phone.' };
  if (s.count === 0 || !s.firstISO || !s.lastISO) return { notice: 'No workouts to send yet.' };
  const n = s.count === 1 ? '1 workout' : `${fmtInt(s.count)} workouts`;
  const span =
    s.count === 1
      ? `Your workout of ${tinyDateWithYear(s.firstISO, today)} goes`
      : s.firstISO === s.lastISO
        ? `Your ${fmtInt(s.count)} workouts of ${tinyDateWithYear(s.firstISO, today)} go`
        : `Your workouts from ${tinyDateWithYear(s.firstISO, today)} to ${tinyDateWithYear(s.lastISO, today)} go`;
  return {
    title: `Send ${n} to Health Connect?`,
    body:
      `${span} in as strength training, ${calories ? 'each with its time and calories (an estimate)' : 'each with its time'}. ` +
      'Google Health, Samsung Health and other apps you allow there can show them. ' +
      'Sending again replaces them, so nothing is counted twice.',
    confirm: `Send ${n}`,
  };
}

/** R-72 review: when the workouts could not even be counted (a phone error, not Health Connect's). */
export const COUNT_FAILED = "Couldn't read your workouts on this phone. Please try again.";

/** R-72: "Sending… 200 of 480". PURE. */
export function sendProgressText(sent: number, total: number): string {
  return total > 0 ? `Sending… ${fmtInt(sent)} of ${fmtInt(total)}` : 'Sending…';
}

/** R-72: "Last sent: Today, 10:40 · 480 past workouts". PURE. */
export function lastSentText(last: HealthLast | null, today: string = todayISO()): string | null {
  if (!last || !(last.count > 0)) return null;
  const day = relativeDay(toISO(new Date(last.at)), today);
  const what = last.past ? `${fmtInt(last.count)} past workout${last.count === 1 ? '' : 's'}` : `${fmtInt(last.count)} workout${last.count === 1 ? '' : 's'}`;
  return `Last sent: ${day}, ${clockTime(last.at)} · ${what}`;
}

/** R-72: where to look once they are sent (Google's health app reads Health Connect). */
export const SEE_THEM_IN_GOOGLE_HEALTH = 'To see them in Google Health: Connections → Partner apps → allow Exercise.';

/**
 * PURE (audit M2). The workouts still owed to Health Connect after a send: every id asked about
 * leaves the list (sent, deleted since, or demo data that is never sent), then the ones a
 * failed send did not reach go back on (`order` = the ids in the order they were sent).
 */
export function unsentAfter(prev: readonly string[], asked: readonly string[], order: readonly string[], r: SendResult): string[] {
  const askedSet = new Set(asked);
  const out = prev.filter((id) => !askedSet.has(id));
  if (r.kind === 'failed') {
    const have = new Set(out);
    for (const id of order.slice(r.sent)) if (!have.has(id)) out.push(id);
  }
  // Never grows for ever (Health Connect gone for months): the newest UNSENT_CAP stay.
  return out.length > UNSENT_CAP ? out.slice(out.length - UNSENT_CAP) : out;
}

/** The most workouts kept for "Send again"; "Send past workouts" still sends every one. */
export const UNSENT_CAP = 500;

/** PURE (audit M2). The line above "Send again" on the Health Connect page. */
export function unsentText(n: number): string {
  return `${fmtInt(n)} workout${n === 1 ? '' : 's'} didn't reach Health Connect.`;
}

function noteUnsent(asked: readonly string[], order: readonly string[], r: SendResult): void {
  const p = usePhonePrefs.getState();
  const next = unsentAfter(p.healthUnsent ?? [], asked, order, r);
  const prev = p.healthUnsent ?? [];
  if (next.length !== prev.length || next.some((id, i) => id !== prev[i])) p.setHealthUnsent(next);
}

/** How many ids go in one read (SQLite's limit on `?` is far above it). */
const READ_PART = 500;

/** Send these workouts; keep the ones that did not go for "Send again" (audit M2). */
async function sendIds(ids: readonly string[]): Promise<SendResult> {
  let order: string[] = [...ids];
  let r: SendResult;
  let err: unknown = null;
  try {
    const rows = await readRows(`s.id IN (${ids.map(() => '?').join(', ')})`, [...ids]);
    order = rows.map((x) => x.id);
    r = await send(rows);
  } catch (e) {
    err = e;
    r = { kind: 'failed', sent: 0, total: ids.length, reason: 'error' };
  }
  if (r.kind === 'failed') {
    console.warn(`[ForgeErr] ${r.total - r.sent} workout(s) did not reach Health Connect (${r.reason})`, err);
  }
  noteUnsent(ids, order, r);
  return r;
}

/** Send in parts; one result for them all (the first failure's reason). */
async function sendInParts(ids: readonly string[]): Promise<SendResult> {
  let sent = 0;
  let total = 0;
  let failed: 'access' | 'unavailable' | 'error' | null = null;
  let demo = false;
  for (let i = 0; i < ids.length; i += READ_PART) {
    const r = await sendIds(ids.slice(i, i + READ_PART));
    if (r.kind === 'demo') demo = true;
    if (r.kind === 'sent' || r.kind === 'failed') {
      sent += r.sent;
      total += r.total;
    }
    if (r.kind === 'failed') failed ??= r.reason;
  }
  // "Send again" and imports: "workouts", never "past workouts" (only "Send past workouts" says that).
  noteLastSent(sent, false);
  if (failed) return { kind: 'failed', sent, total, reason: failed };
  if (demo && total === 0) return { kind: 'demo' };
  return total === 0 ? { kind: 'none' } : { kind: 'sent', sent, total };
}

/**
 * PURE (R-267). The owed list with this workout added first (once, newest last): a workout is
 * owed from the moment it is saved until Health Connect has it, so an app closed or killed
 * between the save and the send still sends it on the next open (`retryOwedHealth`).
 */
export function owedWith(prev: readonly string[], id: string): string[] {
  const out = prev.filter((x) => x !== id);
  out.push(id);
  return out.length > UNSENT_CAP ? out.slice(out.length - UNSENT_CAP) : out;
}

/** After a workout is finished or edited: send it, if Health Connect is on. A refusal is kept. */
export async function sendWorkoutToHealth(sessionId: string): Promise<void> {
  if (!usePhonePrefs.getState().healthConnect) return;
  // R-267: owed first; the send below takes it off the list once Health Connect has it.
  try {
    const p = usePhonePrefs.getState();
    p.setHealthUnsent(owedWith(p.healthUnsent ?? [], sessionId));
  } catch (e) {
    console.warn('[ForgeErr] health: the workout could not be marked as owed', e);
  }
  const r = await sendIds([sessionId]);
  if (r.kind === 'sent') noteLastSent(r.sent, false);
}

/** R-267: how long after one automatic "Send again" the next may run (app opened / back again). */
export const RETRY_GAP_MS = 10 * 60 * 1000;

/**
 * PURE (R-267). Whether owed workouts are sent again by themselves now: sending is on, some are
 * owed, and the last automatic try was at least RETRY_GAP_MS ago (null = none yet).
 */
export function shouldRetryOwed(now: number, lastTry: number | null, on: boolean, owed: number): boolean {
  if (!on || owed <= 0) return false;
  return lastTry == null || now - lastTry >= RETRY_GAP_MS || now < lastTry;
}

let lastAutoRetry: number | null = null;

/**
 * R-267 (Health Connect audit): owed workouts went only when the member found "Send again" on
 * the Health Connect page. Now, when the app opens or comes back, they are sent by themselves —
 * only while sending is on and Health Connect allows workouts (no try, and no error line, while
 * access is off). What is still refused stays on the list and on the page's "Send again".
 */
export async function retryOwedHealth(now: number = Date.now()): Promise<SendResult | null> {
  const p = usePhonePrefs.getState();
  if (!shouldRetryOwed(now, lastAutoRetry, p.healthConnect, (p.healthUnsent ?? []).length)) return null;
  lastAutoRetry = now;
  const c = await healthCheck();
  if (c.state !== 'on') return null;
  return resendUnsentToHealth();
}

/** Tests only: forget the last automatic try. */
export function resetAutoRetryForTests(): void {
  lastAutoRetry = null;
}

/** R-267: the line on the Health Connect page after "Stop". */
export const HC_STOPPED =
  'Stopped. New workouts will not go to Health Connect. Workouts already sent stay there. To remove them, open Health Connect.';

/** IM-16: workouts just imported — sent, if Health Connect is on. A refusal is kept. */
export async function sendWorkoutsToHealth(sessionIds: readonly string[]): Promise<void> {
  if (!usePhonePrefs.getState().healthConnect || sessionIds.length === 0) return;
  await sendInParts(sessionIds);
}

/** Audit M2: "Send again" — the workouts Health Connect refused before. */
export async function resendUnsentToHealth(): Promise<SendResult> {
  // Sending switched off (Stop): nothing goes, whatever the list says.
  if (!usePhonePrefs.getState().healthConnect) return { kind: 'none' };
  const ids = [...(usePhonePrefs.getState().healthUnsent ?? [])];
  if (ids.length === 0) return { kind: 'none' };
  return sendInParts(ids);
}

/**
 * "Send past workouts": the member's own workouts. Says what happened. `since` (0.56.0): only
 * those started at or after it (MettleUp's first run); null = every one ("Send older workouts too").
 */
export async function sendAllWorkoutsToHealth(onProgress?: SendProgress, since: number | null = null): Promise<SendResult> {
  try {
    const { where, args } = pastWhere(since);
    const rows = await readRows(where, args);
    const r = await send(rows, onProgress);
    if (r.kind === 'sent' || r.kind === 'failed') noteLastSent(r.sent, true);
    // Every workout read went, so none of them is still owed (older ones left out stay owed).
    const owed = usePhonePrefs.getState().healthUnsent ?? [];
    if (r.kind === 'sent' && owed.length > 0) {
      const went = new Set(rows.map((x) => x.id));
      const left = since == null ? [] : owed.filter((id) => !went.has(id));
      if (left.length !== owed.length) usePhonePrefs.getState().setHealthUnsent(left);
    }
    if (r.kind === 'failed') console.warn(`[ForgeErr] past workouts did not reach Health Connect (${r.reason}, ${r.sent} of ${r.total})`);
    return r;
  } catch (e) {
    console.warn('[ForgeErr] send past workouts to Health Connect failed', e);
    return { kind: 'failed', sent: 0, total: 0, reason: 'error' };
  }
}

/**
 * A workout was deleted: take it out of Health Connect too.
 * R-267: also after "Stop" — a workout sent while sending was on used to stay in Health Connect
 * (Google Health, Samsung Health) after the member deleted it here. Tried only when this phone
 * has sent before and Health Connect still lets MettleUp manage its workouts.
 */
export function removeWorkoutFromHealth(sessionId: string): Promise<void> {
  return removeWorkoutsFromHealth([sessionId]);
}

/** The same for many workouts (an import with Replace): ONE note names them all before the first is taken out (R-1132). */
export async function removeWorkoutsFromHealth(sessionIds: readonly string[]): Promise<void> {
  if (sessionIds.length === 0) return;
  const leaving = new Set(sessionIds);
  const p = usePhonePrefs.getState();
  const owed = p.healthUnsent ?? [];
  if (owed.some((id) => leaving.has(id))) p.setHealthUnsent(owed.filter((id) => !leaving.has(id)));
  const n = phoneNative();
  if (!n) return;
  if (!p.healthConnect) {
    if (p.healthLast == null) return;
    if (n.healthStatus() !== 'available') return;
    const a = await readAccess(n);
    if (a === 'error') {
      // R-764: could not tell now; the outbox asks again later.
      console.warn('[ForgeErr] Health Connect: access unreadable for a deleted workout; kept to try again');
      await keepOutbox(HEALTH_DELETE_KIND, 'all', { ids: [...leaving] }, { merge: mergeIds });
      return;
    }
    if (!a.exercise) return;
  }
  // R-1132 (C-67): the note first, so a close of the app during the removal does not leave the workout there.
  await keepOutbox(HEALTH_DELETE_KIND, 'all', { ids: [...leaving] }, { merge: mergeIds });
  const gone = new Set<string>();
  for (const id of leaving) {
    try {
      if ((await n.healthDelete(id)) === false) console.warn('[ForgeErr] Health Connect: deleted workout not removed (refused); kept to try again');
      else gone.add(id);
    } catch (e) {
      console.warn('[ForgeErr] Health Connect: deleted workout not removed; kept to try again', e);
    }
  }
  if (gone.size === 0) return;
  await settleOutbox(HEALTH_DELETE_KIND, 'all', (old) => {
    const ids = idsOf(old).filter((id) => !gone.has(id));
    return ids.length > 0 ? { ids } : null;
  });
}

/** R-764 (D-46 row 3): the outbox kind for Health removals that failed. One item: a list of workout ids. */
export const HEALTH_DELETE_KIND = 'health-delete';
/** At most this many ids wait (the oldest go first). */
export const HEALTH_DELETE_MAX = 500;

function idsOf(data: unknown): string[] {
  const ids = (data as { ids?: unknown } | null)?.ids;
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
}

function mergeIds(old: unknown, add: unknown): { ids: string[] } {
  return { ids: [...new Set([...idsOf(old), ...idsOf(add)])].slice(-HEALTH_DELETE_MAX) };
}

/**
 * The outbox sender for Health removals (outboxSenders.ts). A workout that is back on the phone (a
 * restore, a cloud bring-back) is left out: it must stay in Health Connect. What still fails is tried again.
 */
export async function sendHealthRemovals(data: unknown): Promise<OutboxSendResult> {
  const ids = idsOf(data);
  if (ids.length === 0) return 'drop';
  const n = phoneNative();
  if (!n) return 'drop';
  // Health Connect gone for now (updating, uninstalled): later. MettleUp's access taken away: nothing it may remove.
  if (n.healthStatus() !== 'available') return 'retry';
  const a = await readAccess(n);
  if (a !== 'error' && !a.exercise) {
    console.log('[health] waiting removals dropped: Health Connect no longer lets MettleUp manage its workouts');
    return 'drop';
  }
  const back = new Set(
    (await getDb().getAllAsync<{ id: string }>(`SELECT id FROM workout_sessions WHERE id IN (${ids.map(() => '?').join(',')})`, ids)).map((r) => r.id),
  );
  const failed: string[] = [];
  for (const id of ids) {
    if (back.has(id)) continue;
    try {
      if ((await n.healthDelete(id)) === false) failed.push(id);
    } catch (e) {
      console.warn('[ForgeErr] Health Connect: retrying a removal', e);
      failed.push(id);
    }
  }
  if (failed.length === 0) return 'sent';
  return failed.length === ids.length ? 'retry' : { retry: { ids: failed } };
}

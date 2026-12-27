/**
 * Automatic reminders from the gym (R-86) — the native half: ask the gym (member_auto_reminders,
 * 0029, and My membership, 0023), keep the answers on the phone, and set the phone notifications
 * that autoReminders.ts plans. No server push: the phone sets them itself, so they come with no
 * internet and cost nothing.
 *
 *  - Set again whenever the gym is read (launch, return after an hour, the gym tab, a QR check-in,
 *    the offer card), when the member flips "Reminders from my gym", and when the gym's look changes
 *    (a set notification keeps the colour it was set with). Android is only touched when the plan
 *    changed (the stamp below), so this is cheap to call often.
 *  - Cancelled at once when the member leaves the gym, the gym lets the phone go (BAD_KEY), Erase
 *    all data, or the switch goes off. R-1144: what already came one time (the history) is kept for
 *    each gym and stays after a leave, so a new join never brings it back; only Erase clears it.
 *  - A server without 0029: the built-in defaults (the common ones on) and one log line per run;
 *    never an error on screen.
 *  - Never asks for notification permission by itself (only when the member turns the switch on);
 *    Android's own permission and the "Gym reminders" channel decide whether anything shows.
 * One run at a time (a gym check and the membership card can ask together).
 *
 * R-763 (fix queue D-24): the plan, the last visit and the offer are kept copies. Each reminder that
 * depends on one is set only for a morning within FRESH.gymFacts of when the gym last said it, and the
 * background job (noticeAlertsRun) reads the gym again when the copy is old (refreshGymRemindersIfOld),
 * so a renewal at the desk stops "Your plan ends tomorrow" without the member opening the app.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { eraseMark } from '@/db/eraseMark';
import { toISO } from '@/lib/date';
import { oldestRead } from '@/lib/freshness';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { color } from '@/theme/tokens';

import {
  OLD_GYM_REMINDER_PREFIX,
  deliveredOnly,
  GYM_REMINDER_ROUTE,
  WELCOME_ONCE_KEY,
  autoAnswerFromRow,
  autoAnswerToRow,
  fallbackAnswer,
  gymFactsNeedRefresh,
  onceFor,
  planGymReminders,
  type AutoRemindersAnswer,
  type PlannedReminder,
} from './autoReminders';
import { apiAutoReminders, apiMembership } from './gymApi';
import { beginGymJob, GymJobStopped } from './gymJob';
import { useGymShop } from './gymStore';
import { keepMembership, readKeptMembership } from './membershipKept';
import type { NearWay } from './nearCheckIn';
import { OFFER_KEPT_KEY, offersFromRow, type OffersAnswer } from './offer';
import type { GymLink } from './types';

type NotificationsModule = typeof import('expo-notifications');

/** The gym's last answer ({ memberId, answer, at }), the one-offs already set, and what is set now. */
export const GYM_REMINDERS_KEY = 'forgeai-gym-reminders';
export const GYM_REMINDERS_SENT_KEY = 'forgeai-gym-reminders-sent';
export const GYM_REMINDERS_STAMP_KEY = 'forgeai-gym-reminders-stamp';
/** When this phone joined the gym in the app ({ memberId, at }), for the welcome, and (R-551) where trainer sharing starts. */
export const GYM_REMINDERS_JOINED_KEY = 'forgeai-gym-reminders-joined';
/** R-551: a phone that joined before R-86 kept no join day: the first day it shared with trainers ({ memberId, day }). */
export const GYM_SHARE_SINCE_KEY = 'forgeai-gym-share-since';
/** F218: for such a phone, the member's start date on the gym's own list (member_join_day, 0092) ({ memberId, day }). */
export const GYM_JOIN_DAY_KEY = 'forgeai-gym-join-day';
/** R-763: when the background last tried to read the gym again for the reminders ({ memberId, at }). */
export const GYM_REMINDERS_TRIED_KEY = 'forgeai-gym-reminders-tried';
/** Every key above: Erase all data removes them all; Leave the gym removes all but the history of one-offs (R-1144). */
export const GYM_REMINDER_STORAGE_KEYS = [
  GYM_REMINDERS_KEY,
  GYM_REMINDERS_SENT_KEY,
  GYM_REMINDERS_STAMP_KEY,
  GYM_REMINDERS_JOINED_KEY,
  GYM_SHARE_SINCE_KEY,
  GYM_JOIN_DAY_KEY,
  GYM_REMINDERS_TRIED_KEY,
] as const;

export const GYM_CHANNEL = 'gym-reminders';

let mod: NotificationsModule | null | undefined;
function N(): NotificationsModule | null {
  if (mod !== undefined) return mod;
  mod = null;
  if (Platform.OS !== 'android') return mod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('expo-notifications') as NotificationsModule;
  } catch (e) {
    console.warn('[ForgeErr] gym reminders: no notifications module', e);
    mod = null;
  }
  return mod;
}

/** Tests only: a stand-in for expo-notifications (null: none, as on the web). */
export function setGymNotificationsForTest(n: unknown): void {
  mod = n as NotificationsModule | null;
}

async function readJson(key: string): Promise<unknown> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch (e) {
    console.warn('[ForgeErr] gym reminders: reading', key, e);
    return null;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn('[ForgeErr] gym reminders: keeping', key, e);
  }
}

/** A kept copy and when the gym said it (null: a copy from before R-763 kept no time = old). */
type Kept<T> = { answer: T; at: number | null };
const keptAt = (o: { at?: unknown }): number | null => (typeof o.at === 'number' && Number.isFinite(o.at) ? o.at : null);

async function readKeptAnswer(memberId: string): Promise<Kept<AutoRemindersAnswer> | null> {
  const v = await readJson(GYM_REMINDERS_KEY);
  if (!v || typeof v !== 'object') return null;
  const o = v as { memberId?: unknown; answer?: unknown; at?: unknown };
  const answer = o.memberId === memberId ? autoAnswerFromRow(o.answer) : null;
  return answer ? { answer, at: keptAt(o) } : null;
}

async function readKeptOfferAnswer(memberId: string): Promise<Kept<OffersAnswer> | null> {
  const v = await readJson(OFFER_KEPT_KEY);
  if (!v || typeof v !== 'object') return null;
  const o = v as { memberId?: unknown; answer?: unknown; at?: unknown };
  const answer = o.memberId === memberId ? offersFromRow(o.answer) : null;
  return answer ? { answer, at: keptAt(o) } : null;
}

type Sent = Record<string, string>;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const sentFrom = (v: unknown): Sent => {
  const out: Sent = {};
  if (isRecord(v)) for (const [k, d] of Object.entries(v)) if (typeof d === 'string') out[k] = d;
  return out;
};

/**
 * R-1144 (F599): the one-offs already set, for each gym on this phone. `old`: the form up to 0.86.0, one member entry
 * with no gym id; it is read for that member entry until the first set after the update writes it under its gym.
 */
interface SentHistory {
  gyms: Record<string, Sent>;
  old: { memberId: string; sent: Sent } | null;
}

async function readHistory(): Promise<SentHistory> {
  const v = await readJson(GYM_REMINDERS_SENT_KEY);
  const out: SentHistory = { gyms: {}, old: null };
  if (!isRecord(v)) return out;
  if (isRecord(v.gyms)) for (const [gymId, sent] of Object.entries(v.gyms)) out.gyms[gymId] = sentFrom(sent);
  if (typeof v.memberId === 'string' && isRecord(v.sent)) out.old = { memberId: v.memberId, sent: sentFrom(v.sent) };
  return out;
}

async function writeHistory(h: SentHistory): Promise<void> {
  await writeJson(GYM_REMINDERS_SENT_KEY, { gyms: h.gyms, ...(h.old ?? {}) });
}

/** Only what came: every alert still ahead was cancelled (the switch off, a leave, a change of gym). */
function cameOnly(h: SentHistory): SentHistory {
  const now = new Date();
  return {
    gyms: Object.fromEntries(Object.entries(h.gyms).map(([gymId, sent]) => [gymId, deliveredOnly(sent, now)])),
    old: h.old && { memberId: h.old.memberId, sent: deliveredOnly(h.old.sent, now) },
  };
}

/** The one-offs already set for this gym. */
function sentOf(h: SentHistory, link: GymLink): Sent {
  const out: Sent = {};
  if (h.old?.memberId === link.memberId) {
    for (const [k, d] of Object.entries(h.old.sent)) out[k.startsWith('welcome:') ? WELCOME_ONCE_KEY : onceFor(k, link.memberId)] = d;
  }
  return { ...out, ...h.gyms[link.gymId] };
}

let toldMissing = false;
/** One line in the log, once per run: the gym's server has no automatic reminders yet. */
function noteMissing(): void {
  if (toldMissing) return;
  toldMissing = true;
  console.log('[Forge] gym reminders: server has no automatic reminders yet (0029); using the defaults');
}

let chain: Promise<unknown> = Promise.resolve();
function serial(fn: () => Promise<void>): Promise<void> {
  const run = chain.then(fn);
  // quiet: the next job only waits for this one; its failure is logged just below.
  chain = run.catch(() => undefined);
  // Never rejects: every caller fires and forgets.
  return run.catch((e: unknown) => console.warn('[ForgeErr] gym reminders', e));
}

/**
 * Ask the gym for its switches and the member's dates, and for the plan (My membership), keep both,
 * then set the reminders. Quiet: a failure keeps what the phone had.
 * R-1132: the answers are for the phone, the account and the gym they were asked for; else none is kept. When only the
 * account changed (a sign-in that finishes right after a join), it asks one more time, so the reminders still come.
 */
export function syncGymReminders(): Promise<void> {
  return serial(async () => {
    const link = useGymShop.getState().link;
    if (!link) return cancelNow();
    const mark = eraseMark();
    for (const again of [true, false]) {
      try {
        return await askGym(link);
      } catch (e) {
        if (!(e instanceof GymJobStopped)) throw e;
        // The member left, joined another gym (that join asks by itself) or erased the phone: nothing to ask here.
        if (!again || mark !== eraseMark() || useGymShop.getState().link?.memberKey !== link.memberKey) return;
      }
    }
  });
}

/** One ask of syncGymReminders. Throws GymJobStopped. */
async function askGym(link: GymLink): Promise<void> {
  const stillMine = beginGymJob(link.memberKey);
  const [auto, plan] = await Promise.all([apiAutoReminders(link.memberKey), apiMembership(link.memberKey)]);
  // The member left (or joined another gym) meanwhile: drop both answers.
  await stillMine();
  if (auto.ok) await writeJson(GYM_REMINDERS_KEY, { memberId: link.memberId, answer: autoAnswerToRow(auto.data), at: Date.now() });
  else if ('missing' in auto) noteMissing();
  else if (auto.error.kind !== 'offline' && auto.error.kind !== 'timeout') console.warn('[ForgeErr] gym reminders: asking the gym', auto.error);
  if (plan.ok) {
    // TF-121: keep what the Gym tab card shows (QA builds: the made-up answer or a stand-in plan), never the
    // server's raw answer over it. Loaded here only, so the modules that import this file stay light.
    let shown = plan.data;
    try {
      shown = (await import('./membershipShown')).membershipShown(plan.data, link);
    } catch (e) {
      console.warn('[ForgeErr] gym reminders: the shown answer', e);
    }
    await keepMembership(link.memberId, shown, { stillMine });
    await stillMine(); // it keeps nothing, and says nothing, when that changed
  }
  else if (!('missing' in plan) && plan.error.kind !== 'offline' && plan.error.kind !== 'timeout') console.warn('[ForgeErr] gym reminders: the plan', plan.error);
  await scheduleNow();
}

/** Set the reminders again from what the phone keeps (no call to the gym). */
export function refreshGymReminders(): Promise<void> {
  return serial(scheduleNow);
}

/** A saved store read back, waiting 5 s at most (a background start asks before it is). */
async function loaded(p: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void }): Promise<boolean> {
  if (p.hasHydrated()) return true;
  await new Promise<void>((resolve) => {
    let unsub: () => void = () => undefined;
    const timer = setTimeout(() => {
      unsub();
      resolve();
    }, 5000);
    unsub = p.onFinishHydration(() => {
      clearTimeout(timer);
      unsub();
      resolve();
    });
  });
  return p.hasHydrated();
}

let refreshing = false;
/**
 * R-763: the background job's part (noticeAlertsRun, about every 15 minutes). When the kept plan or dates
 * are old (gymFactsNeedRefresh: 6 hours, or before the 9:30 reminders), read the gym again and set the
 * reminders from the fresh answer. One try per 3 hours whether it worked or not. Android only, with the
 * switch on and a gym; asks nothing until the saved stores are read back. Never rejects.
 */
export async function refreshGymRemindersIfOld(): Promise<void> {
  if (refreshing) return;
  refreshing = true;
  try {
    if (!N()) return;
    const { useMemberPlan } = await import('@/plan/memberPlanStore');
    const ready = await Promise.all([useGymShop.persist, usePhonePrefs.persist, useMemberPlan.persist].map(loaded));
    if (!ready.every(Boolean)) return;
    const link = useGymShop.getState().link;
    if (!link || !usePhonePrefs.getState().gymRemindersOn) return;
    const [auto, plan, offer, tried] = await Promise.all([
      readKeptAnswer(link.memberId),
      readKeptMembership(link.memberId),
      readKeptOfferAnswer(link.memberId),
      readJson(GYM_REMINDERS_TRIED_KEY),
    ]);
    // No 0029 on the server keeps no dates, and a gym with no offer keeps no offer: only kept copies count.
    // No plan kept yet (never read): null, so the gym is read.
    const readAt = oldestRead(plan?.at, ...(auto ? [auto.at] : []), ...(offer ? [offer.at] : []));
    const t = tried && typeof tried === 'object' ? (tried as { memberId?: unknown; at?: unknown }) : null;
    const triedAt = t && t.memberId === link.memberId ? keptAt(t) : null;
    const now = new Date();
    if (!gymFactsNeedRefresh(readAt, now, triedAt)) return;
    await writeJson(GYM_REMINDERS_TRIED_KEY, { memberId: link.memberId, at: now.getTime() });
    // R-763 review: a kept offer is read again too, so its "offer ending" reminders follow a fresh copy.
    if (offer) await (await import('./offerActions')).rereadKeptOffer(link);
    await syncGymReminders();
  } catch (e) {
    console.warn('[ForgeErr] gym reminders: the background read', e);
  } finally {
    refreshing = false;
  }
}

/** Every gym reminder off (left the gym, erase, switched off). Keeps nothing set. */
export function cancelGymReminders(): Promise<void> {
  return serial(cancelNow);
}

/**
 * Every gym reminder Android holds. The old prefix (review NIT 9: 'forgeai-gym-<day>') starts the
 * new one too, so a phone that had the first build's ids sees them here and they are cancelled.
 */
async function scheduledIds(n: NotificationsModule): Promise<string[]> {
  const all = await n.getAllScheduledNotificationsAsync();
  return all.map((r) => r.identifier).filter((id) => id.startsWith(OLD_GYM_REMINDER_PREFIX));
}

async function cancelNow(): Promise<void> {
  const n = N();
  if (n) for (const id of await scheduledIds(n)) await n.cancelScheduledNotificationAsync(id);
  try {
    await AsyncStorage.removeItem(GYM_REMINDERS_STAMP_KEY);
  } catch (e) {
    console.warn('[ForgeErr] gym reminders: forgetting the stamp', e);
  }
  // Review NIT 4: a one-off set for a morning still ahead never came; it may come later.
  const h = await readHistory();
  if (h.old || Object.keys(h.gyms).length > 0) await writeHistory(cameOnly(h));
}

/**
 * The phone joined a gym in the app just now (joinGym): kept so a member new to the app gets the
 * welcome (review SHOULD 1). A phone that joined before R-86 has no record: no app welcome.
 */
export async function noteAppJoin(memberId: string): Promise<void> {
  const joined = { memberId, at: Date.now() };
  // At once: trainer sharing starts on this day (R-551), and the queue below can wait for a slow read of the gym.
  await writeJson(GYM_REMINDERS_JOINED_KEY, joined);
  // R-1144: and again behind the forgetting of a leave just before it, which takes the day away.
  await serial(async () => {
    if (useGymShop.getState().link?.memberId === memberId) await writeJson(GYM_REMINDERS_JOINED_KEY, joined);
  });
}

async function readAppJoinedAt(memberId: string): Promise<number | null> {
  const v = await readJson(GYM_REMINDERS_JOINED_KEY);
  if (!v || typeof v !== 'object') return null;
  const o = v as { memberId?: unknown; at?: unknown };
  return o.memberId === memberId && typeof o.at === 'number' ? o.at : null;
}

/** R-551: the local day this phone joined this gym in the app (noteAppJoin); null when none was kept. */
export async function appJoinedOn(memberId: string): Promise<string | null> {
  const at = await readAppJoinedAt(memberId);
  return at == null ? null : toISO(new Date(at));
}

/**
 * R-551: for a phone with no join day kept: the first day it shared with this gym's trainers, kept per member
 * (`today` the first time). Nothing older than it is ever sent.
 */
export async function shareFirstSeenOn(memberId: string, today: string): Promise<string> {
  const v = await readJson(GYM_SHARE_SINCE_KEY);
  if (v && typeof v === 'object') {
    const o = v as { memberId?: unknown; day?: unknown };
    if (o.memberId === memberId && typeof o.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.day)) return o.day;
  }
  await writeJson(GYM_SHARE_SINCE_KEY, { memberId, day: today });
  return today;
}

/**
 * F218: the gym's start date for this member, once the gym's server gave it (keepGymJoinDay); null when none is
 * kept for this member. Kept so one failed read later (offline) never shrinks what the trainers see.
 */
export async function keptGymJoinDay(memberId: string): Promise<string | null> {
  const v = await readJson(GYM_JOIN_DAY_KEY);
  if (!v || typeof v !== 'object') return null;
  const o = v as { memberId?: unknown; day?: unknown };
  return o.memberId === memberId && typeof o.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.day) ? o.day : null;
}

export async function keepGymJoinDay(memberId: string, day: string): Promise<void> {
  await writeJson(GYM_JOIN_DAY_KEY, { memberId, day });
}

/** What is set, as a string: changed words, times or colour mean set them again. PURE. */
export function gymStampKey(reminders: readonly PlannedReminder[], accent: string): string {
  return JSON.stringify({ r: reminders.map((x) => [x.id, x.at, x.title, x.body]), accent, offset: new Date().getTimezoneOffset() });
}

/**
 * R-1208: how this member checks in at a gym with check-in by location, so the words name it. Loaded here only, so the modules that
 * import this file stay light. No answer = no: the reminder comes with its old words.
 */
async function wayByLocation(): Promise<NearWay | null> {
  try {
    return await (await import('./nearCheckInRun')).nearForReminder();
  } catch (e) {
    console.warn('[ForgeErr] gym reminders: is this member checked in by location', e);
    return null;
  }
}

async function scheduleNow(): Promise<void> {
  const link = useGymShop.getState().link;
  if (!link || !usePhonePrefs.getState().gymRemindersOn) return cancelNow();
  const n = N();
  if (!n) return;
  const [kept, plan, offer, history, appJoinedAt] = await Promise.all([
    readKeptAnswer(link.memberId),
    readKeptMembership(link.memberId),
    readKeptOfferAnswer(link.memberId),
    readHistory(),
    readAppJoinedAt(link.memberId),
  ]);
  const answer = kept?.answer ?? fallbackAnswer();
  // Only the reminder of the workout offer reads it.
  const near = offer?.answer.me ? await wayByLocation() : null;
  const out = planGymReminders({
    now: new Date(),
    memberId: link.memberId,
    gymName: link.gymName,
    settings: answer.settings,
    membership: plan?.answer ?? null,
    dates: answer.dates,
    offer: offer?.answer ?? null,
    sent: sentOf(history, link),
    appJoinedAt,
    // R-763: each reminder only for mornings its kept copy can still vouch for (FRESH.gymFacts).
    readAt: { plan: plan?.at ?? null, dates: kept?.at ?? null, offer: offer?.at ?? null },
    near,
  });
  const stamp = gymStampKey(out.reminders, color.accent);
  const have = await scheduledIds(n);
  const want = out.reminders.map((r) => r.id);
  const same = (await readJson(GYM_REMINDERS_STAMP_KEY)) === stamp && have.length === want.length && want.every((id) => have.includes(id));
  if (!same) {
    await n.setNotificationChannelAsync(GYM_CHANNEL, {
      name: 'Gym reminders',
      description: 'Plan ending, birthday wishes and other reminders from your gym',
      importance: n.AndroidImportance.DEFAULT,
      showBadge: false,
    });
    for (const id of have) await n.cancelScheduledNotificationAsync(id);
    for (const r of out.reminders) {
      await n.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: { kind: 'gym', route: GYM_REMINDER_ROUTE, case: r.kase }, color: color.accent },
        trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: GYM_CHANNEL },
      });
    }
    await writeJson(GYM_REMINDERS_STAMP_KEY, stamp);
    // R-763: one line per change of the set (no member data): the phone run (part u763) reads which kinds are set and for
    // which day, to prove nothing is set past what the kept copy can vouch for.
    console.log(`[Forge] gym reminders set: ${out.reminders.length} (${out.reminders.map((r) => `${r.kase}@${r.day}`).join(', ')})`);
  }
  // What was set for another gym was cancelled above (a change of gym without a leave).
  const others = cameOnly(history);
  await writeHistory({
    gyms: { ...others.gyms, [link.gymId]: out.sent },
    old: others.old?.memberId === link.memberId ? null : others.old,
  });
}

/**
 * Leave the gym / BAD_KEY: everything off and forgotten, except which one-offs already came (R-1144: a new join at the
 * same gym must not bring the welcome back). `erase` (Erase all data): that goes too. Never rejects.
 */
export function forgetGymReminders(how: { erase?: boolean } = {}): Promise<void> {
  // Review NIT 8: in the same queue, so a refresh waiting behind it cannot set them again from
  // what was kept before the keys went.
  return serial(async () => {
    await cancelNow();
    for (const k of GYM_REMINDER_STORAGE_KEYS) {
      if (k === GYM_REMINDERS_SENT_KEY && !how.erase) continue;
      try {
        await AsyncStorage.removeItem(k);
      } catch (e) {
        console.warn('[ForgeErr] gym reminders: forgetting', k, e);
      }
    }
  });
}

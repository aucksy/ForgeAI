/**
 * The gym's real shop (S2): the calls to the server. Each one is a `member_*` function in
 * supabase/migrations/0002_shop.sql, called as the anonymous role with this phone's MEMBER KEY —
 * no account, no sign-in. Every answer comes back as { ok, data } or { ok: false, error } with
 * the error already read (gym.ts → classifyRpcError), so screens only ever pick words.
 *
 * Kept out of the pure modules: the Supabase client is native-backed (AsyncStorage), and the
 * unit tests alias those packages to throwing stubs.
 */
import { isAuthRetryableFetchError } from '@supabase/supabase-js';

import { getSupabase } from '@/cloud/client';
import { orStopped } from '@/lib/fetchTimeout';
import { OnceBook, onceHash } from '@/lib/onceId';

import { classifyRpcError, failedRead, gymNowFromMe, linkFromJoin, orderFromRow, ordersFromRows, previewFromRow, productsFromRows, type GymError, type GymNow, type GymPreview } from './gym';
import { autoAnswerFromRow, type AutoRemindersAnswer } from './autoReminders';
import { checkInFromRow, type CheckInAnswer } from './checkIn';
import { gymPlansFromRow, type GymPlansAnswer } from './gymPlans';
import { gymWodAnswerFromRow, type GymWodAnswer } from './gymWod';
import { gymDietsFromRow, gymMeasuresFromRow, type GymDietsAnswer, type GymMeasuresAnswer } from './gymBody';
import { gymHoursFromRow } from './gymTimings';
import { busyFromRow, type GymBusy } from './gymBusy';
import { machineBusyFromRow, type MachineBusyAnswer, type PushWorkout } from './machineBusy';
import { boardFromRow, type Board, type BoardDay } from './leaderboard';
import { mateBoardFrom, mateProfileFrom, type MateBoard, type MateProfile, type MateShare } from './mateProfile';
import type { GymHours } from '@forgeai/theme';
import { deskReadOf, membershipFromRow, type DeskRead, type MembershipAnswer, type RelinkRead } from './membership';
import { inboxFromRows, type InboxMessage } from './inbox';
import { nearVisitFromRow, spotsFromRow, type NearSent, type NearSpot } from './nearCheckIn';
import { offerErrorOf, offersFromRow, type OffersAnswer } from './offer';
import { askAnswerFromRow, planRequestsFromRow, type PlanRequest, type PlanRequestsAnswer } from './planRequest';
import { reportAnswerFromRow, reportRequestsFromRow, type ReportRequest, type ReportRequestsAnswer } from './gymReport';
import { trainerHelpFrom, trainerStatusFrom, type TrainerStatus, type TrainerSummary } from './trainerShare';
import { askChoicesFrom, askQuestionsFrom, askSentFrom, type AskChoices, type AskQuestion } from './askTrainer';
import { talkChoicesFrom, talkSentFrom, talkThreadsFrom, talkUnreadFrom, type TalkChoices, type TalkKind, type TalkThread, type TalkTo } from './gymTalk';
import { friendInviteFrom, type FriendInvite } from './bringFriend';
import { staffDoorFromRow, type StaffDoorAnswer } from './staffDoor';
import { claimAnswerFrom, findAnswerFrom, type ClaimAnswer, type FindAnswer } from './findGym';
import { askDeskFrom, askDeskShape, joinTicketFrom, notOnListFrom, relinkedFrom, type AskDeskAnswer, type JoinTicketAnswer, type NotOnListAnswer } from './frontDesk';
import { matchesFromFoundGyms, signInAnswerFrom, type SignInAnswer } from '@/onboarding/phoneSignIn';
import { addedAnswerFrom, addedClaimFrom, missingFunction, type AddedAnswer, type ClaimAnswer as AddedClaimAnswer } from './gymAddedYou';
import { gymJoinDayFrom, type RecentWorkout } from './trainerRecent';
import { qaDeskAskAnswer, qaDeskReadAnswer, qaDeskStart } from './membershipQa';
import type { GymLink, GymOrder, Product } from './types';

/**
 * R-1103 #5: a failed desk request is recorded. The crash reporter loads only on a failure (it reads expo-constants,
 * which unit tests of this file do not load), and a report can never break the request.
 */
function reportDeskFailure(where: string, error: Error): void {
  void import('@/lib/reportCaught').then((m) => m.reportCaught(where, error)).catch((e: unknown) => console.warn('[gym] the desk failure report could not load', e));
}

/** `unreached` (join-one-journey F475): the call never reached a server (kind 'offline' with no HTTP status). */
export type GymResult<T> = { ok: true; data: T } | { ok: false; error: GymError; unreached?: boolean };

/** How long a call may take before the app stops waiting (ms). An order gets longer: it writes. */
const READ_MS = 15000;
const WRITE_MS = 30000;

/**
 * PostgREST's "no function with these argument names". A server the newest migration has not
 * reached yet answers this to an argument it does not know (audit C6-1, C6-6: 0020's ids).
 */
const NO_SUCH_FUNCTION = 'PGRST202';

type CallResult = GymResult<unknown> & { noSuchFunction?: boolean; message?: string };

/**
 * R-1142: calls that do harm without the sign-in of a signed-in member. For a minute after a renewal that got no answer
 * the library sends calls without it: `member_join` would make a second entry of her at the gym, and `phone_account_gyms`
 * would answer NOT_PHONE_ACCOUNT, which clears her "A gym added you" card. `phone_account_claim` would get the same refusal,
 * and a refusal ends the later tries of an owed gym link (R-1140, gymLinkOwed.ts). All other calls work by the gym key or a
 * proof.
 */
const NEEDS_SIGN_IN = new Set(['member_join', 'phone_account_gyms', 'phone_account_claim']);

async function call(fn: string, args: Record<string, unknown>, timeoutMs: number): Promise<CallResult> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const server = getSupabase();
    let token: string | null = null;
    if (NEEDS_SIGN_IN.has(fn)) {
      const { data, error } = await orStopped(server.auth.getSession(), ac.signal);
      if (!data.session && error && isAuthRetryableFetchError(error)) {
        console.warn(`[gym] ${fn} not sent: the sign-in could not be renewed yet`);
        return { ok: false, error: { kind: 'timeout' } };
      }
      token = data.session?.access_token ?? null;
    }
    const request = server.rpc(fn, args).abortSignal(ac.signal);
    // orStopped: the client waits for the renewal of the sign-in before it looks at the stop signal.
    const res = await orStopped(token ? request.setHeader('Authorization', `Bearer ${token}`) : request, ac.signal);
    if (res.error) {
      const noSuchFunction = (res.error as { code?: unknown }).code === NO_SUCH_FUNCTION;
      const message = (res.error as { message?: unknown }).message;
      const read = classifyRpcError(res.error, res.status);
      const unreached = read.kind === 'offline' && res.status === 0;
      // F475: a server answered with an error whose text only sounds like no signal: the words may not say "No internet".
      const error: GymError = read.kind === 'offline' && res.status > 0 ? { ...read, answered: true } : read;
      return { ok: false, error, ...(unreached ? { unreached } : {}), ...(noSuchFunction ? { noSuchFunction } : {}), ...(typeof message === 'string' ? { message } : {}) };
    }
    return { ok: true, data: res.data };
  } catch (e) {
    // Not configured, or the fetch threw past the client (an abort is re-thrown by it).
    const err = e as { name?: string; message?: string } | undefined;
    if (err?.name === 'AbortError') return { ok: false, error: { kind: 'timeout' } };
    const error = classifyRpcError(err ?? {}, 0);
    return { ok: false, error, ...(error.kind === 'offline' ? { unreached: true } : {}) };
  } finally {
    clearTimeout(timer);
  }
}

/** F153: the calls of the Gym feed stand in feed/feedApi.ts. */
export { call as gymCall, READ_MS as GYM_READ_MS, WRITE_MS as GYM_WRITE_MS };

/**
 * A call with an argument only newer servers know (`extra`): when the server has not had that
 * migration yet, the same call is made again without it, so this app works before and after.
 */
async function callWithNewer(fn: string, args: Record<string, unknown>, extra: Record<string, unknown>, timeoutMs: number): Promise<CallResult> {
  const r = await call(fn, { ...args, ...extra }, timeoutMs);
  if (r.ok || !r.noSuchFunction) return r;
  return call(fn, args, timeoutMs);
}

/**
 * R-630: the under-18 delete by the gym member's own key (0101): trainer summary, leaderboard days and row,
 * pop-up code. The gym's own member record stays. `missing`: the server has not had 0101 yet.
 */
/** R-630 slice B: the member's terms tick on their gym member record (0110). `missing` = the server has no 0110 yet. */
export async function apiTermsTick(key: string, version: string, how: string): Promise<GymResult<true> | { ok: false; missing: true }> {
  const r = await call('member_terms_tick', { p_key: key, p_version: version, p_how: how }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  return { ok: true, data: true };
}

export async function apiGymUnder18Delete(key: string): Promise<GymResult<true> | { ok: false; missing: true }> {
  const r = await call('gym_member_under18_delete', { p_key: key }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  return (r.data as { deleted?: unknown } | null)?.deleted === true ? { ok: true, data: true } : { ok: false, error: { kind: 'other' } };
}

/** Join a gym. `joinId` (audit C6-6): the same id again within a day is the same member (0020). */
export async function apiJoin(code: string, name: string, joinId?: string): Promise<GymResult<GymLink>> {
  const base = { p_code: code, p_name: name };
  const r = joinId ? await callWithNewer('member_join', base, { p_join_id: joinId }, WRITE_MS) : await call('member_join', base, WRITE_MS);
  if (!r.ok) return r;
  const link = linkFromJoin(r.data);
  return link ? { ok: true, data: link } : { ok: false, error: { kind: 'other' } };
}

/**
 * R-458 "Do you run a gym on MettleUp?": the owner's or desk person's own admin sign-in (staff_sign_in, the same
 * tries and locks as the admin app), only to learn their gym's code. The session the server makes is signed out
 * at once and its key is never kept, returned or logged. 'OFFLINE' = no answer at all.
 */
export async function apiStaffGymCode(phone: string, pin: string): Promise<StaffDoorAnswer | { ok: false; problem: 'OFFLINE' }> {
  const r = await call('staff_sign_in', { p_phone: phone, p_code: pin, p_device: 'MettleUp member app (opens the gym)' }, READ_MS);
  if (!r.ok) {
    console.warn('[gym] staff sign-in for the gym look failed', r.error.kind);
    return r.error.kind === 'offline' || r.error.kind === 'timeout' ? { ok: false, problem: 'OFFLINE' } : { ok: false, problem: 'OTHER' };
  }
  const row = r.data as { sessionKey?: unknown } | null;
  const key = row && typeof row.sessionKey === 'string' ? row.sessionKey : null;
  if (key) {
    // Signed out at once: this phone is not a staff device. Best try; the owner can also end it from the admin app.
    void call('staff_sign_out', { p_key: key }, READ_MS).then((o) => {
      if (!o.ok) console.warn('[gym] staff sign-out after the gym look failed', o.error.kind);
    });
  }
  return staffDoorFromRow(r.data);
}

/** The gym's messages for this member (member_messages, 0008), newest first. */
export async function apiMessages(key: string): Promise<GymResult<InboxMessage[]>> {
  const r = await call('member_messages', { p_key: key }, READ_MS);
  return r.ok ? { ok: true, data: inboxFromRows(r.data) } : r;
}

/** Tell the gym these messages were shown (member_saw_messages, 0008). */
export async function apiSawMessages(key: string, ids: string[]): Promise<GymResult<number>> {
  const r = await call('member_saw_messages', { p_key: key, p_ids: ids }, READ_MS);
  return r.ok ? { ok: true, data: Number(r.data) || 0 } : r;
}

/** What a join code is, before joining (gym_preview, 0007): null data = no gym has that code. */
export async function apiPreview(code: string): Promise<GymResult<GymPreview | null>> {
  const r = await call('gym_preview', { p_code: code }, READ_MS);
  return r.ok ? { ok: true, data: previewFromRow(r.data) } : r;
}

/** The gym as it is now (name, brand) — member_me. Also tells the gym this phone is still in use. */
export async function apiMe(key: string): Promise<GymResult<GymNow>> {
  const r = await call('member_me', { p_key: key }, READ_MS);
  if (!r.ok) return r;
  const now = gymNowFromMe(Array.isArray(r.data) ? r.data[0] : r.data);
  return now ? { ok: true, data: now } : { ok: false, error: { kind: 'other' } };
}

/**
 * T66: the gym's MettleUp pack (member_gym_pack, 0046): the raw word, or null for none. Only called while
 * PLAN_GATE_ON is on. A server without 0046 answers `missing` (every feature then stays on).
 */
export async function apiGymPack(key: string): Promise<GymResult<unknown> | { ok: false; missing: true }> {
  const r = await call('member_gym_pack', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  const row = Array.isArray(r.data) ? r.data[0] : r.data;
  return { ok: true, data: row && typeof row === 'object' ? (row as { pack?: unknown }).pack ?? null : null };
}

export async function apiProducts(key: string): Promise<GymResult<Product[]>> {
  const r = await call('member_products', { p_key: key }, READ_MS);
  return r.ok ? { ok: true, data: productsFromRows(r.data) } : r;
}

export async function apiOrders(key: string): Promise<GymResult<GymOrder[]>> {
  const r = await call('member_orders', { p_key: key }, READ_MS);
  return r.ok ? { ok: true, data: ordersFromRows(r.data) } : r;
}

/**
 * Place an order. `orderId` (audit C6-1) is this phone's own id for it: the gym keeps it once, so
 * sending the same id again returns that order instead of writing a second one (0020).
 */
export async function apiPlaceOrder(key: string, lines: { productId: string; optionId: string | null; qty: number }[], orderId?: string): Promise<GymResult<GymOrder>> {
  const base = { p_key: key, p_lines: lines };
  const r = orderId ? await callWithNewer('member_place_order', base, { p_order_id: orderId }, WRITE_MS) : await call('member_place_order', base, WRITE_MS);
  if (!r.ok) return r;
  // A function returning one row comes back as that row (PostgREST); be lenient with a 1-row array.
  const order = orderFromRow(Array.isArray(r.data) ? r.data[0] : r.data);
  return order ? { ok: true, data: order } : { ok: false, error: { kind: 'other' } };
}

export async function apiCancelOrder(key: string, orderId: string): Promise<GymResult<GymOrder>> {
  const r = await call('member_cancel_order', { p_key: key, p_order: orderId }, WRITE_MS);
  if (!r.ok) return r;
  const order = orderFromRow(Array.isArray(r.data) ? r.data[0] : r.data);
  return order ? { ok: true, data: order } : { ok: false, error: { kind: 'other' } };
}

/**
 * QR self check-in (member_check_in, 0015): this member at the gym whose code the poster carries.
 * `phone` only when the member just typed it (the server keeps it for next time).
 */
export async function apiCheckIn(key: string, code: string, phone: string | null): Promise<GymResult<CheckInAnswer>> {
  const r = await call('member_check_in', { p_key: key, p_code: code, p_phone: phone }, WRITE_MS);
  if (!r.ok) return r;
  const answer = checkInFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/**
 * R-1208 check-in by location (member_checkin_spots): the spot of the member's own gym, or an empty list when there is
 * nothing for this member. `missing`: the server has not had the function yet, so the app has no such feature.
 */
export async function apiCheckinSpots(key: string): Promise<GymResult<NearSpot[]> | { ok: false; missing: true }> {
  const r = await call('member_checkin_spots', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  const spots = spotsFromRow(r.data);
  return spots ? { ok: true, data: spots } : { ok: false, error: { kind: 'other' } };
}

/**
 * R-1208: the visit of a member whose phone was at the gym `minutesAgo`, sent after the workout is saved
 * (member_check_in_near). These three values are all that leaves the phone: never a place, never a distance.
 */
export async function apiCheckInNear(key: string, code: string, minutesAgo: number): Promise<NearSent> {
  // The server takes whole minutes.
  const r = await call('member_check_in_near', { p_key: key, p_code: code, p_minutes_ago: Math.round(minutesAgo) }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  const answer = nearVisitFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/**
 * "My membership" (member_membership, 0023). `missing`: the server has not had 0023 yet, so the
 * app simply shows nothing (the card stays hidden) until it has.
 */
export async function apiMembership(key: string): Promise<GymResult<MembershipAnswer> | { ok: false; missing: true }> {
  // QA builds only: the Gym tab card draws the made-up answer after this read, so the kept one is there first.
  const kept = qaDeskStart();
  if (kept) await kept;
  const r = await call('member_membership', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  const answer = membershipFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/**
 * Automatic reminders (member_auto_reminders, 0029, R-86): the owner's switches and the member's
 * birthday (MM-DD), joining day and last check-in day. `missing`: the server has not had 0029 yet,
 * so the phone uses the built-in defaults.
 */
export async function apiAutoReminders(key: string): Promise<GymResult<AutoRemindersAnswer> | { ok: false; missing: true }> {
  const r = await call('member_auto_reminders', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  const answer = autoAnswerFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/**
 * Workout plans the gym sent (member_gym_plans, 0024). `missing`: the server has not had 0024 yet —
 * nothing happens until it has.
 */
export async function apiGymPlans(key: string): Promise<GymResult<GymPlansAnswer> | { ok: false; missing: true }> {
  const r = await call('member_gym_plans', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  const answer = gymPlansFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/**
 * Today's workout from the gym (member_gym_wod, 0051, F151). `missing`: the server has not had 0051 yet, so
 * the Workout tab shows no card.
 */
export async function apiGymWod(key: string): Promise<GymResult<GymWodAnswer> | { ok: false; missing: true }> {
  const r = await call('member_gym_wod', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  const answer = gymWodAnswerFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/**
 * Measurements the gym's trainer took (member_measurements, 0035, R-120). `missing`: the server has
 * not had 0035 yet; nothing happens until it has.
 */
export async function apiGymMeasures(key: string): Promise<GymResult<GymMeasuresAnswer> | { ok: false; missing: true }> {
  const r = await call('member_measurements', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  const answer = gymMeasuresFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/** Diet plans the gym sent (member_diet_plans, 0035, R-120). `missing`: the server has not had 0035 yet. */
export async function apiGymDiets(key: string): Promise<GymResult<GymDietsAnswer> | { ok: false; missing: true }> {
  const r = await call('member_diet_plans', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  const answer = gymDietsFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/**
 * The gym's opening hours (member_gym_timings, 0036, R-124). `missing`: the server has not had 0036
 * yet; nothing shows until it has.
 */
export async function apiGymTimings(key: string): Promise<GymResult<{ gymId: string; gymName: string; hours: GymHours | null }> | { ok: false; missing: true }> {
  const r = await call('member_gym_timings', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  const answer = gymHoursFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/**
 * The gym leaderboard (member_board, 0037, R-133). `missing`: the server has not had 0037 yet; no
 * card shows until it has.
 */
export async function apiBoard(key: string): Promise<GymResult<Board> | { ok: false; missing: true }> {
  const r = await call('member_board', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  const answer = boardFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/**
 * How busy the gym is now and at each hour (member_gym_busy, 0039, R-163). data null: the gym has too
 * few check-ins yet (or the answer is not one): no card. `missing`: the server has not had 0039 yet.
 */
export async function apiGymBusy(key: string): Promise<GymResult<GymBusy | null> | { ok: false; missing: true }> {
  const r = await call('member_gym_busy', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  return { ok: true, data: busyFromRow(r.data) };
}

/**
 * Send this phone's day totals (member_board_push, 0037): per day only the number of workouts and
 * the kg, and the member's name switch. `missing`: the server has not had 0037 yet.
 */
export async function apiBoardPush(key: string, days: readonly BoardDay[], showName: boolean): Promise<GymResult<true> | { ok: false; missing: true }> {
  const r = await call('member_board_push', { p_key: key, p_days: days, p_show_name: showName }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : r;
  const data = Array.isArray(r.data) ? r.data[0] : r.data;
  return (data as { ok?: unknown } | null)?.ok === true ? { ok: true, data: true } : { ok: false, error: { kind: 'other' } };
}

// ------------------------------------------------------------------ pause / renew requests (0044, F150)

export type PlanRequestCall<T> = { ok: true; data: T } | { ok: false; missing: true } | { ok: false; refused: string } | { ok: false; error: GymError };

/**
 * The member's pause / renew requests and the plans they may renew on (member_plan_requests).
 * `missing`: the server has not had 0044 yet, so the two buttons stay hidden.
 */
export async function apiPlanRequests(key: string): Promise<PlanRequestCall<PlanRequestsAnswer>> {
  const r = await call('member_plan_requests', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const answer = planRequestsFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/** Ask the desk to pause (from..to) or renew (on a plan) (member_ask_plan_change). */
export async function apiAskPlanChange(
  key: string,
  ask: { kind: 'freeze'; from: string; to: string } | { kind: 'renew'; planId: string },
): Promise<PlanRequestCall<PlanRequest>> {
  const args = ask.kind === 'freeze'
    ? { p_key: key, p_kind: 'freeze', p_from: ask.from, p_to: ask.to, p_plan: null }
    : { p_key: key, p_kind: 'renew', p_from: null, p_to: null, p_plan: ask.planId };
  const r = await call('member_ask_plan_change', args, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const answer = askAnswerFromRow(r.data);
  if (!answer) return { ok: false, error: { kind: 'other' } };
  return answer.ok ? { ok: true, data: answer.request } : { ok: false, refused: answer.refused };
}

/** Take back a request the desk has not answered yet (member_cancel_plan_request). True when it was. */
export async function apiCancelPlanRequest(key: string, requestId: string): Promise<PlanRequestCall<boolean>> {
  const r = await call('member_cancel_plan_request', { p_key: key, p_request: requestId }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const data = Array.isArray(r.data) ? r.data[0] : r.data;
  return { ok: true, data: (data as { cancelled?: unknown } | null)?.cancelled === true };
}

/** Tell the gym the member has read these answers, so they stop showing (member_saw_plan_requests). */
export async function apiSawPlanRequests(key: string, ids: string[]): Promise<PlanRequestCall<number>> {
  const r = await call('member_saw_plan_requests', { p_key: key, p_ids: ids }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  return { ok: true, data: Number(r.data) || 0 };
}

// ------------------------------------------------------------------ workout reports the gym asks for (0045, F121)

/** A report can be a few MB on a slow gym connection: more time than a plain write. */
const REPORT_MS = 60000;

/**
 * The gym's waiting request for this member's workout report (member_report_requests).
 * `missing`: the server has not had 0045 yet, so the card stays hidden.
 */
export async function apiReportRequests(key: string): Promise<PlanRequestCall<ReportRequestsAnswer>> {
  const r = await call('member_report_requests', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const answer = reportRequestsFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/** The member's yes or no to the gym's request (member_answer_report_request). */
export async function apiAnswerReportRequest(key: string, requestId: string, answer: 'yes' | 'no'): Promise<PlanRequestCall<ReportRequest>> {
  const r = await call('member_answer_report_request', { p_key: key, p_request: requestId, p_answer: answer }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const a = reportAnswerFromRow(r.data);
  if (!a) return { ok: false, error: { kind: 'other' } };
  return a.ok ? { ok: true, data: a.request } : { ok: false, refused: a.refused };
}

/** Send the report the phone made to the gym that asked, after the yes (member_attach_report). */
export async function apiAttachReport(key: string, requestId: string, file: { csv: string; workouts: number; sets: number }): Promise<PlanRequestCall<ReportRequest>> {
  const r = await call('member_attach_report', { p_key: key, p_request: requestId, p_csv: file.csv, p_workouts: file.workouts, p_sets: file.sets }, REPORT_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const a = reportAnswerFromRow(r.data);
  if (!a) return { ok: false, error: { kind: 'other' } };
  return a.ok ? { ok: true, data: a.request } : { ok: false, refused: a.refused };
}

// ------------------------------------------------------------------ gym mate profiles (0040, R-164)

export type MateCall<T> = { ok: true; data: T } | { ok: false; missing: true } | { ok: false; notShared: true } | { ok: false; error: GymError };

/** Share this member's recent workouts (member_mate_share). Never the bio (R-862: MATE_BIO_SHARED = false). `missing`: 0040 is not live yet. */
export async function apiMateShare(key: string, share: MateShare): Promise<MateCall<true>> {
  const r = await call('member_mate_share', { p_key: key, p_profile: share }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const data = Array.isArray(r.data) ? r.data[0] : r.data;
  return (data as { ok?: unknown } | null)?.ok === true ? { ok: true, data: true } : { ok: false, error: { kind: 'other' } };
}

/** Delete everything this member shared (member_mate_stop). */
export async function apiMateStop(key: string): Promise<MateCall<true>> {
  const r = await call('member_mate_stop', { p_key: key }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  return { ok: true, data: true };
}

/** Which leaderboard rows open a profile (member_mate_board). */
export async function apiMateBoard(key: string): Promise<MateCall<MateBoard>> {
  const r = await call('member_mate_board', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const answer = mateBoardFrom(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/** A gym mate's shared profile (member_mate_profile). `notShared`: they stopped sharing, hid their name, or left. */
export async function apiMateProfile(key: string, profile: string): Promise<MateCall<MateProfile>> {
  const r = await call('member_mate_profile', { p_key: key, p_profile: profile }, READ_MS);
  if (!r.ok) {
    if (r.noSuchFunction) return { ok: false, missing: true };
    if (r.message?.trim() === 'NOT_SHARED') return { ok: false, notShared: true };
    return { ok: false, error: r.error };
  }
  const answer = mateProfileFrom(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

// ------------------------------------------------------------------ the workout offer (0025)

/**
 * An answer from the workout offer's functions. `missing`: the server has not had 0025 yet, so the
 * offer card simply does not appear. `refused`: the gym said no ({error: 'NO_PLAN'} and the like).
 */
export type OfferResult = { ok: true; data: OffersAnswer } | { ok: false; missing: true } | { ok: false; refused: string } | { ok: false; error: GymError };

function offerResult(r: CallResult): OfferResult {
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const answer = offersFromRow(r.data);
  if (answer) return { ok: true, data: answer };
  const code = offerErrorOf(r.data);
  return code ? { ok: false, refused: code } : { ok: false, error: { kind: 'other' } };
}

/** The gym's workout offer for this member (member_offers). */
export async function apiOffers(key: string): Promise<OfferResult> {
  return offerResult(await call('member_offers', { p_key: key }, READ_MS));
}

/** "Join the offer", with the version of the consent words the member saw (member_join_offer). */
export async function apiJoinOffer(key: string, offerId: string, notice: string): Promise<OfferResult> {
  return offerResult(await call('member_join_offer', { p_key: key, p_offer: offerId, p_notice: notice }, WRITE_MS));
}

/** The DATES of counted workouts, nothing else (member_offer_days). The gym checks each against its register. */
export async function apiOfferDays(key: string, offerId: string, days: string[]): Promise<OfferResult> {
  return offerResult(await call('member_offer_days', { p_key: key, p_offer: offerId, p_days: days }, WRITE_MS));
}

/** "Leave the offer" (member_leave_offer): the gym deletes the dates. True when the gym confirmed. */
export async function apiLeaveOffer(key: string, offerId: string): Promise<{ ok: true } | { ok: false; missing?: true; error?: GymError }> {
  const r = await call('member_leave_offer', { p_key: key, p_offer: offerId }, WRITE_MS);
  if (r.ok) return { ok: true };
  return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
}

/**
 * Stop the key working on the server (member_leave also clears the member's numbers). Short, so
 * Leave and Erase never hang. True when the gym confirmed, or no longer knows the key (an earlier
 * leave whose answer was lost); false when it could not be reached — pendingLeave.ts sends it again.
 */
export async function apiLeaveQuietly(key: string, timeoutMs = 6000): Promise<boolean> {
  const r = await call('member_leave', { p_key: key }, timeoutMs);
  return r.ok || r.error.kind === 'BAD_KEY';
}

/**
 * R-153 step 2: this phone's push address (Firebase), so the gym's messages and offers pop up at
 * once (member_save_push_token / member_clear_push_token, 0038). `missing`: the server has not had
 * 0038 yet (the phone's own 15-minute check still works); the app tries again on a later start.
 */
export type PushTokenResult = { ok: true } | { ok: false; missing?: true; error?: GymError };

export async function apiSavePushToken(key: string, token: string, platform: 'android' | 'ios' = 'android'): Promise<PushTokenResult> {
  const r = await call('member_save_push_token', { p_key: key, p_token: token, p_platform: platform }, WRITE_MS);
  if (r.ok) return { ok: true };
  return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
}

/** Forget this phone's push address (the switch went off, or the phone's notifications did). */
export async function apiClearPushToken(key: string, token: string): Promise<PushTokenResult> {
  const r = await call('member_clear_push_token', { p_key: key, p_token: token }, WRITE_MS);
  if (r.ok) return { ok: true };
  return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
}

// ------------------------------------------------------------------ busy machines (0049, F137)

export type MachineCall<T> = { ok: true; data: T } | { ok: false; missing: true } | { ok: false; error: GymError };

/**
 * Busy machines (member_machine_busy): whether the gym switched it on, which exercise keys may be sent, and
 * the proven machines. `missing`: the server has not had 0049 yet: nothing shows and nothing is sent.
 */
export async function apiMachineBusy(key: string): Promise<MachineCall<MachineBusyAnswer>> {
  const r = await call('member_machine_busy', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const answer = machineBusyFromRow(r.data);
  return answer ? { ok: true, data: answer } : { ok: false, error: { kind: 'other' } };
}

/** Send the last 35 days' workout starts (member_machine_push): day, hour and the gym's machine keys only. */
export async function apiMachinePush(key: string, workouts: readonly PushWorkout[]): Promise<MachineCall<{ on: boolean }>> {
  const r = await call('member_machine_push', { p_key: key, p_workouts: workouts }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const data = (Array.isArray(r.data) ? r.data[0] : r.data) as { ok?: unknown; on?: unknown } | null;
  return data?.ok === true ? { ok: true, data: { on: data.on === true } } : { ok: false, error: { kind: 'other' } };
}

// ------------------------------------------------------------------ trainer view (0050, F109)

export type TrainerCall<T> = { ok: true; data: T } | { ok: false; missing: true } | { ok: false; notShared: true } | { ok: false; error: GymError };

/** Whether this member shares and who their trainer is (member_trainer_status). `missing`: 0050 is not live yet. */
export async function apiTrainerStatus(key: string): Promise<TrainerCall<TrainerStatus>> {
  const r = await call('member_trainer_status', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const s = trainerStatusFrom(r.data);
  return s ? { ok: true, data: s } : { ok: false, error: { kind: 'other' } };
}

/** Send the weekly summary (member_trainer_share); it replaces the last one. */
export async function apiTrainerShare(key: string, summary: TrainerSummary): Promise<TrainerCall<true>> {
  const r = await call('member_trainer_share', { p_key: key, p_summary: summary }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const data = (Array.isArray(r.data) ? r.data[0] : r.data) as { ok?: unknown } | null;
  return data?.ok === true ? { ok: true, data: true } : { ok: false, error: { kind: 'other' } };
}

/** Delete the shared summary (member_trainer_stop). */
export async function apiTrainerStop(key: string): Promise<TrainerCall<true>> {
  const r = await call('member_trainer_stop', { p_key: key }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  return { ok: true, data: true };
}

/** "Ask my trainer for help" (member_trainer_help). `notShared`: sharing is off, so no trainer would see it. */
export async function apiTrainerHelp(key: string): Promise<TrainerCall<'sent' | 'already'>> {
  const r = await call('member_trainer_help', { p_key: key }, WRITE_MS);
  if (!r.ok) {
    if (r.noSuchFunction) return { ok: false, missing: true };
    if (r.message?.trim() === 'NOT_SHARED') return { ok: false, notShared: true };
    return { ok: false, error: r.error };
  }
  const a = trainerHelpFrom(r.data);
  return a ? { ok: true, data: a } : { ok: false, error: { kind: 'other' } };
}

// ------------------------------------------------------------------ ask a trainer + recent workouts (0053, R-319)

/** `refused`: the server said no on purpose (OPEN_QUESTION, TOO_MANY, NOT_TRAINER, INVALID, NOT_FOUND); `message` is its code. `unreached` (R-1145): no server was reached. */
export type AskCall<T> = { ok: true; data: T } | { ok: false; missing: true } | { ok: false; error: GymError; message?: string; unreached?: boolean };

const askFail = (r: CallResult): { ok: false; missing: true } | { ok: false; error: GymError; message?: string; unreached?: boolean } =>
  r.noSuchFunction
    ? { ok: false, missing: true }
    : { ok: false, error: r.ok ? { kind: 'other' } : r.error, message: r.message?.trim(), ...(!r.ok && r.unreached ? { unreached: true } : {}) };

/** The trainers to pick from and the member's own (member_ask_choices). `missing`: 0053 is not live yet. */
export async function apiAskChoices(key: string): Promise<AskCall<AskChoices>> {
  const r = await call('member_ask_choices', { p_key: key }, READ_MS);
  if (!r.ok) return askFail(r);
  const c = askChoicesFrom(r.data);
  return c ? { ok: true, data: c } : { ok: false, error: { kind: 'other' } };
}

/** Send one question to a trainer (staff id) or to any trainer (null). */
export async function apiAskTrainer(key: string, staffId: string | null, question: string): Promise<AskCall<AskQuestion>> {
  const r = await call('member_ask_trainer', { p_key: key, p_staff: staffId, p_question: question }, WRITE_MS);
  if (!r.ok) return askFail(r);
  const q = askSentFrom(r.data);
  return q ? { ok: true, data: q } : { ok: false, error: { kind: 'other' } };
}

/** The member's last 20 questions with the replies (member_questions; it marks the replies seen). */
export async function apiAskQuestions(key: string): Promise<AskCall<AskQuestion[]>> {
  const r = await call('member_questions', { p_key: key }, READ_MS);
  if (!r.ok) return askFail(r);
  const list = askQuestionsFrom(r.data);
  return list ? { ok: true, data: list } : { ok: false, error: { kind: 'other' } };
}

/** Take back a question that has no reply yet. */
export async function apiAskWithdraw(key: string, questionId: string): Promise<AskCall<true>> {
  const r = await call('member_withdraw_question', { p_key: key, p_id: questionId }, WRITE_MS);
  return r.ok ? { ok: true, data: true } : askFail(r);
}

/** The weekly summary plus the recent workouts (member_trainer_share2). `missing`: 0053 is not live: use apiTrainerShare. */
export async function apiTrainerShare2(key: string, summary: TrainerSummary, recent: readonly RecentWorkout[]): Promise<TrainerCall<true>> {
  const r = await call('member_trainer_share2', { p_key: key, p_summary: summary, p_recent: recent }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const data = (Array.isArray(r.data) ? r.data[0] : r.data) as { ok?: unknown } | null;
  return data?.ok === true ? { ok: true, data: true } : { ok: false, error: { kind: 'other' } };
}

/**
 * R-537 / R-551: the weekly summary plus up to 12 months of workouts since joining (member_trainer_share3, 0084,
 * live 14 Nov 2026). `missing`: 0084 is not on the server: send 3 months with apiTrainerShare2.
 */
export async function apiTrainerShare3(key: string, summary: TrainerSummary, recent: readonly RecentWorkout[]): Promise<TrainerCall<true>> {
  const r = await call('member_trainer_share3', { p_key: key, p_summary: summary, p_recent: recent }, WRITE_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const data = (Array.isArray(r.data) ? r.data[0] : r.data) as { ok?: unknown } | null;
  return data?.ok === true ? { ok: true, data: true } : { ok: false, error: { kind: 'other' } };
}

/**
 * F218: the member's start date at their gym, from the gym's own list (member_join_day, 0092). `data` null: the gym
 * has no day for this member (or cannot match them to one person on its list). `missing`: 0092 is not live yet.
 */
export async function apiMemberJoinDay(key: string): Promise<TrainerCall<string | null>> {
  const r = await call('member_join_day', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const a = gymJoinDayFrom(r.data);
  return a ? { ok: true, data: a.day } : { ok: false, error: { kind: 'other' } };
}

// ------------------------------------------------------------------ bring a friend (0056, F147)

/**
 * The member's invite code, the gym's free days and how many invited friends joined (member_friend_invite).
 * `missing`: 0056 is not live yet. `refused`: the member left or the gym is paused (the card stays hidden).
 */
export async function apiFriendInvite(key: string): Promise<{ ok: true; data: FriendInvite } | { ok: false; missing: true } | { ok: false; refused: true } | { ok: false; error: GymError }> {
  const r = await call('member_friend_invite', { p_key: key }, READ_MS);
  if (!r.ok) return r.noSuchFunction ? { ok: false, missing: true } : { ok: false, error: r.error };
  const invite = friendInviteFrom(r.data);
  return invite ? { ok: true, data: invite } : { ok: false, refused: true };
}

// ------------------------------------------------------------------ message your gym (0069)

/** The member's threads with a reply not read yet (member_talk_unread). `missing`: 0069 is not live yet. */
export async function apiTalkUnread(key: string): Promise<AskCall<number>> {
  const r = await call('member_talk_unread', { p_key: key }, READ_MS);
  if (!r.ok) return askFail(r);
  const n = talkUnreadFrom(r.data);
  return n != null ? { ok: true, data: n } : { ok: false, error: { kind: 'other' } };
}

/** R-946: once ids for new threads, kept until each message goes through. */
const talkOnce = new OnceBook();

/** The member's last 20 threads, newest first (member_talk_list; it marks the gym's replies read). */
export async function apiTalkList(key: string): Promise<AskCall<TalkThread[]>> {
  const r = await call('member_talk_list', { p_key: key }, READ_MS);
  if (!r.ok) return askFail(r);
  const list = talkThreadsFrom(r.data);
  return list ? { ok: true, data: list } : { ok: false, error: { kind: 'other' } };
}

/** Start a thread: a question, feedback (may be without the name) or a complaint. */
export async function apiTalkSend(key: string, kind: TalkKind, anonymous: boolean, text: string): Promise<AskCall<TalkThread>> {
  // R-946: a retry of the same words after a lost answer (or a second tap) carries the same id, so it saves once (0142).
  const content = JSON.stringify([onceHash(key), 'send', kind, anonymous, text]);
  const r = await callWithNewer('member_talk_send', { p_key: key, p_kind: kind, p_anonymous: anonymous, p_text: text }, { p_once: talkOnce.id(content) }, WRITE_MS);
  if (!r.ok) return askFail(r);
  talkOnce.done(content);
  const t = talkSentFrom(r.data);
  return t ? { ok: true, data: t } : { ok: false, error: { kind: 'other' } };
}

/**
 * R-586 (0096): the trainers a member may pick by name, their own first (member_talk_choices). `missing`: 0096 is not
 * on the server: the page stays as it was (no recipient).
 */
export async function apiTalkChoices(key: string): Promise<AskCall<TalkChoices>> {
  const r = await call('member_talk_choices', { p_key: key }, READ_MS);
  if (!r.ok) return askFail(r);
  const c = talkChoicesFrom(r.data);
  return c ? { ok: true, data: c } : { ok: false, error: { kind: 'other' } };
}

/** R-586 (0096): start a thread to who the member picked ('trainer' needs the trainer's staff id). */
export async function apiTalkSendTo(key: string, kind: TalkKind, anonymous: boolean, text: string, to: TalkTo, staffId: string | null): Promise<AskCall<TalkThread>> {
  // R-946: same once id for the same message until it goes through (0142).
  const content = JSON.stringify([onceHash(key), 'sendTo', kind, anonymous, text, to, staffId]);
  const r = await callWithNewer('member_talk_send_to', { p_key: key, p_kind: kind, p_anonymous: anonymous, p_text: text, p_to: to, p_staff: staffId }, { p_once: talkOnce.id(content) }, WRITE_MS);
  if (!r.ok) return askFail(r);
  talkOnce.done(content);
  const t = talkSentFrom(r.data);
  return t ? { ok: true, data: t } : { ok: false, error: { kind: 'other' } };
}

/** Write back in a thread (a done thread opens again). */
export async function apiTalkReply(key: string, threadId: string, text: string): Promise<AskCall<TalkThread>> {
  const r = await call('member_talk_reply', { p_key: key, p_thread: threadId, p_text: text }, WRITE_MS);
  if (!r.ok) return askFail(r);
  const t = talkSentFrom(r.data);
  return t ? { ok: true, data: t } : { ok: false, error: { kind: 'other' } };
}

/** R-1145: a search that failed: no server reached, no answer in time, or a refusal. */
function noAnswerProblem(r: { error: GymError; unreached?: boolean }): { ok: false; problem: 'OFFLINE' | 'SLOW' | 'OTHER' } {
  if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') return { ok: false, problem: 'OTHER' };
  return { ok: false, problem: failedRead(r) === 'offline' ? 'OFFLINE' : 'SLOW' };
}

/**
 * "Find my gym with my number" (R-458 + F56, 0068): which MettleUp gyms list this PROVEN number with the member's
 * first name and a plan running today (or a pass). `proof` = the WhatsApp check's proof (purpose 'member').
 * F475: 'OFFLINE' only when the call reached no server; 'SLOW' = a server that was too slow or stopped the search.
 */
export async function apiFindGyms(proof: string, firstName: string): Promise<FindAnswer | { ok: false; problem: 'OFFLINE' | 'SLOW' }> {
  const r = await call('member_find_gyms', { p_proof: proof, p_name: firstName }, READ_MS);
  if (!r.ok) {
    console.warn('[gym] find my gym failed', r.error.kind, r.noSuchFunction ? '(no 0068 on this server)' : '');
    return noAnswerProblem(r);
  }
  return findAnswerFrom(r.data);
}

/**
 * F203 "Continue with your phone number" (0093 phone_sign_in_find): which MettleUp gyms know the PROVEN number, and as
 * whom (owner, trainer, desk staff, member). A server without 0093 (PGRST202: not applied yet) answers with 0068's
 * member search instead (members only, no brand), logged. Never throws. F475: 'OFFLINE' only when the call reached no
 * server; a server that gives no answer is 'SLOW'.
 */
export async function apiPhoneSignIn(proof: string, firstName: string): Promise<SignInAnswer | { ok: false; problem: 'OFFLINE' | 'SLOW' }> {
  const r = await call('phone_sign_in_find', { p_proof: proof, p_name: firstName }, READ_MS);
  if (r.ok) return signInAnswerFrom(r.data);
  if (r.noSuchFunction) {
    console.warn('[gym] phone sign-in: no 0093 on this server; the member search (0068) answers instead');
    const a = await apiFindGyms(proof, firstName);
    if (a.ok) return { ok: true, matches: matchesFromFoundGyms(a.gyms) };
    return a.problem === 'OFFLINE' || a.problem === 'SLOW' || a.problem === 'BAD_PROOF' || a.problem === 'TOO_MANY' ? { ok: false, problem: a.problem } : { ok: false, problem: 'OTHER' };
  }
  console.warn('[gym] phone sign-in failed', r.error.kind);
  return noAnswerProblem(r);
}

/**
 * F239 "A gym added you" (0100 phone_account_gyms): which MettleUp gyms list this signed-in PHONE account's number,
 * and as whom. A background check: `timeoutMs` is short (8 s). 'MISSING' = a server without 0100 (logged, nothing
 * shown); 'OFFLINE' = no answer in time. Never throws.
 */
export async function apiPhoneAccountGyms(firstName: string, timeoutMs: number): Promise<AddedAnswer | { ok: false; problem: 'OFFLINE' | 'MISSING' }> {
  const r = await call('phone_account_gyms', { p_name: firstName }, timeoutMs);
  if (r.ok) return addedAnswerFrom(r.data);
  if (missingFunction(r)) return { ok: false, problem: 'MISSING' };
  console.warn('[gym added you] the check failed', r.error.kind, r.message ?? '');
  return r.error.kind === 'offline' || r.error.kind === 'timeout' ? { ok: false, problem: 'OFFLINE' } : { ok: false, problem: 'OTHER' };
}

/** F239: after joining a gym from "A gym added you", this phone account's number links the gym's list member (0100). */
export async function apiPhoneAccountClaim(key: string): Promise<AddedClaimAnswer | { ok: false; problem: 'OFFLINE' | 'MISSING' }> {
  const r = await call('phone_account_claim', { p_key: key }, WRITE_MS);
  if (r.ok) return addedClaimFrom(r.data);
  if (missingFunction(r)) return { ok: false, problem: 'MISSING' };
  return r.error.kind === 'offline' || r.error.kind === 'timeout' ? { ok: false, problem: 'OFFLINE' } : { ok: false, problem: r.error.kind };
}

/**
 * After joining a found gym: the same proof links the gym's list member to this app member (0068). 'GONE' (F475): the
 * gym no longer knows this phone.
 */
export async function apiClaimPhone(key: string, proof: string): Promise<ClaimAnswer | { ok: false; problem: 'OFFLINE' | 'GONE' }> {
  const r = await call('member_claim_phone', { p_key: key, p_proof: proof }, WRITE_MS);
  if (!r.ok) {
    console.warn('[gym] number link after the join failed', r.error.kind);
    if (r.error.kind === 'BAD_KEY') return { ok: false, problem: 'GONE' };
    return r.error.kind === 'offline' || r.error.kind === 'timeout' ? { ok: false, problem: 'OFFLINE' } : { ok: false, problem: 'OTHER' };
  }
  return claimAnswerFrom(r.data);
}

/**
 * R-950 (0147): "not on the list". Gives the front desk (only after this answer), whether the gym takes members online,
 * and keeps her proven number as PENDING (adults only) so the app links her by itself once the desk adds it.
 */
export async function apiNotOnList(key: string, proof: string, adult: boolean): Promise<NotOnListAnswer> {
  const r = await call('member_not_on_list', { p_key: key, p_proof: proof, p_adult: adult }, WRITE_MS);
  if (!r.ok) {
    console.warn('[gym] not-on-list answer failed', r.error.kind);
    // R-1341: the same three as apiAskDesk, so the card says the true reason.
    if (r.error.kind === 'BAD_KEY') return { ok: false, problem: 'GONE' };
    if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') return { ok: false, problem: 'OTHER' };
    return { ok: false, problem: failedRead(r) === 'offline' ? 'OFFLINE' : 'NO_ANSWER' };
  }
  return notOnListFrom(r.data);
}

/** R-950 (0147): "Become a member": a one-use ticket (15 minutes) the join page swaps for her checked number. */
export async function apiJoinTicket(key: string, proof: string, first: string, last: string): Promise<JoinTicketAnswer> {
  const r = await call('member_join_ticket', { p_key: key, p_proof: proof, p_adult: true, p_first: first, p_last: last }, WRITE_MS);
  if (!r.ok) {
    console.warn('[gym] join ticket failed', r.error.kind);
    return { ok: false, problem: r.error.kind === 'offline' || r.error.kind === 'timeout' ? 'OFFLINE' : 'OTHER' };
  }
  return joinTicketFrom(r.data);
}

/** R-950 (0147): her pending number is linked once the desk added it. True when it was linked now. Never throws. */
export async function apiRelink(key: string): Promise<boolean> {
  return (await apiRelinkRead(key)) === 'linked';
}

/** join-one-journey F475: the same read, with the true reason when it did not link her (under 18, verify screen). */
export async function apiRelinkRead(key: string): Promise<RelinkRead> {
  const r = await call('member_relink', { p_key: key }, WRITE_MS);
  if (r.ok) return relinkedFrom(r.data) ? 'linked' : 'notLinked';
  if (r.noSuchFunction) return 'notLinked';
  console.warn('[gym] relink failed', r.error.kind);
  return failedRead(r);
}

/**
 * 1b (0167 member_ask_desk, design E1, E8): "Ask the desk to add me". Sends her name and verified (pending) number to
 * the gym's panel as one request; a repeat keeps the same request. `linked`: the list has her number now.
 */
export async function apiAskDesk(key: string): Promise<AskDeskAnswer> {
  // QA builds only (qa-plan desk=...): a made-up answer; never set in Preview or store builds (shop/membershipQa).
  const kept = qaDeskStart();
  if (kept) await kept;
  const qa = qaDeskAskAnswer();
  if (qa) return qa;
  const r = await call('member_ask_desk', { p_key: key }, WRITE_MS);
  if (!r.ok) {
    // R-1103 #5 (lesson a-try-again-message-must-log-the-error): every failure is recorded with its kind, never data.
    reportDeskFailure('gym-tab/desk-ask-call', new Error(`member_ask_desk ${r.error.kind}`));
    if (r.error.kind === 'BAD_KEY') return { ok: false, problem: 'GONE' };
    if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') return { ok: false, problem: 'OTHER' };
    return { ok: false, problem: failedRead(r) === 'offline' ? 'OFFLINE' : 'NO_ANSWER' };
  }
  const a = askDeskFrom(r.data);
  if (!a.ok && a.problem === 'OTHER') reportDeskFailure('gym-tab/desk-ask-answer', new Error(`member_ask_desk answer ${askDeskShape(r.data)}`));
  return a;
}

/**
 * 1b (design E7, F400): a fresh read of her desk request: member_relink, then (when not linked) member_membership. The
 * relink links her when the desk added her number; the membership read finds her when the desk sold her first plan
 * (that links her and deletes her pending number, so the relink alone said "no"). A server without member_membership =
 * 'notSent'. No answer to trust says its true reason (join-one-journey F475, gym.failedRead): 'offline' only when the
 * call never reached a server, 'gone' when the gym no longer knows this phone, else 'noAnswer'. Never throws.
 */
export async function apiDeskRead(key: string): Promise<DeskRead> {
  const kept = qaDeskStart();
  if (kept) await kept;
  const qa = qaDeskReadAnswer();
  if (qa) return qa;
  const rl = await call('member_relink', { p_key: key }, WRITE_MS);
  if (!rl.ok) {
    const why = failedRead(rl);
    // No second call where it cannot help. Any other relink error: the membership may still answer.
    if (why !== 'noAnswer' || rl.error.kind === 'timeout') return why;
  }
  if (rl.ok && relinkedFrom(rl.data)) return 'in';
  const m = await apiMembership(key);
  if (m.ok) return deskReadOf(m.data);
  if ('missing' in m) return 'notSent';
  const why = failedRead(m);
  if (why !== 'offline') console.warn('[gym] the desk request read failed', m.error.kind);
  return why;
}

/**
 * F56 MettleUp Plus (0070): the gym owner's switch, "lock the paid extras 7 days after a plan ends". null = not
 * known (a server without 0070, offline): the app then uses the default (ON, GYM_LOCK_AFTER_END_DEFAULT).
 */
export async function apiPlusLock(key: string): Promise<boolean | null> {
  const r = await call('member_plus_lock', { p_key: key }, READ_MS);
  if (!r.ok) {
    if (!r.noSuchFunction) console.warn('[gym] the gym owner switch could not be read', r.error.kind);
    return null;
  }
  const row = r.data as { lockAfterEnd?: unknown } | null;
  return row && typeof row.lockAfterEnd === 'boolean' ? row.lockAfterEnd : null;
}

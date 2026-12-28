/**
 * "Pause my plan" / "Renew my plan" (F150) - the PURE half. The member asks the gym's desk to pause
 * (freeze) their plan for some days, or to renew it on a plan they pick. The desk approves with its
 * own freeze and renew tools (F81). The server side is
 * supabase/migrations/0044_plan_requests.sql. This file reads the server's answers, checks the
 * member's choice before it is sent, and picks every word; MembershipCard.tsx lays them out.
 * R-950 (owner approved the design on 9 Dec 2026): when the gym can take money online, the renew sheet
 * shows each plan's price (the gym's own plan price, 0149; the same one its public join page shows)
 * and "How you pay": pay now (the panel Worker's /api/pay/renew, renewPay.ts) or at the desk. With no
 * online way, the sheet is as before and shows no price. Never a joining fee.
 * Member words: never "volume", "PR" or "session".
 */
import { addDays, daysBetween, tinyDateWithYear } from '@/lib/date';

import { rupees } from './money';
import type { RenewPay } from './renewPay';

export type PlanRequestKind = 'freeze' | 'renew';
export type PlanRequestStatus = 'pending' | 'approved' | 'declined';

export interface PlanRequest {
  id: string;
  kind: PlanRequestKind;
  /** A pause's first and last day (both counted); null on a renewal. */
  from: string | null;
  to: string | null;
  planName: string | null;
  /** R-950: a renewal's plan id (to price "Pay now" later); absent on a pause. */
  planId?: string | null;
  status: PlanRequestStatus;
  /** After approval: the plan's dates from the gym's records (pause: the new end; renew: the new plan). */
  startsOn: string | null;
  endsOn: string | null;
}

export interface RenewChoice {
  id: string;
  name: string;
  /** "3 months", "1 year" (built from the plan's length; empty when it can't be read). */
  length: string;
  /** R-950 (0149): the plan's price in paise; null from an older server or a plan with no price. */
  priceP?: number | null;
}

/** R-1206 (0199): the pause that the desk approved and that is not over: its first and last day, both counted. */
export interface PlanPause {
  from: string;
  to: string;
}

export type PlanRequestsAnswer =
  /** `pause`: null on a server without 0199, and when no approved pause runs or waits to start. */
  | { ok: true; day: string; plans: RenewChoice[]; requests: PlanRequest[]; pause: PlanPause | null }
  /** The member's identity problem (0023): the plan card already explains it, so no buttons. */
  | { ok: false; problem: string };

/** The longest pause one request may ask for, and how far ahead it may start (the server's limits). */
export const PAUSE_MAX_DAYS = 365;
export const PAUSE_START_WITHIN_DAYS = 90;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const day = (v: unknown): string | null => (typeof v === 'string' && ISO.test(v) ? v : null);

const UNIT_WORD: Record<string, [string, string]> = {
  day: ['day', 'days'],
  week: ['week', 'weeks'],
  month: ['month', 'months'],
  year: ['year', 'years'],
};

/** "3 months", "1 year"; '' when the plan's length can't be read. PURE. */
export function planLength(unit: unknown, count: unknown): string {
  const w = typeof unit === 'string' ? UNIT_WORD[unit] : undefined;
  if (!w || typeof count !== 'number' || !Number.isInteger(count) || count < 1) return '';
  return `${count} ${count === 1 ? w[0] : w[1]}`;
}

/** A pause from the server or from the phone's own copy; null when its two days cannot be read. PURE. */
export function planPauseFrom(v: unknown): PlanPause | null {
  if (!isObj(v)) return null;
  const from = day(v.from);
  const to = day(v.to);
  return from && to && daysBetween(from, to) >= 0 ? { from, to } : null;
}

/** One request from the server; null when it is not one. PURE. */
export function planRequestFromRow(v: unknown): PlanRequest | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const kind = v.kind === 'freeze' || v.kind === 'renew' ? v.kind : null;
  const status = v.status === 'pending' || v.status === 'approved' || v.status === 'declined' ? v.status : null;
  if (!id || !kind || !status) return null;
  const from = day(v.from);
  const to = day(v.to);
  if (kind === 'freeze' && (!from || !to)) return null;
  return {
    id,
    kind,
    from: kind === 'freeze' ? from : null,
    to: kind === 'freeze' ? to : null,
    planName: str(v.planName) || null,
    planId: kind === 'renew' ? str(v.planId) || null : null,
    status,
    startsOn: day(v.startsOn),
    endsOn: day(v.endsOn),
  };
}

/** member_plan_requests' answer, checked; null when it is not one. PURE. */
export function planRequestsFromRow(raw: unknown): PlanRequestsAnswer | null {
  const r = Array.isArray(raw) ? raw[0] : raw;
  if (!isObj(r)) return null;
  if (typeof r.error === 'string' && r.error) return { ok: false, problem: r.error };
  if (r.ok !== true) return null;
  const today = day(r.day);
  if (!today) return null;
  const plans: RenewChoice[] = [];
  for (const p of Array.isArray(r.plans) ? r.plans : []) {
    if (!isObj(p)) continue;
    const id = str(p.id);
    const name = str(p.name);
    const priceP = typeof p.priceP === 'number' && Number.isSafeInteger(p.priceP) && p.priceP >= 100 ? p.priceP : null;
    if (id && name) plans.push({ id, name, length: planLength(p.durationUnit, p.durationCount), priceP });
  }
  const requests: PlanRequest[] = [];
  for (const q of Array.isArray(r.requests) ? r.requests : []) {
    const req = planRequestFromRow(q);
    if (req) requests.push(req);
  }
  return { ok: true, day: today, plans, requests, pause: planPauseFrom(r.pause) };
}

/** member_ask_plan_change's answer: the new request, or the server's refusal code. PURE. */
export function askAnswerFromRow(raw: unknown): { ok: true; request: PlanRequest } | { ok: false; refused: string } | null {
  const r = Array.isArray(raw) ? raw[0] : raw;
  if (!isObj(r)) return null;
  if (typeof r.error === 'string' && r.error) return { ok: false, refused: r.error };
  const request = r.ok === true ? planRequestFromRow(r.request) : null;
  return request ? { ok: true, request } : null;
}

/** The number of days a pause covers (first and last day both count). PURE. */
export function pauseDays(from: string, to: string): number {
  return daysBetween(from, to) + 1;
}

/**
 * Is this pause one the server will take? null = yes, else the words to show. Same limits as the
 * server (0044): starts today or within 90 days, ends on or after it starts, at most 365 days. PURE.
 */
export function pauseProblem(from: string | null, to: string | null, today: string): string | null {
  if (!from) return PLAN_REQUEST_WORDS.pickStart;
  if (!to) return PLAN_REQUEST_WORDS.pickEnd;
  if (daysBetween(today, from) < 0) return PLAN_REQUEST_WORDS.startPast;
  if (daysBetween(today, from) > PAUSE_START_WITHIN_DAYS) return PLAN_REQUEST_WORDS.startFar;
  if (daysBetween(from, to) < 0) return PLAN_REQUEST_WORDS.endBeforeStart;
  if (pauseDays(from, to) > PAUSE_MAX_DAYS) return PLAN_REQUEST_WORDS.tooLong;
  return null;
}

/**
 * A tap on a day in the pause calendar: the first tap picks the start, the second the end (a day
 * before the start starts again from there). PURE.
 */
export function tapPauseDay(from: string | null, to: string | null, tapped: string): { from: string; to: string | null } {
  if (!from || to) return { from: tapped, to: null };
  if (daysBetween(from, tapped) < 0) return { from: tapped, to: null };
  return { from, to: tapped };
}

/** The last day the pause calendar offers as a start (today + 90). PURE. */
export function lastStartDay(today: string): string {
  return addDays(today, PAUSE_START_WITHIN_DAYS);
}

export const PLAN_REQUEST_WORDS = {
  pauseButton: 'Pause my plan', // member-words
  renewButton: 'Renew my plan', // member-words
  // R-1014: the approved member prototype v2.6 (noplan) names the button on "No plan yet" "Become a member"; it opens
  // this plan choice (never the join web page: she is already on the gym's list). The sheet keeps "Choose a plan".
  chooseButton: 'Become a member',
  chooseTitle: 'Choose a plan', // member-words (R-917)
  pauseTitle: 'Pause my plan', // member-words
  pauseHelp: 'Tap the first day you will be away, then the last day. The desk adds those days to the end of your plan.', // member-words
  renewTitle: 'Renew my plan', // member-words
  renewHelp: 'Pick a plan. The desk sets it up, and you pay at the desk.', // member-words
  noPlans: 'Your gym has no plans to pick here yet. Ask the desk.', // member-words
  send: 'Send to the desk', // member-words
  sent: 'Request sent. The desk will confirm.', // member-words
  takeBack: 'Take back my request', // member-words
  // R-1206 (F403): the question before it, and what happened after it.
  takingBack: 'Taking it back...', // member-words
  takeBackTitle: 'Take back your request?', // member-words
  takeBackBody: 'The desk will not see it any more. You can ask again later.', // member-words
  takeBackPaidBody: 'You already paid for this request. The desk still sees your payment. Ask the front desk about your money.', // member-words
  takeBackYes: 'Yes, take it back', // member-words
  takeBackNo: 'Keep my request', // member-words
  takenBack: 'Your request is taken back.', // member-words
  alreadyAnswered: 'The desk already answered this request.', // member-words
  takeBackNoSignal: 'We could not take it back. Check your internet and try again.', // member-words
  takeBackRefused: 'We could not take it back. Please ask the front desk.', // member-words
  // R-1206 (F401): under the line of the pause on the membership card.
  pauseChange: 'To change this pause, ask the front desk.', // member-words
  pauseMessage: 'Message your gym', // member-words: the name of the page it opens (TALK_WORDS.rowTitle)
  gotIt: 'Got it', // member-words
  pickStart: 'Tap the first day of your pause.', // member-words
  pickEnd: 'Now tap the last day of your pause.', // member-words
  startPast: 'Pick today or a later day.', // member-words
  startFar: 'A pause can start up to 90 days from today.', // member-words
  endBeforeStart: 'The last day must be on or after the first day.', // member-words
  tooLong: 'A pause can be up to 365 days.', // member-words
  failed: "Couldn't send it. Try again in a moment. If it still does not work, tell the desk.", // member-words
  // R-950 (approved prototype words, 9 Dec 2026): the renew sheet when the gym can take money online.
  renewHelpPay: 'Pick a plan and how you pay. The desk sets it up.', // member-words
  howYouPay: 'How you pay', // member-words
  payNowLink: 'Pay now (UPI or card)', // member-words
  payNowUpi: 'Pay now by UPI', // member-words
  payAtDesk: 'Pay at the desk', // member-words
  noJoiningFee: 'No joining fee.', // member-words
  sendAndPay: 'Send and pay', // member-words
  // R-950, written for this build (member-words rules: plain, complete, a next step).
  iPaid: 'I have paid', // member-words
  payNotStarted: 'Your request is sent, but the payment did not start. Try again, or pay at the desk.', // member-words
} as const;

/** "Pay ₹4,500 online" (the company's page) or "Pay ₹4,500 by UPI" (the UPI app), under a waiting renewal. PURE. */
export function renewPayButton(how: 'link' | 'upi', amountP: number): string {
  return how === 'link' ? `Pay ${rupees(amountP)} online` : `Pay ${rupees(amountP)} by UPI`; // member-words
}

/** Does the renew sheet ask "How you pay"? Only when the gym can take money online and a plan has a price. PURE. */
export function renewSheetOnline(online: { online: boolean } | null, plans: readonly RenewChoice[]): boolean {
  return Boolean(online && online.online) && plans.some((p) => p.priceP != null);
}

/** A plan row's right side: "3 months · ₹4,500" when the sheet is online, else as before ("3 months"). PURE. */
export function renewPlanValue(p: RenewChoice, sheetOnline: boolean): string | undefined {
  const parts = [p.length, sheetOnline && p.priceP != null ? rupees(p.priceP) : ''].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}

/**
 * The renew sheet's words. `how` = what the gym takes online; `payNow` = the member picked "Pay now" (only counted
 * when the picked plan has a price). PURE.
 */
export function renewSheetWords(
  sheetOnline: boolean,
  how: 'link' | 'upi' | null,
  plan: RenewChoice | null,
  payNow: boolean,
): { help: string; payNowLabel: string | null; button: string; paying: boolean } {
  if (!sheetOnline || !how) return { help: PLAN_REQUEST_WORDS.renewHelp, payNowLabel: null, button: PLAN_REQUEST_WORDS.send, paying: false };
  const priced = plan == null || plan.priceP != null;
  const paying = payNow && plan != null && plan.priceP != null;
  return {
    help: PLAN_REQUEST_WORDS.renewHelpPay,
    payNowLabel: priced ? (how === 'link' ? PLAN_REQUEST_WORDS.payNowLink : PLAN_REQUEST_WORDS.payNowUpi) : null,
    button: paying ? PLAN_REQUEST_WORDS.sendAndPay : PLAN_REQUEST_WORDS.send,
    paying,
  };
}

/** The words for a refusal code from the server (0044). PURE. */
export function refusedWords(code: string): string {
  switch (code) {
    case 'ALREADY_ASKED':
      return 'You already asked for this. The desk will answer soon.'; // member-words
    case 'TOO_MANY':
      return 'You have sent a lot of requests today. Try again tomorrow, or ask the desk.'; // member-words
    case 'NO_PLAN':
      return 'You need an active plan to pause. Ask the desk.'; // member-words
    case 'BAD_PLAN':
      return 'That plan is no longer offered. Pick another.'; // member-words
    case 'BAD_DATES':
      return 'Those dates can’t be used. Pick them again.'; // member-words
    case 'SUSPENDED':
      return 'Your gym is not taking requests in the app right now. Ask the desk.'; // member-words
    default:
      return PLAN_REQUEST_WORDS.failed;
  }
}

/** "Pause 3 Nov to 9 Nov (7 days)" or "Renew: Gold 3 months". PURE. */
export function requestWhat(r: PlanRequest, today: string): string {
  if (r.kind === 'freeze' && r.from && r.to) {
    const n = pauseDays(r.from, r.to);
    return `Pause ${tinyDateWithYear(r.from, today)} to ${tinyDateWithYear(r.to, today)} (${n === 1 ? '1 day' : `${n} days`})`; // member-words
  }
  return `Renew: ${r.planName ?? 'your plan'}`; // member-words
}

/**
 * The line the card shows for one request: waiting, done, or not done. R-950: `pay` = this renewal's payment
 * (renewPay.ts renewPayFor): paid online, or said paid by UPI, changes the waiting line; a paid renewal that the desk
 * set up no longer says "Pay at the desk". PURE.
 */
export function requestLine(r: PlanRequest, today: string, pay: RenewPay | null = null): string {
  const what = requestWhat(r, today);
  const p = r.kind === 'renew' && pay != null && pay.ref === r.id && !pay.testMode ? pay : null;
  const paid = p != null && p.status === 'paid';
  if (r.status === 'pending') {
    if (p && p.status === 'paid') return `${what}. Paid ${rupees(p.paidP || p.amountP)} online. The desk will confirm.`; // member-words
    if (p && p.status === 'open' && p.said) return `${what}. You paid ${rupees(p.amountP)} by UPI. The desk checks it, then confirms.`; // member-words
    return `${what}. ${PLAN_REQUEST_WORDS.sent}`; // member-words
  }
  if (r.status === 'declined') return `${what}. The desk could not do this request. Please ask them.`; // member-words
  if (r.kind === 'freeze') {
    return r.endsOn
      ? `The desk approved your pause. Your plan now ends ${tinyDateWithYear(r.endsOn, today)}.` // member-words
      : 'The desk approved your pause and added the days to your plan.'; // member-words
  }
  const plan = r.planName ?? 'Your new plan';
  if (paid) {
    return r.startsOn && r.endsOn
      ? `Renewed: ${plan}, ${tinyDateWithYear(r.startsOn, today)} to ${tinyDateWithYear(r.endsOn, today)}.` // member-words
      : `Renewed: ${plan}.`; // member-words
  }
  return r.startsOn && r.endsOn
    ? `Renewed: ${plan}, ${tinyDateWithYear(r.startsOn, today)} to ${tinyDateWithYear(r.endsOn, today)}. Pay at the desk if you have not yet.` // member-words
    : `Renewed: ${plan}. Pay at the desk if you have not yet.`; // member-words
}

/**
 * R-1206 (F401): the pause on the membership card, from the approval until its last day: two lines, or none. PURE.
 */
export function pauseLines(pause: PlanPause | null, today: string): string[] {
  if (!pause || pause.to < today) return [];
  if (pause.from <= today) return [`Your plan is paused until ${tinyDateWithYear(pause.to, today)}.`, PLAN_REQUEST_WORDS.pauseChange]; // member-words
  const when = pause.from === pause.to ? `on ${tinyDateWithYear(pause.from, today)}` : `from ${tinyDateWithYear(pause.from, today)} to ${tinyDateWithYear(pause.to, today)}`;
  return [`Your plan will be paused ${when}.`, PLAN_REQUEST_WORDS.pauseChange]; // member-words
}

/**
 * Which of the two buttons the card shows: none while one of that kind waits. R-1206: no second pause from the approval
 * of the first until its last day (a second approval would add the days twice). PURE.
 */
export function planRequestButtons(a: PlanRequestsAnswer | null, hasCurrentPlan: boolean): { pause: boolean; renew: boolean } {
  if (!a || !a.ok) return { pause: false, renew: false };
  const waiting = (k: PlanRequestKind) => a.requests.some((r) => r.kind === k && r.status === 'pending');
  const paused = a.pause != null || a.requests.some((r) => r.kind === 'freeze' && r.status === 'approved' && r.to != null && r.to >= a.day);
  return { pause: hasCurrentPlan && !waiting('freeze') && !paused, renew: a.plans.length > 0 && !waiting('renew') };
}

/**
 * The approved pause that runs or is still to start, else null: then "Message your gym" stands in the place of "Pause my
 * plan" (Aakash, 28 Dec 2026). An old server sends no `pause`; the approved request holds the same two days. PURE.
 */
export function pauseNow(a: PlanRequestsAnswer | null, hasCurrentPlan: boolean): PlanPause | null {
  if (!a || !a.ok || !hasCurrentPlan) return null;
  if (a.pause) return a.pause.to >= a.day ? a.pause : null;
  const r = a.requests.find((x) => x.kind === 'freeze' && x.status === 'approved' && x.from != null && x.to != null && x.to >= a.day);
  return r && r.from && r.to ? { from: r.from, to: r.to } : null;
}

/** The ready text of that message; the member reads and changes it before "Send". PURE. */
export function pauseMessageText(pause: PlanPause, today: string): string {
  const day = (iso: string) => tinyDateWithYear(iso, today);
  if (pause.from <= today) return `My plan is paused until ${day(pause.to)}. I want to start again earlier. Is that possible?`; // member-words
  const when = pause.from === pause.to ? `on ${day(pause.from)}` : `from ${day(pause.from)} to ${day(pause.to)}`;
  return `My plan will be paused ${when}. I want to change this pause. Is that possible?`; // member-words
}

/** R-1206 (F403): the question before "Take back my request". `paid`: paid online, or said to be paid by UPI. PURE. */
export function takeBackQuestion(paid: boolean): { title: string; body: string; confirmLabel: string; cancelLabel: string } {
  const W = PLAN_REQUEST_WORDS;
  return { title: W.takeBackTitle, body: paid ? W.takeBackPaidBody : W.takeBackBody, confirmLabel: W.takeBackYes, cancelLabel: W.takeBackNo };
}

export type TakeBackResult = 'taken' | 'answered' | 'failed';

/**
 * What became of the take back, from the fresh list and the call together. `fresh`: the requests read after the call,
 * null = no fresh list. `cancelled`: what the call said (null = it gave no answer; it can still have worked). PURE.
 */
export function takeBackResult(id: string, fresh: readonly PlanRequest[] | null, cancelled: boolean | null): TakeBackResult {
  if (!fresh) return cancelled === true ? 'taken' : 'failed';
  const now = fresh.find((r) => r.id === id);
  if (now) return now.status === 'pending' ? 'failed' : 'answered';
  return cancelled === false ? 'answered' : 'taken';
}

/** The line for it. `noSignal`: the call failed on the internet (offline, or too slow). PURE. */
export function takeBackLine(result: TakeBackResult, noSignal: boolean): string {
  const W = PLAN_REQUEST_WORDS;
  if (result === 'taken') return W.takenBack;
  if (result === 'answered') return W.alreadyAnswered;
  return noSignal ? W.takeBackNoSignal : W.takeBackRefused;
}

/** R-1206: one mark for each request that waited before and is answered now: the plan itself changed too. PURE. */
export function answeredSince(before: readonly PlanRequest[], fresh: readonly PlanRequest[]): string[] {
  const waited = new Set(before.filter((r) => r.status === 'pending').map((r) => r.id));
  return fresh.filter((r) => r.status !== 'pending' && waited.has(r.id)).map((r) => `answer:${r.id}:${r.status}`);
}

/**
 * R-917: "No plan yet" on the plan card: the gym's list knows the member, but no plan ran, runs or waits,
 * and they do not train on a pass. PURE.
 */
export function isNoPlanYet(a: { current: unknown; next: unknown; lastEndedOn: string | null; pass?: string | null }): boolean {
  return a.current == null && a.next == null && a.lastEndedOn == null && !a.pass;
}

/** The renew button's label and its sheet's title: "Choose a plan" on "No plan yet", else "Renew my plan". PURE. */
export function renewWords(noPlanYet: boolean): { button: string; title: string } {
  return noPlanYet
    ? { button: PLAN_REQUEST_WORDS.chooseButton, title: PLAN_REQUEST_WORDS.chooseTitle }
    : { button: PLAN_REQUEST_WORDS.renewButton, title: PLAN_REQUEST_WORDS.renewTitle };
}

/** The decided requests the member has now been shown (to tell the gym they were seen). PURE. */
export function decidedIds(a: PlanRequestsAnswer | null): string[] {
  if (!a || !a.ok) return [];
  return a.requests.filter((r) => r.status !== 'pending').map((r) => r.id);
}

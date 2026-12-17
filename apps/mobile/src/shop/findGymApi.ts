/**
 * "Find my gym with my number" (R-458 + F56 R-461): the calls. The WhatsApp check is the panel Worker's
 * "Verify with WhatsApp" (deploy/panel/phoneInbound.js, purpose 'member'); the search and the link are the gym
 * server's 0068 functions (gymApi.apiFindGyms / apiClaimPhone). The words and the checks are in findGym.ts.
 *
 * After "Join <gym>" on a found gym, the same proof links the gym's list member to this app (member_claim_phone):
 * `rememberFound` keeps it in memory for 15 minutes (the proof's life); `claimIfJoined` (planSync, when the gym
 * link appears) hands it in once and keeps the plan the search showed, so every paid feature opens at once.
 * Kept only in memory: a proof is a one-time pass, never written to the phone. If the app is closed in between,
 * the gym's desk confirms the number the usual way (0048). Shared code: Android and iPhone alike.
 */
import { noteFoundGym } from '@/plan/memberPlanStore';

import { apiClaimPhone, apiFindGyms } from './gymApi';
import { checkProblemFrom, checkStartFrom, checkStatusFrom, type CheckProblem, type CheckStart, type CheckStatus, type FoundGym } from './findGym';
import type { GymLink } from './types';

export const CHECK_BASE = 'https://app.mettleup.fit/api/phone-code/inbound';
const TIMEOUT_MS = 15000;

async function fetchJson(url: string, init?: RequestInit): Promise<{ status: number; body: unknown } | null> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { ...init, signal: ac.signal, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
    let body: unknown = null;
    try {
      body = await r.json();
    } catch {
      body = null;
    }
    return { status: r.status, body };
  } catch (e) {
    console.warn('[find-gym] no answer from', url.replace(/\?.*$/, ''), e instanceof Error ? e.message : e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Which MettleUp gyms list the proven number (gymApi.apiFindGyms, 0068). */
export const findGyms = apiFindGyms;

/** Start the WhatsApp check for this 10-digit number. */
export async function startCheck(mobile10: string): Promise<{ ok: true; start: CheckStart } | { ok: false; problem: CheckProblem }> {
  const r = await fetchJson(`${CHECK_BASE}/start`, { method: 'POST', body: JSON.stringify({ phone: mobile10, purpose: 'member', website: '' }) });
  if (!r) return { ok: false, problem: 'OFFLINE' };
  const start = r.status >= 200 && r.status < 300 ? checkStartFrom(r.body) : null;
  if (start) return { ok: true, start };
  const problem = checkProblemFrom(r.status, r.body);
  console.warn('[find-gym] the check did not start', r.status, problem);
  return { ok: false, problem };
}

/** Has the member's message arrived? null = no answer (offline); try again later. */
export async function checkStatus(id: string): Promise<CheckStatus | null> {
  const r = await fetchJson(`${CHECK_BASE}/status?id=${encodeURIComponent(id)}`);
  if (!r) return null;
  if (r.status < 200 || r.status >= 300) {
    console.warn('[find-gym] status refused', r.status);
    return r.status === 400 || r.status === 404 ? { state: 'expired' } : null;
  }
  return checkStatusFrom(r.body);
}

// ------------------------------------------------------------------ the link after "Join <gym>"

interface Pending {
  proof: string;
  gym: FoundGym;
  until: number;
  /** R-1023 (G2 B14): the checked number, for the verified Quiet list's locked phone row. */
  mobile: string | null;
}
let pending: Pending | null = null;
const PROOF_MS = 15 * 60 * 1000;

/** The member tapped "Join <gym>" on a found gym: keep the proof (memory only) for the link after the join. */
export function rememberFound(proof: string, gym: FoundGym, mobile: string | null = null): void {
  pending = { proof, gym, until: Date.now() + PROOF_MS, mobile };
}

/** R-1023: the gym the waiting proof is for and its number (joinQuiet.verifiedFace decides; proofWaiting says fresh). */
export function foundForJoin(): { joinCode: string; mobile: string | null } | null {
  return pending ? { joinCode: pending.gym.joinCode, mobile: pending.mobile } : null;
}

/** For the tests and Erase all data. */
/** R-782: a fresh Find my gym proof waits for the Join (that join links itself, so no verify pop-up). */
export function proofWaiting(): boolean {
  return pending !== null && Date.now() <= pending.until;
}

export function forgetFound(): void {
  pending = null;
}

/**
 * The gym link appeared (the join went through). If it is the gym the search found, hand the proof in once:
 * the gym's list member is linked, and the plan the search showed unlocks every paid feature now (the next
 * "My membership" answer keeps it up to date). Never throws.
 */
export async function claimIfJoined(link: GymLink | null): Promise<void> {
  const p = pending;
  if (!p || !link || link.gymId !== p.gym.gymId) return;
  pending = null;
  if (Date.now() > p.until) {
    console.warn('[find-gym] the check ran out before the join; the desk confirms the number instead');
    return;
  }
  try {
    const a = await apiClaimPhone(link.memberKey, p.proof);
    if (!a.ok) {
      console.warn('[find-gym] number link after the join refused', a.problem);
      return;
    }
    noteFoundGym(link.memberId, link.gymName || p.gym.gymName, p.gym.pass ? null : p.gym.endsOn);
    console.log('[find-gym] number linked after the join');
  } catch (e) {
    console.warn('[find-gym] number link after the join failed', e);
  }
}

// ------------------------------------------------------------------ QA builds only

// U1014 (gym-card-offline-line): the made-up find state lives in the import-free findGymQa.ts; re-exported so every
// caller keeps importing it from here.
export { noteQaFound, qaFindAnswer, qaFoundStandIn, setQaFind } from './findGymQa';

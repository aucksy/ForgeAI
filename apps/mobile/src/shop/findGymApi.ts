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
 *
 * join-one-journey B2, B3: one proof serves the join that follows it, so she verifies with WhatsApp one time. No gym
 * found: `keepLooseProof` keeps it for the gym whose QR or code comes next. The join takes it with `takeProofFor`, also
 * the proof of a found gym, so `claimIfJoined` is left with the joins that do not go through onboarding/gymFirstApi.ts.
 */
import { fetchWithTimeout } from '@/lib/fetchTimeout';
import { whyNoAnswer } from '@/lib/noAnswer';
import { isQaJoinProofBuild, noteFoundGym } from '@/plan/memberPlanStore';

import { apiClaimPhone, apiFindGyms } from './gymApi';
import { checkProblemFrom, checkStartFrom, checkStatusFrom, QA_PROOF, type CheckProblem, type CheckStart, type CheckStatus, type FindAnswer, type FoundGym, type ReviewAnswer } from './findGym';
import { dropFindCheck } from './findGymCheck';
import { forgetOwed, oweWithProof, owedRun, setQaLateClaim, tryLink } from './gymLinkOwed';
import type { GymLink } from './types';

export const CHECK_BASE = 'https://app.mettleup.fit/api/phone-code/inbound';
const TIMEOUT_MS = 15000;

async function fetchJson(url: string, init?: RequestInit): Promise<{ status: number; body: unknown } | null> {
  try {
    const r = await fetchWithTimeout(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } }, TIMEOUT_MS);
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
  }
}

/** Which MettleUp gyms list the proven number (gymApi.apiFindGyms, 0068). */
export const findGyms: typeof apiFindGyms = (...a) => apiFindGyms(...a);

/** ios-store-review: the app-review number, once the panel said that a start was for it. Its proof is never kept. */
let reviewMobile: string | null = null;

/** Start the WhatsApp check for this 10-digit number. */
export async function startCheck(mobile10: string): Promise<{ ok: true; start: CheckStart } | { ok: false; problem: CheckProblem }> {
  if (qaSlowMs > 0 && isQaJoinProofBuild()) await new Promise<void>((done) => setTimeout(done, qaSlowMs));
  if (qaReview) return { ok: true, start: { id: QA_REVIEW_ID, code: '000000', waNumber: '910000000000', waText: '', expiresAt: Date.now() + PROOF_MS, review: true } };
  const r = await fetchJson(`${CHECK_BASE}/start`, { method: 'POST', body: JSON.stringify({ phone: mobile10, purpose: 'member', website: '' }) });
  if (!r) return { ok: false, problem: (await whyNoAnswer()) === 'offline' ? 'OFFLINE' : 'SLOW' };
  const start = r.status >= 200 && r.status < 300 ? checkStartFrom(r.body) : null;
  if (start?.review) reviewMobile = mobile10;
  if (start) return { ok: true, start };
  const problem = checkProblemFrom(r.status, r.body);
  console.warn('[find-gym] the check did not start', r.status, problem);
  return { ok: false, problem };
}

/** Has the member's message arrived? null = no answer (offline); try again later. */
export async function checkStatus(id: string): Promise<CheckStatus | null> {
  if (id === QA_REVIEW_ID) return { state: 'waiting' };
  if (qaOther && isQaJoinProofBuild()) return { state: 'wrong_number' };
  const asked = Date.now();
  const r = await fetchJson(`${CHECK_BASE}/status?id=${encodeURIComponent(id)}`);
  const refused = r !== null && (r.status < 200 || r.status >= 300);
  if (refused) console.warn('[find-gym] status refused', r.status);
  if (!r || (refused && r.status !== 400 && r.status !== 404)) {
    if (lostAt?.id !== id) lostAt = { id, at: asked };
    return null;
  }
  const s: CheckStatus = refused ? { state: 'expired' } : checkStatusFrom(r.body);
  if (s.state === 'verified' && s.proof) {
    const now = Date.now();
    made = { proof: s.proof, at: lostAt?.id === id ? Math.max(lostAt.at, now - SAME_ANSWER_MS) : now };
  }
  // An answer with no proof: no good answer was lost before it.
  lostAt = null;
  return s;
}

/**
 * ios-store-review: the fixed code of the app-review number, in place of a WhatsApp message (phoneInbound.js review). After
 * 'ok' the next checkStatus brings the proof. Never throws.
 */
export async function sendReviewCode(id: string, code: string): Promise<ReviewAnswer> {
  if (id === QA_REVIEW_ID) return code === '123456' ? { kind: 'ok' } : { kind: 'wrong', triesLeft: 4 };
  const r = await fetchJson(`${CHECK_BASE}/review`, { method: 'POST', body: JSON.stringify({ id, code }) });
  if (!r) return { kind: 'offline' };
  if (r.status >= 200 && r.status < 300) return { kind: 'ok' };
  const b = (r.body ?? {}) as { error?: unknown; triesLeft?: unknown };
  // No number of tries: the box stays, and the server says when the attempt has ended.
  if (b.error === 'WRONG_CODE') return { kind: 'wrong', triesLeft: typeof b.triesLeft === 'number' ? b.triesLeft : 1 };
  if (b.error === 'LOCKED') return { kind: 'locked' };
  if (b.error === 'OFF') return { kind: 'off' };
  if (b.error === 'NOT_REVIEW') return { kind: 'notReview' };
  console.warn('[find-gym] the review code got no clear answer', r.status);
  return { kind: 'retry' };
}

/**
 * R-1341: the first question of a row of lost answers. The server may have made the proof at that question, and it gives
 * the same good answer again for 2 minutes (R-1325), so the proof is never older than SAME_ANSWER_MS.
 */
let lostAt: { id: string; at: number } | null = null;
const SAME_ANSWER_MS = 150_000;

/** join-one-journey B2: the last proof that this phone got, and when. Its 15 minutes count from here. */
let made: { proof: string; at: number } | null = null;

/** When this phone got the proof; now, for a proof that did not come through checkStatus. */
export function proofMadeAt(proof: string): number {
  return made?.proof === proof ? made.at : Date.now();
}

// ------------------------------------------------------------------ the link after "Join <gym>"

interface Pending {
  proof: string;
  gym: FoundGym;
  /** When the phone got the proof (proofMadeAt). */
  at: number;
  /** R-1023 (G2 B14): the checked number, for the verified Quiet list's locked phone row. */
  mobile: string | null;
  /** The account that was signed in (null = none), for foundNumberFor. */
  person: string | null;
}
let pending: Pending | null = null;
const PROOF_MS = 15 * 60 * 1000;

/** The member tapped "Join <gym>" on a found gym: keep the proof (memory only) for the join and its link. */
export function rememberFound(proof: string, gym: FoundGym, mobile: string | null = null): void {
  pending = { proof, gym, at: proofMadeAt(proof), mobile, person: signedInAs() };
  loose = null;
}

/** join-one-journey B2: a proof that no gym had the number for, and the account that was signed in (null = none). */
let loose: { proof: string; mobile: string; at: number; person: string | null } | null = null;

/** Who is signed in on this phone. gymFirstApi.ts tells it: this file also loads without the account store. */
let signedInAs: () => string | null = () => null;
/** What else goes when the kept proofs go (forgetFound): the number in the join form. */
let alsoForget: () => void = () => undefined;
export function askWhoIsSignedIn(ask: () => string | null, forget: () => void = () => undefined): void {
  signedInAs = ask;
  alsoForget = forget;
}

/**
 * No gym has the number that she just verified: the proof waits, in memory only, for the gym that she joins next. The
 * proof of the app-review number is not kept.
 */
export function keepLooseProof(proof: string, mobile: string | null): void {
  // K1: a proof that is kept again keeps its own time, also when a newer proof came meanwhile (Settings).
  const at = loose?.proof === proof ? loose.at : proofMadeAt(proof);
  loose = mobile && mobile !== reviewMobile ? { proof, mobile, at, person: signedInAs() } : null;
}

/** How a search of "Find my gym" failed: the number check before it (numberCheckNow), or the gym server's answer. */
export type SearchFail = 'taken' | 'no-answer' | 'OFFLINE' | 'SLOW' | Extract<FindAnswer, { ok: false }>['problem'];

/**
 * K1: her WhatsApp arrived, but the search failed. The server only looks at a proof in a search (0068), so a good proof
 * waits for her next tap (proofForSearch). It goes when the server refused it (BAD_PROOF), when it had its 5 searches
 * (TOO_MANY: the count is by proof), and for a number of another account ('taken').
 */
export function afterFailedSearch(proof: string, mobile: string | null, why: SearchFail): void {
  if (why === 'BAD_PROOF' || why === 'TOO_MANY' || why === 'taken') dropLooseProof(proof);
  else keepLooseProof(proof, mobile);
}

/** K1: the proof that a search with this number can use now; null = WhatsApp is needed. A made-up one never counts. */
export function proofForSearch(mobile: string | null): string | null {
  const l = looseProof();
  return l && l.mobile === mobile && l.proof !== QA_PROOF ? l.proof : null;
}

/** This proof is used up, or too old (R-1140): it waits for no join any more. */
export function dropLooseProof(proof: string): void {
  if (loose?.proof === proof) loose = null;
}

/** The waiting proof and its number. Null after 15 minutes, and when another account (or none) is signed in now. */
export function looseProof(): { proof: string; mobile: string; at: number } | null {
  if (loose && (Date.now() - loose.at >= PROOF_MS || loose.person !== signedInAs())) loose = null;
  return loose ? { proof: loose.proof, mobile: loose.mobile, at: loose.at } : null;
}

/** The found gym whose proof a join took: its end date opens MettleUp Plus once the link went through (noteFoundFor). */
let taken: { proof: string; gym: FoundGym } | null = null;

const sameCode = (a: string, b: string): boolean => a.trim().toUpperCase() === b.trim().toUpperCase();

/**
 * join-one-journey B2, B3: the kept proof for a join of `code` with this number: the found gym's own, else the loose
 * one. What it returns is gone from here, so nothing can hand it in a second time. `at` = when the phone got it.
 */
export function takeProofFor(code: string, mobile: string): { proof: string; mobile: string; at: number; found: FoundGym | null } | null {
  const p = pending;
  if (p && p.mobile === mobile && sameCode(p.gym.joinCode, code) && Date.now() - p.at < PROOF_MS) {
    pending = null;
    taken = { proof: p.proof, gym: p.gym };
    return { proof: p.proof, mobile, at: p.at, found: p.gym };
  }
  const l = looseProof();
  if (!l || l.mobile !== mobile) return null;
  loose = null;
  return { ...l, found: null };
}

/**
 * This proof goes in for `code` now. What an older search kept for the same gym is over: its number is not claimed
 * after the join, and its end date is not noted.
 */
export function dropOlderFound(code: string, proof: string): void {
  if (pending && pending.proof !== proof && sameCode(pending.gym.joinCode, code)) pending = null;
  if (taken && taken.proof !== proof) taken = null;
}

/** The link went through for a gym that the search found: the plan it showed opens MettleUp Plus now, as claimIfJoined. */
export function noteFoundFor(link: GymLink | null): void {
  const t = taken;
  if (!t || !link || link.gymId !== t.gym.gymId) return;
  taken = null;
  try {
    noteFoundGym(link.memberId, link.gymName || t.gym.gymName, t.gym.pass ? null : t.gym.endsOn);
  } catch (e) {
    console.warn('[find-gym] the found plan could not be noted', e);
  }
}

/** R-1023: the gym the waiting proof is for and its number (joinQuiet.verifiedFace decides; proofWaiting says fresh). */
export function foundForJoin(): { joinCode: string; mobile: string | null } | null {
  return pending ? { joinCode: pending.gym.joinCode, mobile: pending.mobile } : null;
}

/** join-one-journey B3: when the phone got the waiting proof of the found gym `code`; null = none, or it is too old. */
export function foundProofAt(code: string): number | null {
  return pending && sameCode(pending.gym.joinCode, code) && Date.now() - pending.at < PROOF_MS ? pending.at : null;
}

/**
 * join-one-journey B2: the number that the search found the gym `code` with, to fill it in on the join page of that gym
 * when she comes there another way (its QR, its code). Null for another gym, after 15 minutes, and for another account.
 */
export function foundNumberFor(code: string): { mobile: string; at: number } | null {
  const at = foundProofAt(code);
  return at != null && pending?.mobile && pending.person === signedInAs() ? { mobile: pending.mobile, at } : null;
}

/** R-782: a fresh Find my gym proof waits for the Join (that join links itself, so no verify pop-up). */
export function proofWaiting(): boolean {
  return pending !== null && Date.now() - pending.at <= PROOF_MS;
}

/** Every kept proof goes: an erase, Leave gym, a sign-out, another account. The next person never gets this number. */
export function forgetFound(): void {
  pending = null;
  loose = null;
  taken = null;
  made = null;
  lostAt = null;
  // J2: the running check of the page, with the number she typed.
  void dropFindCheck();
  forgetOwed();
  alsoForget();
}

/**
 * The gym link appeared (the join went through). If it is the gym the search found, hand the proof in once:
 * the gym's list member is linked, and the plan the search showed unlocks every paid feature now (the next
 * "My membership" answer keeps it up to date). With no clear answer the link is owed and tried again (R-1140); the
 * number waits for her too, so a tap on a verify page needs no second WhatsApp. Never throws.
 */
export async function claimIfJoined(link: GymLink | null): Promise<void> {
  const p = pending;
  if (!p || !link || link.gymId !== p.gym.gymId) return;
  pending = null;
  if (Date.now() - p.at > PROOF_MS) {
    console.warn('[find-gym] the check ran out before the join; the desk confirms the number instead');
    return;
  }
  try {
    // This proof is newer than the one of an owed link.
    forgetOwed();
    const run = owedRun();
    const person = signedInAs();
    const step = await tryLink(link.memberKey, () => apiClaimPhone(link.memberKey, p.proof), false);
    // She signed out, another account came, or a newer join took over meanwhile: the late answer keeps nothing. With no
    // account before, her own sign-in may have landed (WelcomePhone lets it go on after 20 seconds): that is still her.
    if (step === 'again' && run === owedRun() && (person === null || person === signedInAs())) {
      taken = { proof: p.proof, gym: p.gym };
      loose = p.mobile ? { proof: p.proof, mobile: p.mobile, at: p.at, person: signedInAs() } : null;
      oweWithProof({ proof: p.proof, at: p.at, link, person: signedInAs() });
    }
    if (step !== 'linked') {
      console.warn('[find-gym] number link after the join refused', step);
      return;
    }
    noteFoundGym(link.memberId, link.gymName || p.gym.gymName, p.gym.pass ? null : p.gym.endsOn);
    console.log('[find-gym] number linked after the join');
    // R-1099 F445 (design W4, review of 1b): "Your {gym} membership is verified." only once the proof really linked
    // her to THIS gym (a proof for another gym, or a refused link, shows nothing). The join screen no longer asks for
    // it on its own: a waiting proof did not say for which gym. Loaded late, as membershipKept does.
    const { showVerifiedNote } = await import('./verifiedNote');
    showVerifiedNote(link.gymName || p.gym.gymName);
  } catch (e) {
    console.warn('[find-gym] number link after the join failed', e);
  }
}

// ------------------------------------------------------------------ QA builds only

let qaFind: { gyms: FoundGym[] } | null = null;
/** ios-store-review, QA builds only: the next check is a made-up one for the app-review number, with no server. */
let qaReview = false;
const QA_REVIEW_ID = 'qa-review';
/** R-917: the made-up "found" was used by a verify (the Gym tab then shows its stand-in plan, membership.ts). */
let qaFoundDone = false;

/**
 * QA builds only (mettleup://qa-plan?find=found&findGym=QA%20UAT%20Gym&findCode=QAGYM1, or find=none): the next
 * "Verify with WhatsApp" answers at once with this made-up result (the screen says so); find=off clears it.
 * R-1140: find=none&claim=late = the link after that join gets no clear answer at first, and a later try links her.
 * F590 (R-1138): find=other = the server says "another number" to every running check, until the next find= link.
 * R-1341: find=none&list=lost = the first "not on the list" answer gets lost, one time; "Try again" then gets it.
 * find=review: the review code box, whose right code is 123456.
 */
export function setQaFind(p: Record<string, string | undefined>): void {
  setQaLateClaim(p.claim === 'late');
  // The app may read the same link again: a used one stays used.
  if (p.list !== 'lost') qaList = 'off';
  else if (qaList === 'off') qaList = 'lost';
  qaOther = p.find === 'other';
  const before = JSON.stringify(qaFind);
  qaReview = p.find === 'review' && isQaJoinProofBuild();
  if (p.find === 'off' || qaReview) qaFind = null;
  else if (p.find === 'none') qaFind = { gyms: [] };
  else if (p.find === 'found') {
    const code = String(p.findCode ?? 'QAGYM1').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'QAGYM1';
    qaFind = { gyms: [{ gymId: 'qa-find', gymName: (p.findGym ?? 'QA UAT Gym').slice(0, 80), joinCode: code, endsOn: /^\d{4}-\d{2}-\d{2}$/.test(p.findEnds ?? '') ? (p.findEnds as string) : null, pass: p.findPass === '1' }] };
  }
  // R-917: the app opening after the welcome's found verify reads the same qa-plan link again (cloud phone run
  // 47579886852): the same answer keeps the stand-in plan; only a different answer clears it.
  if (JSON.stringify(qaFind) !== before) qaFoundDone = false;
}

/** F590, QA builds only (find=other): set by setQaFind only. */
let qaOther = false;

/** R-1341, QA builds only (list=lost): only setQaFind sets it, and qa-plan calls that only in QA builds. */
let qaList: 'off' | 'lost' | 'used' = 'off';

/** R-1341: does the made-up list answer get lost now? True one time for each link. */
export function takeQaListLost(): boolean {
  if (qaList !== 'lost') return false;
  qaList = 'used';
  return true;
}

/** R-1134, QA builds only: how long startCheck waits before it asks the server. */
let qaSlowMs = 0;

/**
 * R-1134, QA builds only (mettleup://qa-plan?slow=6000, or slow=off): the real answer of "Verify with WhatsApp" comes this
 * much later, 0 to 15000 ms, so a phone test can take pictures of the wait. Gives back the time that counts now.
 */
export function setQaSlow(slow: string | undefined): number {
  if (!isQaJoinProofBuild()) return 0;
  if (slow === 'off') qaSlowMs = 0;
  else if (slow && /^\d+$/.test(slow)) qaSlowMs = Math.min(Number(slow), 15000);
  return qaSlowMs;
}

/** The made-up answer, when a QA link set one (never in a store build: qa-plan applies only in QA builds). */
export function qaFindAnswer(): { gyms: FoundGym[] } | null {
  return qaFind;
}

/**
 * join-one-journey B2, QA builds only: "Find my gym" took the made-up answer. With no gym found, a made-up proof waits
 * for the next join, as the real one does (keepLooseProof): so a phone test sees a join with the kept number, also with
 * the made-up answer off (find=off). It never goes to a server (gymFirstApi onProof). A found gym ends it, as in the app.
 */
export function noteQaProof(mobile: string): void {
  if (!qaFind || !isQaJoinProofBuild()) return;
  if (qaFind.gyms.length === 0) keepLooseProof(QA_PROOF, mobile);
  else if (loose?.proof === QA_PROOF) loose = null;
}

/** R-917, QA builds only: a verify just took the made-up "found" answer. */
export function noteQaFound(): void {
  if (qaFind && qaFind.gyms.length > 0) qaFoundDone = true;
}

/**
 * R-917, QA builds only: the made-up gym a verify was "found" on, else null. The made-up check never reaches the
 * gym's server, so the server still answers NO_PHONE; the Gym tab shows a stand-in plan instead (withQaFoundStandIn).
 */
export function qaFoundStandIn(): FoundGym | null {
  return qaFoundDone ? (qaFind?.gyms[0] ?? null) : null;
}

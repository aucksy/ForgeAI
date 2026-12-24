/**
 * R-1140 (D-69): a gym link that got no clear answer is owed, and tried again. The return to the front and the
 * return of the internet are the outbox's own (lib/outbox.ts), and so are the waits, with two rules of this file (soon):
 * a link that is kept again starts with the short waits, and a proof is tried at least every 2 minutes.
 *
 * Two routes: 'proof' (her WhatsApp proof) and 'account' (the number of her MettleUp account). The kept work holds the
 * way, the member's id, the gym's id and the account's id, never a number or a proof. The proof itself stays in memory
 * for its 15 minutes, so after a closed app a 'proof' item has nothing to send and is dropped.
 *
 * Each repeat reads the membership from the server first: the try before may have landed with its answer lost.
 * findGymApi.ts and onboarding/gymFirstApi.ts import this file, so it must not import them. Never throws.
 */
import { keepOutbox, outboxWaitMs, readOutbox, type OutboxSendResult } from '@/lib/outbox';
import { isQaJoinProofBuild } from '@/plan/memberPlanStore';

import { QA_PROOF } from './findGym';
import { failedRead } from './gym';
import { apiClaimPhone, apiMembership, apiPhoneAccountClaim } from './gymApi';
import type { GymLink } from './types';

const TAG = '[gym-link]';
const KIND = 'gym-link';
const PROOF_MS = 15 * 60 * 1000;
/** The page says "We will keep trying" for these 15 minutes, so a proof never waits longer than this. */
const PROOF_WAIT_MS = 2 * 60 * 1000;

type OwedData = { route: 'proof' | 'account'; memberId: string; gymId: string; person: string | null };
type Owed = { proof: string; at: number; link: GymLink; person: string | null };
export type LinkStep = 'linked' | 'again' | 'gone' | 'notOnList' | 'stop';
/** Why an owed link is over: 'ended' = its time, its gym or its person is gone. */
export type OwedEnd = 'ended' | Exclude<LinkStep, 'linked' | 'again'>;
type ClaimResult = { ok: true } | { ok: false; problem: string };
/** Another person is signed in now: nothing is sent, and the tries stop. */
const NOT_HERS: ClaimResult = { ok: false, problem: 'UNKNOWN' };

let owed: Owed | null = null;
let endTimer: ReturnType<typeof setTimeout> | null = null;
/** The owed link whose try is with the gym now: its answer still counts when the 15 minutes end meanwhile. */
let sending: Owed | null = null;

/** gymFirstApi.ts registers these: the page's part, and who is signed in now. */
let ends: { linked: (link: GymLink, proof: string) => void; over: (link: GymLink, why: OwedEnd, proof: string) => void; personNow: () => string | null } = {
  linked: () => undefined,
  over: () => undefined,
  personNow: () => null,
};
export function whenOwedEnds(e: typeof ends): void {
  ends = e;
}

const words = (e: unknown): string => (e instanceof Error ? e.message : String(e));

// ------------------------------------------------------------------ one try

/** Is she linked now? One read of the membership from the server. */
export async function readLink(key: string): Promise<'linked' | 'notLinked' | 'over' | 'gone' | 'noAnswer'> {
  try {
    const m = await apiMembership(key);
    if (!m.ok) {
      if ('missing' in m) return 'notLinked';
      return failedRead(m) === 'gone' ? 'gone' : 'noAnswer';
    }
    if (m.data.ok) return 'linked';
    return m.data.problem === 'GYM_NOT_ONLINE' ? 'over' : 'notLinked';
  } catch (e) {
    console.warn(TAG, 'the membership could not be read', words(e));
    return 'noAnswer';
  }
}

/** One try. `readFirst`: a repeat, so the membership is read before the claim, never after it. */
export async function tryLink(key: string, claim: () => Promise<ClaimResult>, readFirst: boolean): Promise<LinkStep> {
  if (readFirst) {
    const r = await readLink(key);
    if (r === 'linked' || r === 'gone') return r;
    if (r === 'over') return 'stop';
    if (r === 'noAnswer') return 'again';
  }
  let a: ClaimResult;
  try {
    a = await claim();
  } catch (e) {
    console.warn(TAG, 'the try failed', words(e));
    return 'again';
  }
  if (a.ok) return 'linked';
  switch (a.problem) {
    case 'GONE':
    case 'BAD_KEY':
      return 'gone';
    case 'NOT_ON_ROSTER':
      return 'notOnList';
    case 'BAD_PROOF':
    case 'OFFLINE': {
      const lost = a.problem === 'OFFLINE';
      if (readFirst) return lost ? 'again' : 'stop';
      // The claim may have landed and only its answer was lost, or the proof was used by a try that landed.
      const r = await readLink(key);
      if (r === 'linked' || r === 'gone') return r;
      return lost || r === 'noAnswer' ? 'again' : 'stop';
    }
    case 'OTHER':
    case 'other':
    case 'TOO_MANY':
    case 'NO_SECRET':
    case 'SUSPENDED':
      return 'again';
    default:
      // NAME_MISMATCH, and on purpose each word that this app does not know: never a repeat.
      return 'stop';
  }
}

// ------------------------------------------------------------------ what is owed

function stopTimer(): void {
  if (endTimer) clearTimeout(endTimer);
  endTimer = null;
}

/** Goes up at each forgetOwed: she signed out, left, or a newer try took over. */
let forgotten = 0;

/** A caller notes this before its call: when it changed, the late answer keeps nothing. */
export function owedRun(): number {
  return forgotten;
}

/** The owed link is forgotten, with no word to the page. Its outbox item is dropped at its next try. */
export function forgetOwed(): void {
  forgotten += 1;
  owed = null;
  stopTimer();
}

function end(why: OwedEnd): void {
  const o = owed;
  forgetOwed();
  if (!o) return;
  console.log(TAG, `no more tries (${why})`);
  try {
    ends.over(o.link, why, o.proof);
  } catch (e) {
    console.warn(TAG, 'the end could not be shown', words(e));
  }
}

/** One item for each key: the two routes never overwrite each other. */
const keyOf = (d: OwedData): string => `${d.route}:${d.memberId}`;

/** Tries since the link was kept, by key. The outbox itself goes on counting when a link is kept again. */
const tries = new Map<string, number>();

/**
 * The next try of an item that is being sent now. Keeping it again brings its time forward, never back (outbox.ts).
 * After a restart nothing is counted here: the outbox's own waits go on. An item that was erased stays away.
 */
async function soon(d: OwedData): Promise<void> {
  const key = keyOf(d);
  const n = tries.get(key);
  if (n === undefined) return;
  tries.set(key, n + 1);
  const wait = d.route === 'proof' ? Math.min(outboxWaitMs(n + 1), PROOF_WAIT_MS) : outboxWaitMs(n + 1);
  if (!(await readOutbox()).some((x) => x.kind === KIND && x.key === key)) return;
  // keepOutbox adds the first wait itself.
  await keepOutbox(KIND, key, d, { now: Date.now() + wait - outboxWaitMs(1) });
}

function keep(data: OwedData, start: boolean): void {
  tries.set(keyOf(data), 1);
  void (async () => {
    await keepOutbox(KIND, keyOf(data), data);
    // On the welcome nobody has started the outbox yet.
    if (start) (await import('@/lib/outboxSenders')).startOutbox();
  })().catch((e: unknown) => console.warn(TAG, 'the owed link could not be kept', words(e)));
}

/** The try with her WhatsApp proof got no clear answer: tried again until the proof is 15 minutes old. */
export function oweWithProof(o: { proof: string; at: number; link: GymLink; person: string | null }): void {
  const left = o.at + PROOF_MS - Date.now();
  if (left <= 0) return;
  stopTimer();
  owed = { proof: o.proof, at: o.at, link: o.link, person: o.person };
  endTimer = setTimeout(() => {
    if (sending === null || sending !== owed) end('ended');
  }, left);
  keep({ route: 'proof', memberId: o.link.memberId, gymId: o.link.gymId, person: o.person }, true);
}

/** The same proof signed her in to her account after the failure: the owed link stays hers. */
export function proofSignedIn(proof: string, person: string): void {
  if (owed?.proof === proof) owed.person = person;
}

/** Is this member's link owed with her proof now? */
export function owedFor(memberId: string): boolean {
  return owed?.link.memberId === memberId;
}

/** The try with the number of her account got no clear answer (gymAddedYouApi.ts, only after a tap on its card). */
export function oweWithAccount(link: GymLink, person: string): void {
  keep({ route: 'account', memberId: link.memberId, gymId: link.gymId, person }, false);
}

// ------------------------------------------------------------------ QA builds only

let qaLate = false;

/**
 * QA builds only (mettleup://qa-plan?find=none&claim=late): the first try of the made-up proof gets no clear answer, and
 * a later one links her. No cloud phone can send a WhatsApp message. Does nothing in a store build.
 */
export function setQaLateClaim(on: boolean): void {
  qaLate = on && isQaJoinProofBuild();
}
export function qaLateClaim(): boolean {
  return qaLate && isQaJoinProofBuild();
}
const isQaProof = (proof: string): boolean => proof === QA_PROOF && isQaJoinProofBuild();

/** The later try of the made-up proof: it links her one time. No server is asked. */
function qaStep(): LinkStep {
  const late = qaLateClaim();
  qaLate = false;
  return late ? 'linked' : 'stop';
}

// ------------------------------------------------------------------ the outbox's sender

function owedData(d: unknown): OwedData | null {
  if (!d || typeof d !== 'object') return null;
  const o = d as Partial<OwedData>;
  if (o.route !== 'proof' && o.route !== 'account') return null;
  if (typeof o.memberId !== 'string' || typeof o.gymId !== 'string') return null;
  if (o.person !== null && typeof o.person !== 'string') return null;
  return { route: o.route, memberId: o.memberId, gymId: o.gymId, person: o.person };
}

/** The phone's gym now; undefined = the kept gym has not loaded in 5 seconds. */
async function gymNow(): Promise<GymLink | null | undefined> {
  const { useGymShop } = await import('./gymStore');
  if (!useGymShop.persist.hasHydrated()) {
    const loaded = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        unsub();
        resolve(false);
      }, 5000);
      const unsub = useGymShop.persist.onFinishHydration(() => {
        clearTimeout(timer);
        unsub();
        resolve(true);
      });
    });
    if (!loaded) return undefined;
  }
  return useGymShop.getState().link ?? null;
}

async function sendWithProof(memberId: string, link: GymLink | null): Promise<OutboxSendResult> {
  const mine = owed;
  // Nothing in memory (the app was closed, or it was forgotten): there is no proof to send.
  if (!mine || mine.link.memberId !== memberId) return 'drop';
  if (link?.memberId !== memberId || Date.now() - mine.at >= PROOF_MS || mine.person !== ends.personNow()) {
    end('ended');
    return 'drop';
  }
  const key = link.memberKey;
  // Looked at again after the membership read: a proof that is not hers any more never goes in.
  const claim = async (): Promise<ClaimResult> => (owed === mine && mine.person === ends.personNow() ? apiClaimPhone(key, mine.proof) : NOT_HERS);
  let step: LinkStep;
  let now: GymLink | null | undefined;
  sending = mine;
  try {
    step = isQaProof(mine.proof) ? qaStep() : await tryLink(key, claim, true);
    now = await gymNow();
  } finally {
    if (sending === mine) sending = null;
  }
  // Her own tap took over, or it was forgotten, while the gym answered: this answer shows nothing.
  if (owed !== mine) return 'drop';
  if (now?.memberId !== memberId) {
    end('ended');
    return 'drop';
  }
  if (step === 'again') {
    if (Date.now() - mine.at < PROOF_MS) return 'retry';
    end('ended');
    return 'drop';
  }
  if (step !== 'linked') {
    end(step);
    return 'drop';
  }
  forgetOwed();
  console.log(TAG, 'linked by a later try');
  try {
    ends.linked(now, mine.proof);
  } catch (e) {
    console.warn(TAG, 'the link could not be shown', words(e));
  }
  return 'sent';
}

async function sendWithAccount(d: OwedData, link: GymLink | null): Promise<OutboxSendResult> {
  if (link?.memberId !== d.memberId) return 'drop';
  const { getStoredAccount } = await import('@/cloud/accountMeta');
  const hers = async (): Promise<boolean> => d.person !== null && (await getStoredAccount())?.userId === d.person;
  if (!(await hers())) return 'drop';
  const key = link.memberKey;
  // The server links the number of the account that is signed in at that moment, so the account is read again.
  const step = await tryLink(key, async () => ((await hers()) ? apiPhoneAccountClaim(key) : NOT_HERS), true);
  if ((await gymNow())?.memberId !== d.memberId || !(await hers())) return 'drop';
  if (step === 'again') return 'retry';
  if (step !== 'linked') {
    console.log(TAG, `no more tries (${step})`);
    return 'drop';
  }
  // No card, as when the first try links her.
  console.log(TAG, 'linked by a later try');
  return 'sent';
}

/** The outbox asks for one more try (lib/outboxSenders.ts). */
export async function sendGymLink(data: unknown): Promise<OutboxSendResult> {
  const d = owedData(data);
  if (!d) return 'drop';
  const r = await oneSend(d);
  if (r === 'retry') await soon(d);
  return r;
}

async function oneSend(d: OwedData): Promise<OutboxSendResult> {
  try {
    const link = await gymNow();
    if (link === undefined) return 'retry';
    return d.route === 'proof' ? await sendWithProof(d.memberId, link) : await sendWithAccount(d, link);
  } catch (e) {
    console.warn(TAG, 'the try failed', words(e));
    return 'retry';
  }
}

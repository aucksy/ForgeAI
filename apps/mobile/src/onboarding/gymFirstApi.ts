/**
 * R-917 (owner-approved prototype, Sat 5 Dec 2026): the "gym first" flow's state and its calls. A gym code waiting
 * (QR, Play referrer, link) opens the join screen; after "Join gym" the member verifies once with WhatsApp.
 *
 * Everything lives in this store, not in a screen (like useStraightIn in phoneSignInApi.ts): a gym's colours change
 * useGymTheme.epoch, which draws the welcome afresh, and the WhatsApp return must not lose the running check (G2 A3).
 * The poll runs from here. The phase "joined, verify next" is also saved on the phone, so an app killed while in
 * WhatsApp opens on the verify screen again, never on the join screen (G2 A4).
 *
 * Verify = findGymApi.startCheck -> WhatsApp -> poll checkStatus -> (signInAfterVerify) the MettleUp account sign-in,
 * exactly as WelcomePhone's backUp step (20 s cap, never blocks; R-680 asks when the number has an account) ->
 * apiClaimPhone(memberKey, proof) -> verifyOutcome. Shared code: Android and iPhone alike.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Linking, type NativeEventSubscription } from 'react-native';
import { create } from 'zustand';

import { useRestoreAsk } from '@/cloud/restoreAsk';
import { applyQaPlan, isQaPlanBuild } from '@/plan/memberPlanStore';
import { checkProblemWords, firstNameOf, stateWords, whatsAppLink, type CheckStart } from '@/shop/findGym';
import { checkStatus, qaFindAnswer, setQaFind, startCheck } from '@/shop/findGymApi';
import { apiClaimPhone, apiMembership } from '@/shop/gymApi';
import { useGymShop } from '@/shop/gymStore';
import { afterMembershipRead, verifyNumber, type VerifyStep } from '@/shop/verifyMembership';
import { useAccount } from '@/store/accountStore';

import { GYM_FIRST_WORDS, signInAfterVerify, verifyOutcome } from './gymFirst';
import { finishStraightIn, useStraightIn } from './phoneSignInApi';

/** The gym just joined, waiting for the verify ("joined, verify next"). */
export interface JoinedGym {
  code: string;
  gymName: string;
  firstName: string;
}

/** Who shows the verify screen: the welcome (found = straight into the app) or the set-up app (/verify-gym). */
export type VerifyHost = 'welcome' | 'app';

interface GymFirstState {
  joined: JoinedGym | null;
  host: VerifyHost;
  step: VerifyStep;
  start: CheckStart | null;
  number: string;
  /** The number the not-on-list card names. */
  triedNumber: string;
  /** 2 after "Try another number": the verify card says "Try the other number <gym> may have for you." */
  attempt: number;
  error: string | null;
  /** The last status check got no answer at all (WaCheckWaiting says so calmly). */
  noAnswer: boolean;
  /** A QA build answered with its made-up result (said on screen). */
  qa: boolean;
  /** Play's install referrer is being read on the first start (the welcome says "Finding your gym…", at most 3 s). */
  finding: boolean;
  /** The gym code Play's referrer kept during the welcome (the welcome keeps it like a link). */
  playCode: string | null;
  /** Straight in after a verified welcome: the app opens once on the Gym tab (app/_layout.tsx takes it). */
  landOnGym: boolean;
}

const START: Pick<GymFirstState, 'step' | 'start' | 'error' | 'noAnswer' | 'qa'> = {
  step: 'form',
  start: null,
  error: null,
  noAnswer: false,
  qa: false,
};

export const useGymFirst = create<GymFirstState>(() => ({
  joined: null,
  host: 'welcome',
  ...START,
  number: '',
  triedNumber: '',
  attempt: 1,
  finding: false,
  playCode: null,
  landOnGym: false,
}));

// ------------------------------------------------------------------ "joined, verify next" kept on the phone

export const GYM_FIRST_KEY = 'forgeai-gym-first';
/** A saved phase older than this is dropped (G2 C10: an old code never comes back). */
const KEEP_MS = 24 * 60 * 60 * 1000;

/** A saved phase, read back; null when none, too old or unreadable. PURE. */
export function parseJoined(raw: string | null, nowMs: number): JoinedGym | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<JoinedGym & { at: number }> | null;
    if (!o || typeof o.code !== 'string' || typeof o.gymName !== 'string' || typeof o.at !== 'number') return null;
    if (!(nowMs - o.at >= 0 && nowMs - o.at < KEEP_MS)) return null;
    return { code: o.code, gymName: o.gymName, firstName: typeof o.firstName === 'string' ? o.firstName : '' };
  } catch {
    // quiet: a damaged record is the same as none (the Gym tab's verify card stays)
    return null;
  }
}

async function saveJoined(j: JoinedGym | null): Promise<void> {
  try {
    if (j) await AsyncStorage.setItem(GYM_FIRST_KEY, JSON.stringify({ ...j, at: Date.now() }));
    else await AsyncStorage.removeItem(GYM_FIRST_KEY);
  } catch (e) {
    console.warn('[gym-first] could not save the verify step', e);
  }
}

/** After "Join gym" on the welcome: the verify screen is next, also after a killed app. */
export function noteJoined(j: JoinedGym): void {
  stopPoll();
  useGymFirst.setState({ joined: j, host: 'welcome', ...START, number: '', triedNumber: '', attempt: 1 });
  void saveJoined(j);
}

/**
 * The welcome opened: a saved "joined, verify next" for the gym this phone is in brings back the verify screen.
 * Returns it, else null (and drops a phase the gym link no longer matches). Never throws.
 */
export async function resumeJoined(): Promise<JoinedGym | null> {
  try {
    if (useGymFirst.getState().joined) return useGymFirst.getState().joined;
    const j = parseJoined(await AsyncStorage.getItem(GYM_FIRST_KEY), Date.now());
    const link = useGymShop.getState().link;
    if (!j || !link || link.joinCode.toUpperCase() !== j.code.toUpperCase()) {
      if (j) void saveJoined(null);
      return null;
    }
    useGymFirst.setState({ joined: { ...j, gymName: link.gymName || j.gymName }, host: 'welcome', ...START });
    return useGymFirst.getState().joined;
  } catch (e) {
    console.warn('[gym-first] could not read the verify step', e);
    return null;
  }
}

/** The welcome is done (straight in, or after the setup questions): nothing waits any more. */
export function clearJoined(): void {
  stopPoll();
  useGymFirst.setState({ joined: null, ...START });
  void saveJoined(null);
}

/** /verify-gym (a join in the set-up app, or the Gym tab's card): a fresh verify for the gym this phone is in. */
export function openVerify(gymName: string, firstName: string, code: string): void {
  const s = useGymFirst.getState();
  // The screen drawn afresh (gym colours, a return from WhatsApp): the running check goes on.
  if (s.host === 'app' && s.joined?.code === code && s.step !== 'found' && s.step !== 'form') return;
  stopPoll();
  useGymFirst.setState({ joined: { code, gymName, firstName }, host: 'app', ...START, number: '', triedNumber: '', attempt: 1 });
}

// ------------------------------------------------------------------ the check

export function setVerifyNumber(t: string): void {
  useGymFirst.setState({ number: t, error: null });
}

/** "Verify with WhatsApp". */
export async function startVerify(): Promise<void> {
  const s = useGymFirst.getState();
  if (s.step !== 'form') return;
  const n = verifyNumber(s.number);
  if (!n.ok) {
    useGymFirst.setState({ error: n.error });
    return;
  }
  useGymFirst.setState({ error: null, triedNumber: n.mobile });
  // QA builds only (mettleup://qa-plan?find=found|none): the made-up answer, at once, no server (said on screen).
  const stand = qaFindAnswer();
  if (stand) {
    useGymFirst.setState({ qa: true });
    if (stand.gyms.length > 0) await onFound();
    else useGymFirst.setState({ step: 'notOnList' });
    return;
  }
  const r = await startCheck(n.mobile);
  if (!r.ok) {
    useGymFirst.setState({ error: checkProblemWords(r.problem) });
    return;
  }
  useGymFirst.setState({ step: 'waiting', start: r.start, noAnswer: false });
  openWhatsApp(r.start);
  startPoll(r.start.id);
}

export function openWhatsApp(start: CheckStart): void {
  Linking.openURL(whatsAppLink(start)).catch((e: unknown) => console.warn('[gym-first] WhatsApp did not open', e));
}

/** "Start again" / "Try again": a fresh check (a used proof is never sent again, G2 A1). */
export function restartVerify(): void {
  stopPoll();
  useGymFirst.setState({ ...START });
}

/** "Try another number": back to the verify card with the "Try the other number" line. */
export function tryAnotherNumber(): void {
  stopPoll();
  useGymFirst.setState({ ...START, number: '', attempt: 2 });
}

const POLL_MS = 3000;
let timer: ReturnType<typeof setInterval> | null = null;
let appSub: NativeEventSubscription | null = null;
let asking = false;
let pollId: string | null = null;

function stopPoll(): void {
  if (timer) clearInterval(timer);
  timer = null;
  appSub?.remove();
  appSub = null;
  pollId = null;
}

function startPoll(id: string): void {
  stopPoll();
  pollId = id;
  timer = setInterval(() => {
    if (AppState.currentState === 'active') void look(id);
  }, POLL_MS);
  appSub = AppState.addEventListener('change', (st) => {
    if (st === 'active') void look(id);
  });
}

async function look(id: string): Promise<void> {
  if (asking || pollId !== id) return;
  asking = true;
  try {
    const s = await checkStatus(id);
    if (pollId !== id) return;
    useGymFirst.setState({ noAnswer: !s });
    if (!s) return;
    if (s.state === 'verified' && s.proof) {
      stopPoll();
      await onProof(s.proof);
      return;
    }
    // Verified without a proof: another screen took it already. Start again.
    const words = s.state === 'verified' ? stateWords('expired') : stateWords(s.state, s.hint);
    if (words) useGymFirst.setState({ error: words });
  } finally {
    asking = false;
  }
}

/** F237's longest wait for the sign-in (the gym is never held back longer). */
const BACKUP_WAIT_MS = 20_000;

/**
 * Owner 18:50 addition 1: the proof also signs the member in to their MettleUp account, before the claim (the
 * account side only LOOKS at the proof). Skipped when signed in already, not configured, or under 18. Never throws,
 * never blocks the gym longer than 20 s; R-680's question is waited for (no timer on a question being read).
 */
async function signInWithProof(proof: string, firstName: string, mobile: string): Promise<void> {
  try {
    const acc = useAccount.getState();
    if (!acc.configured) return;
    const { profileUnder18 } = await import('@/cloud/copySync');
    if (!signInAfterVerify({ signedIn: acc.account != null, under18: await profileUnder18() })) return;
    useGymFirst.setState({ step: 'saving' });
    const done = acc
      .signIn({ phone: { proof, firstName, mobile10: mobile } })
      .then((r) => {
        if (r.kind === 'error') console.warn('[gym-first] the sign-in with the gym check did not go through', r.words);
      })
      .catch((e: unknown) => console.warn('[gym-first] the sign-in with the gym check failed', e));
    await Promise.race([done, new Promise<void>((r) => setTimeout(r, BACKUP_WAIT_MS))]);
    if (useRestoreAsk.getState().open) await done;
  } catch (e) {
    console.warn('[gym-first] the sign-in step failed', e);
  }
}

async function onProof(proof: string): Promise<void> {
  const s = useGymFirst.getState();
  const first = firstNameOf(s.joined?.firstName ?? useGymShop.getState().link?.name ?? '');
  await signInWithProof(proof, first, s.triedNumber);
  useGymFirst.setState({ step: 'checking' });
  const link = useGymShop.getState().link;
  if (!link) {
    useGymFirst.setState({ ...START, error: GYM_FIRST_WORDS.verifyError });
    return;
  }
  const outcome = verifyOutcome(await apiClaimPhone(link.memberKey, proof));
  if (outcome === 'found') return onFound();
  if (outcome === 'notOnList') {
    useGymFirst.setState({ step: 'notOnList' });
    return;
  }
  if (outcome === 'checkMembership') {
    // G2 A1: the claim may have landed: read the membership once.
    const m = await apiMembership(link.memberKey);
    if (afterMembershipRead(m.ok ? m.data : null) === 'found') return onFound();
  }
  useGymFirst.setState({ ...START, error: GYM_FIRST_WORDS.verifyError });
}

/** Verified. The welcome goes straight into the app on the Gym tab; the app's /verify-gym screen leaves by itself. */
async function onFound(): Promise<void> {
  const s = useGymFirst.getState();
  if (s.host === 'app' || !s.joined) {
    useGymFirst.setState({ step: 'found' });
    return;
  }
  if (useStraightIn.getState().gymName != null) return;
  const j = s.joined;
  // "Opening <gym>…" stays on the welcome (also when it is drawn afresh) until the app opens.
  useStraightIn.setState({ gymName: j.gymName });
  useGymFirst.setState({ step: 'found', landOnGym: true });
  try {
    const r = await finishStraightIn(firstNameOf(j.firstName), j.gymName);
    if (r === 'in') clearJoined();
    else useGymFirst.setState({ landOnGym: false });
  } catch (e) {
    console.warn('[gym-first] the app could not be set up after the verify; asking the questions', e);
    useGymFirst.setState({ landOnGym: false });
    useStraightIn.setState({ needsSteps: { firstName: j.firstName, gymName: j.gymName } });
  } finally {
    useStraightIn.setState({ gymName: null });
  }
}

/** The app opened after a verified welcome: the Gym tab, once. */
export function takeLandOnGym(): boolean {
  const l = useGymFirst.getState().landOnGym;
  if (l) useGymFirst.setState({ landOnGym: false });
  return l;
}

// ------------------------------------------------------------------ Play's referrer during the welcome

export function noteFinding(finding: boolean, code: string | null = null): void {
  useGymFirst.setState(code ? { finding, playCode: code } : { finding });
}

// ------------------------------------------------------------------ QA builds only

/**
 * A qa-plan link (mettleup://qa-plan?find=found|none&...) reached the welcome, where no screen can take it: the
 * made-up "find" answer is set for the next verify. Ignored outside a QA build. True when it was one.
 */
export function applyQaFindLink(url: string | null | undefined): boolean {
  if (!url || !/^[a-z]+:\/\/qa-plan\b/i.test(url) || !isQaPlanBuild()) return false;
  try {
    const q = url.includes('?') ? url.slice(url.indexOf('?') + 1) : '';
    const p: Record<string, string | undefined> = {};
    for (const part of q.split('&')) {
      const eq = part.indexOf('=');
      if (eq > 0) p[decodeURIComponent(part.slice(0, eq))] = decodeURIComponent(part.slice(eq + 1).replace(/\+/g, ' '));
    }
    if (applyQaPlan(p) && p.find) setQaFind(p);
    console.log(`[QA] gym-first find: ${p.find ?? 'none'}`);
    return true;
  } catch (e) {
    console.warn('[QA] the qa-plan link could not be read', e);
    return false;
  }
}

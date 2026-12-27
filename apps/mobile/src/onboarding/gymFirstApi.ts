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
import { AppState, Linking, Platform, type NativeEventSubscription } from 'react-native';
import { create } from 'zustand';

import { lookForDeadAccount } from '@/cloud/deadAccountLook';
import { PHONE_ACCOUNT_WORDS } from '@/cloud/phoneAccount';
import { useRestoreAsk } from '@/cloud/restoreAsk';
import { applyQaPlan, isQaJoinProofBuild } from '@/plan/memberPlanStore';
import { checkProblemWords, findProblemWords, firstNameOf, QA_PROOF, stateWords, whatsAppLink, type CheckStart, type FoundGym } from '@/shop/findGym';
import {
  afterFailedSearch,
  askWhoIsSignedIn,
  checkStatus,
  dropOlderFound,
  findGyms,
  dropLooseProof,
  forgetFound,
  foundForJoin,
  foundNumberFor,
  foundProofAt,
  keepLooseProof,
  looseProof,
  noteFoundFor,
  noteQaFound,
  proofForSearch,
  proofMadeAt,
  qaFindAnswer,
  setQaFind,
  setQaSlow,
  startCheck,
  takeProofFor,
  takeQaListLost,
} from '@/shop/findGymApi';
import { setQaDesk } from '@/shop/membershipQa';
import { deskLink, deskMessage, FRONT_DESK_WORDS, joinPageUrl, splitName, ticketErrorWords, type AskDeskAnswer, type NotOnListAnswer } from '@/shop/frontDesk';
import { apiAskDesk, apiClaimPhone, apiDeskRead, apiJoinTicket, apiMembership, apiNotOnList, apiPreview, apiRelinkRead } from '@/shop/gymApi';
import { failedRead } from '@/shop/gym';
import { gymLetGo, joinFromInvite, joinGym } from '@/shop/gymActions';
import { forgetOwed, oweWithProof, owedFor, owedRun, proofSignedIn, qaLateClaim, readLink, whenOwedEnds, type OwedEnd } from '@/shop/gymLinkOwed';
import { useGymShop } from '@/shop/gymStore';
import type { GymLink } from '@/shop/types';
import { keepMembership, readKeptMembership } from '@/shop/membershipKept';
import { applyJoinSharing, joinStartChoice, type SharingChoice } from '@/shop/joinSharing';
import { finishInvite, takePendingInvite } from '@/shop/pendingInvite';
import { choiceToSave, shownFeatures } from '@/shop/termsReask';
import { sendPendingTick } from '@/shop/termsTickRun';
import { afterMembershipRead, shownNumber, verifyNumber, type VerifyStep } from '@/shop/verifyMembership';
import { comeBackView, deskComeBack, LEFT_KEY, makeLeftMark, PROOF_FRESH_MS, type ComeBackNote, type LeftMark } from '@/shop/comeBack';
import { useAccount } from '@/store/accountStore';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { askGymMessages } from '@/shop/gymMessagesAsk';

import { GYM_FIRST_WORDS, parseCheck, parseJoined, signInAfterVerify, verifyOutcome, watchProofSignIn, type JoinedGym } from './gymFirst';
import { heldJoinPath, heldNextStep, otherGymWaits, parseHeldJoin, type HeldJoin } from './joinQuiet';
import { JOIN_VERIFIED_WORDS } from './joinVerified';
import { showLaterNote } from './laterNote';
import { numberCheckNow } from './numberTakenApi';
import { deviceProvenDeps, keepProvenPhone } from './provenPhone';
import { switchJoin } from './switchJoin';
import { backFindRoute, type BackFindRoute } from './welcomeBack';
import { dropBackPick, holdBackPick } from './backPick';
import { dropHiddenMachines, finishStraightIn, keepWelcomeBack, useStraightIn } from './phoneSignInApi';
// Final-merge item 5 (J -> G contract): Find my gym reads the several-gyms list from here.
export { backPickList, backPickWaiting } from './backPick';

export { parseJoined, type JoinedGym };

/** Who shows the verify screen: the welcome (found = straight into the app) or the set-up app (/verify-gym). */
export type VerifyHost = 'welcome' | 'app';

interface GymFirstState {
  joined: JoinedGym | null;
  /**
   * R-1023 (Quiet list, Android signed in): the join waiting for its checked number (check FIRST, then the join).
   * Set with `joined` (the waiting cards and the claim read that); the welcome shows the Quiet list, never the old
   * verify form, while this is set (joinQuiet.welcomeJoinView). Saved under GYM_HELD_KEY.
   */
  held: HeldJoin | null;
  host: VerifyHost;
  step: VerifyStep;
  start: CheckStart | null;
  number: string;
  /** The number the not-on-list card names. */
  triedNumber: string;
  /** F590: "Use another number" was tapped: the number box of the next page gets the cursor one time. */
  askNumber: boolean;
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
  /**
   * "Skip for now" after the proof joined but the number was not on the list (WelcomeScreen.finishOnGymTab, NOT
   * verified): the app opens once on the Gym tab, where the request card is (app/_layout.tsx takes it).
   */
  landOnGym: boolean;
  /**
   * R-1099 F445 (design W2): straight in after a VERIFIED welcome: the gym's name. The app opens once on the Workout
   * tab with "Your {gym} membership is verified." (app/_layout.tsx takes it with takeLandVerified). Memory only.
   */
  landVerified: string | null;
  /**
   * R-1081 F421 (design D6, review B1): signing in with the proof ended in failure (the sign-in itself answered an
   * error, also after the 20-second cap). The app shows PHONE_ACCOUNT_WORDS.backupOff once after landing
   * (showBackupNoteOnce), never on the waiting card. Passing the cap alone never sets it: the sign-in keeps going.
   */
  backupNote: boolean;
  /**
   * R-950: the proof of the number just checked, kept in memory only (never saved), for "Become a member" (the join
   * ticket). The server takes it for about 20 minutes; after that "Become a member" says to check again.
   */
  proof: string | null;
  /** R-950: the "not on the list" answer (the desk, join online); null while unknown or when it failed. */
  notOnList: NotOnListAnswer | null;
  /** R-950: "Become a member" is getting its ticket; or why it could not open the join page. */
  becoming: boolean;
  becomeError: string | null;
  /**
   * R-972: the phone refused to save the running check, so WhatsApp was NOT opened by itself and the waiting card
   * says to keep MettleUp open (GYM_FIRST_WORDS.saveFailed). Its own field, not `error`: `error` turns off R-658's
   * "Checking your number…" step after the member comes back.
   */
  saveFailed: boolean;
  /**
   * R-1081 F422 (design D4): when the app last opened WhatsApp by itself or from "Open WhatsApp" (null = not yet).
   * The waiting card shows "Opening WhatsApp…" for up to 4 seconds from here instead of the send look.
   */
  openedAt: number | null;
  /**
   * R-1061 (scenario H): welcome-back mode with NO gym code. Her WhatsApp proof finds her gym by her number; `route`
   * says what comes next (welcomeBack.backFindRoute). Memory only: a killed app reopens back mode (D34) and she taps
   * "Verify with WhatsApp" again.
   */
  backFind: BackFind | null;
  /**
   * R-1055: she left for the join page or the front desk (memory; the 24-hour mark is saved under LEFT_KEY too), and
   * what the come-back read found: 'sent' = her form arrived (the Request sent card), else the not-on-list card's line.
   */
  left: LeftMark | null;
  /**
   * F475: a request of hers waits at the desk: "Ask the desk to add me" was sent, or the gym said that one waits. A
   * call or a message to the desk (`left` 'desk' too) is not a request, so only this keeps "Request sent to {gym}".
   */
  requestSent: boolean;
  comeBack: ComeBackNote | null;
  /** join-one-journey F475: with comeBack 'gone', the gym key that got that answer (null = the link was gone already). */
  goneKey: string | null;
  /** join-one-journey F475: "Join again" is at work (its button waits; the page stays, also without its gym). */
  joiningAgain: boolean;
  /** R-1055: when the proof the not-on-list card holds was made ("Become a member" needs one under 15 minutes). */
  proofAt: number | null;
  /** 1b (design E8): "Ask the desk to add me" is sending (the button says "Sending…"; a second tap does nothing). */
  asking: boolean;
  /** 1b (design E9): "Try again" is reading (the button says "Trying again…"; a second tap does nothing). */
  reading: boolean;
  /** 1b (design E8): the words under the ask: no proof, gym closed, too many, or failed. */
  askError: string | null;
  /** 1b (design E8): GYM_CLOSED or TOO_MANY: no second ask; the desk's own button when a number is known. */
  askBlocked: boolean;
  /** 1b (design E9): the read after "Try again" found the request still waiting (the not-yet line). */
  notYet: boolean;
}

/** R-1055: what the not-on-list card says after she came back (null = nothing yet). 1b: + 'asked', 'declined'. */
export type { ComeBackNote };

export interface BackFind {
  /** Her restored gym's name (the profile's gym_name), when known. */
  gymName: string | null;
  first: string;
  last: string;
  choice: SharingChoice;
  route: BackFindRoute<FoundGym> | null;
}

const START: Pick<
  GymFirstState,
  'step' | 'start' | 'error' | 'noAnswer' | 'qa' | 'proof' | 'notOnList' | 'becoming' | 'becomeError' | 'saveFailed' | 'openedAt' | 'left' | 'requestSent' | 'comeBack' | 'goneKey' | 'proofAt' | 'asking' | 'reading' | 'askError' | 'askBlocked' | 'notYet' | 'askNumber'
> = {
  step: 'form',
  left: null,
  requestSent: false,
  comeBack: null,
  goneKey: null,
  proofAt: null,
  asking: false,
  reading: false,
  askError: null,
  askBlocked: false,
  notYet: false,
  askNumber: false,
  start: null,
  error: null,
  saveFailed: false,
  openedAt: null,
  noAnswer: false,
  qa: false,
  proof: null,
  notOnList: null,
  becoming: false,
  becomeError: null,
};

/**
 * QA builds only (find=none): the made-up desk and join answer, said on screen as made up (FIND_GYM.testBuild). A
 * landline, so "Call the front desk" only opens the dialer and never messages a real number.
 */
const QA_NOT_ON_LIST: NotOnListAnswer = { ok: true, gymName: '', onList: false, joinOpen: true, desk: { phone: '+911123456789', whatsApp: false } };

export const useGymFirst = create<GymFirstState>(() => ({
  joined: null,
  held: null,
  host: 'welcome',
  ...START,
  number: '',
  triedNumber: '',
  attempt: 1,
  finding: false,
  playCode: null,
  landOnGym: false,
  landVerified: null,
  backupNote: false,
  backFind: null,
  joiningAgain: false,
}));

// ------------------------------------------------------------------ "joined, verify next" kept on the phone

export const GYM_FIRST_KEY = 'forgeai-gym-first';
/** R-917 addendum: the running WhatsApp check (gymFirst.SavedCheck), so a closed app comes back to the waiting card. */
export const GYM_CHECK_KEY = 'forgeai-gym-first-check';

/** True when the phone kept the write (or the delete); false when it refused (R-972: the caller tells the member). */
async function saveCheck(c: { code: string; host: VerifyHost; start: CheckStart; mobile: string; attempt: number } | null): Promise<boolean> {
  try {
    if (c) await AsyncStorage.setItem(GYM_CHECK_KEY, JSON.stringify(c));
    else await AsyncStorage.removeItem(GYM_CHECK_KEY);
    return true;
  } catch (e) {
    console.warn('[gym-first] could not save the running check', e);
    return false;
  }
}

/**
 * R-972: one "Verify with WhatsApp" at a time. The screen's busy flag is React state, so two taps in one frame both
 * got here and started two checks (two WhatsApp opens, two polls). `verifyRun` goes up whenever the verify screen is
 * reset (Start again, Try another number, Verify later, a new gym, Erase, Leave gym): a check that answers after
 * that is dropped, so it never opens WhatsApp or polls for a gym the member already left.
 */
let verifying = false;

/**
 * R-974: checks the member threw away (Start again, Try another number, Verify later, Erase, Leave gym, an ended
 * check) whose saved record the phone refused to delete. While the app runs, such a check never comes back, and the
 * delete is tried again. Known limit: after a full app restart this list is gone, so the record can come back only
 * until its own code ends (parseCheck: about 10 minutes plus grace).
 */
const droppedChecks = new Set<string>();

/** Deletes the saved check; a refused delete is remembered by the check's id (R-974). Never throws. */
async function deleteSavedCheck(id: string | null | undefined): Promise<void> {
  const ok = await saveCheck(null);
  if (ok && id) droppedChecks.delete(id);
  else if (!ok && id) droppedChecks.add(id);
}

/** The id of the check on screen now (read BEFORE the screen is reset). */
function checkOnScreen(): string | null {
  return useGymFirst.getState().start?.id ?? null;
}
let verifyRun = 0;

/**
 * R-1023: the proof of the last check, memory only (never saved), for a join or claim retry while it lives (B9).
 * join-one-journey B2: with its gym code, its number, and when the phone got it (never a new time for an old proof).
 * `found` = the gym that "Find my gym" showed for it.
 */
interface HeldProof {
  proof: string;
  at: number;
  mobile: string;
  code: string;
  found: FoundGym | null;
  /** The account that was signed in (null = none): the next person on this phone never gets it. */
  person: string | null;
  /** R-1140: it went in once and got no clear answer, so the membership is read before it goes in again. */
  tried?: boolean;
}
let heldProof: HeldProof | null = null;
/** R-950: the server takes a proof for about 20 minutes; 15 keeps a margin. */
const HELD_PROOF_MS = 15 * 60 * 1000;
const personNow = (): string | null => useAccount.getState().account?.userId ?? null;
function liveProof(): HeldProof | null {
  return heldProof && Date.now() - heldProof.at < HELD_PROOF_MS && heldProof.person === personNow() ? heldProof : null;
}
/** The gym that a verify is for now: the held join, else the gym on the verify screen, else the phone's gym. */
function verifyCode(): string {
  const s = useGymFirst.getState();
  return s.held?.code ?? s.joined?.code ?? useGymShop.getState().link?.joinCode ?? '';
}
function holdProof(proof: string, at: number): void {
  if (heldProof?.proof === proof) return;
  heldProof = { proof, at, mobile: useGymFirst.getState().triedNumber, code: verifyCode(), found: null, person: personNow() };
}

/**
 * join-one-journey B2: she signed out, or another account signed in (findGymApi.forgetFound, called by the account
 * store): the number goes from the join form, and a check or a card that names it ends.
 */
function forgetNumber(): void {
  const s = useGymFirst.getState();
  // "Join again" forgets a dead account and then clears the page itself.
  if (s.joiningAgain) return;
  if (s.step !== 'form' || s.start) restartVerify();
  // R-1140: nothing is tried any more, so the line that promises it goes too.
  useGymFirst.setState({ number: '', triedNumber: '', ...(s.error === GYM_FIRST_WORDS.keepTrying ? { error: null } : {}) });
}
askWhoIsSignedIn(personNow, forgetNumber);
whenOwedEnds({ linked: (link, proof) => void owedLinked(link, proof), over: owedOver, personNow });

// ------------------------------------------------------------------ R-1140: the link that got no clear answer

/** The proof stays in memory for her next tap, also when the claim took it from here already. */
function keepForRetry(proof: string, at: number): void {
  heldProof = { proof, at, mobile: useGymFirst.getState().triedNumber, code: verifyCode(), found: null, person: personNow(), tried: true };
}

/** `run`, `mine` and `person` = owedRun(), verifyRun and personNow() from before the calls to the server. */
function stillOwed(link: GymLink, proof: string, at: number, run: number, mine: number, person: string | null): void {
  if (run !== owedRun()) {
    // She signed out, or a newer try took over: the late answer keeps nothing, and a newer page stays as it is.
    if (mine === verifyRun) useGymFirst.setState({ ...START, error: GYM_FIRST_WORDS.verifyError });
    return;
  }
  if (mine !== verifyRun) {
    // She left that page, or signed out: nothing on the page changes.
    if (person === personNow()) oweWithProof({ proof, at, link, person });
    return;
  }
  if (Date.now() - at >= HELD_PROOF_MS) {
    useGymFirst.setState({ ...START, error: GYM_FIRST_WORDS.verifyError });
    return;
  }
  keepForRetry(proof, at);
  oweWithProof({ proof, at, link, person: personNow() });
  useGymFirst.setState({ ...START, error: GYM_FIRST_WORDS.keepTrying });
}

/** The form of this gym shows "We will keep trying", and no tap of hers is at work. */
function onPage(link: GymLink): boolean {
  const s = useGymFirst.getState();
  return s.step === 'form' && s.error === GYM_FIRST_WORDS.keepTrying && !verifying && verifyCode().toUpperCase() === link.joinCode.toUpperCase();
}

function dropProof(proof: string): void {
  if (heldProof?.proof === proof) heldProof = null;
  dropLooseProof(proof);
}

/** The member whose repeats ended while no page showed it, or without a clear answer: she may be linked already. */
let maybeLinked: string | null = null;

/**
 * She changed the number, so the line went and she sees no answer of the repeats: is she linked meanwhile? Asked only
 * for a link that was or is owed, right before WhatsApp would open.
 */
async function linkedMeanwhile(): Promise<boolean> {
  const link = useGymShop.getState().link;
  // The made-up answer of a QA build asks no server.
  if (!link || qaFindAnswer() || verifyCode().toUpperCase() !== link.joinCode.toUpperCase()) return false;
  if (maybeLinked !== link.memberId && !owedFor(link.memberId)) return false;
  return (await readLink(link.memberKey)) === 'linked';
}

/** A later try linked her. On the page the app goes on as after a verify; elsewhere only the card shows. Never throws. */
async function owedLinked(link: GymLink, proof: string): Promise<void> {
  try {
    dropProof(proof);
    const here = onPage(link);
    if (!here) maybeLinked = link.memberId;
    if (!here) noteFoundFor(link);
    // The welcome shows the card itself when the app opens (landVerified).
    if (!here || useGymFirst.getState().host === 'app') (await import('@/shop/verifiedNote')).showVerifiedNote(link.gymName);
    if (here && onPage(link)) await onFound();
  } catch (e) {
    console.warn('[gym-first] the later link could not be shown', e);
  }
}

/** No more tries. "Not on the list" does not use the proof up, so her tap opens that page with no WhatsApp. */
function owedOver(link: GymLink, why: OwedEnd, proof: string): void {
  if (why !== 'notOnList') dropProof(proof);
  maybeLinked = link.memberId;
  if (onPage(link)) useGymFirst.setState({ error: GYM_FIRST_WORDS.verifyError });
}

/** The join is finished and only its link is owed (InviteScreen, when the page closes). */
export function keepTryingShown(): boolean {
  const s = useGymFirst.getState();
  return s.held?.joined === true && s.step === 'form' && s.error === GYM_FIRST_WORDS.keepTrying;
}

/**
 * The join form closed (JoinQuiet): what was typed or filled in goes, so the next join page starts with an empty box
 * (join-one-journey B2). The number stays while something still needs it: the form also closes for the waiting card of
 * WhatsApp and for a join on its way, and welcome back shows the gym that it found with this number (`backFind`).
 */
export function joinFormClosed(): void {
  const s = useGymFirst.getState();
  if (verifying || s.step !== 'form' || s.start || s.backFind) return;
  useGymFirst.setState({ number: '', triedNumber: '' });
}

/**
 * join-one-journey B2, B3: a live proof for this gym and number, so WhatsApp is not needed: the one that this join took
 * already (a refused or offline join keeps it), else the one that "Find my gym" kept. It is held from now on.
 */
function proofForJoin(code: string, mobile: string): string | null {
  const h = liveProof();
  if (h && h.mobile === mobile && h.code.toUpperCase() === code.toUpperCase()) return h.proof;
  const t = takeProofFor(code, mobile);
  if (!t) return null;
  heldProof = { ...t, code, person: personNow() };
  return t.proof;
}

/**
 * join-one-journey B2, B3, for the join page of `code`: the number that a live proof is for. `found` = the gym that
 * "Find my gym" showed for it, once the join took that proof. Null = the join needs WhatsApp. A gym that was found
 * counts before the join too: she went Back from its join page, and then scanned the QR of the same gym.
 */
export function keptProof(code: string): { mobile: string; at: number; found: FoundGym | null } | null {
  const h = liveProof();
  if (h && h.code.toUpperCase() === code.toUpperCase()) return { mobile: h.mobile, at: h.at, found: h.found };
  const k = foundNumberFor(code) ?? looseProof();
  return k ? { mobile: k.mobile, at: k.at, found: null } : null;
}

/**
 * verify-tap-answers (design D1): will a tap on the join button of `code` with this number ask WhatsApp? The rule of
 * proofForJoin, which takes the proof; this one only reads. `code` null = the gym that the verify page is for now
 * (startVerify). A number that is not complete: yes. Welcome back with no gym code: only a loose proof
 * counts (startBackFind uses it).
 */
export function joinAsksWhatsApp(code: string | null, number: string): boolean {
  const n = verifyNumber(number);
  if (!n.ok) return true;
  const c = code ?? verifyCode();
  const h = liveProof();
  if (h && h.mobile === n.mobile && h.code.toUpperCase() === c.toUpperCase()) return false;
  if (foundProofAt(c) != null && foundForJoin()?.mobile === n.mobile) return false;
  return looseProof()?.mobile !== n.mobile;
}

/** When the proof that the join page of `code` shows as verified ends (the page is drawn again then). Null = none. */
export function keptProofEnds(code: string): number | null {
  const at = foundProofAt(code) ?? keptProof(code)?.at ?? null;
  return at == null ? null : at + HELD_PROOF_MS;
}

function dropStartingCheck(): void {
  listOwed = null;
  verifyRun += 1;
  verifying = false;
}

/**
 * The verify screen opened for the gym `code` (welcome or app): a check that was running when the phone closed the
 * app comes back as the waiting card, and its poll starts again (WhatsApp is not opened again: the message was sent).
 * Applied only while the screen still shows the empty form (G2 A5: a tap meanwhile wins). Never throws.
 */
export async function resumeCheck(host: VerifyHost, code: string): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(GYM_CHECK_KEY);
    const c = parseCheck(raw, code, Date.now());
    if (c && droppedChecks.has(c.start.id)) {
      void deleteSavedCheck(c.start.id);
      return false;
    }
    if (!c || c.host !== host) {
      if (raw && !c) void saveCheck(null);
      return false;
    }
    const s = useGymFirst.getState();
    if (s.step !== 'form' || s.start || s.joined?.code.toUpperCase() !== code.toUpperCase()) return false;
    useGymFirst.setState({ step: 'waiting', start: c.start, number: c.mobile, triedNumber: c.mobile, attempt: c.attempt, error: null, noAnswer: false });
    startPoll(c.start.id);
    return true;
  } catch (e) {
    console.warn('[gym-first] could not read the running check', e);
    return false;
  }
}

/** At start-up, set-up app: a check the /verify-gym screen was running for this gym (the start-up opens that screen). */
export async function appCheckWaiting(code: string | null): Promise<boolean> {
  if (!code) return false;
  try {
    const c = parseCheck(await AsyncStorage.getItem(GYM_CHECK_KEY), code, Date.now());
    return c?.host === 'app' && !droppedChecks.has(c.start.id);
  } catch (e) {
    console.warn('[gym-first] could not read the running check', e);
    return false;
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
  dropStartingCheck();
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
    await resumeCheck('welcome', j.code);
    return useGymFirst.getState().joined;
  } catch (e) {
    console.warn('[gym-first] could not read the verify step', e);
    return null;
  }
}

/** The welcome is done (straight in, or after the setup questions): nothing waits any more. */
export function clearJoined(): void {
  stopPoll();
  dropStartingCheck();
  const id = checkOnScreen();
  useGymFirst.setState({ joined: null, held: null, ...START, number: '', triedNumber: '' });
  dropLeft();
  void saveJoined(null);
  void saveHeld(null);
  heldProof = null;
  void deleteSavedCheck(id);
}

/**
 * "Erase everything" and Leave gym (release phone run 47600289002, part ue): no joined gym, no Play code, no number,
 * no running WhatsApp check, in memory and on the phone. It never touches the Play mark: the erases on the welcome run
 * this too and must keep the gym of the QR (join-one-journey S23); Leave gym and Settings call closeReferrer themselves.
 */
export function forgetGymFirst(): void {
  stopPoll();
  dropStartingCheck();
  const id = checkOnScreen();
  useGymFirst.setState(useGymFirst.getInitialState(), true);
  dropLeft();
  void saveJoined(null);
  void saveHeld(null);
  heldProof = null;
  maybeLinked = null;
  // join-one-journey B2: the number that "Find my gym" verified goes too.
  forgetFound();
  void deleteSavedCheck(id);
}

/** /verify-gym (a join in the set-up app, or the Gym tab's card): a fresh verify for the gym this phone is in. */
export function openVerify(gymName: string, firstName: string, code: string): void {
  const s = useGymFirst.getState();
  // The screen drawn afresh (gym colours, a return from WhatsApp): the running check goes on.
  if (s.host === 'app' && s.joined?.code === code && s.step !== 'found' && s.step !== 'form') return;
  stopPoll();
  dropStartingCheck();
  useGymFirst.setState({ joined: { code, gymName, firstName }, host: 'app', ...START, number: '', triedNumber: '', attempt: 1 });
  void resumeCheck('app', code);
}

// ------------------------------------------------------------------ R-1023: the held join (check first, then join)

/** R-1023: the held join (joinQuiet.HeldJoin), phone only, 24 h; its own key, so R-917's record keeps its meaning. */
export const GYM_HELD_KEY = 'forgeai-gym-held-join';

async function saveHeld(h: HeldJoin | null): Promise<void> {
  try {
    if (h) await AsyncStorage.setItem(GYM_HELD_KEY, JSON.stringify(h));
    else await AsyncStorage.removeItem(GYM_HELD_KEY);
  } catch (e) {
    console.warn('[gym-first] could not save the held join', e);
  }
}

/**
 * The join itself, once (G2 A6: every side step here, for the screen and for a resumed join): the benefit choice,
 * the 18+ tick, the join with "First Last", then the invite code is used up, the tick sent, the gym's hidden machines
 * switch dropped and notifications asked for when gym news is on. Null when joined; else the words to show.
 */
async function joinHeldNow(): Promise<string | null> {
  const h = useGymFirst.getState().held;
  if (!h) return GYM_FIRST_WORDS.verifyError;
  if (h.joined) return null;
  try {
    const saved = choiceToSave(h.choice, shownFeatures({ os: Platform.OS, machinesOn: true }));
    applyJoinSharing(saved, usePhonePrefs.getState());
    // The 18+ tick was kept by SignFirst or the Quiet list's own box (useTermsAgreement('join').check) before the check.
    // R-1059 (J4, scenario E): a switch she agreed to. Nothing changed before this point. Review fix (15 Dec 2026,
    // money): the name and the new gym's answer are checked BEFORE the old gym's open orders are cancelled, then the
    // join, which lets the old gym go (joinFromInvite). Why this order and not "join first": onboarding/switchJoin.
    const oldGym = useGymShop.getState().link?.gymName ?? null;
    const switching = switchOk === h.code.toUpperCase() && oldGym != null;
    const name = `${h.first.trim()} ${h.last.trim()}`.trim();
    let words: string | null;
    if (switching) {
      const { settleSwitchOrders } = await import('@/shop/leaveFlow');
      const r = await switchJoin({
        name,
        fromGym: oldGym,
        toGym: h.gymName,
        preview: () => apiPreview(h.code),
        settle: settleSwitchOrders,
        join: () => joinFromInvite(h.code, name),
      });
      if (r.kind === 'on-hold') return JOIN_VERIFIED_WORDS.switchOnHold;
      words = r.kind === 'words' ? r.words : null;
    } else {
      words = await joinGym(h.code, name);
    }
    if (words) return words;
    if (switching) switchOk = null;
    const done: HeldJoin = { ...h, joined: true };
    useGymFirst.setState({ held: done });
    await saveHeld(done);
    takePendingInvite();
    // F477: the same code can be in storage only (the app was closed meanwhile): it goes too, now that the join is made.
    await finishInvite(h.code);
    void sendPendingTick();
    void dropHiddenMachines();
    // F450 / R-1103 #4: no notification question straight after a join (it came right after the WhatsApp verify);
    // it waits for a sent request or the first finished workout (shop/gymMessagesAsk.ts).
    return null;
  } catch (e) {
    console.warn('[gym-first] the held join failed', e);
    return 'That did not work. Try again.';
  }
}

/**
 * "Join and verify with WhatsApp" on the Quiet list: the name, number and choice are held (memory and phone), then the
 * WhatsApp check starts; the join waits for the proof (onProof). A retry after a refused join or claim never joins
 * twice (joinQuiet.heldNextStep). One at a time (R-972).
 */
export async function startJoinVerify(
  // join-one-journey A4: then/from = where the app's own join goes on to, kept with the held join.
  j: { code: string; gymName: string; first: string; last: string; choice: SharingChoice; then?: string; from?: string },
  // R-1059 (J2): the app's own join (InviteScreen) is host 'app': found sets step 'found' and that screen leaves.
  host: VerifyHost = 'welcome',
): Promise<void> {
  if (verifying) return;
  let s = useGymFirst.getState();
  if (otherGymWaits({ step: s.step, held: s.held, code: j.code })) {
    const number = s.number;
    dropHeldJoin();
    useGymFirst.setState({ number });
    s = useGymFirst.getState();
  }
  if (s.step !== 'form') return;
  const n = verifyNumber(s.number);
  if (!n.ok) {
    useGymFirst.setState({ error: n.error });
    return;
  }
  const same = s.held != null && s.held.code.toUpperCase() === j.code.toUpperCase();
  const held: HeldJoin = { v: 1, ...j, joined: same && s.held ? s.held.joined : false, at: Date.now() };
  verifying = true;
  const mine = verifyRun;
  try {
    useGymFirst.setState({ held, joined: { code: j.code, gymName: j.gymName, firstName: j.first.trim() }, host, error: null });
    await saveHeld(held);
    // She went Back meanwhile (dropHeldJoin, clearJoined): nothing goes on, and the kept proof waits for the next join.
    if (mine !== verifyRun) return;
    const kept = proofForJoin(j.code, n.mobile);
    const next = heldNextStep({ joined: held.joined, proofLive: kept != null });
    if (kept != null) {
      useGymFirst.setState({ triedNumber: n.mobile });
      await onProof(kept);
      return;
    }
    if (next === 'membership') {
      const link = useGymShop.getState().link;
      const m = link ? await apiMembership(link.memberKey) : null;
      if (mine !== verifyRun) return;
      if (m && afterMembershipRead(m.ok ? m.data : null) === 'found') return onFound();
      // F475: the gym removed this join meanwhile (or another reader let it go): this tap joins again. Any other answer,
      // also none, changes nothing.
      if (link && membershipGone(m)) gymLetGo(link.memberKey);
      if (useGymShop.getState().link == null) {
        const again: HeldJoin = { ...held, joined: false };
        useGymFirst.setState({ held: again });
        await saveHeld(again);
        // The gym may have deleted her account too: the number check of a dead account never gets an answer.
        await lookForDeadAccount();
        if (mine !== verifyRun) return;
      }
    }
    await startChecked(n.mobile, mine);
  } finally {
    if (mine === verifyRun) verifying = false;
  }
}

/** F475: a membership read that says clearly that the gym does not know this phone any more. */
function membershipGone(m: Awaited<ReturnType<typeof apiMembership>> | null): boolean {
  return m != null && !m.ok && !('missing' in m) && failedRead(m) === 'gone';
}

/**
 * The welcome opened: a held join saved before the app closed comes back (with its running check, resumeCheck).
 * Dropped when another gym is linked meanwhile, or when it was joined but the gym link is gone. Never throws.
 */
export async function resumeHeld(): Promise<HeldJoin | null> {
  try {
    if (useGymFirst.getState().held) return useGymFirst.getState().held;
    const raw = await AsyncStorage.getItem(GYM_HELD_KEY);
    const h = parseHeldJoin(raw, Date.now());
    const link = useGymShop.getState().link;
    const linkCode = link?.joinCode.toUpperCase() ?? null;
    if (!h || (h.joined ? linkCode !== h.code.toUpperCase() : linkCode != null)) {
      if (raw) void saveHeld(null);
      return null;
    }
    useGymFirst.setState({ held: h, joined: { code: h.code, gymName: link?.gymName || h.gymName, firstName: h.first }, host: 'welcome', ...START });
    await resumeCheck('welcome', h.code);
    return h;
  } catch (e) {
    console.warn('[gym-first] could not read the held join', e);
    return null;
  }
}

/** join-one-journey A4: a first join of the set-up app that the phone closed: its page again, or only its card. */
export type HeldWaiting = { kind: 'open'; code: string; path: string } | { kind: 'remember'; held: HeldJoin };

/**
 * At start-up, set-up app (S16): the join she started before the phone closed the app. `open` = its WhatsApp check still
 * runs (its page goes on by itself, resumeHeldApp); `remember` = the check is over, or was never sent. A switch never
 * comes back (`linkCode`: she stays in her gym). A join that went through is left to its own screens. Null = nothing
 * waits, or the join is on the screen now. Never throws.
 */
export async function appHeldWaiting(linkCode: string | null): Promise<HeldWaiting | null> {
  try {
    if (useGymFirst.getState().held) return null;
    const raw = await AsyncStorage.getItem(GYM_HELD_KEY);
    if (!raw) return null;
    const h = parseHeldJoin(raw, Date.now());
    if (h?.joined) return null;
    if (!h || linkCode != null) {
      await saveHeld(null);
      return null;
    }
    const c = parseCheck(await AsyncStorage.getItem(GYM_CHECK_KEY), h.code, Date.now());
    if (c?.host === 'app' && !droppedChecks.has(c.start.id)) return { kind: 'open', code: h.code, path: heldJoinPath(h) };
    return { kind: 'remember', held: h };
  } catch (e) {
    console.warn('[gym-first] could not read the held join', e);
    return null;
  }
}

/** The held join became the card on the Gym tab (joinAtStart): its record goes, unless a new join started meanwhile. */
export async function forgetSavedHeld(): Promise<void> {
  if (!useGymFirst.getState().held) await saveHeld(null);
}

/** F477: the saved join of this gym, only read: nothing is dropped and nothing on the screen changes. Never throws. */
export async function readSavedHeld(code: string): Promise<HeldJoin | null> {
  try {
    const h = parseHeldJoin(await AsyncStorage.getItem(GYM_HELD_KEY), Date.now());
    return h && h.code.toUpperCase() === code.toUpperCase() ? h : null;
  } catch (e) {
    console.warn('[ForgeErr] the saved join could not be read', e);
    return null;
  }
}

/**
 * F477: does a finished join of this gym still wait for the desk, with no card of it on the screen (the phone closed the
 * app on that card)? shop/deskAskFront then asks the gym, also when the kept membership answer is older than her request.
 */
export async function joinedHeldWaits(code: string): Promise<boolean> {
  if (useGymFirst.getState().held) return false;
  return (await readSavedHeld(code))?.joined === true;
}

/**
 * F477: she knows that she is a member of `code` now: the saved record of that finished join goes, so a later scan of
 * the QR keeps "Check in now". A join that is on the screen, one that is not made yet, and another gym's stay.
 */
export async function forgetJoinedHeld(code: string): Promise<void> {
  const h = await readSavedHeld(code);
  if (h?.joined && !useGymFirst.getState().held) await saveHeld(null);
}

/**
 * F477: a page read that she is a member now: the record of her finished join goes, and a kept answer that still says
 * "your request waits" is replaced by the gym's new one (no second card), so the next open asks nothing. With no signal
 * the old answer stays and the next open asks again. Never throws.
 */
export async function noteInGym(link: { memberId: string; memberKey: string; joinCode: string }): Promise<void> {
  try {
    await forgetJoinedHeld(link.joinCode);
    const kept = await readKeptMembership(link.memberId);
    if (!kept || kept.answer.ok || !kept.answer.deskAsk) return;
    const m = await apiMembership(link.memberKey);
    // She left, or joined another gym, during that read: its answer is not hers any more.
    if (m.ok && useGymShop.getState().link?.memberId === link.memberId) await keepMembership(link.memberId, m.data, { quiet: true });
  } catch (e) {
    console.warn('[ForgeErr] the new membership could not be kept', e);
  }
}

/**
 * The join page of the set-up app opened for `code`, with no gym joined and nothing held in memory: the join that the
 * phone closed comes back, with its running check (as resumeHeld on the welcome). Only for this code; another gym's
 * record stays. A tap meanwhile wins, and nothing comes back for a page that closed (`stillHere`). Never throws.
 */
export async function resumeHeldApp(code: string, stillHere: () => boolean = () => true): Promise<HeldJoin | null> {
  try {
    if (useGymFirst.getState().held) return null;
    const h = parseHeldJoin(await AsyncStorage.getItem(GYM_HELD_KEY), Date.now());
    if (!h || h.joined || h.code.toUpperCase() !== code.toUpperCase() || useGymShop.getState().link) return null;
    const s = useGymFirst.getState();
    if (!stillHere() || s.held || s.step !== 'form' || s.start) return null;
    useGymFirst.setState({ held: h, joined: { code: h.code, gymName: h.gymName, firstName: h.first }, host: 'app', ...START });
    await resumeCheck('app', h.code);
    return h;
  } catch (e) {
    console.warn('[gym-first] could not bring the held join back', e);
    return null;
  }
}

/** R-1059 (J4): the gym code of a switch she agreed to (orders question answered); memory only. */
let switchOk: string | null = null;

/**
 * R-1059 (J4, D1, D6, scenario E): "Switch to <gym>" after the orders question: the switch is HELD (nothing joined,
 * nothing cancelled) and the separate verify screen shows (host 'app'). The proof joins and lets the old gym go.
 * join-one-journey B2: a number that she verified a moment ago is in the box, so this join asks for no second WhatsApp.
 */
export function holdSwitch(j: { code: string; gymName: string; first: string; last: string; choice: SharingChoice }): void {
  switchOk = j.code.toUpperCase();
  const held: HeldJoin = { v: 1, ...j, joined: false, at: Date.now() };
  useGymFirst.setState({ held, joined: { code: j.code, gymName: j.gymName, firstName: j.first.trim() }, host: 'app', ...START, number: keptProof(j.code)?.mobile ?? '', triedNumber: '', attempt: 1 });
}

/** "Not your gym? Other ways to start" while a join is held: the held join, its check and its proof go. */
export function dropHeldJoin(): void {
  switchOk = null;
  if (!useGymFirst.getState().held) return;
  stopPoll();
  dropStartingCheck();
  const id = checkOnScreen();
  useGymFirst.setState({ joined: null, held: null, ...START, number: '', triedNumber: '', attempt: 1 });
  heldProof = null;
  void saveHeld(null);
  void deleteSavedCheck(id);
}

// ------------------------------------------------------------------ the check

export function setVerifyNumber(t: string): void {
  useGymFirst.setState({ number: t, error: null });
}

/** "Verify with WhatsApp". One at a time (R-972): a second tap while the first is starting does nothing. */
export async function startVerify(): Promise<void> {
  if (verifying) return;
  const s = useGymFirst.getState();
  if (s.step !== 'form') return;
  const n = verifyNumber(s.number);
  if (!n.ok) {
    useGymFirst.setState({ error: n.error });
    return;
  }
  verifying = true;
  const mine = verifyRun;
  try {
    // join-one-journey B2: she verified this number a moment ago (a switch, /verify-gym): no second WhatsApp.
    const kept = proofForJoin(verifyCode(), n.mobile);
    if (kept != null) {
      useGymFirst.setState({ error: null, triedNumber: n.mobile });
      await onProof(kept);
      return;
    }
    // R-1140: a repeat linked her meanwhile: she needs no second WhatsApp message.
    const linked = await linkedMeanwhile();
    if (mine !== verifyRun) return;
    if (linked) return void (await onFound());
    await startChecked(n.mobile, mine);
  } finally {
    if (mine === verifyRun) verifying = false;
  }
}

async function startChecked(mobile: string, mine: number): Promise<void> {
  useGymFirst.setState({ error: null, saveFailed: false, triedNumber: mobile });
  // QA builds only (mettleup://qa-plan?find=found|none): the made-up answer, at once, no server (said on screen).
  const stand = qaFindAnswer();
  if (stand) {
    useGymFirst.setState({ qa: true });
    // R-966: the made-up answer stands in for the WhatsApp proof, so the device run proves Profile's number too.
    await keepProvenPhone(mobile, useGymFirst.getState().attempt, deviceProvenDeps());
    // R-1023 (G2 A5): a held join joins here too, before the made-up answer, exactly like a real proof.
    if (useGymFirst.getState().held) {
      const words = await joinHeldNow();
      if (words) {
        useGymFirst.setState({ ...START, qa: true, error: words });
        return;
      }
    }
    // R-1061: back mode with no gym code: the made-up answer stands in for the number search.
    if (!useGymFirst.getState().held && useGymFirst.getState().backFind) return backGo(stand.gyms, null);
    if (stand.gyms.length > 0) {
      noteQaFound();
      await onFound();
    }
    else {
      // R-1140 (claim=late): the join above was real; the made-up link gets no clear answer, and a later try links her.
      const link = useGymShop.getState().link;
      if (link && qaLateClaim()) return stillOwed(link, QA_PROOF, Date.now(), owedRun(), mine, personNow());
      // The made-up answer stands in for a fresh proof, like the real path: "Become a member" for an adult (R-1055
      // shows "Verify your number again" only when the proof is missing or older than 15 minutes).
      await qaNotOnList(Date.now());
    }
    return;
  }
  const r = await startCheck(mobile);
  // R-972: the screen was reset while the server answered (Start again, Verify later, Erase, Leave gym): drop it.
  if (mine !== verifyRun) return;
  if (!r.ok) {
    useGymFirst.setState({ error: checkProblemWords(r.problem) });
    return;
  }
  // R-1081 F422: WhatsApp opens on its own in a moment (after the save below): "Opening WhatsApp…", never the send look.
  useGymFirst.setState({ step: 'waiting', start: r.start, noAnswer: false, openedAt: Date.now() });
  const now = useGymFirst.getState();
  // G2 A1: saved BEFORE WhatsApp opens: the phone may close the app the moment WhatsApp is in front.
  const saved = now.joined ? await saveCheck({ code: now.joined.code, host: now.host, start: r.start, mobile, attempt: now.attempt }) : true;
  if (mine !== verifyRun) {
    void deleteSavedCheck(r.start.id);
    return;
  }
  startPoll(r.start.id);
  // R-972: the phone refused the save, so a closed app would lose this check: WhatsApp is not opened by itself; the
  // waiting card says to keep MettleUp open and to tap Open WhatsApp (the poll runs, so staying in the app works).
  if (!saved) {
    useGymFirst.setState({ saveFailed: true, openedAt: null });
    return;
  }
  openWhatsApp(r.start);
}

export function openWhatsApp(start: CheckStart): void {
  useGymFirst.setState({ openedAt: Date.now() });
  Linking.openURL(whatsAppLink(start)).catch((e: unknown) => console.warn('[gym-first] WhatsApp did not open', e));
}

/** "Start again" / "Try again": a fresh check (a used proof is never sent again, G2 A1). */
export function restartVerify(): void {
  stopPoll();
  dropStartingCheck();
  const id = checkOnScreen();
  useGymFirst.setState({ ...START });
  void deleteSavedCheck(id);
}

/**
 * join-one-journey (review of group B): the iPhone's swipe closed the join page of a member who is in the gym already
 * (Android's Back runs clearJoined). A tap that is still on its way there stops, so WhatsApp never opens over the page
 * that she moved to. A message that is already out, and the words of the last try, stay as they are.
 * /verify-gym (from the Gym tab, no join held) closes the same way. A join that is not made yet is dropHeldJoin's part.
 */
export function joinedPageClosed(): void {
  const s = useGymFirst.getState();
  if (!verifying || s.host !== 'app' || (s.held && !s.held.joined)) return;
  if (s.step === 'form' || s.step === 'waiting') restartVerify();
}

/** "Try another number": back to the verify card with the "Try the other number" line. */
export function tryAnotherNumber(): void {
  stopPoll();
  dropStartingCheck();
  const id = checkOnScreen();
  useGymFirst.setState({ ...START, number: '', attempt: 2 });
  void deleteSavedCheck(id);
}

/**
 * F590 (R-1138): "Use another number", after a message from another number: the check ends, and the box is empty with the
 * cursor in it. Not `attempt` 2: no gym said yet that it does not know her number.
 */
export function askAnotherNumber(): void {
  stopPoll();
  dropStartingCheck();
  const id = checkOnScreen();
  useGymFirst.setState({ ...START, number: '', askNumber: true });
  void deleteSavedCheck(id);
}

/** The number box took the cursor. */
export function numberAsked(): void {
  if (useGymFirst.getState().askNumber) useGymFirst.setState({ askNumber: false });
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
      // A proof is used once (G2 A1): the saved check goes before the proof is used.
      await deleteSavedCheck(id);
      await onProof(s.proof);
      return;
    }
    // Verified without a proof: another screen took it already. Start again.
    const words = s.state === 'verified' ? stateWords('expired') : stateWords(s.state, s.hint);
    if (words) useGymFirst.setState({ error: words });
    // An ended check (expired, wrong number, too many) is not brought back after a closed app.
    if (s.state !== 'waiting') void deleteSavedCheck(id);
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
    // R-1081 F421 (D6, B1): only the sign-in's own failure sets the backup note; the 20 s cap below never does.
    // R-1140: it can also land after the cap: the kept proof and the owed link stay hers.
    const off = useAccount.subscribe((a) => {
      const p = a.account?.userId;
      if (!p) return;
      if (heldProof?.proof === proof) heldProof.person = p;
      proofSignedIn(proof, p);
    });
    const done = watchProofSignIn(acc.signIn({ phone: { proof, firstName, mobile10: mobile } }), () => useGymFirst.setState({ backupNote: true }));
    void done.then(off, off);
    await Promise.race([done, new Promise<void>((r) => setTimeout(r, BACKUP_WAIT_MS))]);
    if (useRestoreAsk.getState().open) await done;
  } catch (e) {
    console.warn('[gym-first] the sign-in step failed', e);
  }
}

/** R-1059 (J1): the proof the "number on another account" question was already asked for (asked once per proof). */
let takenAskedFor: string | null = null;

/** QA builds only: this is the made-up proof of "Find my gym" (findGymApi noteQaProof). Never true in a store build. */
const isQaProof = (proof: string): boolean => proof === QA_PROOF && isQaJoinProofBuild();

/** QA builds only: "not on the list" with the made-up desk. No server knows the made-up proof, so none is kept. */
async function qaNotOnList(at: number): Promise<void> {
  const adult = !(await under18Now());
  const proofAt = adult ? at : null;
  const link = useGymShop.getState().link;
  if (link && takeQaListLost()) {
    listOwed = { link, proof: QA_PROOF, at, run: owedRun(), mine: verifyRun, person: personNow() };
    useGymFirst.setState({ step: 'notOnList', notOnList: null, proofAt, comeBack: 'noAnswer' });
    return;
  }
  useGymFirst.setState({ step: 'notOnList', notOnList: QA_NOT_ON_LIST, proofAt, comeBack: null });
}

/** What the steps after a proof need. `run`, `mine` and `person` = as for stillOwed, from the start of onProof. */
interface AfterProof {
  link: GymLink;
  proof: string;
  at: number;
  run: number;
  mine: number;
  person: string | null;
}

/**
 * R-1341: the gym's list answer got lost, and "Try again" asks for it with the same proof (readComeBack). In memory only,
 * and for this attempt only: dropStartingCheck ends it.
 */
let listOwed: AfterProof | null = null;

/** The page after a claim's answer. False = not on the list. */
async function afterClaim(a: Awaited<ReturnType<typeof apiClaimPhone>>, c: AfterProof): Promise<boolean> {
  const { memberKey } = c.link;
  const owe = (): void => stillOwed(c.link, c.proof, c.at, c.run, c.mine, c.person);
  const outcome = verifyOutcome(a);
  if (outcome === 'notOnList') return false;
  if (outcome === 'found') await onFound();
  else if (outcome === 'gone') goneAfterProof(memberKey);
  else if (outcome === 'checkMembership') {
    // G2 A1: the claim may have landed: read the membership once.
    const m = await apiMembership(memberKey);
    if (afterMembershipRead(m.ok ? m.data : null) === 'found') await onFound();
    else if (membershipGone(m)) goneAfterProof(memberKey);
    else owe();
  } else if (!a.ok && a.problem === 'OTHER') owe();
  else {
    // A proof that is used up can be her own try that landed.
    const r = !a.ok && a.problem === 'BAD_PROOF' ? await readLink(memberKey) : 'notLinked';
    if (r === 'noAnswer' || (r === 'linked' && c.mine !== verifyRun)) owe();
    else if (r === 'linked') await onFound();
    else if (r === 'gone') goneAfterProof(memberKey);
    else useGymFirst.setState({ ...START, error: GYM_FIRST_WORDS.verifyError });
  }
  return true;
}

/** R-950: the desk and "Become a member". A NOT_ON_ROSTER claim never uses the proof, so the same proof asks. */
async function readList(c: AfterProof): Promise<void> {
  listOwed = null;
  // The made-up proof never goes to a server.
  if (c.proof === QA_PROOF) return qaNotOnList(c.at);
  const adult = !(await under18Now());
  const { memberKey } = c.link;
  const a = await apiNotOnList(memberKey, c.proof, adult);
  // She tapped "Change", left the gym or signed out meanwhile: the late answer changes nothing.
  if (c.mine !== verifyRun || useGymShop.getState().link?.memberKey !== memberKey) return;
  const card = { step: 'notOnList' as const, proof: adult ? c.proof : null, proofAt: adult ? c.at : null };
  if (a.ok) return void useGymFirst.setState({ ...card, notOnList: a, comeBack: null });
  // The desk added the number a moment ago: link it as usual (once).
  if (a.problem === 'CLAIMABLE' && (await afterClaim(await apiClaimPhone(memberKey, c.proof), c))) return;
  if (a.problem === 'GONE') return goneAfterProof(memberKey);
  if (a.problem === 'BAD_PROOF') return listNeedsProof();
  if (c.mine !== verifyRun) return;
  useGymFirst.setState({ ...card, notOnList: null, comeBack: a.problem === 'OFFLINE' ? 'offline' : 'noAnswer' });
  listOwed = c;
}

/** R-1341: the proof is too old or used up: "Verify your number again". */
function listNeedsProof(): void {
  listOwed = null;
  useGymFirst.setState({ step: 'notOnList', notOnList: null, proof: null, proofAt: null, comeBack: 'verifyAgain', askError: FRONT_DESK_WORDS.askNoProof });
}

/** R-1341: "Try again" on the card with no list answer: it asks for the list once more, never for a desk request. */
async function readListAgain(c: AfterProof): Promise<void> {
  if (Date.now() - c.at > PROOF_FRESH_MS) return listNeedsProof();
  comeBackReading = true;
  useGymFirst.setState({ reading: true });
  try {
    await readList(c);
  } finally {
    comeBackReading = false;
    useGymFirst.setState({ reading: false });
  }
}

async function onProof(proof: string): Promise<void> {
  // R-1061: back mode with no gym code: the proof finds her gym by her number first.
  if (!useGymFirst.getState().held && useGymFirst.getState().backFind) return onBackProof(proof);
  // R-1140: her own try ends the repeats, whatever its answer; only stillOwed starts them again.
  const mine = verifyRun;
  const again = heldProof?.proof === proof && heldProof.tried === true;
  listOwed = null;
  forgetOwed();
  const run = owedRun();
  // join-one-journey B2: a kept proof keeps its own time, so "Become a member" never offers a proof that is too old.
  const at = heldProof?.proof === proof ? heldProof.at : proofMadeAt(proof);
  // R-1059 (J1, J11, D18): after EVERY proof while signed in: a number that signs in another account never joins.
  if (takenAskedFor !== proof) {
    takenAskedFor = proof;
    useGymFirst.setState({ step: 'checking' });
    const check = isQaProof(proof) ? 'free' : await numberCheckNow(proof);
    if (check === 'taken') {
      heldProof = null;
      useGymFirst.setState({ ...START, step: 'taken' });
      return;
    }
    if (check === 'no-answer') {
      // Review fix (15 Dec 2026): no answer after one retry never joins blind. The proof is kept in memory (the
      // check does not use it up), so the button asks again without a second WhatsApp while it lives.
      takenAskedFor = null;
      if (useGymFirst.getState().held) holdProof(proof, at);
      useGymFirst.setState({ ...START, error: GYM_FIRST_WORDS.verifyError });
      return;
    }
  }
  // join-one-journey B3: only this proof links her to this gym, also when an older search found the gym by another number.
  dropOlderFound(verifyCode(), proof);
  // R-1023: a held join (check first) joins now, once, before the claim (joinQuiet.heldNextStep).
  if (useGymFirst.getState().held) {
    holdProof(proof, at);
    useGymFirst.setState({ step: 'checking' });
    const words = await joinHeldNow();
    if (words) {
      // B9: back on the Quiet list with the join's own words; the button re-runs the join while the proof lives.
      useGymFirst.setState({ ...START, error: words });
      return;
    }
  }
  const s = useGymFirst.getState();
  // R-966 (F360): the number is proven now (found or not on the list): Profile's empty mobile box gets it.
  await keepProvenPhone(s.triedNumber, s.attempt, deviceProvenDeps());
  if (isQaProof(proof)) {
    // The join above was real; from here on the made-up proof stands in for the claim (said on screen).
    const owedTo = useGymShop.getState().link;
    if (owedTo && qaLateClaim()) return stillOwed(owedTo, proof, at, run, mine, personNow());
    heldProof = null;
    useGymFirst.setState({ qa: true });
    return qaNotOnList(at);
  }
  const first = firstNameOf(s.joined?.firstName ?? useGymShop.getState().link?.name ?? '');
  await signInWithProof(proof, first, s.triedNumber);
  useGymFirst.setState({ step: 'checking' });
  const link = useGymShop.getState().link;
  if (!link) {
    // F475: she had joined, and another reader let the gym go meanwhile: the card says so.
    // Read now: she may have left that join during the sign-in (up to 20 s).
    if (useGymFirst.getState().held?.joined) return goneAfterProof(null);
    useGymFirst.setState({ ...START, error: GYM_FIRST_WORDS.verifyError });
    return;
  }
  const c: AfterProof = { link, proof, at, run, mine, person: personNow() };
  const owe = (): void => stillOwed(link, proof, at, run, mine, c.person);
  // After a try with no clear answer the proof is kept in memory, and the membership is read before it goes in again (R-1140).
  if (again) {
    const r = await readLink(link.memberKey);
    if (mine !== verifyRun) return owe();
    if (r === 'linked') return onFound();
    if (r === 'gone') return goneAfterProof(link.memberKey);
    if (r === 'noAnswer') return owe();
  }
  heldProof = null;
  if (!(await afterClaim(await apiClaimPhone(link.memberKey, proof), c))) await readList(c);
}

/** F475: her number is verified, and the gym no longer knows this phone: the "no longer joined" card, with "Join again". */
function goneAfterProof(key: string | null): void {
  useGymFirst.setState({ ...START, step: 'notOnList' });
  showGone(key);
}

/** The profile's age (copySync). Unknown counts as under 18: "Become a member" then stays hidden (never wrongly shown). */
async function under18Now(): Promise<boolean> {
  try {
    const { profileUnder18 } = await import('@/cloud/copySync');
    return await profileUnder18();
  } catch (e) {
    console.warn('[gym-first] could not read the age; treating as under 18', e);
    return true;
  }
}

/** join-one-journey B5: may the Gym tab card offer "Ask the desk to add me"? Adults only; an age not read is no. */
export async function adultHere(): Promise<boolean> {
  return !(await under18Now());
}

/** The member's name for the desk and the join page: the gym link's name, else the name typed on the join screen. */
function memberName(): string {
  return (useGymShop.getState().link?.name || useGymFirst.getState().joined?.firstName || '').trim();
}

/** R-950 "Contact the front desk" / "Call the front desk" on the not-on-list card: WhatsApp with the ready message. */
export function contactDesk(): void {
  const s = useGymFirst.getState();
  const a = s.notOnList;
  if (!a || !a.ok || !a.desk) return;
  const gym = s.joined?.gymName || useGymShop.getState().link?.gymName || a.gymName;
  const number = s.triedNumber ? `+91 ${shownNumber(s.triedNumber)}` : '';
  const url = deskLink(a.desk, deskMessage('add', gym, memberName(), number));
  noteLeft('desk');
  Linking.openURL(url).catch((e: unknown) => console.warn('[gym-first] the front desk link did not open', e));
}

/** One desk request on its way at a time, whatever the screen was reset to meanwhile (as comeBackReading). */
let deskAsking = false;

/** The request on its way, by gym key: the Gym tab card and the verify screen share it, so two taps send one. */
let deskAskRunning: { key: string; answer: ReturnType<typeof apiAskDesk> } | null = null;

function askDeskOnce(key: string): ReturnType<typeof apiAskDesk> {
  if (deskAskRunning?.key === key) return deskAskRunning.answer;
  const mine = { key, answer: apiAskDesk(key) };
  deskAskRunning = mine;
  const done = (): void => {
    if (deskAskRunning === mine) deskAskRunning = null;
  };
  mine.answer.then(done, done);
  return mine.answer;
}

/**
 * F450 (R-1103, design P9): the phone's notification question waits one frame, so the "Request sent to {gym}" view
 * (the reason for the question) has drawn before Android's question covers it.
 */
export function askWhenDrawn(): void {
  const ask = (): void => void askGymMessages('request');
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(ask);
  else setTimeout(ask, 16);
}

/**
 * 1b (design E8, supabase 0167 member_ask_desk): "Ask the desk to add me" (adults). The server sends her name and the
 * verified number it kept as pending to the gym's panel as one request. One at a time (`asking`); an answer that
 * arrives after the screen was reset (Change, Back, Verify later) is dropped. Never throws.
 */
export async function askDesk(): Promise<void> {
  const s = useGymFirst.getState();
  const link = useGymShop.getState().link;
  // Review of 1b: `asking` is reset by Back (backToNumber) while a request is still on its way; the module flag is
  // not, so a new attempt's tap never sends a second request before the first one answers.
  if (deskAsking || s.asking || s.reading || s.step !== 'notOnList') return;
  if (!link) return showGone(null);
  const mine = verifyRun;
  const gym = s.joined?.gymName || link.gymName || (s.notOnList?.ok ? s.notOnList.gymName : '');
  deskAsking = true;
  useGymFirst.setState({ asking: true, askError: null, notYet: false });
  try {
    const r = await askDeskOnce(link.memberKey);
    if (mine !== verifyRun || useGymFirst.getState().step !== 'notOnList') return;
    if (r.ok) {
      // The desk had added her number meanwhile: straight in.
      if (r.linked) return void (await onFound());
      // Her "Joined online" request still waits (review P7): that card, nothing new was sent.
      if (r.joinWaiting) {
        useGymFirst.setState({ comeBack: 'sent' });
        return askWhenDrawn();
      }
      // The mark first (it clears comeBack), then the asked view: the Gym tab and a come-back know a request waits.
      noteLeft('desk');
      useGymFirst.setState({ comeBack: 'asked', requestSent: true });
      // F450: "Their reply will show here": the moment the phone's notification question helps.
      askWhenDrawn();
      return;
    }
    switch (r.problem) {
      case 'NO_PROOF':
        useGymFirst.setState({ comeBack: 'verifyAgain', askError: FRONT_DESK_WORDS.askNoProof });
        return;
      case 'GYM_CLOSED':
        useGymFirst.setState({ comeBack: null, askError: FRONT_DESK_WORDS.askGymClosed(gym), askBlocked: true });
        return;
      case 'TOO_MANY':
        useGymFirst.setState({ comeBack: null, askError: FRONT_DESK_WORDS.askTooMany, askBlocked: true });
        return;
      case 'DECLINED':
        useGymFirst.setState({ comeBack: 'declined', requestSent: false });
        return;
      case 'OFFLINE':
        // "Try again" with no left mark asks again (readComeBack).
        useGymFirst.setState({ comeBack: 'offline' });
        return;
      case 'NO_ANSWER':
        useGymFirst.setState({ comeBack: 'noAnswer' });
        return;
      case 'GONE':
        return showGone(link.memberKey);
      default:
        useGymFirst.setState({ comeBack: null, askError: FRONT_DESK_WORDS.askFailed });
    }
  } finally {
    deskAsking = false;
    useGymFirst.setState({ asking: false });
  }
}

/**
 * join-one-journey B5 (S15): "Ask the desk to add me" on the Gym tab's "Your number is not on the list" card. No verify
 * screen is open, so nothing of its state changes: the card shows the answer itself (deskAskCard.deskAskStep). Null =
 * this phone left that gym meanwhile. Never throws.
 */
export async function askDeskFromTab(): Promise<AskDeskAnswer | null> {
  const key = useGymShop.getState().link?.memberKey;
  if (!key) return null;
  let r: AskDeskAnswer;
  try {
    r = await askDeskOnce(key);
  } catch (e) {
    console.warn('[gym-first] the desk request from the Gym tab failed', e);
    r = { ok: false, problem: 'OTHER' };
  }
  return useGymShop.getState().link?.memberKey === key ? r : null;
}

/**
 * 1b (design E10, F426): Back on the not-on-list card (and its asked, waiting, not-yet and declined views): the number
 * step with the tried number in the box and the old attempt kept (no "try the other number" line); never into the
 * app. A sent request stays at the desk (the Gym tab shows its card).
 */
export function backToNumber(): void {
  const { triedNumber, attempt } = useGymFirst.getState();
  tryAnotherNumber();
  useGymFirst.setState({ number: triedNumber, attempt });
}

/** R-950 "Become a member": the gym's join page, her checked number handed over by a one-use ticket (never the URL). */
export async function becomeMember(): Promise<void> {
  const s = useGymFirst.getState();
  if (s.becoming) return;
  const link = useGymShop.getState().link;
  // F475: another reader let the gym go while the card was open: never a silent tap.
  if (!link && !s.qa && s.step === 'notOnList') return showGone(null);
  const code = link?.joinCode || s.joined?.code || '';
  if (!code) return;
  const open = (url: string): void => {
    Linking.openURL(url).catch((e: unknown) => console.warn('[gym-first] the join page did not open', e));
  };
  // QA builds (made-up answer, no proof): the plain join page, as a visitor would see it.
  if (!s.proof || !link) {
    if (s.qa) open(joinPageUrl(code, null));
    return;
  }
  useGymFirst.setState({ becoming: true, becomeError: null });
  try {
    const { first, last } = splitName(memberName());
    const t = await apiJoinTicket(link.memberKey, s.proof, first, last);
    if (t.ok) {
      noteLeft('join');
      open(joinPageUrl(t.joinCode, t.ticket));
    }
    else useGymFirst.setState({ becomeError: ticketErrorWords(t.problem, s.joined?.gymName || link.gymName) });
  } finally {
    useGymFirst.setState({ becoming: false });
  }
}

/** R-1055: she leaves for the join page or the desk: the mark (gym code, kind, time; never a number), memory + phone. */
function noteLeft(kind: 'join' | 'desk'): void {
  const code = useGymShop.getState().link?.joinCode || useGymFirst.getState().joined?.code || '';
  if (!code) return;
  const mark = makeLeftMark(code, kind, Date.now());
  useGymFirst.setState({ left: mark, comeBack: null });
  AsyncStorage.setItem(LEFT_KEY, JSON.stringify(mark)).catch((e: unknown) => console.warn('[gym-first] the come-back mark was not saved', e));
}

function dropLeft(): void {
  AsyncStorage.removeItem(LEFT_KEY).catch((e: unknown) => console.warn('[gym-first] the come-back mark was not removed', e));
}

/** F475: the gym no longer knows this phone: the card says so, with "Join again". The link stays until she taps. */
function showGone(key: string | null): void {
  useGymFirst.setState({ comeBack: 'gone', goneKey: key, notYet: false, askError: null });
}

/**
 * F475: she leaves the "no longer joined" card ("Skip for now", Back): the phone lets that gym go first. On any other
 * card nothing happens. True when it was that card.
 */
export function letGoIfGone(): boolean {
  const s = useGymFirst.getState();
  if (s.step !== 'notOnList' || s.comeBack !== 'gone') return false;
  gymLetGo(s.goneKey, true);
  return true;
}

/**
 * F475 "Join again": the old gym link goes, and an account that the gym deleted is forgotten (cloud/account), so the
 * new join starts clean: she verifies with WhatsApp again before it. On the welcome the join form of the same gym shows
 * by itself, with her name (null). In the app the code comes back, and its join page must open. Null also when she left
 * the card meanwhile. One at a time. Never throws.
 */
export async function joinAgain(): Promise<string | null> {
  const s = useGymFirst.getState();
  if (s.joiningAgain || s.step !== 'notOnList' || s.comeBack !== 'gone') return null;
  useGymFirst.setState({ joiningAgain: true });
  try {
    stopPoll();
    // On the welcome the join of the same gym is saved before the gym goes: the app can close while the account is
    // looked up, and its next start then still knows the gym (resumeHeld).
    const again = s.host === 'welcome' && s.joined ? heldAgain(s.joined, s.held) : null;
    if (again) await saveHeld(again);
    gymLetGo(s.goneKey, true);
    await lookForDeadAccount();
    const now = useGymFirst.getState();
    if (now.step !== 'notOnList' || now.comeBack !== 'gone') return null;
    if (again) {
      heldProof = null;
      dropLeft();
      void saveJoined(null);
      useGymFirst.setState({ ...START, held: again, joined: { code: again.code, gymName: again.gymName, firstName: again.first }, number: '', triedNumber: '', attempt: 1 });
      return null;
    }
    const code = now.held?.code ?? now.joined?.code ?? null;
    clearJoined();
    return code;
  } finally {
    useGymFirst.setState({ joiningAgain: false });
  }
}

/** The join of the same gym once more, not made yet: from the held one, else (an older join) from the verify step. */
function heldAgain(joined: JoinedGym, old: HeldJoin | null): HeldJoin {
  if (old) return { ...old, joined: false, at: Date.now() };
  return { v: 1, code: joined.code, gymName: joined.gymName, first: joined.firstName, last: '', choice: startChoice(), joined: false, at: Date.now() };
}

/** The switches of a join form that nothing was chosen on yet: the shown ones on (as GymFirstJoin.joinFeaturesStart). */
function startChoice(): SharingChoice {
  const keys = new Set(shownFeatures({ os: Platform.OS, machinesOn: true }).map((f) => f.key));
  return joinStartChoice({ trainers: keys.has('trainers'), machines: keys.has('machines'), messages: keys.has('messages') });
}

let comeBackReading = false;

/**
 * R-1055 rows 1-5: she came back to the app while the not-on-list card shows (or tapped "Try again"). ONE read, one
 * at a time: after the join page, her membership (an open request = Request sent; a member = found; else the gave-up
 * line); after the desk, the relink (no proof needed; under 18 verifies the number again). Never a WhatsApp check.
 */
/**
 * `how` (1b proof find, 21 Dec 2026): 'tap' = "Try again" / "Refresh" (the not-yet line answers her tap); 'appFront' =
 * the app came back to the front by itself (for example after Android's notification question), which must not swap
 * the card's first words "We sent your name and number..." for the not-yet line before she ever read them.
 */
export async function readComeBack(how: 'tap' | 'appFront' = 'tap'): Promise<void> {
  const s = useGymFirst.getState();
  const link = useGymShop.getState().link;
  if (comeBackReading || s.asking || s.step !== 'notOnList' || s.comeBack === 'gone') return;
  // F475: another reader let the gym go while this card was open: say so, never a silent tap.
  if (!link) return showGone(null);
  // 1b: the ask itself got no answer (no mark was made): "Try again" asks again.
  if (!s.left && (s.comeBack === 'offline' || s.comeBack === 'noAnswer')) return listOwed ? readListAgain(listOwed) : askDesk();
  if (!s.left) return;
  const mine = verifyRun;
  // Review of 1b: an answer for an attempt she left (Back, Change, a new number) is dropped, as askDesk does.
  const dropped = (): boolean => mine !== verifyRun || useGymFirst.getState().step !== 'notOnList';
  comeBackReading = true;
  useGymFirst.setState({ reading: true });
  try {
    // Under 18 (no proof kept, 0147): today's relink, then "verify again". proofAt, not proof: both are
    // set only for adults on real phones, and QA builds set proofAt alone (no real proof to keep).
    if (s.left.kind === 'desk' && s.proofAt == null) {
      const r = await apiRelinkRead(link.memberKey);
      if (dropped()) return;
      const next = deskComeBack({ linked: r === 'linked' ? true : r === 'notLinked' ? false : r, under18: true });
      if (next === 'found') return void (await onFound());
      if (next === 'gone') return showGone(link.memberKey);
      useGymFirst.setState({ comeBack: next });
      return;
    }
    if (s.left.kind === 'desk') {
      // 1b (design E7, E9, F400): relink, then membership (a plan the desk sold links her too).
      const read = await apiDeskRead(link.memberKey);
      if (dropped()) return;
      if (read === 'in') return void (await onFound());
      if (read === 'waiting') return void useGymFirst.setState({ comeBack: 'deskWait', requestSent: true, notYet: how === 'tap' || useGymFirst.getState().notYet });
      if (read === 'declined') return void useGymFirst.setState({ comeBack: 'declined', requestSent: false, notYet: false });
      if (read === 'offline' || read === 'noAnswer') return void useGymFirst.setState({ comeBack: read, notYet: false });
      if (read === 'gone') return showGone(link.memberKey);
      // 'notSent' (closed, expired, or an old WhatsApp-flow mark): the card again with "Ask the desk to add me" (A5).
      dropLeft();
      useGymFirst.setState({ left: null, requestSent: false, comeBack: null, notYet: false });
      return;
    }
    const m = await apiMembership(link.memberKey);
    if (dropped()) return;
    // A server without the function: the gave-up line, as before.
    const view = m.ok ? comeBackView(m.data) : 'missing' in m ? 'same' : comeBackView(failedRead(m));
    if (view === 'found') return void (await onFound());
    if (view === 'gone') return showGone(link.memberKey);
    useGymFirst.setState({ comeBack: view === 'same' ? 'gaveUp' : view });
    // F450: her join request arrived ("The front desk confirms your membership soon"): ask now, so the reply reaches her.
    if (view === 'sent') askWhenDrawn();
  } finally {
    comeBackReading = false;
    useGymFirst.setState({ reading: false });
  }
}

/**
 * Verified. The welcome goes straight into the app on the Workout tab with the verified card (R-1099 F445, design
 * W2); the app's /verify-gym screen leaves by itself.
 */
async function onFound(): Promise<void> {
  dropLeft();
  // join-one-journey B3: the gym came from "Find my gym": MettleUp Plus opens now, with the end date that it showed.
  noteFoundFor(useGymShop.getState().link);
  const s = useGymFirst.getState();
  if (s.host === 'app' || !s.joined) {
    useGymFirst.setState({ step: 'found' });
    const link = useGymShop.getState().link;
    if (link) void noteInGym(link);
    return;
  }
  if (useStraightIn.getState().gymName != null) return;
  const j = s.joined;
  // "Opening <gym>…" stays on the welcome (also when it is drawn afresh) until the app opens.
  useStraightIn.setState({ gymName: j.gymName });
  useGymFirst.setState({ step: 'found', landVerified: j.gymName });
  try {
    const r = await finishStraightIn(firstNameOf(j.firstName), j.gymName);
    if (r === 'in') {
      clearJoined();
      showBackupNoteOnce();
    }
    else useGymFirst.setState({ landVerified: null });
  } catch (e) {
    console.warn('[gym-first] the app could not be set up after the verify; asking the questions', e);
    useGymFirst.setState({ landVerified: null });
    if (!(await keepWelcomeBack({ firstName: j.firstName, gymName: j.gymName, verified: true })))
      useStraightIn.setState({ needsSteps: { firstName: j.firstName, gymName: j.gymName } });
  } finally {
    useStraightIn.setState({ gymName: null });
  }
}

/**
 * R-1291: "Try again" or Android Back on "We could not save your setup": the same end once more. One save at a time: the
 * lock is in the store, so a tap, a second tap and Back all see it, also when the page is drawn afresh. Never throws.
 */
export async function saveSetupAgain(): Promise<void> {
  const { saveFailed: f, saving } = useStraightIn.getState();
  if (!f || saving) return;
  useStraightIn.setState({ saving: true });
  const land = (on: boolean): void =>
    f.verified ? useGymFirst.setState({ landVerified: on ? f.gymName : null }) : useGymFirst.setState({ landOnGym: on });
  land(true);
  try {
    if ((await finishStraightIn(firstNameOf(f.firstName), f.gymName)) === 'in') {
      clearJoined();
      showBackupNoteOnce();
    } else land(false);
    useStraightIn.setState({ saveFailed: null });
  } catch (e) {
    console.warn('[gym-first] the setup could not be saved again', e);
    // `saveFailed` is still there: the words stay on the page.
    land(false);
  } finally {
    useStraightIn.setState({ saving: false });
  }
}

/**
 * R-1081 F421 (D6): after landing (the welcome's Gym tab, the app's own join), the backup note once when signing in
 * with the proof failed; then it is cleared. Returns true when it showed.
 */
export function showBackupNoteOnce(): boolean {
  if (!useGymFirst.getState().backupNote) return false;
  useGymFirst.setState({ backupNote: false });
  showLaterNote(PHONE_ACCOUNT_WORDS.backupOff);
  return true;
}

/** The app opened after "Skip for now" (proof joined, number not on the list): the Gym tab, once. */
export function takeLandOnGym(): boolean {
  const l = useGymFirst.getState().landOnGym;
  if (l) useGymFirst.setState({ landOnGym: false });
  return l;
}

/**
 * R-1099 F445 (design W2): the app opened after a VERIFIED welcome: the gym's name, once (then null). The app opens on
 * the Workout tab with the verified card.
 */
export function takeLandVerified(): string | null {
  const g = useGymFirst.getState().landVerified;
  if (g !== null) useGymFirst.setState({ landVerified: null });
  return g;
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
  if (!url || !/^[a-z]+:\/\/qa-plan\b/i.test(url) || !isQaJoinProofBuild()) return false;
  try {
    const q = url.includes('?') ? url.slice(url.indexOf('?') + 1) : '';
    const p: Record<string, string | undefined> = {};
    for (const part of q.split('&')) {
      const eq = part.indexOf('=');
      if (eq > 0) p[decodeURIComponent(part.slice(0, eq))] = decodeURIComponent(part.slice(eq + 1).replace(/\+/g, ' '));
    }
    // R-1059: the 'joinProof' stand-in reads only the made-up answer ('memberPlan' also the plan's test switch).
    const planBuild = applyQaPlan(p);
    if ((planBuild || isQaJoinProofBuild()) && p.find) setQaFind(p);
    if (p.slow) setQaSlow(p.slow); // R-1134: a slow answer; setQaSlow ignores it outside a QA build.
    // R-1103 lab proof (run 50458427235): desk=sent reached the welcome here, not app/qa-plan.tsx, so the made-up
    // "Request sent" was never set and the live server said NO_PROOF. Same gate as qa-plan.tsx (a 'memberPlan' QA build).
    if (p.desk || p.deskNext) setQaDesk(p, planBuild);
    console.log(`[QA] gym-first find: ${p.find ?? 'none'}`);
    return true;
  } catch (e) {
    console.warn('[QA] the qa-plan link could not be read', e);
    return false;
  }
}

// ------------------------------------------------------------------ R-1061: welcome back with NO gym code (scenario H)

/** The proof of a back-mode search, memory only (about 15 minutes), for the join she confirms after it. */
let backProof: { proof: string; at: number } | null = null;
const BACK_PROOF_MS = 14 * 60 * 1000;

/**
 * "Verify with WhatsApp" on the welcome-back join screen when no gym code came back (the usual reinstall, D33): the
 * WhatsApp proof first, then the number on another account, then the gyms that list her number (welcomeBack
 * .backFindRoute). Nothing is joined before the proof (C1). One at a time (R-972).
 */
export async function startBackFind(j: { gymName: string | null; first: string; last: string; choice: SharingChoice }): Promise<void> {
  if (verifying) return;
  const s = useGymFirst.getState();
  if (s.step !== 'form') return;
  const n = verifyNumber(s.number);
  if (!n.ok) {
    useGymFirst.setState({ error: n.error });
    return;
  }
  verifying = true;
  const mine = verifyRun;
  try {
    if (s.held) dropHeldJoin();
    dropBackPick();
    useGymFirst.setState({ backFind: { ...j, route: null }, joined: null, host: 'welcome', error: null });
    // M1: her WhatsApp arrived a moment ago and only the search failed: the same proof searches again.
    const kept = proofForSearch(n.mobile);
    if (kept) {
      useGymFirst.setState({ triedNumber: n.mobile });
      await onBackProof(kept);
      return;
    }
    await startChecked(n.mobile, mine);
  } finally {
    if (mine === verifyRun) verifying = false;
  }
}

async function onBackProof(proof: string): Promise<void> {
  useGymFirst.setState({ step: 'checking' });
  const s = useGymFirst.getState();
  const b = s.backFind;
  if (!b) return;
  // R-966: the number is proven now: Profile's empty mobile box gets it (as every other proof).
  await keepProvenPhone(s.triedNumber, s.attempt, deviceProvenDeps());
  // J1/J11: the number is the sign-in of another account: the join waits (numberTaken).
  takenAskedFor = proof;
  const check = await numberCheckNow(proof);
  if (check === 'taken') {
    afterFailedSearch(proof, s.triedNumber, 'taken');
    useGymFirst.setState({ ...START, backFind: { ...b, route: { kind: 'taken' } } });
    return;
  }
  if (check === 'no-answer') {
    // Review fix (15 Dec 2026): no answer after one retry: no search, no join; the form's line and button try again.
    // M1: the proof waits for her next tap (startBackFind), so no second WhatsApp is needed.
    takenAskedFor = null;
    afterFailedSearch(proof, s.triedNumber, 'no-answer');
    useGymFirst.setState({ ...START, error: GYM_FIRST_WORDS.verifyError });
    return;
  }
  const a = await findGyms(proof, firstNameOf(b.first));
  if (!useGymFirst.getState().backFind) return;
  if (!a.ok) {
    afterFailedSearch(proof, s.triedNumber, a.problem);
    useGymFirst.setState({ ...START, error: findProblemWords(a.problem) });
    return;
  }
  // The search used it: no other join takes it a second time (backGo keeps it again when no gym has the number).
  dropLooseProof(proof);
  backProof = { proof, at: proofMadeAt(proof) };
  await backGo(a.gyms, proof);
}

/** The answer is in: auto-join her own gym, or hand the route to the welcome (verified, pick, none). */
async function backGo(gyms: FoundGym[], proof: string | null): Promise<void> {
  const b = useGymFirst.getState().backFind;
  if (!b) return;
  const route = backFindRoute({ taken: false, gymName: b.gymName, gyms });
  if (route.kind === 'auto') {
    const words = await joinBackGym(route.gym, b, proof);
    if (words) useGymFirst.setState({ error: words });
    return;
  }
  // Final-merge item 5: several gyms: Find my gym's "Pick your gym" gets the list (no second WhatsApp).
  if (route.kind === 'pick') holdBackPick(route.gyms, proof, useGymFirst.getState().triedNumber);
  // join-one-journey B2 (S09): no gym has the number: a QR or a code in the next minutes needs no second WhatsApp.
  if (route.kind === 'none' && proof) keepLooseProof(proof, useGymFirst.getState().triedNumber);
  useGymFirst.setState({ ...START, qa: proof == null, backFind: { ...b, route } });
}

/**
 * Join the gym the search found, with the same proof (memory only): the held join joins, the claim links her gym's
 * list (onProof), and the welcome opens on the Gym tab with her membership. A QA build's made-up answer joins, then
 * opens the made-up stand-in plan. Null when it went on; else the words to show.
 */
async function joinBackGym(gym: FoundGym, b: BackFind, proof: string | null): Promise<string | null> {
  const held: HeldJoin = { v: 1, code: gym.joinCode, gymName: gym.gymName, first: b.first, last: b.last, choice: b.choice, joined: false, at: Date.now() };
  useGymFirst.setState({ held, joined: { code: gym.joinCode, gymName: gym.gymName, firstName: b.first }, backFind: null, host: 'welcome', step: 'checking', error: null });
  await saveHeld(held);
  if (proof) {
    await onProof(proof);
    return null;
  }
  const words = await joinHeldNow();
  if (words) {
    dropHeldJoin();
    // R-1291 (fault 5): this page is drawn anew, so the words go with it.
    useGymFirst.setState({ backFind: { ...b, route: { kind: 'verified', gym } }, error: words });
    return words;
  }
  noteQaFound();
  await onFound();
  return null;
}

/** "Join <gym>" on the verified join screen she reached from back mode (one gym found, another name): she confirms. */
export async function joinBackFound(name: { first: string; last: string }, choice: SharingChoice): Promise<string | null> {
  const b = useGymFirst.getState().backFind;
  const r = b?.route;
  if (!b || !r || r.kind !== 'verified') return GYM_FIRST_WORDS.verifyError;
  const proof = backProof && Date.now() - backProof.at < BACK_PROOF_MS ? backProof.proof : null;
  if (!proof && !useGymFirst.getState().qa) {
    // The proof ran out: verify again (Start again on the back-mode form).
    useGymFirst.setState({ ...START, backFind: { ...b, route: null }, error: GYM_FIRST_WORDS.verifyTooOld });
    return GYM_FIRST_WORDS.verifyTooOld;
  }
  const first = name.first.trim() || b.first;
  const last = name.last.trim() || b.last;
  backProof = null;
  return joinBackGym(r.gym, { ...b, first, last, choice }, proof);
}

/** "Use another number" after numberTaken: back to the back-mode form with an empty number box (attempt 2). */
export function backTryAnother(): void {
  const b = useGymFirst.getState().backFind;
  tryAnotherNumber();
  if (b) useGymFirst.setState({ backFind: { ...b, route: null } });
}

/** Back mode is left ("Verify later", Back, the Gym tab door): the search and its proof go. */
export function dropBackFind(): void {
  if (!useGymFirst.getState().backFind) return;
  stopPoll();
  dropStartingCheck();
  backProof = null;
  useGymFirst.setState({ backFind: null, ...START, number: '', triedNumber: '' });
}

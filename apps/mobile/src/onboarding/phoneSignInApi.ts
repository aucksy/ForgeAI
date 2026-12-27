/**
 * F203 "Continue with your phone number" (R-493): the switch as the app sees it, the gym server call, and what a pick
 * does. The words and the checks are in phoneSignIn.ts; the WhatsApp check is findGymApi's (the live 'member' check).
 *
 * The QA test switch and its made-up answer are kept in memory only (one app run), set by mettleup://qa-signin in a
 * QA build with the 'phoneSignIn' stand-in. Store and GitHub builds carry no stand-in, so the link does nothing there.
 * Shared code: Android and iPhone alike.
 */
import Constants from 'expo-constants';
import { create } from 'zustand';

import { noteStaff } from '@/plan/memberPlanStore';
import { rememberFound } from '@/shop/findGymApi';
import { joinGym } from '@/shop/gymActions';
import { apiPhoneSignIn } from '@/shop/gymApi';
import { useGymShop } from '@/shop/gymStore';
import { applyJoinSharing, type SharingChoice } from '@/shop/joinSharing';
import { peekPendingInvite, takePendingInvite } from '@/shop/pendingInvite';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { useAccount } from '@/store/accountStore';
import { useSettings } from '@/store/settingsStore';

import { takeWelcomeDone } from './connectGym';
import { validateOnboarding, type OnboardingInput } from './form';
import { foundGymOf, hasPhoneSignInStandIn, isGymPerson, phoneSignInShown, qaSignInFromUrl, straightInDraft, type QaSignIn, type SignInMatch } from './phoneSignIn';
import { useOnboarding } from './store/onboardingStore';
import { markStraightInNote } from './straightInNote';
import { saveWelcomeResume } from './welcomeResume';

interface QaState {
  on: boolean;
  answer: SignInMatch[] | null;
  wait: boolean;
  /** R-998: the made-up answer says the number's account came back (acct=1). */
  account: boolean;
}

const useQaSignIn = create<QaState>(() => ({ on: false, answer: null, wait: false, account: false }));

/** This build carries the QA stand-in (QA builds for the cloud phone test only). */
export function isQaSignInBuild(): boolean {
  return hasPhoneSignInStandIn(Constants.expoConfig?.extra);
}

/** Is "Continue with your phone number" shown now? Redrawn when a QA link switches it. */
export function usePhoneSignInShown(): boolean {
  const qaOn = useQaSignIn((s) => s.on);
  return phoneSignInShown({ qaBuild: isQaSignInBuild(), qaOn });
}

/**
 * A link reached the app: a qa-signin link in a QA build switches the flow on (or off) for this run and sets the
 * made-up answer. True when it was one and it was applied. Never throws.
 */
export function applyQaSignInLink(url: string | null | undefined): boolean {
  try {
    const qa = qaSignInFromUrl(url);
    return qa ? applyQaSignIn(qa) : false;
  } catch (e) {
    console.warn('[QA] the phone sign-in link could not be read', e);
    return false;
  }
}

/** The same, from the link's words already read (the qa-signin route). Ignored outside a QA build. */
export function applyQaSignIn(qa: QaSignIn): boolean {
  if (!isQaSignInBuild()) return false;
  useQaSignIn.setState({ on: qa.on, answer: qa.answer, wait: qa.wait, account: qa.account });
  console.log(`[QA] phone sign-in: on=${qa.on} answer=${qa.answer ? qa.answer.length : 'none'} wait=${qa.wait}`);
  return true;
}

/** R-658: a QA link asked for the waiting screen with a made-up code (always false outside a QA build). */
export function qaSignInWait(): boolean {
  return isQaSignInBuild() && useQaSignIn.getState().wait;
}

/** R-998: a QA link said the number's account came back (always false outside a QA build). */
export function qaSignInAccount(): boolean {
  return isQaSignInBuild() && useQaSignIn.getState().account;
}

/** The made-up answer a QA link set, or null (always null outside a QA build). */
export function qaSignInAnswer(): SignInMatch[] | null {
  return isQaSignInBuild() ? useQaSignIn.getState().answer : null;
}

/** Which gyms know the proven number, and as whom (0093; 0068 when 0093 is not on the server). */
export const findMe: typeof apiPhoneSignIn = (...a) => apiPhoneSignIn(...a);

/**
 * The member picked a found gym. A member hands the same proof in after the join (0068 member_claim_phone, through
 * findGymApi.claimIfJoined), so the gym's list is linked and the plan unlocks MettleUp Plus (T89). The gym's own
 * people (owner, trainer, desk staff) are kept as staff: every feature free while Plus is on. A QA answer has no
 * proof to hand in. Never throws.
 */
export function notePicked(m: SignInMatch, proof: string | null): void {
  try {
    if (isGymPerson(m.role)) noteStaff(m.gymName, m.joinCode, 'phone'); // R-633 (A3): rechecked by later answers
    else if (proof) rememberFound(proof, foundGymOf(m));
  } catch (e) {
    console.warn('[phone sign-in] the found gym could not be kept', e);
  }
}

// ------------------------------------------------------------------ R-587: a found member goes straight in

/**
 * The gym being opened for a found member, or null. Kept outside the screen: the join repaints the app in the gym's
 * colours, which draws the welcome afresh, and the fresh welcome must keep saying "Opening <gym>…" until the app opens.
 */
/**
 * R-587 review (G1): `needsSteps` outlives the screen too. A gym with its own colours rebuilds the welcome when it is
 * joined, so the screen that started the join is gone when the setup save fails; the new one reads this, opens the 3
 * questions with the name filled and says why (SIGN_IN.finishSetup). Never a silent return to the first screen.
 */
export const useStraightIn = create<{
  gymName: string | null;
  needsSteps: { firstName: string; gymName: string } | null;
  /** R-1291: "Welcome back" could not be saved: the page says so and tries again, never the setup questions. */
  saveFailed: SaveFailed | null;
  /** R-1291: a save of "Try again" or Android Back is at work (gymFirstApi.saveSetupAgain): never a second one. */
  saving?: boolean;
}>(() => ({
  gymName: null,
  needsSteps: null,
  saveFailed: null,
}));

/** What "Try again" does once more. `verified`: the gym was joined, and the Workout tab shows the verified card. */
export interface SaveFailed {
  firstName: string;
  gymName: string;
  verified: boolean;
}

/**
 * R-1291 (fault 6): the save failed. In welcome-back mode the setup questions would take the place of her saved
 * profile, so the page keeps her there with "Try again". A mark that cannot be read counts as one. True = kept.
 */
export async function keepWelcomeBack(f: SaveFailed): Promise<boolean> {
  const back = await import('./welcomeBackMark');
  const held = await back.readWelcomeBack().then(
    (m) => m != null,
    (e: unknown) => {
      console.warn('[ForgeErr] welcome back: the mark could not be read; it counts as one', e);
      return true;
    },
  );
  if (held) useStraightIn.setState({ saveFailed: f });
  return held;
}

/** The setup is saved, by "Try again" or by another way out (Android Back): "We could not save your setup" is over. */
function noteSaved(): void {
  if (useStraightIn.getState().saveFailed) useStraightIn.setState({ saveFailed: null });
}

/** Joined, but the setup must be asked: kept in the store for whichever welcome screen is up (G1). */
function askSteps(firstName: string, gymName: string): 'steps' {
  useStraightIn.setState({ needsSteps: { firstName, gymName } });
  return 'steps';
}

/** 'in' = the app is open in the gym; 'steps' = joined, but the setup must be asked (the save failed); words = not joined. */
export type StraightInOutcome = 'in' | 'steps' | { words: string };

/**
 * R-587 (owner, 15 Nov 2026): an active member found by the number goes straight into the gym. The gym is joined now
 * with the first name typed (the same join as the gym's join screen; the 18+ and terms box was ticked on the phone
 * screen), the proof is kept so the gym's list is linked after the join (notePicked), and the app is set up with
 * straightInDraft's answers (changeable in Profile). Not joined (offline, a refused code): the words, and the card's
 * "Join <gym>" stays. Joined but the save failed: 'steps' (the 3 questions, the gym is already joined). Never throws.
 */
export async function goStraightIn(m: SignInMatch, firstName: string, proof: string | null, sharing: SharingChoice): Promise<StraightInOutcome> {
  if (useStraightIn.getState().gymName != null) return { words: 'That did not work. Try again.' };
  useStraightIn.setState({ gymName: m.gymName });
  try {
    notePicked(m, proof);
    // R-917 issue B (owner "fix now", 19:10 IST): the member's own Optional features choice, set BEFORE the join
    // (the join starts the sends); before, the phonePrefs defaults applied silently.
    applyJoinSharing(sharing, usePhonePrefs.getState());
    const words = await joinGym(m.joinCode, firstName);
    if (words) return { words };
    // R-1103 lab round 2b: a join link for THIS gym opened the app (straightInHeld lets only the same gym through).
    // The gym is joined now, so the link is used up, as the gym's join screens do (GymFirstJoin, InviteScreen); left
    // waiting, the app opened it after setup and showed "You're already in <gym>" instead of the Workout tab.
    if (!straightInHeld(m.joinCode)) takePendingInvite();
    void dropHiddenMachines();
    return await finishStraightIn(firstName, m.gymName);
  } catch (e) {
    console.warn('[phone sign-in] going straight into the gym failed', e);
    markStraightInNote('done').catch((e2: unknown) => console.warn('[phone sign-in] could not clear the setup note', e2));
    if (!useGymShop.getState().link) return { words: 'That did not work. Try again.' };
    if (await keepWelcomeBack({ firstName, gymName: m.gymName, verified: true })) return 'steps';
    return askSteps(firstName, m.gymName);
  } finally {
    useStraightIn.setState({ gymName: null });
  }
}

/**
 * R-587 / R-917: the gym is joined; the app is set up with straightInDraft's answers (changeable in Profile), or a
 * profile saved on MettleUp, and opens. Shared by phone sign-in's straight-in and the gym-first verify ("found").
 * 'steps' = the save was refused (the questions are asked). Throws on a failed save (the caller decides).
 */
export async function finishStraightIn(firstName: string, gymName: string): Promise<StraightInOutcome> {
  // Final-merge item 4 (D34, data-loss class): in welcome-back mode the app is set up from her SAVED profile, never
  // from the defaults below. Every exit (join, "Verify later", Back, a found gym) comes through here.
  const back = await import('./welcomeBackMark');
  if (await back.readWelcomeBack()) {
    if (!(await back.finishWelcomeBack({ gymName }))) throw new Error('welcome back: the saved profile could not be set up');
    void saveWelcomeResume(null);
    noteSaved();
    return 'in';
  }
  // F237: a profile saved on MettleUp (the phone sign-in brought it back) is used as it was, in this gym.
  const saved = useAccount.getState().welcomeProfile;
  let input: OnboardingInput;
  if (saved) {
    input = { ...saved, gymName };
  } else {
    // No number: the phone form promised it is not kept (G5).
    const v = validateOnboarding(straightInDraft(firstName, gymName), 'metric');
    if (!v.ok) {
      console.warn('[phone sign-in] the setup answers were refused; asking the questions', v.field);
      return askSteps(firstName, gymName);
    }
    useSettings.getState().setUnitSystem('metric');
    input = v.value;
  }
  // Before the save: the Workout tab may open before a later write lands (the note says what was picked).
  await markStraightInNote('due');
  await useOnboarding.getState().complete(input);
  // R-782: a member the gym already knows went straight in: no "connect your gym" screen.
  takeWelcomeDone();
  if (saved) await useAccount.getState().takeSavedProfile();
  void saveWelcomeResume(null);
  noteSaved();
  console.log('[phone sign-in] a found member went straight into the gym');
  return 'in';
}

/**
 * R-917 A5: a gym code for ANOTHER gym waits (a QR, a link, Play): phone sign-in never joins a found gym by itself
 * then; the member's own tap on "Join <gym>" decides (the old path). PURE apart from reading the waiting code.
 */
export function straightInHeld(joinCode: string, waiting: string | null = peekPendingInvite()): boolean {
  return waiting != null && waiting.trim().toUpperCase() !== joinCode.trim().toUpperCase();
}

/**
 * R-917: "See how busy the gym is" can only be known after the join (the gym's own switch). A gym that has it off
 * never gets the member's machine use: the switch is saved off (termsReask rule: a hidden feature is never ON).
 * Never throws.
 */
export async function dropHiddenMachines(): Promise<void> {
  try {
    const link = useGymShop.getState().link;
    if (!link || !usePhonePrefs.getState().shareMachineUse) return;
    const { syncMachines } = await import('@/shop/machineBusySync');
    const a = await syncMachines(link, 'focus');
    if (a && a.on !== true) usePhonePrefs.getState().setShareMachineUse(false);
  } catch (e) {
    console.warn('[join] could not read the gym busy-machines switch', e);
  }
}

/**
 * R-1054 part B: the restore gate's state and its real reads (design note docs/designs/R-1054.md B4). The rule itself
 * is pure, in restoreGate.ts. Native modules load only when first used (the test lane stubs them).
 */
import { Platform } from 'react-native';
import { create } from 'zustand';

import type { StoredAccount } from '@/cloud/accountMeta';

import { decideRestoreGate, goneStep, RESTORE_MARK_KEY, type GoneAnswer, type RestoreGateState } from './restoreGate';

interface RestoreGateStore {
  /** 'open' until the gate is asked: a phone that starts on the welcome is never held. */
  view: RestoreGateState;
  /** The stored account while SignFirst shows (its phoneEnd picks the Google line). */
  account: StoredAccount | null;
  /** The gate was asked in this run, or the welcome showed: never asked again in this run. */
  asked: boolean;
  /** R-1054 G5 review: the phone sign-in step is open. Kept here, not in the screen, so a redraw of the app root (a
   *  gym look shown on return from WhatsApp) never drops the member back to "Welcome back" mid sign-in. */
  phoneWay: boolean;
  /** R-1291: the account is asked about, or the phone is emptied: the start frame shows a spinner, and no button. */
  settling: boolean;
  /** R-1291: there is no answer about the account yet: "Welcome back" asks again at the next good moment. */
  askAgain: boolean;
}

export const useRestoreGate = create<RestoreGateStore>()(() => ({ view: 'open', account: null, asked: false, phoneWay: false, settling: false, askAgain: false }));

async function secureStore() {
  return import('expo-secure-store');
}

/** Write the mark (Android only: the iPhone never reads or writes it, note B7). Logged, never thrown: without it the next start just asks again. */
export async function writeRestoreMark(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const s = await secureStore();
    await s.setItemAsync(RESTORE_MARK_KEY, String(Date.now()));
  } catch (e) {
    console.warn('[restore] could not write the install mark', e);
  }
}

/**
 * The welcome showed in this run: the gate stays open (finishing setup must not blank the screen). The mark is
 * written too: whatever is set up from the welcome on is this install's own (a fresh install, or after an erase), so
 * a later start with a lost sign-in keeps the R-942 card instead of the restore screen.
 */
export function restoreGateWelcomeSeen(): void {
  if (!useRestoreGate.getState().asked) useRestoreGate.setState({ asked: true, view: 'open' });
  void writeRestoreMark();
}

/** Asked once, the first time start-up reaches 'ready' (the root layout holds the start while 'checking'). */
export async function askRestoreGate(canSignIn: boolean): Promise<void> {
  if (useRestoreGate.getState().asked) return;
  // The iPhone, or a build that cannot sign in: open at once (no async step, so the start frame is not held).
  if (Platform.OS !== 'android' || !canSignIn) {
    useRestoreGate.setState({ asked: true, view: 'open' });
    return;
  }
  useRestoreGate.setState({ asked: true, view: 'checking' });
  const answer = await decideRestoreGate({
    android: Platform.OS === 'android',
    canSignIn,
    readMark: async () => (await (await secureStore()).getItemAsync(RESTORE_MARK_KEY)) != null,
    writeMark: writeRestoreMark,
    storedAccount: async () => (await import('@/cloud/accountMeta')).getStoredAccount(),
    under18: async () => (await import('@/cloud/copySync')).profileUnder18(),
    signInState: async () => (await import('@/cloud/account')).signInState(),
  });
  if (answer.view !== 'signFirst' || !answer.account) {
    useRestoreGate.setState({ view: answer.view, account: answer.account });
    return;
  }
  console.log('[restore] restored data with no sign-in: sign in first');
  // R-1291 (F474): the store holds the account before the question, because settleGone looks at it again.
  useRestoreGate.setState({ account: answer.account, settling: true });
  const end = await settleGone(answer.account);
  if (end !== 'left') useRestoreGate.setState({ view: 'signFirst', settling: false, askAgain: end === 'noanswer' });
}

/** The question about the stored account, and what it means for this phone. The reads never throw. */
export async function readGone(userId: string): Promise<{ answer: GoneAnswer; step: 'erase' | 'forget' | 'stay' }> {
  const { apiAccountState } = await import('@/cloud/copyApi');
  const r = await apiAccountState(userId);
  if (!r.ok) return { answer: 'none', step: 'stay' };
  if (r.data.state !== 'reset') return { answer: r.data.state, step: goneStep({ state: r.data.state, newerWorkouts: null, workoutOpen: null }) };
  let newerWorkouts: number | null = null;
  let workoutOpen: boolean | null = null;
  try {
    const { workoutInProgress, workoutsSince } = await import('./db/dataActions');
    newerWorkouts = await workoutsSince(r.data.at);
    workoutOpen = await workoutInProgress();
  } catch (e) {
    console.warn('[restore] could not read the workouts after the reset; nothing is erased', e);
  }
  return { answer: 'reset', step: goneStep({ state: 'reset', newerWorkouts, workoutOpen }) };
}

/**
 * R-1291 (F474): the account of "Welcome back" may be gone. 'left' = the page is left (the new member screens, or the app
 * with everything on this phone); 'stay' = the account is there, or the erase did not work; 'noanswer' = the question is
 * still open: nobody answered, a sign-in came in between, or the second look before a forget failed. Never throws.
 */
export async function settleGone(account: StoredAccount): Promise<'left' | 'stay' | 'noanswer'> {
  try {
    const { answer, step } = await readGone(account.userId);
    if (answer === 'none') return 'noanswer';
    if (step === 'stay') return 'stay';
    const { useAccount } = await import('@/store/accountStore');
    // In the wait a sign-in may have started, or the page may be left.
    const g = useRestoreGate.getState();
    if (g.account?.userId !== account.userId) return 'stay';
    if (g.phoneWay || useAccount.getState().busy) return 'noanswer';
    useRestoreGate.setState({ view: 'checking', settling: true });
    if (step === 'erase') {
      const [{ keepLinksOver }, { useOnboarding }] = await Promise.all([import('@/shop/pendingInvite'), import('./store/onboardingStore')]);
      // A list of failed steps still means that the phone is empty: the next start finishes them. Only a throw = nothing went.
      await keepLinksOver(() => useOnboarding.getState().erase({ lastTry: true }));
      console.log('[restore] the account was started again by the gym: this phone starts new');
      openRestoreGate(true);
      return 'left';
    }
    if (await (await import('@/cloud/account')).forgetDeadAccount()) {
      const [{ setMeta }, { UPGRADE_SEEN_KEY }] = await Promise.all([import('@/db'), import('./upgradeAsk')]);
      // The sign-in page with "Not now" shows once more, so she can back up again.
      await setMeta(UPGRADE_SEEN_KEY, '').catch((e: unknown) => console.warn('[restore] the sign-in page will not show again', e));
      openRestoreGate(true);
      return 'left';
    }
    useRestoreGate.setState({ view: 'signFirst', settling: false });
    return 'noanswer';
  } catch (e) {
    console.warn('[ForgeErr] restore: the stored account could not be settled; "Welcome back" stays', e);
  }
  useRestoreGate.setState({ view: 'signFirst', settling: false });
  return 'stay';
}

/** "Welcome back" has no answer from the server yet: the question once more, never during a sign-in, never two at once. */
export async function askGoneAgain(): Promise<void> {
  const { useAccount } = await import('@/store/accountStore');
  const g = useRestoreGate.getState();
  if (!g.askAgain || g.view !== 'signFirst' || !g.account || g.phoneWay || useAccount.getState().busy) return;
  useRestoreGate.setState({ askAgain: false });
  const end = await settleGone(g.account);
  // Still no answer: the next moment asks again. Not when the page is left.
  if (end === 'noanswer' && useRestoreGate.getState().account?.userId === g.account.userId) useRestoreGate.setState({ askAgain: true });
}

/**
 * Leave the restore screen. `mark`: a sign-in finished or "Use without an account" (never again on this install);
 * without it (the phone way, offline "Start a workout") the next start asks again.
 */
export function openRestoreGate(mark: boolean): void {
  if (mark) void writeRestoreMark();
  useRestoreGate.setState({ view: 'open', account: null, phoneWay: false, settling: false, askAgain: false });
}

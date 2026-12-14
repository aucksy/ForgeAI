/**
 * R-1054 part B: the restore gate's state and its real reads (design note docs/designs/R-1054.md B4). The rule itself
 * is pure, in restoreGate.ts. Native modules load only when first used (the test lane stubs them).
 */
import { Platform } from 'react-native';
import { create } from 'zustand';

import type { StoredAccount } from '@/cloud/accountMeta';

import { decideRestoreGate, RESTORE_MARK_KEY, type RestoreGateState } from './restoreGate';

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
}

export const useRestoreGate = create<RestoreGateStore>()(() => ({ view: 'open', account: null, asked: false, phoneWay: false }));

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
  if (answer.view === 'signFirst') console.log('[restore] restored data with no sign-in: sign in first');
  useRestoreGate.setState({ view: answer.view, account: answer.account });
}

/**
 * Leave the restore screen. `mark`: a sign-in finished or "Use without an account" (never again on this install);
 * without it (the phone way, offline "Start a workout") the next start asks again.
 */
export function openRestoreGate(mark: boolean): void {
  if (mark) void writeRestoreMark();
  useRestoreGate.setState({ view: 'open', account: null, phoneWay: false });
}

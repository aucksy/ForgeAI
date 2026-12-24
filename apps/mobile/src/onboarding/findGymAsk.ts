/**
 * join-one-journey A3 (F481): what the iPhone app remembers for its one "Find your gym" after a sign-in (the rule is
 * connectGym.findGymAskDue). Saved on the phone: when the page first opened by itself, so a closed app shows it again
 * for 7 days. The page removes it whenever it goes away (Skip, Back, swipe back, scan, code, "Verify later"); a join
 * and an erase remove it too. In memory: a sign-in went through in this run (the test builds' made-up sign-in stores
 * no account). Never throws.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const FIND_GYM_ASK_KEY = 'forgeai-find-gym-ask';

/** When "Find your gym" first opened by itself and was not finished; null when nothing waits. */
export async function readFindGymAsk(): Promise<number | null> {
  try {
    const at = Number(await AsyncStorage.getItem(FIND_GYM_ASK_KEY));
    return Number.isFinite(at) && at > 0 ? at : null;
  } catch (e) {
    console.warn('[find-gym] could not read the ask', e);
    return null;
  }
}

export async function saveFindGymAsk(at: number): Promise<void> {
  try {
    await AsyncStorage.setItem(FIND_GYM_ASK_KEY, String(at));
  } catch (e) {
    console.warn('[find-gym] could not save the ask', e);
  }
}

export async function clearFindGymAsk(): Promise<void> {
  try {
    await AsyncStorage.removeItem(FIND_GYM_ASK_KEY);
  } catch (e) {
    console.warn('[find-gym] could not remove the ask', e);
  }
}

let signInPassed = false;
/** SignFirst, after each sign-in that went through. */
export function noteSignInPassed(): void {
  signInPassed = true;
}
export function hasSignInPassed(): boolean {
  return signInPassed;
}

/** An erase: the next person on this phone starts with no ask and no sign-in. */
export async function forgetFindGymAsk(): Promise<void> {
  signInPassed = false;
  await clearFindGymAsk();
}

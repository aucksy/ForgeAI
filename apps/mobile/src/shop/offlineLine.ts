/**
 * B13: a tap with no internet leaves a red line on the page. The line went only with the next tap, so she read
 * "No internet" with the internet back. Each join page asks this at every change of the network: only that line goes,
 * never the words of a real refusal. PURE.
 */
import { signInFindWords } from '@/onboarding/phoneSignIn';
import { isOffline, type NetShape } from '@/onboarding/signFirst';

import { checkProblemWords } from './findGym';

const LINES: readonly string[] = [checkProblemWords('OFFLINE'), signInFindWords('OFFLINE'), "No internet. Try again when you're online."];

export function clearsOfflineLine(shown: string | null, st: NetShape | null | undefined): boolean {
  return shown !== null && LINES.includes(shown) && st != null && !isOffline(st);
}

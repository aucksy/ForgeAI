/**
 * F394 (join-one-journey 8.1; design: first-day-fixes, F394): the welcome waits for the account store to read this
 * phone (signed in or not decides the first view). A read that failed, or gave no answer in 15 s, shows a card with two
 * ways on instead of a spinner that never ends. PURE.
 */
export const ACCOUNT_WAIT_MS = 15000;

/** Is the account wait stuck? A failed read at once, a read with no answer after ACCOUNT_WAIT_MS. */
export function accountWaitStuck(i: { ready: boolean; failed: boolean; waitedMs: number }): boolean {
  return !i.ready && (i.failed || i.waitedMs >= ACCOUNT_WAIT_MS);
}

export const ACCOUNT_WAIT_WORDS = {
  title: "We couldn't open your account",
  line: 'Your phone took too long to load it. Try again, or sign in again.',
  retry: 'Try again',
  signIn: 'Sign in again',
} as const;

/** R-1291: the end of "Welcome back" could not be saved on this phone. */
export const SETUP_NOT_SAVED = {
  title: 'We could not save your setup',
  line: 'Nothing is lost. Try again.',
  retry: 'Try again',
} as const;

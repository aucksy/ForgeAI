/**
 * A screen's read, tried again before it gives up (phone test run 38144864717, part G).
 *
 * At app start the Workout tab showed "Couldn't load your routines" while a minute later the
 * same database read fine: a read can fail for a moment (the database busy with a write that
 * runs on its own connection right after launch — demo data, a restore, an import), and the
 * screen read once and then stayed on the error until the member tapped Try again.
 *
 * `readWithRetry` tries the read again after short pauses (300 ms, 1 s, 2.5 s by default) and
 * only then fails, so a passing hiccup never reaches the screen. A screen that still failed reads
 * again by itself when the app comes back to the front or something is saved
 * (`useRereadWhenFailed`).
 */

/** The pauses before each new try: four tries in all, about 3.8 s before an error shows. */
export const READ_RETRY_DELAYS_MS: readonly number[] = [300, 1000, 2500];

export interface RetryOptions {
  /** Pauses before each new try (one try more than there are pauses). */
  delays?: readonly number[];
  /** How to wait (tests pass their own). */
  wait?: (ms: number) => Promise<void>;
  /** False once nobody wants the answer (the screen closed, a newer read began): stop trying. */
  wanted?: () => boolean;
  /**
   * Told about each failure that is tried again (attempt 1 = the first failure), so a quiet retry
   * still leaves a log line (R-691). A throw in here never stops the retry.
   */
  onRetry?: (err: unknown, attempt: number) => void;
}

/**
 * The `onRetry` every screen uses (R-691 G5): a retry that is about to be tried again is the app's
 * own passing trouble, so it is LOGGED (console.log, tag [ForgeRetry]) and never reported. Only a
 * read whose every try failed goes to `reportCaught` ([ForgeErr] + a report), so the QA log scan and
 * the crash reports count real failures only. The line carries an Error's message and nothing else:
 * any other thrown value (which could hold a member's data) is logged as "not an Error".
 * (No crashReport import here: it pulls in expo-constants, which this pure module must not.)
 */
export function quietRetryLog(where: string, log: Pick<Console, 'log'> = console): (err: unknown, attempt: number) => void {
  return (err, attempt) => {
    const message = err instanceof Error ? err.message : 'not an Error';
    try {
      log.log(`[ForgeRetry] ${where}: try ${attempt} failed: ${message}`);
    } catch {
      // quiet: a log line that fails has nowhere else to go, and must never stop the retry
    }
  };
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/**
 * `read()`, tried again after each pause while it fails; the last failure is thrown. Stops early
 * (throwing the failure it has) when the answer is no longer wanted.
 */
export async function readWithRetry<T>(read: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const delays = opts.delays ?? READ_RETRY_DELAYS_MS;
  const wait = opts.wait ?? sleep;
  const wanted = opts.wanted ?? (() => true);
  for (let attempt = 0; ; attempt++) {
    try {
      return await read();
    } catch (err) {
      if (attempt >= delays.length || !wanted()) throw err;
      try {
        opts.onRetry?.(err, attempt + 1);
      } catch {
        // A log line that fails must never stop the read from being tried again.
      }
      await wait(delays[attempt]);
      if (!wanted()) throw err;
    }
  }
}

/**
 * R-634: the one way a screen records a failure it caught (docs/designs/R-634.md).
 *
 * `reportCaught('<page>/<what>', e)` writes ONE phone log line, "[ForgeErr] <where>: <message>"
 * (the error's message only, never the whole error object: database errors carry member data in
 * their "details"), and hands the failure to crashReport's switched-off sender. It never throws, so
 * it is safe inside any catch. The phone test (qa_report.py) reads "[ForgeErr]" as an error, so a
 * caught failure that is normal (a "nothing there yet" answer) is marked `// quiet: <reason>`
 * instead (the caughtGuard test reads every catch in the guarded files).
 */
import { describeError, reportCaughtFailure } from './crashReport';

export function reportCaught(where: string, error: unknown, log: Pick<Console, 'warn'> = console): void {
  try {
    log.warn(`[ForgeErr] ${where}: ${describeError(error).message}`);
  } catch {
    // quiet: a log that cannot be written has nowhere else to go
  }
  try {
    void reportCaughtFailure(where, error)?.catch(() => undefined); // quiet: makeCaughtReporter logs its own send failure
  } catch {
    // quiet: the sender must never break the screen that called it
  }
}

/** The profile read's own "no profile yet" (before demo data loads, just after Erase all data). PURE. */
export function isNoProfileYet(error: unknown): boolean {
  return error instanceof Error && /profile not found/i.test(error.message);
}

/**
 * Crash reports from the member app (#34 alerts, 28 Oct 2026; R-1139). Started once from the app's entry
 * (index.js). They go to MettleUp's own Worker (POST /api/crash on the admin site, deploy/panel/crash.js),
 * which keeps them; a daily check opens one GitHub issue per new kind. Two parts:
 * - this file: errors of our screen code. An error nothing caught (React Native's global handler; a fatal one
 *   closes the app, so the report gets a short head start before the app's own handler runs), and a screen that
 *   crashed and showed "Try again" (components/ScreenErrorBoundary logs it with console.error; that file stays
 *   as it is, the log line is read here);
 * - crashStart.ts: crashes and freezes of the phone part, read at the next start.
 *
 * A report can wait: it is saved on the phone (crashOutbox.ts) before it is sent, and it leaves the phone only
 * after the server took it or refused it for good. With no internet it goes out at a later start, for 30 days.
 *
 * No personal data: the message and a short stack, the app version, and a label such as "screen" or "app". No gym
 * code, no install id, no phone model. At most MAX_PER_RUN reports per app run, each kind once.
 * Nothing in development (Metro) builds.
 */
import Constants from 'expo-constants';

import type { CrashAnswer, CrashOutbox } from './crashOutbox';

export type { CrashAnswer } from './crashOutbox';

export const CRASH_URLS = ['https://app.mettleup.fit/api/crash', 'https://forgeai.aakashpahuja.in/api/crash'] as const;
export const MAX_PER_RUN = 5;
/** How long a fatal crash waits for its report before the app closes. */
export const FATAL_WAIT_MS = 1500;
const BOUNDARY_LOG = '[ScreenErrorBoundary] a screen crashed:';

type Handler = (error: unknown, isFatal?: boolean) => void;
export interface ErrorUtilsLike {
  getGlobalHandler(): Handler;
  setGlobalHandler(h: Handler): void;
}

/** What an unknown thrown value says. PURE. */
export function describeError(reason: unknown): { message: string; stack: string } {
  if (reason instanceof Error) return { message: `${reason.name}: ${reason.message}`, stack: reason.stack ?? '' };
  if (typeof reason === 'string') return { message: reason, stack: '' };
  try {
    // Never the whole value: a database error object carries "details" with member data in it (0.60.0
    // review). Its own message only, else just its kind.
    const m = typeof reason === 'object' && reason !== null ? (reason as { message?: unknown }).message : undefined;
    return { message: typeof m === 'string' && m ? `Non-Error: ${m.slice(0, 280)}` : `Non-Error ${Object.prototype.toString.call(reason)}`, stack: '' };
  } catch {
    return { message: String(reason), stack: '' }; // quiet: an unprintable value is described by String()
  }
}

/**
 * A path in an error text is cut: the script keeps only its name, and a path inside the app folder starts after that
 * folder, so the same error reads the same on each phone. PURE.
 */
function shortPaths(text: string): string {
  return text
    .replace(/[^\s()@'"]*\/(?=main\.jsbundle)/g, '')
    .replace(/[^\s()@'"]*\/Application\/[0-9A-F]{8}(?:-[0-9A-F]{4}){3}-[0-9A-F]{12}\/?/gi, '');
}

/** The report's body. PURE. */
export function crashBody(message: string, stack: string, app: string, screen: string, fatal: boolean): string {
  return JSON.stringify({ source: 'member', message: shortPaths(message).slice(0, 300), stack: shortPaths(stack).slice(0, 1500), app, screen, fatal });
}

export type Send = (body: string) => Promise<unknown>;

/** A reporter with its own limits (one per app run). Returns the send's promise, or null when skipped. */
export function makeReporter(send: Send, app: string, max = MAX_PER_RUN) {
  const sent = new Set<string>();
  return (error: unknown, screen: string, fatal: boolean, extraStack = ''): Promise<unknown> | null => {
    const d = describeError(error);
    const key = d.message.slice(0, 200);
    if (!key || sent.size >= max || sent.has(key)) return null;
    sent.add(key);
    const stack = [d.stack, extraStack].filter(Boolean).join('\n');
    return send(crashBody(d.message, stack, app, screen, fatal)).catch((e: unknown) => console.warn('[crash] could not send a crash report', e));
  };
}

/**
 * R-634: caught failures (lib/reportCaught). Built and tested, but SWITCHED OFF: the privacy notice
 * says crash reports are sent "when the app crashes", and a caught failure is not a crash. Turning
 * this on waits for the owner's yes to a new notice line (card R-634, G7 waiting list).
 */
export const CAUGHT_REPORTS_SEND = false;

/** The error's kind only (its type name), never its text. PURE. */
export function errorKind(reason: unknown): string {
  if (reason instanceof Error) return (reason.name || 'Error').slice(0, 60);
  if (reason === null) return 'null';
  return typeof reason;
}

/** A place name the server keeps whole (it strips everything outside [A-Za-z0-9/_().-]). PURE. */
export function caughtScreen(where: string): string {
  const clean = where.replace(/[^A-Za-z0-9/_.-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return `caught/${clean || 'unknown'}`.slice(0, 80);
}

/**
 * A caught-failure reporter with its OWN per-run limit, so caught failures never use up the room a
 * real crash needs. The body carries where it happened and the error's kind, never its message.
 */
export function makeCaughtReporter(send: Send, app: string, max = MAX_PER_RUN) {
  const sent = new Set<string>();
  return (where: string, error: unknown): Promise<unknown> | null => {
    const screen = caughtScreen(where);
    const kind = errorKind(error);
    const key = `${screen} ${kind}`;
    if (sent.size >= max || sent.has(key)) return null;
    sent.add(key);
    return send(crashBody(`caught: ${kind}`, '', app, screen, false)).catch((e: unknown) => console.warn('[crash] could not send a caught-failure report', e));
  };
}

let caughtReporter: ReturnType<typeof makeCaughtReporter> | null = null;

/** Hands one caught failure to MettleUp, when switched on and not a development build. */
export function reportCaughtFailure(where: string, error: unknown): Promise<unknown> | null {
  if (!CAUGHT_REPORTS_SEND || (typeof __DEV__ !== 'undefined' && __DEV__)) return null;
  if (!caughtReporter) caughtReporter = makeCaughtReporter((b) => postCrash(b), Constants.expoConfig?.version ?? '');
  return caughtReporter(where, error);
}

/**
 * One report to the first address that answers (the old address stays, like Send feedback). What the answer means
 * for the copy on the phone: 'sent' (2xx), 'refused' (400 and 413: this report can never pass), 'keep' (all else: a
 * later try can pass, for example after a 403 of a guard in front of the server).
 */
export async function sendCrash(body: string, post: typeof fetch = fetch): Promise<CrashAnswer> {
  for (const url of CRASH_URLS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await post(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: ctrl.signal });
      if (res.status >= 200 && res.status < 300) return 'sent';
      if (res.status === 400 || res.status === 413) return 'refused';
      console.warn('[crash] report address answered', res.status, url);
      if (res.status !== 404 && res.status < 500) return 'keep';
    } catch (e) {
      console.warn('[crash] report address gave no answer', url, e);
    } finally {
      clearTimeout(timer);
    }
  }
  return 'keep';
}

/** POST to the first address that answers (the old address stays, like Send feedback). */
export async function postCrash(body: string, post: typeof fetch = fetch): Promise<void> {
  await sendCrash(body, post);
}

let phoneOutbox: CrashOutbox | null = null;

/** crashStart.ts gives the reporter its file. Until then a report is only sent. */
export function useCrashOutbox(outbox: CrashOutbox | null): void {
  phoneOutbox = outbox;
}

/** Save the report on the phone first (before anything can end the app), then send it once. */
export async function sendKept(body: string, send: (body: string) => Promise<CrashAnswer> = sendCrash): Promise<void> {
  const outbox = phoneOutbox;
  if (!outbox) {
    await send(body);
    return;
  }
  await outbox.deliver(outbox.add(body).key, body, send);
}

/**
 * Hooks the global handler and the screen-crash log line. Returns false when it did nothing
 * (development, or no ErrorUtils). Every hook calls what was there before, unchanged.
 */
export function installCrashReports(opts: { errorUtils?: ErrorUtilsLike; dev?: boolean; send?: Send; app?: string; log?: Pick<Console, 'error'> } = {}): boolean {
  const g = globalThis as { ErrorUtils?: ErrorUtilsLike };
  const errorUtils = opts.errorUtils ?? g.ErrorUtils;
  const dev = opts.dev ?? (typeof __DEV__ !== 'undefined' && __DEV__);
  if (dev || !errorUtils) return false;
  const report = makeReporter(opts.send ?? ((b) => sendKept(b)), opts.app ?? Constants.expoConfig?.version ?? '');

  const before = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error, isFatal) => {
    const pending = report(error, 'app', isFatal === true);
    if (!isFatal || !pending) {
      before(error, isFatal);
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      before(error, isFatal);
    };
    setTimeout(finish, FATAL_WAIT_MS);
    // The report's own failure is logged in makeReporter; either way the app's handler runs.
    pending.then(finish, finish).catch((e: unknown) => console.warn('[crash] the app crash handler failed', e));
  });

  const log = opts.log ?? console;
  const original = log.error.bind(log);
  log.error = (...args: unknown[]) => {
    original(...args);
    if (args[0] === BOUNDARY_LOG) {
      report(args[1], 'screen', false, typeof args[2] === 'string' ? args[2] : '')?.catch((e: unknown) => console.warn('[crash] screen crash not sent', e));
    }
  };
  return true;
}

installCrashReports();

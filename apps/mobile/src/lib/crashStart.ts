/**
 * What the crash reporter does at each start of the app (R-1139, design D7). index.js loads it right after
 * crashReport.ts, before the theme and every screen; neither file may import a theme file.
 *
 * 1. The reporter gets its file on the phone. 2. What waits there goes out at once: an app that crashes at every
 * start still gets its try first. 3. The app listens for a crash report that Apple gives later. 4. The crashes of
 * the phone part are read, saved, and sent too.
 *
 * Nothing waits for these steps, and none of them can stop the app: each one catches and logs its own failure.
 * Nothing in development (Metro) builds.
 */
import { File, Paths } from 'expo-file-system';

import { reportFromNative } from './crashNative';
import { makeOutbox, sendWaiting, type CrashSend, type CrashStore } from './crashOutbox';
import { sendCrash, useCrashOutbox } from './crashReport';

/** The phone part (modules/forge-crash). */
export interface NativeCrash {
  /** One JSON line for each crash that is not saved yet. The same lines come again until done(). */
  collect(): Promise<string[]>;
  done(): Promise<unknown>;
  /** iPhone only: Apple gave a report after the start. */
  addListener?(event: 'onCrash', cb: () => void): unknown;
}

/** The app's cache folder. All calls are synchronous, and may throw (the outbox catches and logs). */
export const phoneStore: CrashStore = {
  read(name) {
    const file = new File(Paths.cache, name);
    return file.exists ? file.textSync() : null;
  },
  write(name, text) {
    const file = new File(Paths.cache, name);
    if (!file.exists) file.create();
    file.write(text);
  },
  move(from, to) {
    new File(Paths.cache, from).moveSync(new File(Paths.cache, to), { overwrite: true });
  },
};

function phonePart(): NativeCrash | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const core = require('expo-modules-core') as { requireOptionalNativeModule: (n: string) => unknown };
    return (core.requireOptionalNativeModule('ForgeCrash') as NativeCrash | null) ?? null;
  } catch (e) {
    console.warn('[crash] the phone part could not be loaded', e);
    return null;
  }
}

export interface CrashStartOptions {
  dev?: boolean;
  store?: CrashStore;
  /** null = a build without the phone part (an old build, web). */
  native?: NativeCrash | null;
  send?: CrashSend;
  now?: () => number;
}

/** Runs the steps. The promise ends when they are done (only the tests wait for it); it never fails. */
export async function startCrashReports(opts: CrashStartOptions = {}): Promise<void> {
  if (opts.dev ?? (typeof __DEV__ !== 'undefined' && __DEV__)) return;
  const send = opts.send ?? ((body: string) => sendCrash(body));
  const outbox = makeOutbox(opts.store ?? phoneStore, opts.now);
  useCrashOutbox(outbox);
  const sendNow = (): Promise<void> =>
    sendWaiting(outbox, send).catch((e: unknown) => console.warn('[crash] the waiting reports were not sent', e));
  const first = sendNow();

  const native = opts.native === undefined ? phonePart() : opts.native;
  if (!native) return first;

  const collectOnce = async (): Promise<void> => {
    const lines = await native.collect();
    if (lines.length === 0) return;
    let saved = true;
    for (const line of lines) {
      const report = reportFromNative(line);
      if (report && !outbox.add(report.body, report.at).saved) saved = false;
    }
    // Not saved (a full phone): the phone part keeps the lines, and the next start tries again.
    if (saved) await native.done();
    await first;
    await sendNow();
  };

  // One read at a time. A report that comes during a read makes one more read after it.
  let running = false;
  let again = false;
  const collect = async (): Promise<void> => {
    again = true;
    if (running) return;
    running = true;
    while (again) {
      again = false;
      try {
        await collectOnce();
      } catch (e) {
        console.warn('[crash] the crashes of the phone part were not read', e);
      }
    }
    running = false;
  };

  try {
    // Before the first read, so that no report of Apple falls between the two.
    native.addListener?.('onCrash', () => void collect());
  } catch (e) {
    console.warn('[crash] not listening for later crash reports', e);
  }
  await collect();
  await first;
}

void startCrashReports();

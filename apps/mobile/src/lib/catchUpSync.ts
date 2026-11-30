/**
 * R-764 (D-46) row 8: the Android catch-up job (catchUpTask.ts, run by catchUpRun.ts) is registered only while it
 * has something to catch up: a help rating waiting in the outbox, or a question to the MettleUp team from the last
 * 30 days still open for a reply. Off otherwise, so it never wakes the phone for nothing.
 * No background job on an iPhone (docs/ios/PARITY.yaml "reminders-and-gym-notices"). Never throws.
 */

export const CATCH_UP_TASK = 'mettleup-catch-up';
/**
 * About this often (minutes); Android decides the real time. Android runs every background task of the app in one
 * worker at the interval registered last, so this matches the gym notice job (NOTICE_TASK_MINUTES, 15) and never
 * slows the gym notices down.
 */
export const CATCH_UP_MINUTES = 15;
/** The outbox kinds the job sends (needs only the internet; Health Connect and the database wait for the app). */
export const CATCH_UP_KINDS: readonly string[] = ['help-rating'];

/** Wanted while there is something to catch up, on Android only. PURE. */
export function catchUpWanted(s: { os: string; waiting: number; askable: number }): boolean {
  return s.os === 'android' && (s.waiting > 0 || s.askable > 0);
}

let chain: Promise<unknown> = Promise.resolve();

/** Register or unregister the job to match the phone now. Never rejects. */
export function syncCatchUp(): Promise<void> {
  const run = chain.then(async () => {
    const { Platform } = await import('react-native');
    if (Platform.OS !== 'android') return;
    const { readOutbox } = await import('./outbox');
    const waiting = (await readOutbox()).filter((x) => CATCH_UP_KINDS.includes(x.kind)).length;
    const { useHelpHistory } = await import('./helpHistoryStore');
    const { keysToAsk, OPEN_MS } = await import('./helpHistory');
    await useHelpHistory.getState().load();
    const askable = keysToAsk(useHelpHistory.getState().items, Date.now() - OPEN_MS).length;
    const BackgroundTask = await import('expo-background-task');
    // The entry file (index.js) loads catchUpTask; asking for it here makes sure it is defined.
    await import('./catchUpTask');
    const TaskManager = await import('expo-task-manager');
    const on = await TaskManager.isTaskRegisteredAsync(CATCH_UP_TASK);
    const wanted = catchUpWanted({ os: Platform.OS, waiting, askable });
    // Asked after every outbox try: only a change touches Android's job list.
    if (wanted && !on) await BackgroundTask.registerTaskAsync(CATCH_UP_TASK, { minimumInterval: CATCH_UP_MINUTES });
    else if (!wanted && on) await BackgroundTask.unregisterTaskAsync(CATCH_UP_TASK);
  });
  chain = run.catch(() => undefined);
  return run.catch((e: unknown) => console.warn('[ForgeErr] catch-up job: registering', e));
}

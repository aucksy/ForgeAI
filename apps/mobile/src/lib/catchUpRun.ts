/**
 * R-764 (D-46) row 8: the Android catch-up job's work (catchUpTask.ts runs it, about every 30 minutes, only while
 * catchUpSync.ts wants it):
 *  1. open the database (Android may start the app for the job alone, with nothing open yet);
 *  2. send the help ratings waiting in the outbox;
 *  3. ask the MettleUp team's help box for replies to questions from the last 30 days, and pop up the new ones
 *     (the same check the app makes when it opens);
 *  4. register or unregister the job again to match what is left.
 * With the app on screen it does nothing: the app makes the same checks itself.
 * true = done, false = something failed (Android tries again). Never throws.
 */
import { AppState } from 'react-native';

import { CATCH_UP_KINDS, syncCatchUp } from './catchUpSync';

export async function runCatchUp(): Promise<boolean> {
  try {
    if (AppState.currentState === 'active') return true;
    const { initDb } = await import('@/db');
    await initDb();
    const { registerOutboxSenders } = await import('./outboxSenders');
    registerOutboxSenders();
    const { drainOutbox } = await import('./outbox');
    await drainOutbox({ kinds: CATCH_UP_KINDS });
    const { checkHelpReplies } = await import('./helpHistoryStore');
    const { senderId } = await import('./feedback');
    await checkHelpReplies({
      sender: senderId,
      alert: async (count) => {
        const { showHelpReplyAlert } = await import('./helpReplyAlert');
        await showHelpReplyAlert(count);
      },
    }, true);
    await syncCatchUp();
    return true;
  } catch (e) {
    console.warn('[ForgeErr] catch-up job: the run', e);
    return false;
  }
}

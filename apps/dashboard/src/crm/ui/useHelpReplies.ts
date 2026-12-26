/**
 * R-1320: the bell's view of "Your questions": the MettleUp team's replies that this person has not read yet. While
 * somebody is signed in it asks the server (logic/feedback.ts syncHelp) when the panel opens, when the tab comes to the
 * front, every HQ_POLL_MS and with the top bar's Refresh. A gym without sign-in and the demo gym (`forgeKey` '') ask
 * nothing and get no line. Used by the bell only (WhatsNew.tsx).
 */
import { useEffect, useState } from 'react';

import { HELP_CHANGED_EVENT, readHistory, syncHelp } from '../logic/feedback';
import { replyRows, type HelpQuestion } from '../logic/helpHistory';
import { HQ_POLL_MS } from '../logic/hqNews';
import { onPanelRefresh } from '../logic/panelRefresh';
import { startVisiblePoll } from '../logic/visiblePoll';

const NONE: HelpQuestion[] = [];

/** "Read the reply" in the bell: the question (its key) that "Help and feedback" opens at. */
let wanted = '';
export const openAtReply = (key: string): void => {
  wanted = key;
};
/** The question to open at ('' when the page was opened another way); one time only. */
export function takeWantedReply(): string {
  const key = wanted;
  wanted = '';
  return key;
}

/** The unread replies, the newest first (at most BELL_REPLIES). */
export function useHelpReplies(forgeKey: string): HelpQuestion[] {
  // With the key it was read for: after a sign-out or a branch switch the old rows are not drawn, not even once.
  const [shown, setShown] = useState<{ key: string; rows: HelpQuestion[] }>({ key: '', rows: NONE });
  useEffect(() => {
    if (!forgeKey) return undefined;
    let live = true;
    // Only reads the saved list, never the server: a saved change calls it again (HELP_CHANGED_EVENT), so no loop.
    const show = () => {
      if (!live) return;
      const rows = replyRows(readHistory());
      // Only a real change redraws (the bell may be open).
      setShown((was) => (was.key === forgeKey && JSON.stringify(was.rows) === JSON.stringify(rows) ? was : { key: forgeKey, rows }));
    };
    const load = async () => {
      await syncHelp(forgeKey);
      show(); // also when nothing was saved here: another tab may have saved it, and then no event comes
    };
    show();
    window.addEventListener(HELP_CHANGED_EVENT, show);
    const stop = startVisiblePoll(load, HQ_POLL_MS);
    const leave = onPanelRefresh(load);
    return () => {
      live = false;
      window.removeEventListener(HELP_CHANGED_EVENT, show);
      stop();
      leave();
    };
  }, [forgeKey]);
  return forgeKey && shown.key === forgeKey ? shown.rows : NONE;
}

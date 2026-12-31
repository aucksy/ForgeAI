/**
 * F153 Gym feed: the one switch, for all its places (the card in Feed and at the ranking, "Gym feed settings", "What my gym can
 * see"). They all read `useFeedNow`, so they show the same state at the same moment.
 *
 *  - On stands only after the server said yes. New terms that wait come first: their page opens, the switch stays off, and
 *    nothing is sent. After the yes to the terms the member taps the switch again.
 *  - Off is at once on this phone. Without internet the server hears it later, and the member reads that.
 *  - After each answer the feed is asked again: the count, a plan that ended meanwhile, a yes that got lost on its way back.
 */
import { TERMS_AGREED_VERSION } from '../joinTerms';
import { termsPaused, under18Held } from '../termsReask';
import { askAfresh, freshPreview, setSwitch, switchBusy } from './feedLive';
import { useFeedNow } from './feedNow';
import { useFeedStore } from './feedStore';
import { feedSync } from './feedSync';

/** May the switch go on? `asked` = the page of the new terms opened. */
async function termsFirst(): Promise<'agreed' | 'asked' | 'unknown'> {
  if (!termsPaused()) return 'agreed';
  // The check of the app: it waits for one that runs (the start of the app), and opens the page when the member must agree.
  const [{ recheckTermsOnReturn }, { termsPageUp }] = await Promise.all([import('../termsTickRun'), import('../termsFirst')]);
  await recheckTermsOnReturn();
  if (!termsPaused()) return 'agreed';
  return termsPageUp() ? 'asked' : 'unknown';
}

async function bio(): Promise<string | null> {
  try {
    const { getProfileExtras } = await import('@/tracker/db/profileExtras');
    return (await getProfileExtras()).bio;
  } catch (e) {
    // It never stops the switch.
    console.warn('[feed] the bio was not read', e);
    return null;
  }
}

async function turnOn(): Promise<'on' | 'asked' | 'failed'> {
  const terms = await termsFirst();
  if (terms !== 'agreed') return terms === 'asked' ? 'asked' : 'failed';
  if (under18Held()) return 'failed';
  const [preview, line] = await Promise.all([freshPreview(), bio()]);
  // A question that is still out was asked before this: its "off" must not come over the yes.
  useFeedStore.setState((s) => ({ epoch: s.epoch + 1 }));
  // The photo comes with task 2.11.
  return (await feedSync.turnOn({ terms: TERMS_AGREED_VERSION, photo: null, line, post: preview?.id ?? null })) === 'on' ? 'on' : 'failed';
}

/** A tap on the switch while it is off. Never throws. */
export async function turnFeedOn(): Promise<void> {
  if (useFeedNow.getState().sample || switchBusy()) return;
  setSwitch({ busy: true, switchFailed: false, fault: null });
  const { gymId } = useFeedStore.getState();
  let end: 'on' | 'asked' | 'failed' = 'failed';
  try {
    end = await turnOn();
  } catch (e) {
    console.warn('[feed] the switch did not go on', e);
  }
  // Another gym was joined meanwhile: its card says nothing about this try.
  const here = useFeedStore.getState().gymId === gymId;
  setSwitch({ busy: false, switchFailed: here && end === 'failed', ...(end === 'on' ? { fault: null } : {}) });
  if (here && end !== 'asked') await askAfresh(end === 'failed');
}

/** "Stop sharing" was confirmed. Never throws. */
export async function turnFeedOff(): Promise<void> {
  if (useFeedNow.getState().sample) {
    useFeedNow.setState((s) => {
      if (s.view?.kind !== 'on') return s;
      const { gym, count, me } = s.view.list;
      return { persons: {}, rank: undefined, ranking: null, view: { kind: 'off', gym, count: Math.max(0, count - 1), preview: null, photo: s.faces[String(me.person)] ?? null, busy: false, failed: false } };
    });
    return;
  }
  try {
    setSwitch({ switchFailed: false, offNote: 'none' });
    const end = await feedSync.turnOff();
    if (end === 'waits') setSwitch({ offNote: 'show' });
    void freshPreview();
    if (end === 'off') await askAfresh(true);
  } catch (e) {
    console.warn('[feed] the switch did not go off', e);
  }
}

/** "Got it" under "Your posts will be deleted as soon as your phone is online.": the switch stands there again. */
export function offNoteRead(): void {
  setSwitch({ offNote: 'read' });
}

/**
 * F153 Gym feed: the one switch, for all its places (the card in Feed and at the ranking, "Gym feed settings", "What my gym can
 * see"). They all read `useFeedNow`, so they show the same state at the same moment.
 *
 *  - On stands only after the server said yes. With the yes goes the version of the papers that the line under the switch names
 *    (`ShareTerms`). Terms for all members that still wait come first: their page opens, the switch stays off, and nothing is
 *    sent. After the yes to them the member taps the switch again.
 *  - Off is at once on this phone. Without internet the server hears it later, and the member reads that.
 *  - After each answer the feed is asked again: the count, a plan that ended meanwhile, a yes that got lost on its way back.
 */
import { FEED_TERMS_VERSION } from '../joinTerms';
import { termsPaused, under18Held } from '../termsReask';
import { askAfresh, freshPreview, setSwitch, switchBusy } from './feedLive';
import { useFeedNow } from './feedNow';
import { useFeedStore } from './feedStore';
import { feedSync, ownCard, smallPhoto } from './feedSync';

/** May the switch go on? `asked` = the page of the new terms opened. */
async function termsFirst(): Promise<'agreed' | 'asked' | 'unknown'> {
  if (!termsPaused()) return 'agreed';
  // The check of the app: it waits for one that runs (the start of the app), and opens the page when the member must agree.
  const [{ recheckTermsOnReturn }, { termsPageUp }] = await Promise.all([import('../termsTickRun'), import('../termsFirst')]);
  await recheckTermsOnReturn();
  if (!termsPaused()) return 'agreed';
  return termsPageUp() ? 'asked' : 'unknown';
}

/** The bio, and the small picture when the photo may show. They never stop the switch. */
async function card(show: boolean): Promise<{ photo: string | null; line: string | null }> {
  try {
    const { photoUri, bio } = await ownCard();
    return { photo: show && photoUri ? await smallPhoto(photoUri) : null, line: bio };
  } catch (e) {
    console.warn('[feed] the photo and the bio were not read', e);
    return { photo: null, line: null };
  }
}

async function turnOn(show: boolean): Promise<'on' | 'asked' | 'failed'> {
  const terms = await termsFirst();
  if (terms !== 'agreed') return terms === 'asked' ? 'asked' : 'failed';
  if (under18Held()) return 'failed';
  const preview = await freshPreview();
  const own = await card(show);
  // A question that is still out was asked before this: its "off" must not come over the yes.
  useFeedStore.setState((s) => ({ epoch: s.epoch + 1 }));
  return (await feedSync.turnOn({ terms: FEED_TERMS_VERSION, ...own, show, post: preview?.id ?? null })) === 'on' ? 'on' : 'failed';
}

/**
 * A tap on the switch while it is off. `withPhoto`: "Show my photo" of the card; a place without that switch says nothing, and
 * then a "no" from before stands. Never throws.
 */
export async function turnFeedOn(withPhoto?: boolean): Promise<void> {
  if (useFeedNow.getState().sample || switchBusy()) return;
  setSwitch({ busy: true, switchFailed: false, fault: null });
  const { gymId, self } = useFeedStore.getState();
  let end: 'on' | 'asked' | 'failed' = 'failed';
  try {
    end = await turnOn(withPhoto ?? self.show !== false);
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

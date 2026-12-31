/**
 * F153 Gym feed: the feed of this phone (feedStore.ts) put before the screens (feedNow.ts), and the questions to the server
 * (design D2.3). The only file that fills `useFeedNow` in a member's app; made-up answers of a test build (`sample`) stay.
 *
 *  - Feed opens or comes back: one question when the newest answer is over 5 minutes old, the call before it failed, or the
 *    member's own numbers are not those of that answer. A pull and "Try again" always ask. Nothing is asked in the background.
 *  - A failed call never empties the list. Posts whose answer is over 3 days old do not show.
 *  - The own numbers go only while the member shares and the terms do not wait.
 *  - No gym, made-up workouts, under 18, a gym without the feed: no view, so no tab.
 */
import { beginGymJob, GymJobStopped } from '../gymJob';
import { useGymShop } from '../gymStore';
import { termsPaused, under18Held } from '../termsReask';
import { feedAskFrom, likedByMe, withLike, withLikes } from './feedAnswer';
import { apiFeed, type FeedCall, type FeedQuestion } from './feedApi';
import { feedFaces } from './feedFaces';
import { findPost, useFeedNow } from './feedNow';
import type { FeedView } from './FeedPart';
import { addNotices, feedForGym, feedStoreReady, takeAnswer, takeOlder, useFeedStore, type FeedStore } from './feedStore';
import { feedGym, feedIsDemo, feedSync } from './feedSync';
import type { FeedAnswer, FeedOnAnswer, FeedPersonAnswer, FeedPost } from './feedTypes';
import type { OwnNumbers } from './ranking';
import { readOwnNumbers } from './rankingOwn';

/** An answer is new for this long. */
export const FEED_FRESH_MS = 5 * 60_000;
/** Older posts do not show: gym mates may have deleted them since. */
export const FEED_KEPT_MS = 3 * 86_400_000;
/** The same question again while photos are missing. */
const PHOTO_CALLS = 3;

export type FeedFault = 'offline' | 'failed';
interface Live {
  /** A gym is joined and the workouts are the member's own. */
  may: boolean;
  /** A first page is on its way. */
  asking: boolean;
  /** Why the newest question got no answer. */
  fault: FeedFault | null;
  /** Under the final post: the older page. */
  below: 'loading' | FeedFault | null;
  faces: Readonly<Record<string, string>>;
}
const NOTHING: Live = { may: false, asking: false, fault: null, below: null, faces: {} };
let live = NOTHING;
const S = (): FeedStore => useFeedStore.getState();
const made = (): boolean => useFeedNow.getState().sample;
/** `at` is at most `ms` ago. A clock that was put back makes an answer old. */
const within = (at: number, ms: number, now: number): boolean => now >= at && now - at < ms;

/** What the part Feed shows. PURE. */
export function feedViewOf(s: FeedStore, x: Pick<Live, 'asking' | 'fault' | 'below'>, now: number): FeedView {
  if (s.state === 'on' && s.list && s.answerAt != null && within(s.answerAt, FEED_KEPT_MS, now)) {
    const list = withLikes(s.older ?? s.list, s.likes);
    return { kind: 'on', list, notices: s.notices, offlineAt: x.fault === 'offline' ? s.answerAt : null, failed: x.fault === 'failed', below: x.below };
  }
  // The preview, the photo and the switch at work come with task 2.10.
  if (s.state === 'off') return { kind: 'off', gym: s.gym ?? 'your gym', count: s.count, preview: null, photo: null, busy: false, failed: false };
  if (s.state != null && s.state !== 'on') return { kind: 'closed', state: s.state, wasOn: s.on === true };
  return { kind: x.fault && !x.asking ? x.fault : 'loading' };
}

function show(): void {
  if (made()) return;
  const s = S();
  const link = useGymShop.getState().link;
  const here = live.may && link != null && !under18Held();
  // Another gym was joined a moment ago: nothing of the gym before shows.
  const view = !here ? null : s.gymId === link.gymId ? feedViewOf(s, live, Date.now()) : ({ kind: 'loading' } as const);
  const on = view?.kind === 'on';
  useFeedNow.setState((n) => ({
    view,
    me: on ? view.list.me : null,
    persons: on ? n.persons : {},
    faces: live.faces,
    visited: s.visited,
    // Asked without the own numbers (terms wait, a new phone): the server's "no place" says nothing.
    rank: on && s.ownSent ? s.rank : undefined,
  }));
}
function set(next: Partial<Live>): void {
  live = { ...live, ...next };
  show();
}
useFeedStore.subscribe(show);
useGymShop.subscribe(show);

/** The gym that the feed may ask, with the feed of this gym on the phone; null = none. The screens get what the phone has. */
async function look(): Promise<{ key: string } | null> {
  await feedStoreReady();
  const gym = await feedGym();
  const may = gym != null && !(await feedIsDemo());
  if (gym && may && S().gymId !== gym.gymId) {
    live = NOTHING;
    await feedForGym(gym.gymId);
  }
  await feedFaces.held();
  set({ may, faces: feedFaces.uris() });
  return gym && may && !under18Held() && S().gymId === gym.gymId ? { key: gym.key } : null;
}

/** The kept feed on the screens; no call. Never throws. */
export async function showFeed(): Promise<void> {
  try {
    if (!made()) await look();
  } catch (e) {
    console.warn('[feed] the kept feed was not read', e);
  }
}

/** The own numbers for a question; null = they may not go, or cannot be read. */
async function ownToSend(): Promise<OwnNumbers | null> {
  if (S().on !== true || termsPaused()) return null;
  try {
    return await readOwnNumbers();
  } catch (e) {
    console.warn('[feed] the own numbers were not read', e);
    return null;
  }
}
const sameOwn = (a: OwnNumbers, b: OwnNumbers | null): boolean => b != null && a.w === b.w && a.kg === b.kg;

const faultOf = (r: Extract<FeedCall<unknown>, { ok: false }>): FeedFault => (r.why === 'offline' ? 'offline' : 'failed');

/** Runs one piece of work with the server; a phone, a sign-in or a gym that changed meanwhile ends it without a word. */
async function job(fn: () => Promise<void>, failed: () => void): Promise<void> {
  try {
    await fn();
  } catch (e) {
    if (!(e instanceof GymJobStopped)) {
      console.warn('[feed] the feed was not read', e);
      failed();
    }
  }
}

/** The rest of the photos of an answer. The list on the screen stays as it is. */
async function restOfPhotos(key: string, still: () => Promise<void>, epoch: number, a: FeedOnAnswer, question: () => FeedQuestion): Promise<void> {
  let more = a.morePhotos;
  for (let i = 0; i < PHOTO_CALLS && more; i += 1) {
    const r = await apiFeed(key, { ...question(), faces: feedAskFrom(null, await feedFaces.held()).faces });
    await still();
    if (!r.ok || r.data.state !== 'on' || S().epoch !== epoch) return;
    // The server tells a removed post one time, in whichever answer comes first.
    addNotices(r.data.notice);
    await feedFaces.save(r.data.photos);
    set({ faces: feedFaces.uris() });
    more = r.data.morePhotos;
  }
}

async function ask(always: boolean): Promise<void> {
  const gym = await look();
  if (!gym) return;
  // The server must hear of the switch-off first; until then no answer counts.
  if (S().offWaiting) {
    await feedSync.wake();
    if (S().offWaiting) return;
  }
  const still = beginGymJob(gym.key);
  // A second time only when the first answer said that the member shares: now the own numbers may go.
  for (let i = 0; i < 2; i += 1) {
    const own = await ownToSend();
    const s = S();
    const asked = Date.now();
    const known = !live.fault && s.answerAt != null && within(s.answerAt, FEED_FRESH_MS, asked) && (own == null || sameOwn(own, s.ownSent));
    if (known && !(always && i === 0)) return;
    set({ asking: true });
    const question = (): FeedQuestion => ({ ...feedAskFrom(S().list, []), ...(own ? { own } : {}) });
    const r = await apiFeed(gym.key, { ...question(), faces: feedAskFrom(null, await feedFaces.held()).faces });
    await still();
    if (!r.ok && r.why !== 'missing') return set({ asking: false, fault: faultOf(r) });
    // A server without the feed: as a gym that switched it off, so no tab, also at the next start.
    const a: FeedAnswer = r.ok ? r.data : { state: 'gym_off', gym: s.gym ?? '' };
    const taken = await takeAnswer(a, s.epoch, { at: Date.now(), asked, own });
    set({ asking: false, fault: null, below: null, faces: feedFaces.uris() });
    if (!taken || a.state !== 'on') return;
    void job(() => restOfPhotos(gym.key, still, s.epoch, a, question), () => undefined);
  }
}

let running: Promise<void> | null = null;
/** Feed opens or comes back (`always` false), a pull or "Try again" (true). One at a time; who comes meanwhile waits for it. */
export function askFeed(always: boolean): Promise<void> {
  if (made()) return Promise.resolve();
  running ??= job(() => ask(always), () => set({ fault: 'failed' })).finally(() => {
    running = null;
    if (live.asking) set({ asking: false });
  });
  return running;
}

/** The 40 posts under the final one. */
export async function olderFeed(): Promise<void> {
  const have = S().older ?? S().list;
  if (made() || live.below === 'loading' || S().state !== 'on' || !have?.more) return;
  set({ below: 'loading' });
  await job(
    async () => {
      const gym = await look();
      if (!gym) return;
      const still = beginGymJob(gym.key);
      const { epoch, answerAt } = S();
      const before = feedAskFrom(have, await feedFaces.held(), true);
      const r = await apiFeed(gym.key, before);
      await still();
      // A fresh first page came meanwhile: this one does not follow its final post.
      if (S().epoch !== epoch || S().answerAt !== answerAt) return;
      if (!r.ok) return set({ below: faultOf(r) });
      const a = r.data;
      if (a.state !== 'on') {
        await takeAnswer(a, epoch, { at: Date.now() });
        return;
      }
      takeOlder(a, epoch);
      await feedFaces.tidy(a.people);
      if (S().epoch === epoch) await feedFaces.save(a.photos);
      set({ below: null, faces: feedFaces.uris() });
      void job(() => restOfPhotos(gym.key, still, epoch, a, () => ({ ...before, posts: a.list.map((p): [number, number] => [p.id, p.v]) })), () => undefined);
    },
    () => set({ below: 'failed' }),
  );
  if (live.below === 'loading') set({ below: null });
}

/** The part Feed is closed: the older pages go. */
export function closeOlder(): void {
  if (S().older) useFeedStore.setState({ older: null });
  if (live.below) set({ below: null });
}

/** "Got it" on the line about a removed post. */
export function noticeRead(n: number): void {
  if (!made()) useFeedStore.setState((s) => ({ notices: s.notices.filter((_, i) => i !== n) }));
}

/** The member saw Feed: no dot any more, also after the next start. */
export function feedVisited(): void {
  if (made()) useFeedNow.setState({ visited: true });
  else if (!S().visited) useFeedStore.setState({ visited: true });
}

const personLiked = (a: FeedPersonAnswer, id: number, me: number, on: boolean): FeedPersonAnswer => (a.state === 'on' ? { ...a, list: a.list.map((r) => (r.id === id ? withLike(r, me, on) : r)) } : a);

/** A tap on the thumbs up: on every page at once, and at the server after the final tap. */
export function turnLike(post: Pick<FeedPost, 'id'>): void {
  const now = useFeedNow.getState();
  const shown = findPost(now, post.id);
  const me = now.me?.person;
  if (me == null || !shown) return;
  const on = !likedByMe(shown, { person: me });
  useFeedNow.setState((s) => ({
    view: s.view?.kind === 'on' ? { ...s.view, list: withLikes(s.view.list, { [String(post.id)]: on }) } : s.view,
    persons: Object.fromEntries(Object.entries(s.persons).map(([k, a]) => [k, personLiked(a, post.id, me, on)])),
  }));
  if (!made()) feedSync.like(post.id, on);
}

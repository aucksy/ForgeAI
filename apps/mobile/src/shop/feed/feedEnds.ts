/**
 * F153 Gym feed: one own workout and the feed: when gym mates see it, "Hide" and "Share" (design D2.5). For the finished
 * workout, the menu of a workout, and the menu of an own post. Nothing here waits for the server or stops a page.
 */
import { useEffect, useState } from 'react';

import { askConfirm } from '@/components/ui/confirmStore';
import { getDb } from '@/db';
import { addDays, toISO } from '@/lib/date';

import { useGymShop } from '../gymStore';
import { under18Held } from '../termsReask';
import { feedShowAt } from './feedAnswer';
import { useFeedNow } from './feedNow';
import { useFeedStore } from './feedStore';
import { feedItemFrom } from './feedText';
import type { FeedList, FeedPost } from './feedTypes';
import { FEED_WORDS } from './feedWords';

/** An older workout without a post has no row in its menu. */
const ROW_DAYS = 7;
const S = () => useFeedStore.getState();
const serverNow = (): number => Date.now() + S().clock;
const warn = (what: string) => (e: unknown): null => {
  console.warn(`[feed] ${what}`, e);
  return null;
};

// ------------------------------------------------------------------ hide and share

type Item = NonNullable<ReturnType<typeof feedItemFrom>>;
/** A post has no workout id: its content says which workout it is. */
const same = (p: FeedPost, w: Item): boolean => p.day === w.day && p.name === w.name && p.minutes === w.min && p.kg === w.kg && p.body === w.ex;

/** The own post of this hidden workout leaves the open list and the older pages, and stays out while the workout is hidden. */
function takeOut(id: string, is: (p: FeedPost) => boolean): void {
  const { list, older } = S();
  const own = [...(list?.posts ?? []), ...(older?.posts ?? [])].find((p) => p.person === list?.me.person && is(p));
  if (!own) return;
  noteHidden(id, own.id);
  const without = (l: FeedList | null): FeedList | null => l && { ...l, posts: l.posts.filter((p) => p.id !== own.id) };
  useFeedStore.setState((s) => ({ list: without(s.list), older: without(s.older) }));
}

/** Only while the workout is hidden: the map never outgrows `kept`. */
function noteHidden(id: string, post: number): void {
  useFeedStore.setState((s) => (s.kept.includes(id) ? { hiddenPosts: { ...Object.fromEntries(Object.entries(s.hiddenPosts).filter(([k]) => s.kept.includes(k))), [id]: post } } : {}));
}

/**
 * An answer can have the post of a workout that was hidden before the phone knew its post, while the server has not heard of
 * the "Hide". It is found by its content, and only when no shared workout of that day is the same. Never throws.
 */
export async function findHiddenPosts(own: readonly FeedPost[]): Promise<void> {
  const open = (): string[] => S().kept.filter((id) => !(id in S().hiddenPosts));
  if (own.length === 0 || open().length === 0) return;
  try {
    const { readOwnWorkout } = await import('./feedSync');
    for (const day of new Set(own.map((p) => p.day))) {
      const rows = await getDb().getAllAsync<{ id: string }>('SELECT id FROM workout_sessions WHERE date_iso = ? ORDER BY started_at', [day]);
      if (!rows.some((r) => open().includes(r.id))) continue;
      const items: { id: string; item: Item | null }[] = [];
      for (const { id } of rows) {
        const w = await readOwnWorkout(id);
        items.push({ id, item: w && feedItemFrom(w.post) });
      }
      for (const p of own) {
        const hits = items.filter((x) => x.item && same(p, x.item));
        const free = hits.find((x) => open().includes(x.id));
        if (free && hits.every((x) => S().kept.includes(x.id))) noteHidden(free.id, p.id);
      }
    }
  } catch (e) {
    warn('the hidden workouts were not looked up')(e);
  }
}

/** Kept back on the phone at once; the server hears it when it can. `post`: the post, when it is known. Never throws. */
async function hideWorkout(id: string, day: string, post?: number): Promise<void> {
  try {
    const { feedSync, readOwnWorkout } = await import('./feedSync');
    await feedSync.hide(id, day);
    if (!S().kept.includes(id)) return;
    if (post != null) {
      takeOut(id, (p) => p.id === post);
      noteHidden(id, post);
      return;
    }
    const w = await readOwnWorkout(id);
    const item = w && feedItemFrom(w.post);
    if (item) takeOut(id, (p) => same(p, item));
  } catch (e) {
    warn('a workout was not hidden')(e);
  }
}

function shareWorkout(id: string, day: string): void {
  void import('./feedSync').then((m) => m.feedSync.show(id, day)).catch(warn('a workout was not shared'));
}

const askHide = (): Promise<boolean> => {
  const w = FEED_WORDS.hide;
  return askConfirm({ title: w.title, body: w.body, confirmLabel: w.yes, cancelLabel: w.no });
};

// ------------------------------------------------------------------ the rows

/** null = no row: the member does not share, or the phone does not know yet that this is no sample data. */
function useSharing(id: string | null | undefined): { imported: boolean } | null {
  const feedOf = useFeedStore((s) => (s.on === true && s.state === 'on' ? s.gymId : null));
  const gym = useGymShop((s) => s.link?.gymId ?? null);
  const [known, setKnown] = useState<{ id: string; imported: boolean } | null>(null);
  const may = feedOf != null && feedOf === gym && !under18Held();
  useEffect(() => {
    if (!may || !id) return undefined;
    let alive = true;
    import('./feedSync')
      .then(async (m) => {
        if (await m.feedIsDemo()) return;
        const imported = await m.isImported(id);
        if (alive) setKnown({ id, imported });
      })
      .catch(warn('the row of a workout was not read'));
    return () => {
      alive = false;
    };
  }, [may, id]);
  return may && known && known.id === id ? known : null;
}

export interface FeedFinish {
  showAt: string | null;
  now: number;
  hidden: boolean;
  onHide: () => void;
  onShare: () => void;
}

/** The row of the finished workout (`FeedFinishLine`); null = no row. */
export function useFeedFinish(id: string | undefined, day: string | undefined): FeedFinish | null {
  const sharing = useSharing(id);
  const hidden = useFeedStore((s) => id != null && s.kept.includes(id));
  const post = useFeedStore((s) => (id == null ? undefined : s.posted[id]));
  const waits = useFeedStore((s) => s.outbox.some((x) => x.id === id));
  // The pictures of a test build: made-up answers, and a choice that goes nowhere.
  const picture = useFeedNow((s) => s.sample && s.view?.kind === 'on');
  const [pictureHidden, setPictureHidden] = useState(false);
  // Known one time and then in neither place: the server did not take it.
  const [seen, setSeen] = useState(false);
  const there = post != null || waits;
  useEffect(() => {
    if (there) setSeen(true);
  }, [there]);
  if (picture) {
    const now = Date.now();
    return { showAt: feedShowAt(now), now, hidden: pictureHidden, onHide: () => setPictureHidden(true), onShare: () => setPictureHidden(false) };
  }
  if (!sharing || !id || !day || (seen && !there && !hidden)) return null;
  const now = serverNow();
  return { showAt: post ? post.showAt : feedShowAt(now), now, hidden, onHide: () => void hideWorkout(id, day), onShare: () => shareWorkout(id, day) };
}

/** "Hide from the Gym feed" (asks first) or "Share in the Gym feed" in the menu of a workout; null = no row. */
export function useFeedRow(id: string | undefined, day: string | undefined): { label: string; press: () => void } | null {
  const sharing = useSharing(id);
  const hidden = useFeedStore((s) => id != null && s.kept.includes(id));
  const posted = useFeedStore((s) => id != null && id in s.posted);
  if (!sharing || !id || !day) return null;
  const recent = !sharing.imported && day >= addDays(toISO(new Date(serverNow())), -ROW_DAYS);
  if (!hidden && !posted && !recent) return null;
  if (hidden) return { label: FEED_WORDS.menu.share, press: () => shareWorkout(id, day) };
  return {
    label: FEED_WORDS.menu.hide,
    press: () => void askHide().then((yes) => (yes ? hideWorkout(id, day) : undefined)),
  };
}

// ------------------------------------------------------------------ the menu of an own post

/**
 * The workout of an own post on this phone. One that was changed after its post went is the only one of that day with a post
 * that no other post of the day belongs to. null = not on this phone, or not sure.
 */
async function workoutOf(post: FeedPost): Promise<string | null> {
  const { readOwnWorkout } = await import('./feedSync');
  const rows = await getDb().getAllAsync<{ id: string }>('SELECT id FROM workout_sessions WHERE date_iso = ? ORDER BY started_at', [post.day]);
  const { kept, posted, list, older } = S();
  const others = (older ?? list)?.posts.filter((p) => p.person === post.person && p.day === post.day && p.id !== post.id) ?? [];
  const left: string[] = [];
  for (const { id } of rows) {
    if (kept.includes(id)) continue;
    const w = await readOwnWorkout(id);
    const item = w && feedItemFrom(w.post);
    if (item && same(post, item)) return id;
    if (id in posted && !(item && others.some((p) => same(p, item)))) left.push(id);
  }
  return left.length === 1 ? left[0] : null;
}

/** "Hide from the Gym feed" on an own post: asks, then hides. false = its workout was not found, nothing was asked. */
export async function hideOwnPost(post: FeedPost): Promise<boolean> {
  const id = await workoutOf(post).catch(warn('the workout of a post was not read'));
  if (!id) return false;
  if (await askHide()) await hideWorkout(id, post.day, post.id);
  return true;
}

/** "Open my workout" on an own post. `open` gets the workout's id. false = it was not found. */
export async function openOwnWorkout(post: FeedPost, open: (id: string) => void): Promise<boolean> {
  const id = await workoutOf(post).catch(warn('the workout of a post was not read'));
  if (id) open(id);
  return !!id;
}

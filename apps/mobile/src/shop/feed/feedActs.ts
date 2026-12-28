/** F153 Gym feed: what the pages have in common: the feed around a post, and where the buttons go. */
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Linking, Share } from 'react-native';

import { shareOnce } from '@/lib/shareOnce';
import { useUnits } from '@/lib/useUnits';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';

import { useGymShop } from '../gymStore';
import { requestGymSection } from '../gymSectionRequest';
import { TERMS_URL } from '../joinTerms';
import { requestRenew } from '../renewRequest';
import { likedByMe } from './feedAnswer';
import { useFeedNow } from './feedNow';
import type { FeedAround, FeedPostActions } from './FeedPost';
import { useFeedSheets } from './FeedSheets';
import type { FeedPersonAnswer, FeedPost } from './feedTypes';
import type { FeedClosedAction } from './feedWords';

/** The post with this member's like put on or taken off. PURE. */
function turned<T extends { likes: number; likers: number[] }>(row: T, me: number): T {
  const on = likedByMe(row, { person: me });
  return { ...row, likes: Math.max(0, row.likes + (on ? -1 : 1)), likers: on ? row.likers.filter((x) => x !== me) : [...row.likers, me] };
}

/** On the phone only: tasks 2.7 and 2.9 send it. */
export function turnLike(post: Pick<FeedPost, 'id'>): void {
  useFeedNow.setState((s) => {
    const me = s.me?.person;
    if (me == null) return s;
    const view = s.view?.kind === 'on' ? { ...s.view, list: { ...s.view.list, posts: s.view.list.posts.map((p) => (p.id === post.id ? turned(p, me) : p)) } } : s.view;
    const persons = Object.fromEntries(
      Object.entries(s.persons).map(([k, a]): [string, FeedPersonAnswer] => [k, a.state === 'on' ? { ...a, list: a.list.map((r) => (r.id === post.id ? turned(r, me) : r)) } : a]),
    );
    return { view, persons };
  });
}

export function useFeedPage() {
  const router = useRouter();
  const s = useFeedNow();
  const units = useUnits();
  const figure = useTrackerPrefs((p) => p.bodyFigure);
  const list = s.view?.kind === 'on' ? s.view.list : null;
  const around = useMemo<FeedAround>(() => {
    const known = Object.values(s.persons).flatMap((a) => (a.state === 'on' ? [...a.people, a.person] : []));
    return {
      me: s.me ?? { person: -1, name: '', branch: null },
      people: { ...Object.fromEntries(known.map((p) => [String(p.person), p])), ...list?.people },
      branches: list?.branches ?? 1,
      units,
      figure,
      now: s.now ?? Date.now(),
      faceOf: (p) => s.faces[String(p)] ?? null,
    };
  }, [s.persons, s.me, s.faces, s.now, list, units, figure]);
  const go = useMemo(
    () => ({
      person: (p: number) => router.push(p === s.me?.person ? '/shop/feed/me' : { pathname: '/shop/feed/person/[id]', params: { id: String(p) } }),
      write: () => router.push('/settings/feedback'),
      closed: (a: FeedClosedAction) => {
        if (a === 'verify' || a === 'verifyOther') router.push('/verify-gym');
        else if (a === 'desk') router.push('/shop/message');
        else if (a === 'renew') requestRenew();
        else if (a === 'help') router.push('/settings/feedback');
      },
      terms: () => void Linking.openURL(TERMS_URL).catch((e: unknown) => console.warn('[feed] the terms did not open', e)),
      myGym: () => requestGymSection('gym'),
      tell: () => {
        const link = useGymShop.getState().link;
        if (link) void shareOnce(() => Share.share({ message: `https://app.mettleup.fit/j/${link.joinCode}` })).catch((e: unknown) => console.warn('[feed] share did not open', e));
      },
    }),
    [router, s.me?.person],
  );
  // Report, block, hide and "Open my workout" get their work in tasks 2.12 and 2.13.
  const none = (): void => undefined;
  const sheets = useFeedSheets(around, { person: go.person, write: go.write, openMine: none, hide: none, report: none, block: none });
  const act: FeedPostActions = {
    person: go.person,
    open: (p) => router.push({ pathname: '/shop/feed/post/[id]', params: { id: String(p.id) } }),
    like: turnLike,
    likers: sheets.likers,
    menu: sheets.menu,
  };
  return { now: s, around, go, act, sheets, router };
}

/** F153 Gym feed: what the pages have in common: the feed around a post, and where the buttons go. */
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Linking, Share } from 'react-native';

import { askConfirm } from '@/components/ui/confirmStore';
import { shareOnce } from '@/lib/shareOnce';
import { useUnits } from '@/lib/useUnits';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';

import { useGymShop } from '../gymStore';
import { TERMS_URL } from '../joinTerms';
import { requestRenew } from '../renewRequest';
import { hideOwnPost, openOwnWorkout } from './feedEnds';
import { turnLike } from './feedLive';
import { useFeedNow } from './feedNow';
import type { FeedAround, FeedPostActions } from './FeedPost';
import { blockPerson, reportFeed } from './feedSafety';
import { useFeedSheets } from './FeedSheets';
import { feedSync } from './feedSync';
import type { FeedMe } from './feedTypes';
import { FEED_WORDS, type FeedClosedAction } from './feedWords';

/** A switch of "Gym feed settings": it moves at once. false = the server said no, and it stands as before. */
export async function setFeedMe(change: Partial<Pick<FeedMe, 'photoV' | 'likesPush'>>): Promise<boolean> {
  if (!useFeedNow.getState().sample) return feedSync.setSelf({ show: 'photoV' in change ? change.photoV != null : undefined, likes: change.likesPush });
  useFeedNow.setState((s) => {
    if (!s.me) return s;
    const me = { ...s.me, ...change };
    return { me, view: s.view?.kind === 'on' ? { ...s.view, list: { ...s.view.list, me } } : s.view };
  });
  return true;
}

const W = FEED_WORDS.notHere;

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
      // "Show my photo" is off: the own face is the initials here too.
      faceOf: (p) => (p === s.me?.person && s.me.photoV == null ? null : (s.faces[String(p)] ?? null)),
    };
  }, [s.persons, s.me, s.faces, s.now, list, units, figure]);
  const go = useMemo(
    () => ({
      person: (p: number) => {
        // The own name opens the own Profile tab.
        if (p === s.me?.person) router.navigate('/profile');
        else router.push({ pathname: '/shop/feed/person/[id]', params: { id: String(p) } });
      },
      ranking: () => router.push('/shop/feed/ranking'),
      settings: () => router.push('/shop/feed/settings'),
      write: () => router.push('/settings/feedback'),
      closed: (a: FeedClosedAction) => {
        if (a === 'verify' || a === 'verifyOther') router.push('/verify-gym');
        else if (a === 'desk') router.push('/shop/message');
        else if (a === 'renew') requestRenew();
        else if (a === 'help') router.push('/settings/feedback');
      },
      terms: () => void Linking.openURL(TERMS_URL).catch((e: unknown) => console.warn('[feed] the terms did not open', e)),
      tell: () => {
        const link = useGymShop.getState().link;
        if (link) void shareOnce(() => Share.share({ message: `https://app.mettleup.fit/j/${link.joinCode}` })).catch((e: unknown) => console.warn('[feed] share did not open', e));
      },
    }),
    [router, s.me?.person],
  );
  const sheets = useFeedSheets(around, {
    person: go.person,
    write: go.write,
    settings: go.settings,
    openMine: (post) => void openOwnWorkout(post, (id) => router.push({ pathname: '/session/[id]', params: { id } })).then((found) => (found ? undefined : askConfirm({ title: W.title, body: W.open, confirmLabel: FEED_WORDS.state.gotIt, notice: true }))),
    hide: (post) =>
      void hideOwnPost(post).then(async (found) => {
        if (!found && (await askConfirm({ title: W.title, body: W.hide, confirmLabel: W.settings, cancelLabel: W.notNow }))) go.settings();
      }),
    report: (about, reason) => reportFeed(about.post ? { kind: 'post', id: about.post.id, reason } : { kind: 'person', id: about.person, reason }),
    block: (person) => void blockPerson(person),
  });
  const act: FeedPostActions = {
    person: go.person,
    open: (p) => router.push({ pathname: '/shop/feed/post/[id]', params: { id: String(p.id) } }),
    like: turnLike,
    likers: sheets.likers,
    menu: sheets.menu,
  };
  return { now: s, around, go, act, sheets, router };
}

/** F153 Gym feed: the pages over the Gym tab: a gym mate, a workout, "Gym feed settings", blocked people. */
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { SettingsPage } from '@/components/settings/SettingsPage';
import { Screen } from '@/components/ui';
import { todayISO } from '@/lib/date';
import { space } from '@/theme/tokens';
import { TopButton } from '@/tracker/components/profile/FeedCard';
import { getExerciseIdsByCatalogKey } from '@/tracker/db/exerciseInfo';

import { GymOnly } from '../GymOnly';
import { leave } from '../ShopParts';
import { setFeedMe, turnFeedOff, useFeedPage } from './feedActs';
import { postsOf } from './feedAnswer';
import { FeedNote } from './FeedClosed';
import { findPost, useFeedNow } from './feedNow';
import { FeedProfile } from './FeedProfile';
import { FeedSettings } from './FeedSettings';
import { readBody } from './feedText';
import { FEED_WORDS } from './feedWords';
import { FeedWorkout } from './FeedWorkout';

const idOf = (v: string | string[] | undefined): number => Number(typeof v === 'string' ? v : NaN);

/** `list`: the page holds a list that scrolls by itself. */
function Page({ title, right, list, children }: { title?: string; right?: ReactNode; list?: boolean; children: ReactNode }) {
  const { router } = useFeedPage();
  return (
    <GymOnly>
      <Screen title={title} right={right} onBack={() => leave(router, '/shop')} scroll={!list}>
        {children}
      </Screen>
    </GymOnly>
  );
}

/** One line in the middle of a page, for something that is gone. */
function Gone({ text, back }: { text: string; back?: () => void }) {
  return (
    <View style={{ paddingTop: space.xxxl }}>
      <FeedNote title={text} buttons={back ? [{ label: FEED_WORDS.profile.back, onPress: back, quiet: true }] : []} />
    </View>
  );
}

export function FeedPersonPage() {
  const { now, around, act, sheets, router } = useFeedPage();
  const id = idOf(useLocalSearchParams<{ id?: string }>().id);
  const a = now.persons[String(id)];
  const posts = useMemo(() => (a?.state === 'on' ? postsOf([], a) : []), [a]);
  if (a?.state !== 'on') {
    return (
      <Page title={FEED_WORDS.profile.title}>
        <Gone text={FEED_WORDS.profile.closed} back={() => leave(router, '/shop')} />
      </Page>
    );
  }
  const p = a.person;
  return (
    <Page title={FEED_WORDS.profile.title} list right={<TopButton glyph="more" label={FEED_WORDS.menu.person} onPress={() => sheets.menuPerson(p.person, p.name)} testID="feed-more" />}>
      <FeedProfile name={p.name} bio={p.line} uri={around.faceOf(p.person)} sum={a.sum} months={a.months} posts={posts} today={todayISO()} around={around} act={act} />
      {sheets.node}
    </Page>
  );
}

const NO_IDS: ReadonlyMap<string, string> = new Map();

/** The reader's own exercise for each catalogue key of the workout; none when they cannot be read (then no name is a button). */
function useExerciseIds(body: string): ReadonlyMap<string, string> {
  const [ids, setIds] = useState(NO_IDS);
  useEffect(() => {
    let alive = true;
    void getExerciseIdsByCatalogKey(readBody(body).flatMap((e) => (e.key ? [e.key] : [])))
      .then((m) => {
        if (alive) setIds(m);
      })
      .catch((e: unknown) => console.warn('[feed] the exercises were not read', e));
    return () => {
      alive = false;
    };
  }, [body]);
  return ids;
}

export function FeedPostPage() {
  const { now, around, act, sheets, router } = useFeedPage();
  const post = findPost(now, idOf(useLocalSearchParams<{ id?: string }>().id));
  const exerciseIds = useExerciseIds(post?.body ?? '');
  return (
    <Page right={post ? <TopButton glyph="more" label={FEED_WORDS.post.menu} onPress={() => act.menu(post)} testID="feed-more" /> : undefined}>
      {post ? (
        <FeedWorkout post={post} around={around} act={act} exerciseIds={exerciseIds} onExercise={(id) => router.push({ pathname: '/exercise/[id]', params: { id } })} />
      ) : (
        <Gone text={FEED_WORDS.state.postGone} back={() => leave(router, '/shop')} />
      )}
      <BubbleRoom />
      {sheets.node}
    </Page>
  );
}

export function FeedSettingsPage() {
  const { router } = useFeedPage();
  const me = useFeedNow((s) => (s.view?.kind === 'on' ? s.me : null));
  // Not in the feed, or turned off here: the Gym tab has the way in.
  if (!me) return <Redirect href="/shop" />;
  return (
    <GymOnly>
      <SettingsPage title={FEED_WORDS.settings.title}>
        <FeedSettings
          me={me}
          onOff={turnFeedOff}
          onPhoto={(show) => setFeedMe({ photoV: show ? 1 : null })}
          onLikes={(likesPush) => setFeedMe({ likesPush })}
          onBlocked={() => router.push('/shop/feed/blocked')}
        />
      </SettingsPage>
    </GymOnly>
  );
}

/** Names and "Unblock" come with task 2.12; until then nobody can be blocked. */
export function FeedBlockedPage() {
  return (
    <Page title={FEED_WORDS.block.title}>
      <Gone text={FEED_WORDS.block.none} />
    </Page>
  );
}

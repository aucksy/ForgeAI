/** F153 Gym feed: the pages over the Gym tab: the ranking, a gym mate, a workout, "Gym feed settings", blocked people. */
import { hasFeature } from '@forgeai/theme';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { GlassCard, Screen } from '@/components/ui';
import { SettingsPage } from '@/components/settings/SettingsPage';
import { todayISO } from '@/lib/date';
import { usePageFill } from '@/components/ui/PageFill';
import { color, space } from '@/theme/tokens';
import { TopButton } from '@/tracker/components/profile/FeedCard';
import { getExerciseIdsByCatalogKey } from '@/tracker/db/exerciseInfo';

import { GymOnly } from '../GymOnly';
import { useGymShop } from '../gymStore';
import { leave } from '../ShopParts';
import { setFeedMe, useFeedPage } from './feedActs';
import { postsOf } from './feedAnswer';
import { FeedClosed, FeedNote } from './FeedClosed';
import { askRanking } from './feedLive';
import { feedTab, findPost, useFeedNow } from './feedNow';
import { FeedProfile } from './FeedProfile';
import { FeedSettings, ShareRows, StopSharing } from './FeedSettings';
import { offNoteRead, turnFeedOff, turnFeedOn } from './feedSwitch';
import { readBody } from './feedText';
import { FEED_WORDS } from './feedWords';
import { FeedWorkout } from './FeedWorkout';
import type { OwnNumbers } from './ranking';
import { RankingPage, type RankingView } from './RankingPage';
import { readOwnNumbers } from './rankingOwn';
import { OffWaiting, ShareSwitchCard } from './ShareSwitchCard';
import { useFeedPull, useFeedShown, useRankingAsk } from './useFeedAsk';

const idOf = (v: string | string[] | undefined): number => Number(typeof v === 'string' ? v : NaN);

/** `list`: the page holds a list that scrolls by itself and keeps the room of the round Help button at its own end. */
function Page({ title, subtitle, right, list, children }: { title?: string; subtitle?: string; right?: ReactNode; list?: boolean; children: ReactNode }) {
  const { router } = useFeedPage();
  return (
    <GymOnly>
      <Screen title={title} subtitle={subtitle} right={right} onBack={() => leave(router, '/shop')} scroll={!list}>
        {children}
        {list ? null : <BubbleRoom />}
      </Screen>
    </GymOnly>
  );
}

/** What a page shows, with a pull. The page over it has `list`. */
function Pulled({ pulling, onPull, children }: { pulling: boolean; onPull: () => void; children: ReactNode }) {
  const fill = usePageFill();
  return (
    <ScrollView
      style={{ flex: 1 }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: space.xxl }}
      onScroll={fill.onScroll}
      scrollEventThrottle={fill.scrollEventThrottle}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull} colors={[color.accent]} tintColor={color.accent} progressBackgroundColor={color.surfaceRaised} />}
    >
      {children}
      <BubbleRoom />
    </ScrollView>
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

/** The page "Ranking". An old link opens it too, also while the switch is off or Feed is closed: then only the own numbers. */
export function FeedRankingPage() {
  const { now, around, go, act } = useFeedPage();
  const link = useGymShop((s) => s.link);
  const shown = useFeedShown();
  const v = now.view;
  // The rule of today: the ranking is in the pack of the gym. Without it nothing is asked.
  const pack = link != null && hasFeature(link, 'challenge');
  useRankingAsk(shown && pack, v?.kind === 'on');
  const { asking, again } = useFeedPull(askRanking);
  const [own, setOwn] = useState<OwnNumbers | null>(null);
  const [stopping, setStopping] = useState(false);
  useEffect(() => {
    let alive = true;
    void readOwnNumbers()
      .then((n) => {
        if (alive) setOwn(n);
      })
      .catch((e: unknown) => console.warn('[feed] the own numbers were not read', e));
    return () => {
      alive = false;
    };
  }, []);
  // Before the kept feed was read, it is not known what stands here.
  if (shown && (!v || feedTab(v) === 'none' || !pack)) return <Redirect href="/shop" />;
  const view = ((): RankingView => {
    if (!shown || !v) return { kind: 'loading' };
    if (v.kind === 'off' || v.kind === 'closed') return { kind: 'own', own };
    if (v.kind !== 'on') return { kind: v.kind };
    if (!now.ranking) return { kind: now.rankingFault ?? 'loading' };
    return { kind: 'on', ranking: now.ranking, offlineAt: now.rankingFault === 'offline' ? now.rankingAt : null, failed: now.rankingFault === 'failed', ownUnknown: now.rank === undefined };
  })();
  return (
    <Page title={FEED_WORDS.ranking.title} subtitle={FEED_WORDS.ranking.days} list>
      <Pulled pulling={asking} onPull={again}>
        <RankingPage view={view} units={around.units} faceOf={around.faceOf} onPerson={act.person} onTell={go.tell} onTryAgain={again}>
          {v?.kind === 'off' && v.waiting ? <OffWaiting onGotIt={offNoteRead} /> : null}
          {v?.kind === 'off' && !v.waiting ? <ShareSwitchCard ranking gym={v.gym} count={v.count} preview={v.preview} around={around} photo={v.photo} busy={v.busy} failed={v.failed} onYes={() => void turnFeedOn()} onTerms={go.terms} /> : null}
          {v?.kind === 'closed' ? <FeedClosed state={v.state} wasOn={v.wasOn} figure={around.figure} onAction={(a) => (a === 'off' ? setStopping(true) : go.closed(a))} /> : null}
        </RankingPage>
      </Pulled>
      <StopSharing visible={stopping} ranking onStop={() => void turnFeedOff()} onClose={() => setStopping(false)} />
    </Page>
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
      {sheets.node}
    </Page>
  );
}

export function FeedSettingsPage() {
  const { router } = useFeedPage();
  const { me, view } = useFeedNow();
  const link = useGymShop((s) => s.link);
  const shown = useFeedShown();
  const ranking = link != null && hasFeature(link, 'challenge');
  // Turned off here: the same switch stays, off. The other rows are for members who share.
  if (view?.kind === 'off')
    return (
      <GymOnly>
        <SettingsPage title={FEED_WORDS.settings.title}>
          <GlassCard style={{ backgroundColor: color.surface }}>
            <ShareRows view={view} ranking={ranking} onYes={() => void turnFeedOn()} onOff={() => void turnFeedOff()} onOffRead={offNoteRead} onFeed={() => router.push('/shop')} onSettings={() => undefined} />
          </GlassCard>
        </SettingsPage>
      </GymOnly>
    );
  // Feed is closed for this member: the Gym tab says why.
  if (view?.kind !== 'on' || !me) return shown ? <Redirect href="/shop" /> : null;
  return (
    <GymOnly>
      <SettingsPage title={FEED_WORDS.settings.title}>
        <FeedSettings
          me={me}
          ranking={ranking}
          onOff={() => void turnFeedOff()}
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

/** F153 Gym feed: the pages over the Gym tab: the ranking, a gym mate, a workout, "Gym feed settings", blocked people. */
import { hasFeature } from '@forgeai/theme';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { GhostButton, GlassCard, Screen, Skeleton } from '@/components/ui';
import { SettingsPage } from '@/components/settings/SettingsPage';
import { todayISO } from '@/lib/date';
import { usePageFill } from '@/components/ui/PageFill';
import { color, space, type } from '@/theme/tokens';
import { TopButton } from '@/tracker/components/profile/FeedCard';
import { getExerciseIdsByCatalogKey } from '@/tracker/db/exerciseInfo';

import { refreshErrorText } from '../gym';
import { GymOnly } from '../GymOnly';
import { useGymShop } from '../gymStore';
import { leave } from '../ShopParts';
import { setFeedMe, useFeedPage } from './feedActs';
import { postsOf } from './feedAnswer';
import { FeedClosed, FeedNote } from './FeedClosed';
import { FeedFace } from './FeedFace';
import { askPerson, askRanking } from './feedLive';
import { feedTab, findPost, useFeedNow } from './feedNow';
import { FeedProfile } from './FeedProfile';
import { readBlocked } from './feedSafety';
import { FeedSettings, ShareRows, StopSharing } from './FeedSettings';
import { offNoteRead, turnFeedOff, turnFeedOn } from './feedSwitch';
import { readBody } from './feedText';
import type { FeedBlocked } from './feedTypes';
import { FEED_WORDS, offlineLine } from './feedWords';
import { FeedWorkout } from './FeedWorkout';
import type { OwnNumbers } from './ranking';
import { RankingPage, type RankingView } from './RankingPage';
import { readOwnNumbers } from './rankingOwn';
import { OffWaiting, ShareSwitchCard } from './ShareSwitchCard';
import { useFeedPull, useFeedShown, usePersonAsk, useRankingAsk } from './useFeedAsk';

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
  const pageFill = usePageFill();
  return (
    <ScrollView
      style={{ flex: 1 }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: space.xxl }}
      {...pageFill}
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
          {v?.kind === 'off' && !v.waiting ? <ShareSwitchCard ranking gym={v.gym} count={v.count} preview={v.preview} around={around} photo={v.photo} show={v.show} busy={v.busy} failed={v.failed} onYes={(withPhoto) => void turnFeedOn(withPhoto)} /> : null}
          {v?.kind === 'closed' ? <FeedClosed state={v.state} wasOn={v.wasOn} figure={around.figure} onAction={(a) => (a === 'off' ? setStopping(true) : go.closed(a))} /> : null}
        </RankingPage>
      </Pulled>
      <StopSharing visible={stopping} ranking onStop={() => void turnFeedOff()} onClose={() => setStopping(false)} />
    </Page>
  );
}

/** A page that has nothing yet: it loads, or says why not. */
function NoAnswer({ fault, onAgain }: { fault: 'offline' | 'failed' | null; onAgain: () => void }) {
  if (!fault) return <Skeleton width="100%" height={220} />;
  return (
    <View style={{ paddingTop: space.xxxl }}>
      <FeedNote title={fault === 'offline' ? FEED_WORDS.state.needsInternet : FEED_WORDS.state.failed} buttons={[{ label: FEED_WORDS.state.tryAgain, onPress: onAgain, quiet: true }]} />
    </View>
  );
}

const muted = () => ({ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }) as const;

export function FeedPersonPage() {
  const { now, around, act, sheets, router } = useFeedPage();
  const id = idOf(useLocalSearchParams<{ id?: string }>().id);
  const shown = useFeedShown();
  usePersonAsk(shown, id);
  const { asking, again } = useFeedPull(useCallback((always: boolean) => askPerson(id, always), [id]));
  const v = now.view;
  const a = now.persons[String(id)];
  const { at, fault } = now.personAsks[String(id)] ?? { at: null, fault: null };
  const posts = useMemo(() => (a?.state === 'on' ? postsOf([], a) : []), [a]);
  if (a?.state !== 'on') {
    // Closed: this person, or the feed of the reader. Never a word about why.
    const closed = a != null || !(id > 0) || (shown && (!v || v.kind === 'off' || v.kind === 'closed'));
    return (
      <Page title={FEED_WORDS.profile.title}>
        {closed ? (
          <Gone text={FEED_WORDS.profile.closed} back={() => leave(router, '/shop')} />
        ) : (
          <NoAnswer fault={asking ? null : (fault ?? (v?.kind === 'offline' || v?.kind === 'failed' ? v.kind : null))} onAgain={again} />
        )}
      </Page>
    );
  }
  const p = a.person;
  const note = fault === 'offline' && at != null ? <Text style={muted()}>{offlineLine(at)}</Text> : fault ? <NoteAgain onAgain={again} /> : null;
  return (
    <Page title={FEED_WORDS.profile.title} list right={<TopButton glyph="more" label={FEED_WORDS.menu.person} onPress={() => sheets.menuPerson(p.person, p.name)} testID="feed-more" />}>
      <FeedProfile name={p.name} bio={p.line} uri={around.faceOf(p.person)} sum={a.sum} months={a.months} posts={posts} today={todayISO()} around={around} act={act} note={note} pulling={asking} onPull={again} />
      {sheets.node}
    </Page>
  );
}

/** The question had no answer; what the phone has stands under it. */
function NoteAgain({ onAgain }: { onAgain: () => void }) {
  return (
    <View style={{ gap: space.md }}>
      <Text style={muted()}>{FEED_WORDS.state.failed}</Text>
      <GhostButton label={FEED_WORDS.state.tryAgain} onPress={onAgain} testID="feed-person-again" />
    </View>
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
          onWrite={() => router.push('/settings/feedback')}
        />
      </SettingsPage>
    </GymOnly>
  );
}

/** Asked one time when it opens. "Unblock" asks nothing; the row goes when the server has taken the block back. */
export function FeedBlockedPage() {
  const [people, setPeople] = useState<readonly FeedBlocked[] | null>(null);
  const [fault, setFault] = useState<'offline' | 'failed' | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const ask = useCallback(async (block: number | null) => {
    setFault(null);
    setBusy(block);
    const r = await readBlocked(block);
    setBusy(null);
    if (r.ok) setPeople(r.data);
    else setFault(r.why === 'offline' ? 'offline' : 'failed');
  }, []);
  useEffect(() => void ask(null), [ask]);
  const words = fault ? refreshErrorText({ kind: fault === 'offline' ? 'offline' : 'timeout' }, false) : null;
  return (
    <Page title={FEED_WORDS.block.title}>
      {people?.length === 0 ? <Gone text={FEED_WORDS.block.none} /> : null}
      {!people && !fault ? <Skeleton width="100%" height={64} /> : null}
      {!people && words ? (
        <View style={{ paddingTop: space.xxxl }}>
          <FeedNote title={words} buttons={[{ label: FEED_WORDS.state.tryAgain, onPress: () => void ask(null), quiet: true }]} />
        </View>
      ) : null}
      {people && words ? <Text accessibilityLiveRegion="polite" style={muted()}>{words}</Text> : null}
      {(people ?? []).map((p) => (
        <View key={p.block} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64 }}>
          <FeedFace name={p.name} uri={null} />
          <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{p.name}</Text>
          <GhostButton label={FEED_WORDS.block.unblock} accessibilityLabel={`${FEED_WORDS.block.unblock} ${p.name}`} loading={busy === p.block} disabled={busy != null} onPress={() => void ask(p.block)} testID={`feed-unblock-${p.block}`} />
        </View>
      ))}
    </Page>
  );
}

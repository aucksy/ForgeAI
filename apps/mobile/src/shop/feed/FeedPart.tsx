/**
 * F153 Gym feed: the part "Feed" of the Gym tab in each of its states (design D2.4 and D2.5). A list of its own: `head` (the
 * gym) moves away, `tabs` stay under the title (D2.7), then the ranking row and the posts. Data as props.
 */
import type { ReactElement } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { GhostButton, Skeleton } from '@/components/ui';
import { usePageFill } from '@/components/ui/PageFill';
import { color, radius, space, type } from '@/theme/tokens';

import { FeedClosed, FeedNote } from './FeedClosed';
import { FeedPost, type FeedAround, type FeedPostActions } from './FeedPost';
import type { FeedClosedState, FeedList, FeedNotice, FeedPost as Post } from './feedTypes';
import { RankingRow } from './RankingRow';
import type { RankPair } from './ranking';
import { OffWaiting, ShareSwitchCard } from './ShareSwitchCard';
import { FEED_WORDS, firstAtGym, offlineLine, removedLine, removedWhich, type FeedClosedAction } from './feedWords';

/** What the part shows. */
export type FeedView =
  | { kind: 'loading' }
  | { kind: 'offline' }
  | { kind: 'failed' }
  | { kind: 'closed'; state: FeedClosedState; wasOn: boolean }
  | { kind: 'off'; gym: string; count: number; preview: Post | null; photo: string | null; /** false = "Show my photo" was switched off before: that "no" stands. */ show?: boolean; busy: boolean; failed: boolean; /** Off, and the server hears it later: the words for that stand in place of the switch. */ waiting?: boolean }
  | {
      kind: 'on';
      list: FeedList;
      notices: readonly FeedNotice[];
      /** The time of the kept answer while there is no internet. */
      offlineAt: number | null;
      /** The newest question got no answer: the kept posts stay, with "Try again". */
      failed?: boolean;
      /** Under the final post: the older page is on its way, or did not come. */
      below?: 'loading' | 'offline' | 'failed' | null;
    };

export interface FeedPartActions extends FeedPostActions {
  closed: (a: FeedClosedAction) => void;
  yes: (withPhoto: boolean) => void;
  tell: () => void;
  gotIt: (n: number) => void;
  offRead: () => void;
  tryAgain: () => void;
  older: () => void;
  ranking: () => void;
}

/** Around the list: the parts of the Gym tab, and where the page starts (GymTabsRow.tsx). */
export interface FeedFrame {
  head: ReactElement;
  /** null = one tab only, no row. */
  tabs: ReactElement | null;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  startAt?: { x: number; y: number };
}

/** The rows of the list: the tabs, what stands over the posts, the posts. */
type Item = 'tabs' | 'above' | Post;
const isPost = (i: Item): i is Post => typeof i === 'object';

const quiet = () => ({ fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 20, color: color.inkMuted }) as const;

export interface FeedPartProps {
  view: FeedView;
  around: FeedAround;
  act: FeedPartActions;
  frame: FeedFrame;
  /** The own place; null = the gym has no ranking in its pack. */
  ranking: { rank: RankPair | null | undefined } | null;
  pulling: boolean;
  onPull: () => void;
}

export function FeedPart({ view, around, act, frame, ranking, pulling, onPull }: FeedPartProps) {
  const pageFill = usePageFill(); // R-1410: this list runs to the bottom; the round Help button steps aside for it
  const list = view.kind === 'on' ? view.list : null;
  const onlyMine = list != null && !list.posts.some((p) => p.person !== list.me.person);
  const alone = onlyMine && list.count <= 1;
  // Others share, but none of their posts shows yet: when new ones come, under the own waiting posts too.
  const noneYet = onlyMine && !alone && !list.more;
  const rows: Item[] = [...(frame.tabs ? (['tabs'] as const) : []), 'above', ...(list?.posts ?? [])];
  return (
    <FlatList<Item>
      data={rows}
      keyExtractor={(i) => (isPost(i) ? String(i.id) : i)}
      renderItem={({ item }) =>
        isPost(item) ? (
          <View style={{ marginBottom: space.lg }}>
            {item.gone ? <Text accessibilityLiveRegion="polite" style={{ ...quiet(), padding: space.lg }}>{FEED_WORDS.state.postGone}</Text> : <FeedPost post={item} around={around} act={act} />}
          </View>
        ) : item === 'tabs' ? (
          frame.tabs
        ) : (
          <View style={{ paddingTop: space.lg }}>
            {view.kind === 'on' && ranking ? <RankingRow rank={ranking.rank} onPress={act.ranking} testID="feed-ranking" /> : null}
            <Above view={view} around={around} act={act} alone={alone} ranking={ranking != null} />
          </View>
        )
      }
      ListHeaderComponent={frame.head}
      // The head counts as 0, so 1 is the first row: the tabs.
      stickyHeaderIndices={frame.tabs ? [1] : undefined}
      onScroll={(e) => {
        frame.onScroll?.(e);
        pageFill.onScroll(e);
      }}
      scrollEventThrottle={pageFill.scrollEventThrottle}
      contentOffset={frame.startAt}
      ListFooterComponent={
        <View>
          {view.kind === 'on' && view.below === 'loading' ? <Waiting cards={1} /> : null}
          {view.kind === 'on' && (view.below === 'offline' || view.below === 'failed') ? <Again words={view.below === 'offline' ? FEED_WORDS.state.needsInternet : FEED_WORDS.state.failed} onPress={act.older} testID="feed-older-again" /> : null}
          {noneYet ? <FeedNote title={FEED_WORDS.state.noPosts} /> : null}
          <BubbleRoom />
        </View>
      }
      style={{ flex: 1 }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: space.xxl }}
      // An older page that did not come waits for "Try again".
      onEndReached={list?.more && view.kind === 'on' && !view.below ? act.older : undefined}
      onEndReachedThreshold={0.6}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull} colors={[color.accent]} tintColor={color.accent} progressBackgroundColor={color.surfaceRaised} />}
      testID="feed-list"
    />
  );
}

/** The shapes of posts while they come. */
function Waiting({ cards }: { cards: number }) {
  return (
    <View style={{ gap: space.lg }}>
      {Array.from({ length: cards }, (_, i) => (
        <View key={i} style={{ padding: space.lg, gap: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surface }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Skeleton width={40} height={40} radius={20} />
            <Skeleton width="45%" height={14} />
          </View>
          <Skeleton width="65%" height={22} />
          <Skeleton width="80%" height={14} />
        </View>
      ))}
    </View>
  );
}

/** One quiet line with "Try again", while posts (or the lists of the ranking) stay on the screen. */
export function Again({ words, onPress, testID }: { words: string; onPress: () => void; testID: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md }}>
      <Text style={{ ...quiet(), flex: 1 }}>{words}</Text>
      <Pressable onPress={onPress} accessibilityRole="button" style={{ minHeight: 48, minWidth: 48, justifyContent: 'center' }} testID={testID}>
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{FEED_WORDS.state.tryAgain}</Text>
      </Pressable>
    </View>
  );
}

/** What stands over the posts, or in place of them. */
function Above({ view, around, act, alone, ranking }: { view: FeedView; around: FeedAround; act: FeedPartActions; alone: boolean; ranking: boolean }) {
  switch (view.kind) {
    case 'loading':
      return <Waiting cards={3} />;
    case 'offline':
    case 'failed':
      return <FeedNote title={view.kind === 'offline' ? FEED_WORDS.state.needsInternet : FEED_WORDS.state.failed} buttons={[{ label: FEED_WORDS.state.tryAgain, onPress: act.tryAgain, quiet: true }]} />;
    case 'closed':
      return <FeedClosed state={view.state} wasOn={view.wasOn} figure={around.figure} onAction={act.closed} />;
    case 'off':
      if (view.waiting) return <OffWaiting onGotIt={act.offRead} />;
      return <ShareSwitchCard ranking={ranking} gym={view.gym} count={view.count} preview={view.preview} around={around} photo={view.photo} show={view.show} busy={view.busy} failed={view.failed} onYes={act.yes} />;
    case 'on':
      return (
        <View>
          {view.offlineAt != null ? <Text style={{ ...quiet(), marginBottom: space.md }}>{offlineLine(view.offlineAt)}</Text> : null}
          {view.failed ? <Again words={FEED_WORDS.state.failed} onPress={act.tryAgain} testID="feed-again" /> : null}
          {view.notices.map((n, i) => (
            <View key={`${n.name}-${n.day}-${i}`} style={{ marginBottom: space.lg, padding: space.lg, paddingBottom: space.xs, borderRadius: radius.lg, backgroundColor: color.surfaceRaised }}>
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.ink }}>{removedWhich(n.name, n.day)}</Text>
              <Text style={{ ...quiet(), color: color.inkSecondary, marginTop: 2 }}>{removedLine(n.by)}</Text>
              <Pressable onPress={() => act.gotIt(i)} accessibilityRole="button" style={{ alignSelf: 'flex-end', minHeight: 48, minWidth: 48, justifyContent: 'center' }} testID="feed-got-it">
                <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{FEED_WORDS.state.gotIt}</Text>
              </Pressable>
            </View>
          ))}
          {alone ? (
            <View style={{ gap: space.lg, marginBottom: space.xl }}>
              <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h2, lineHeight: 30, color: color.ink }}>
                {firstAtGym(view.list.gym)}
              </Text>
              <GhostButton label={FEED_WORDS.state.tell} icon="send" onPress={act.tell} testID="feed-tell" />
            </View>
          ) : null}
        </View>
      );
  }
}

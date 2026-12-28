/**
 * F153 Gym feed: the part "Feed" of the Gym tab in each of its states (design D2.4 and D2.5). A list of its own: `top` is
 * the tab's header (gym, parts), and the posts start right under it. Data as props.
 */
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { GhostButton, Skeleton } from '@/components/ui';
import { color, radius, space, type } from '@/theme/tokens';

import { FeedClosed, FeedNote } from './FeedClosed';
import { FeedFirstPage } from './FeedFirstPage';
import { FeedPost, type FeedAround, type FeedPostActions } from './FeedPost';
import type { FeedClosedState, FeedList, FeedNotice, FeedPost as Post } from './feedTypes';
import { FEED_WORDS, firstAtGym, offlineLine, removedLine, removedWhich, type FeedClosedAction } from './feedWords';

/** What the part shows. */
export type FeedView =
  | { kind: 'loading' }
  | { kind: 'offline' }
  | { kind: 'failed' }
  | { kind: 'closed'; state: FeedClosedState; wasOn: boolean }
  | { kind: 'off'; gym: string; count: number; preview: Post | null; photo: string | null; busy: boolean; failed: boolean }
  | {
      kind: 'on';
      list: FeedList;
      notices: readonly FeedNotice[];
      /** The time of the kept answer while there is no internet. */
      offlineAt: number | null;
    };

export interface FeedPartActions extends FeedPostActions {
  closed: (a: FeedClosedAction) => void;
  yes: (withPhoto: boolean) => void;
  terms: () => void;
  tell: () => void;
  gotIt: (n: number) => void;
  tryAgain: () => void;
  older: () => void;
}

const quiet = () => ({ fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 20, color: color.inkMuted }) as const;

export function FeedPart({ view, around, act, top, pulling, onPull }: { view: FeedView; around: FeedAround; act: FeedPartActions; top: React.ReactElement | null; pulling: boolean; onPull: () => void }) {
  const list = view.kind === 'on' ? view.list : null;
  const alone = list != null && !list.posts.some((p) => p.person !== list.me.person) && list.count <= 1;
  return (
    <FlatList<Post>
      data={list?.posts ?? []}
      keyExtractor={(p) => String(p.id)}
      renderItem={({ item }) => (
        <View style={{ marginBottom: space.lg }}>
          <FeedPost post={item} around={around} act={act} />
        </View>
      )}
      ListHeaderComponent={
        <View>
          {top}
          <Above view={view} around={around} act={act} alone={alone} />
        </View>
      }
      ListFooterComponent={<BubbleRoom />}
      style={{ flex: 1 }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: space.xxl }}
      onEndReached={list?.more ? act.older : undefined}
      onEndReachedThreshold={0.6}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull} colors={[color.accent]} tintColor={color.accent} progressBackgroundColor={color.surfaceRaised} />}
      testID="feed-list"
    />
  );
}

/** What stands over the posts, or in place of them. */
function Above({ view, around, act, alone }: { view: FeedView; around: FeedAround; act: FeedPartActions; alone: boolean }) {
  switch (view.kind) {
    case 'loading':
      return (
        <View style={{ gap: space.lg }}>
          {[0, 1, 2].map((i) => (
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
    case 'offline':
    case 'failed':
      return <FeedNote title={view.kind === 'offline' ? FEED_WORDS.state.needsInternet : FEED_WORDS.state.failed} buttons={[{ label: FEED_WORDS.state.tryAgain, onPress: act.tryAgain, quiet: true }]} />;
    case 'closed':
      return <FeedClosed state={view.state} wasOn={view.wasOn} figure={around.figure} onAction={act.closed} />;
    case 'off':
      return <FeedFirstPage gym={view.gym} count={view.count} preview={view.preview} around={around} photo={view.photo} busy={view.busy} failed={view.failed} onYes={act.yes} onTerms={act.terms} />;
    case 'on':
      return (
        <View>
          {view.offlineAt != null ? <Text style={{ ...quiet(), marginBottom: space.md }}>{offlineLine(view.offlineAt)}</Text> : null}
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
          ) : view.list.posts.length === 0 ? (
            <FeedNote title={FEED_WORDS.state.noPosts} body={FEED_WORDS.state.noPostsBody} />
          ) : null}
        </View>
      );
  }
}

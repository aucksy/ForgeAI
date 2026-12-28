/**
 * F153 Gym feed: the part "Feed" of the Gym tab in each of its states (design D2.4 and D2.5). A list of its own: `top` is
 * the tab's header (gym, parts). Posts stand under their day. Data as props.
 */
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { GhostButton, Skeleton } from '@/components/ui';
import { color, radius, space, type } from '@/theme/tokens';

import { feedRows, type FeedRow } from './feedAnswer';
import { FeedClosed, FeedNote } from './FeedClosed';
import { FeedFace } from './FeedFace';
import { FeedFirstPage } from './FeedFirstPage';
import { FeedPost, type FeedAround, type FeedPostActions } from './FeedPost';
import type { FeedClosedState, FeedList, FeedNotice, FeedPost as Post } from './feedTypes';
import { dayHeading, FEED_WORDS, firstAtGym, offlineLine, removedLine, removedWhich, sharingCount, type FeedClosedAction } from './feedWords';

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
  notNow: () => void;
  terms: () => void;
  me: () => void;
  tell: () => void;
  gotIt: (n: number) => void;
  tryAgain: () => void;
  older: () => void;
}

const quiet = () => ({ fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 20, color: color.inkMuted }) as const;

export function FeedPart({ view, around, act, top, pulling, onPull }: { view: FeedView; around: FeedAround; act: FeedPartActions; top: React.ReactElement | null; pulling: boolean; onPull: () => void }) {
  const list = view.kind === 'on' ? view.list : null;
  const alone = list != null && !list.posts.some((p) => p.person !== list.me.person) && list.count <= 1;
  const rows = list ? feedRows(list.posts) : [];
  return (
    <FlatList<FeedRow>
      data={rows}
      keyExtractor={(r) => r.key}
      renderItem={({ item }) =>
        item.kind === 'day' ? (
          <Text accessibilityRole="header" style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkMuted, marginTop: space.xl, marginBottom: space.md }}>
            {dayHeading(item.day)}
          </Text>
        ) : (
          <View style={{ marginBottom: space.lg }}>
            <FeedPost post={item.post} around={around} act={act} />
          </View>
        )
      }
      ListHeaderComponent={
        <View>
          {top}
          <Above view={view} around={around} act={act} alone={alone} />
        </View>
      }
      ListFooterComponent={
        <View>
          {list && !list.more && !alone && rows.length > 0 ? <Text style={{ ...quiet(), textAlign: 'center', paddingVertical: space.xl }}>{list.posts.length === 1 ? FEED_WORDS.state.onePost : FEED_WORDS.state.end}</Text> : null}
          <BubbleRoom />
        </View>
      }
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
      return <FeedFirstPage gym={view.gym} count={view.count} preview={view.preview} around={around} photo={view.photo} busy={view.busy} failed={view.failed} onYes={act.yes} onNotNow={act.notNow} onTerms={act.terms} />;
    case 'on':
      return (
        <View>
          {view.offlineAt != null ? <Text style={{ ...quiet(), marginBottom: space.sm }}>{offlineLine(view.offlineAt)}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 48 }}>
            <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.body, color: color.inkSecondary }}>{sharingCount(view.list.count)}</Text>
            <Pressable onPress={act.me} accessibilityRole="button" accessibilityLabel={FEED_WORDS.me.open} style={{ flexShrink: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.sm }} testID="feed-me">
              <Text numberOfLines={1} style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{FEED_WORDS.me.open}</Text>
              <FeedFace name={view.list.me.name} uri={around.faceOf(view.list.me.person)} />
            </Pressable>
          </View>
          {view.notices.map((n, i) => (
            <View key={`${n.name}-${n.day}-${i}`} style={{ marginTop: space.md, padding: space.lg, paddingBottom: space.xs, borderRadius: radius.lg, backgroundColor: color.surfaceRaised }}>
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.ink }}>{removedWhich(n.name, n.day)}</Text>
              <Text style={{ ...quiet(), color: color.inkSecondary, marginTop: 2 }}>{removedLine(n.by)}</Text>
              <Pressable onPress={() => act.gotIt(i)} accessibilityRole="button" style={{ alignSelf: 'flex-end', minHeight: 48, minWidth: 48, justifyContent: 'center' }} testID="feed-got-it">
                <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{FEED_WORDS.state.gotIt}</Text>
              </Pressable>
            </View>
          ))}
          {alone ? (
            <View style={{ marginTop: space.xl, gap: space.sm }}>
              <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h2, lineHeight: 30, color: color.ink }}>
                {firstAtGym(view.list.gym)}
              </Text>
              <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary }}>{FEED_WORDS.state.firstBody}</Text>
              <View style={{ marginTop: space.md }}>
                <GhostButton label={FEED_WORDS.state.tell} icon="send" onPress={act.tell} testID="feed-tell" />
              </View>
            </View>
          ) : null}
        </View>
      );
  }
}

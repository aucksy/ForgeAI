/**
 * F153 Gym feed: a gym mate's page. It is the app's own Profile page (app/(tabs)/profile.tsx) with the same parts in the
 * same order: the photo with the numbers, the line graph, the months with their workouts (owner, 28 Dec 2026: "the page
 * will look exactly the way it looks to you"). Never draw a part of it here: change the shared part. Data as props.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { usePageFill } from '@/components/ui/PageFill';
import { color, space, type } from '@/theme/tokens';
import { FeedCardView, TopButton } from '@/tracker/components/profile/FeedCard';
import { HistoryChartCard } from '@/tracker/components/profile/HistoryChartCard';
import { MonthHeading, ProfileHead } from '@/tracker/components/profile/ProfileParts';
import { DEFAULT_METRIC, type ChartMetric } from '@/tracker/engine/historyChart';
import { feedRows, type FeedRow } from '@/tracker/services/feedCard';

import { sumFrom } from './feedAnswer';
import { postFacts, postThumbs } from './feedLook';
import { FeedFace } from './FeedFace';
import { FeedFoot, type FeedAround, type FeedPostActions } from './FeedPost';
import { readBody } from './feedText';
import type { FeedPost as Post } from './feedTypes';
import { FEED_WORDS, noBodyWeight } from './feedWords';

export interface FeedProfileProps {
  name: string;
  bio: string | null;
  uri: string | null;
  /** The text of the numbers and the graph; null = their phone sent none yet. */
  sum: string | null;
  months: Record<string, number>;
  posts: readonly Post[];
  today: string;
  around: FeedAround;
  act: FeedPostActions;
  /** Over the page: no internet, or a question without an answer. */
  note?: ReactNode;
  pulling?: boolean;
  onPull?: () => void;
}

type Row = { id: string; dateISO: string; post: Post };
const nothing = (): void => undefined;

export function FeedProfile({ name, bio, uri, sum, months, posts, today, around, act, note, pulling = false, onPull }: FeedProfileProps) {
  const pageFill = usePageFill(); // R-1410: this list runs to the bottom; the round Help button steps aside for it
  const [metric, setMetric] = useState<ChartMetric>(DEFAULT_METRIC);
  // The graph forgets the tapped point when its bars are a new object.
  const numbers = useMemo(() => sumFrom(sum, today), [sum, today]);
  const rows = useMemo(() => feedRows<Row>(posts.map((post) => ({ id: String(post.id), dateISO: post.day, post })), months), [posts, months]);
  return (
    <FlatList<FeedRow<Row>>
      {...pageFill}
      data={rows}
      refreshControl={onPull ? <RefreshControl refreshing={pulling} onRefresh={onPull} colors={[color.accent]} tintColor={color.accent} progressBackgroundColor={color.surfaceRaised} /> : undefined}
      keyExtractor={(r) => r.key}
      renderItem={({ item: r }) => (r.kind === 'month' ? <MonthHeading ym={r.ym} count={r.count} /> : <Card post={r.item.post} name={name} uri={uri} around={around} act={act} />)}
      ListHeaderComponent={
        <View style={{ gap: space.xl, paddingBottom: space.md }}>
          {note}
          <ProfileHead name={name} photo={uri} face={<FeedFace name={name} uri={uri} size={76} />} workouts={numbers ? numbers.workouts : null} weeksInARow={numbers?.streak ?? 0} records={numbers?.records ?? 0} bio={bio} />
          {numbers ? (
            <HistoryChartCard
              visitor
              bars={numbers.bars}
              metric={metric}
              range="weeks"
              units={around.units}
              today={today}
              loading={false}
              failed={false}
              workoutsEver={numbers.workouts}
              onMetric={setMetric}
              onRange={nothing}
              onRetry={nothing}
            />
          ) : null}
          <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>{posts.length === 0 ? FEED_WORDS.profile.none : noBodyWeight(around.units)}</Text>
        </View>
      }
      ListFooterComponent={<BubbleRoom />}
      showsVerticalScrollIndicator={false}
      initialNumToRender={6}
      windowSize={7}
      contentContainerStyle={{ paddingBottom: space.xxl }}
      testID="feed-profile"
    />
  );
}

/** The app's own card of a workout, with the likes at its foot in place of the share button. */
function Card({ post, name, uri, around, act }: { post: Post; name: string; uri: string | null; around: FeedAround; act: FeedPostActions }) {
  const { units } = around;
  const { facts, thumbs } = useMemo(() => {
    const exercises = readBody(post.body);
    return { facts: postFacts(post, exercises, units), thumbs: postThumbs(exercises) };
  }, [post, units]);
  return (
    <FeedCardView
      facts={facts}
      thumbs={thumbs}
      name={name}
      photoUri={uri}
      face={<FeedFace name={name} uri={uri} />}
      onOpen={() => act.open(post)}
      buttonCount={1}
      buttons={<TopButton glyph="more" label={`More for ${facts.title}`} onPress={() => act.menu(post)} testID="feed-more" />}
      foot={<FeedFoot post={post} around={around} act={act} />}
    />
  );
}

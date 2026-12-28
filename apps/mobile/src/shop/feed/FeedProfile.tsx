/**
 * F153 Gym feed: a person as gym mates see them (design D2.4, "Profile"): face, name, line, the workouts of 12 weeks, the
 * hours of each week, then the posts. Also the top of "How gym mates see you". Data as props.
 */
import type { ReactElement } from 'react';
import { FlatList, Text, View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { fmtInt, fmtTotalTime } from '@/lib/format';
import { tinyDate } from '@/lib/date';
import { color, space, type } from '@/theme/tokens';

import { feedRows, type FeedRow } from './feedAnswer';
import { FeedFace } from './FeedFace';
import { FeedPost, type FeedAround, type FeedPostActions } from './FeedPost';
import type { FeedPost as Post, FeedWeeks } from './feedTypes';
import { dayHeading, FEED_WORDS, sharesSince, weekLabel } from './feedWords';

const BAR_ROOM = 96;

export interface FeedProfileProps {
  name: string;
  branch: string | null;
  line: string | null;
  uri: string | null;
  weeks: FeedWeeks;
  posts: readonly Post[];
  around: FeedAround;
  act: FeedPostActions;
  /** Under the numbers, over the posts (the rows of the own page). */
  children?: ReactElement | null;
}

export function FeedProfile({ name, branch, line, uri, weeks, posts, around, act, children }: FeedProfileProps) {
  return (
    <FlatList<FeedRow>
      data={feedRows(posts)}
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
        <View style={{ gap: space.xxl, paddingBottom: space.md }}>
          <View style={{ gap: space.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
              <FeedFace name={name} uri={uri} size={96} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text accessibilityRole="header" style={{ fontFamily: type.display, fontSize: type.size.h2, lineHeight: 30, color: color.ink }}>
                  {name}
                </Text>
                {branch ? <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>{branch}</Text> : null}
              </View>
            </View>
            {line ? <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary }}>{line}</Text> : null}
          </View>
          {weeks.workouts > 0 ? (
            <View accessible>
              <Text style={{ fontFamily: type.monoBold, fontSize: type.size.hero, lineHeight: 46, color: color.ink }}>{fmtInt(weeks.workouts)}</Text>
              <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary }}>{FEED_WORDS.profile.workouts}</Text>
              {weeks.since ? <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted, marginTop: space.xs }}>{sharesSince(weeks.since)}</Text> : null}
            </View>
          ) : (
            <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary }}>{FEED_WORDS.profile.none}</Text>
          )}
          {weeks.workouts > 0 ? <FeedHours weeks={weeks} /> : null}
          {children}
        </View>
      }
      ListFooterComponent={<BubbleRoom />}
      style={{ flex: 1 }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: space.screenX, paddingTop: space.sm, paddingBottom: space.xxl }}
      testID="feed-profile"
    />
  );
}

/** "Hours each week": 12 bars, the oldest at the left. The line at the top is the longest week. */
export function FeedHours({ weeks }: { weeks: FeedWeeks }) {
  const w = weeks.weeks;
  const max = Math.max(1, ...w.map((x) => x.minutes));
  const closed = w.filter((x) => !x.shared).length;
  const from = w[closed] ?? w[0];
  const end = w[w.length - 1];
  const small = { fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted } as const;
  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: space.md }}>
        <Text accessibilityRole="header" style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
          {FEED_WORDS.profile.hours}
        </Text>
        <Text style={small}>{`${FEED_WORDS.profile.longest} ${fmtTotalTime(max * 60)}`}</Text>
      </View>
      <View style={{ height: BAR_ROOM, flexDirection: 'row', alignItems: 'flex-end', gap: 6, borderTopWidth: 1, borderBottomWidth: 1, borderColor: color.border }}>
        {w.map((x) => (
          <View key={x.from} accessible accessibilityLabel={weekLabel(x)} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
            {x.shared ? (
              <View style={{ height: `${Math.max(2, (x.minutes / max) * 100)}%`, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: x.minutes > 0 ? color.accent : color.borderStrong }} />
            ) : (
              <View style={{ height: '34%', borderTopLeftRadius: 4, borderTopRightRadius: 4, borderWidth: 1, borderBottomWidth: 0, borderColor: color.borderStrong }} />
            )}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {closed > 0 ? <Text style={{ ...small, flex: closed }}>{FEED_WORDS.profile.notShared}</Text> : null}
        <View style={{ flex: closed > 0 ? undefined : 1, flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
          {from && closed < w.length - 2 ? <Text style={small}>{tinyDate(from.from)}</Text> : null}
          {end ? <Text style={small}>{tinyDate(end.from)}</Text> : null}
        </View>
      </View>
    </View>
  );
}

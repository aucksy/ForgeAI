/**
 * F153 Gym feed: one post. The person with the date, the workout's name, its numbers and first exercises, and beside them the
 * body with the muscles of this workout lit. At the foot who likes it and one Like button (`FeedFoot`, also used on a gym
 * mate's page and on the page of a workout). On an own post that gym mates do not see yet, the time stands in place of the
 * date. A short form for the first page (no `act`): no exercises, nothing to tap. Data as props; the words are feedWords.ts.
 */
import { memo, useMemo, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/ui';
import { TEXT_SCALE_CAP } from '@/components/ui/a11y';
import { tap } from '@/lib/haptics';
import type { UnitSystem } from '@/lib/units';
import { drawnGrowth } from '@/lib/wholeWords';
import { color, radius, space, type } from '@/theme/tokens';
import type { BodyFigure } from '@/tracker/catalog/bodyMapPaths';
import { BodyMap } from '@/tracker/components/BodyMap';
import { TopButton } from '@/tracker/components/profile/FeedCard';
import { feedDate } from '@/tracker/services/feedCard';

import { likedByMe, likerNames } from './feedAnswer';
import { litLevels, postSide } from './feedBody';
import { FeedFace } from './FeedFace';
import { numbersFit } from './feedLook';
import { readBody, readMuscles } from './feedText';
import type { FeedMe, FeedPerson, FeedPost as Post } from './feedTypes';
import { FEED_WORDS, likedBy, postLines, postStats, seeAll, seenLine } from './feedWords';

/** What a post needs from the feed around it. */
export interface FeedAround {
  me: Pick<FeedMe, 'person' | 'name' | 'branch'>;
  people: Readonly<Record<string, FeedPerson>>;
  /** More than one branch: the branch stands before the date. */
  branches: number;
  units: UnitSystem;
  figure: BodyFigure;
  now: number;
  /** The picture of a person; null = the initials. */
  faceOf: (person: number) => string | null;
}

/** What the parts of a post do. */
export interface FeedPostActions {
  person: (person: number) => void;
  open: (post: Post) => void;
  like: (post: Post) => void;
  likers: (post: Post) => void;
  menu: (post: Post) => void;
}

const BODY = 144;
const SHORT_BODY = 104;

/** Whose post it is. */
export function whoOf(post: Pick<Post, 'person'>, { me, people, branches }: Pick<FeedAround, 'me' | 'people' | 'branches'>): { own: boolean; name: string; branch: string | null } {
  const own = post.person === me.person;
  const p = own ? me : people[String(post.person)];
  return { own, name: p?.name ?? 'A member', branch: branches > 1 ? (p?.branch ?? null) : null };
}

export interface FeedPostProps {
  post: Post;
  around: FeedAround;
  /** None = the example on the first page: the short card, nothing to tap. */
  act?: FeedPostActions;
}

export const FeedPost = memo(function FeedPost({ post, around, act }: FeedPostProps) {
  const { units, figure } = around;
  const { own, name, branch } = whoOf(post, around);
  const exercises = useMemo(() => readBody(post.body), [post.body]);
  const levels = useMemo(() => litLevels(readMuscles(post.muscles)), [post.muscles]);
  const stats = postStats(post, units);
  const lines = postLines(exercises);
  const more = seeAll(exercises.length);
  const card = { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, paddingHorizontal: space.lg } as const;

  // Always ONE row (owner's phone, 12 Oct 2026). At a large text size all numbers grow by the same part, as far as the row has
  // room, so they keep one size and one line and no word breaks. "Total kg lifted" takes a second line.
  const { width, fontScale } = useWindowDimensions();
  const [row, setRow] = useState<number | null>(null);
  const figureRoom = levels.size > 0 ? (act ? BODY : SHORT_BODY) / 2 + space.lg : 0;
  // The first drawing takes the width of a card on a page (the example stands inside another card); the row says its true width
  // right after it.
  const room = row ?? width - 2 * (space.screenX + space.lg + 1) - (act ? 0 : 2 * (space.lg + 1)) - figureRoom;
  const fit = numbersFit(stats, room, { value: type.size.h3, label: type.size.caption, gap: space.md });
  // The SIZE shrinks, and the cap is always the same: React Native keeps the measured width of a text by its size, and not by its
  // cap, so a text with a new cap kept its old, wider box and the kg number beside it was cut ("3,0...", 2 Jan 2027).
  const cap = TEXT_SCALE_CAP.body;
  const small = Math.min(1, fit / drawnGrowth(fontScale, cap));
  const numbers = (
    <View testID="feed-post-numbers" onLayout={(e) => setRow(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', columnGap: space.md }}>
      {stats.map((s) => (
        <View key={s.label} style={{ flexShrink: s.label.includes(' ') ? 1 : 0, minWidth: 0 }}>
          <Text numberOfLines={1} maxFontSizeMultiplier={cap} style={{ fontFamily: type.monoBold, fontSize: type.size.h3 * small, color: color.ink }}>{s.value}</Text>
          <Text numberOfLines={2} maxFontSizeMultiplier={cap} style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption * small, color: color.inkMuted, marginTop: 1 }}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
  const body = (height: number) =>
    levels.size > 0 ? (
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <BodyMap levels={levels} figure={figure} height={height} labels={false} side={postSide(levels, figure)} />
      </View>
    ) : null;
  const nameLine = (
    <Text numberOfLines={1} style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
      {name}
    </Text>
  );
  const under = { fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 19, color: color.inkMuted } as const;

  if (!act) {
    return (
      <View accessible accessibilityLabel={[name, branch, post.name, ...stats.map((s) => `${s.label} ${s.value}`)].filter(Boolean).join(', ')} style={{ ...card, flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.md }} testID="feed-post-short">
        <View style={{ flex: 1, minWidth: 0, gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 }}>
            <FeedFace name={name} uri={around.faceOf(post.person)} />
            <View style={{ flex: 1, minWidth: 0 }}>
              {nameLine}
              {branch ? (
                <Text numberOfLines={1} style={under}>
                  {branch}
                </Text>
              ) : null}
              <Text numberOfLines={2} style={{ fontFamily: type.heading, fontSize: type.size.h3, lineHeight: 22, color: color.ink }}>
                {post.name}
              </Text>
            </View>
          </View>
          {numbers}
        </View>
        {body(SHORT_BODY)}
      </View>
    );
  }

  const when = [branch, (own ? seenLine(post.showAt, around.now) : null) ?? feedDate(post.day)].filter(Boolean).join(' · ');
  return (
    <View style={{ ...card, paddingTop: space.md, paddingBottom: own && !post.likes ? space.lg : space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
        <Pressable
          onPress={() => act.person(post.person)}
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${when}`}
          style={{ flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md }}
          testID="feed-post-person"
        >
          <FeedFace name={name} uri={around.faceOf(post.person)} />
          <View style={{ flex: 1, minWidth: 0 }}>
            {nameLine}
            <Text style={under}>{when}</Text>
          </View>
        </Pressable>
        <View style={{ marginRight: -space.md }}>
          <TopButton glyph="more" label={FEED_WORDS.post.menu} onPress={() => act.menu(post)} testID="feed-more" />
        </View>
      </View>

      <Pressable
        onPress={() => act.open(post)}
        accessibilityRole="button"
        accessibilityLabel={[post.name, ...stats.map((s) => `${s.label} ${s.value}`), ...lines.map((l) => `${l.sets} ${l.name}`), more].filter(Boolean).join('. ')}
        style={{ flexDirection: 'row', gap: space.lg, paddingTop: space.md }}
        testID="feed-post-open"
      >
        <View style={{ flex: 1, minWidth: 0, gap: space.md }}>
          <Text numberOfLines={2} style={{ fontFamily: type.heading, fontSize: type.size.h2, lineHeight: 28, color: color.ink }}>
            {post.name}
          </Text>
          {numbers}
          <View style={{ gap: space.xs }}>
            {lines.map((l, i) => (
              <View key={`${i}-${l.name}`} style={{ flexDirection: 'row', gap: space.sm }}>
                <Text style={under}>{l.sets}</Text>
                <Text style={{ ...under, flex: 1, color: color.inkSecondary }}>{l.name}</Text>
              </View>
            ))}
          </View>
          {more ? <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{more}</Text> : null}
        </View>
        {body(BODY)}
      </Pressable>

      <FeedFoot post={post} around={around} act={act} top={space.sm} />
    </View>
  );
});

/**
 * The foot of a post, as in most feeds: under a thin line, at the left, a thumbs up, and beside it who likes the post. The
 * own post has no thumbs up, and no foot without a like. `top`: room over the line; null = no line (page of a workout).
 */
export function FeedFoot({ post, around, act, top = 0 }: { post: Post; around: FeedAround; act: Pick<FeedPostActions, 'like' | 'likers'>; top?: number | null }) {
  const { me, people } = around;
  const mine = likedByMe(post, me);
  const likes = likedBy(likerNames(post, people, me), post.likes, mine);
  const own = post.person === me.person;
  if (own && !likes) return null;
  const line = top === null ? null : { marginTop: top, borderTopWidth: 1, borderTopColor: color.border };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, ...line }}>
      {own ? null : <LikeButton liked={mine} word={!likes} onPress={() => act.like(post)} testID="feed-like" />}
      {likes ? (
        <Pressable onPress={() => act.likers(post)} accessibilityRole="button" accessibilityLabel={likes} style={{ flex: 1, minHeight: 48, justifyContent: 'center' }} testID="feed-post-likers">
          <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 19, color: color.inkMuted }}>{likes}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A thumbs up, filled when this member likes the post. `word`: "Like" beside it while nobody likes the post. */
function LikeButton({ liked, word, onPress, testID }: { liked: boolean; word: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: liked }}
      accessibilityLabel={liked ? FEED_WORDS.post.liked : FEED_WORDS.post.like}
      style={{ minWidth: 48, minHeight: 48, marginLeft: -space.md, paddingLeft: space.md, marginRight: word ? 0 : -space.md, flexDirection: 'row', alignItems: 'center', gap: space.md }}
      testID={testID}
    >
      <Icon name="thumbs-up" size={24} color={liked ? color.accent : color.ink} filled={liked} />
      {word ? <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>{FEED_WORDS.post.like}</Text> : null}
    </Pressable>
  );
}

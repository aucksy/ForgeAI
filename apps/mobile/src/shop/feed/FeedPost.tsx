/**
 * F153 Gym feed: one post. The person with the date, the workout's name, its numbers and first exercises, and beside them the
 * body with the muscles of this workout lit. At the foot who likes it and one Like button (`FeedFoot`, also used on a gym
 * mate's page and on the page of a workout). On an own post that gym mates do not see yet, the time stands in place of the
 * date. A short form for the first page (no `act`): no exercises, nothing to tap. Data as props; the words are feedWords.ts.
 */
import { memo, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import { tap } from '@/lib/haptics';
import type { UnitSystem } from '@/lib/units';
import { color, radius, space, type } from '@/theme/tokens';
import type { BodyFigure } from '@/tracker/catalog/bodyMapPaths';
import { BodyMap } from '@/tracker/components/BodyMap';
import { feedDate } from '@/tracker/services/feedCard';

import { likedByMe, likerNames } from './feedAnswer';
import { litLevels, postSide } from './feedBody';
import { FeedFace } from './FeedFace';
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

  const numbers = (
    // Always ONE row, as on Profile (owner's phone, 12 Oct 2026): at a large text size they shrink a little to fit.
    <View style={{ flexDirection: 'row', columnGap: space.md }}>
      {stats.map((s) => (
        <View key={s.label} style={{ flexShrink: 1, minWidth: 0 }}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontFamily: type.monoBold, fontSize: type.size.h3, color: color.ink }}>{s.value}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted, marginTop: 1 }}>{s.label}</Text>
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
    <View style={{ ...card, paddingTop: space.md, paddingBottom: space.sm }}>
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
        <More onPress={() => act.menu(post)} label={FEED_WORDS.post.menu} testID="feed-more" />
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

/** Who likes a post, and the Like button on a gym mate's. An own post without a like has no foot. `top`: room over it. */
export function FeedFoot({ post, around, act, top = 0 }: { post: Post; around: FeedAround; act: Pick<FeedPostActions, 'like' | 'likers'>; top?: number }) {
  const { me, people } = around;
  const mine = likedByMe(post, me);
  const likes = likedBy(likerNames(post, people, me), post.likes, mine);
  const own = post.person === me.person;
  if (own && !likes) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, marginTop: top }}>
      {likes ? (
        <Pressable onPress={() => act.likers(post)} accessibilityRole="button" accessibilityLabel={likes} style={{ flex: 1, minHeight: 48, justifyContent: 'center' }} testID="feed-post-likers">
          <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 19, color: color.inkMuted }}>{likes}</Text>
        </Pressable>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {own ? null : <LikeButton liked={mine} onPress={() => act.like(post)} testID="feed-like" />}
    </View>
  );
}

/** The three dots at the right of a person's name. */
function More({ onPress, label, testID }: { onPress: () => void; label: string; testID: string }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: 48, height: 48, marginRight: -space.md, alignItems: 'center', justifyContent: 'center', gap: 4 }}
      testID={testID}
    >
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color.inkMuted }} />
      ))}
    </Pressable>
  );
}

function LikeButton({ liked, onPress, testID }: { liked: boolean; onPress: () => void; testID: string }) {
  const ink = liked ? color.onAccent : color.ink;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: liked }}
      accessibilityLabel={liked ? FEED_WORDS.post.liked : FEED_WORDS.post.like}
      style={{ minHeight: 48, justifyContent: 'center' }}
      testID={testID}
    >
      <View style={{ minHeight: 36, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: liked ? color.accent : color.borderStrong, backgroundColor: liked ? color.accent : 'transparent', flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Icon name="heart" size={16} color={ink} />
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: ink }}>{liked ? FEED_WORDS.post.liked : FEED_WORDS.post.like}</Text>
      </View>
    </Pressable>
  );
}

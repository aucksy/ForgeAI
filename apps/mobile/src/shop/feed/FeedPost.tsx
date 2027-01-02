/**
 * F153 Gym feed: one post, in the look of the app's own workout card on Profile (`FeedCardView`): the person with the date, the
 * workout's name, the shared row of numbers and the first exercises, with the same words, sizes and spaces (owner, 2 Jan 2027: a
 * new page matches the design of the software it is for). Beside the exercises the body with the muscles of this workout lit, in
 * place of the round pictures. At the foot who likes it and one Like button (`FeedFoot`, also used on a gym mate's page and on
 * the page of a workout). On an own post that gym mates do not see yet, the time stands in place of the date. A short form for
 * the first page (no `act`): no exercises, nothing to tap. Data as props; the words are feedWords.ts and `feedCardFacts`.
 */
import { memo, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import { tap } from '@/lib/haptics';
import type { UnitSystem } from '@/lib/units';
import { color, radius, space, type } from '@/theme/tokens';
import type { BodyFigure } from '@/tracker/catalog/bodyMapPaths';
import { BodyMap } from '@/tracker/components/BodyMap';
import { TopButton } from '@/tracker/components/profile/FeedCard';
import { StatsRow } from '@/tracker/components/StatsRow';

import { likedByMe, likerNames } from './feedAnswer';
import { litLevels, postSide } from './feedBody';
import { FeedFace } from './FeedFace';
import { postFacts } from './feedLook';
import { readBody, readMuscles } from './feedText';
import type { FeedMe, FeedPerson, FeedPost as Post } from './feedTypes';
import { FEED_WORDS, likedBy, seenLine } from './feedWords';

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

/** The body is as high as three exercises and the line under them. */
const BODY = 104;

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
  const f = useMemo(() => postFacts(post, exercises, units), [post, exercises, units]);
  const said = f.stats.map((s) => `${s.label} ${s.value}`);
  const card = { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, paddingHorizontal: space.lg } as const;

  const title = <Text style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{f.title}</Text>;
  const body =
    levels.size > 0 ? (
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <BodyMap levels={levels} figure={figure} height={BODY} labels={false} side={postSide(levels, figure)} />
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
      <View accessible accessibilityLabel={[name, branch, f.title, ...said].filter(Boolean).join(', ')} style={{ ...card, gap: space.md, paddingVertical: space.md }} testID="feed-post-short">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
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
              </View>
            </View>
            {title}
          </View>
          {body}
        </View>
        <StatsRow stats={f.stats} />
      </View>
    );
  }

  const when = [branch, (own ? seenLine(post.showAt, around.now) : null) ?? f.date].filter(Boolean).join(' · ');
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
        accessibilityLabel={[f.title, ...said, ...f.rows.map((r) => r.text), f.more].filter(Boolean).join('. ')}
        style={{ gap: space.md, paddingTop: space.md }}
        testID="feed-post-open"
      >
        {title}
        <StatsRow stats={f.stats} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.lg }}>
          <View style={{ flex: 1, minWidth: 0, gap: space.sm }}>
            {f.rows.map((r) => (
              <Text key={r.exerciseId} style={{ fontFamily: type.bodyMedium, fontSize: type.size.body, color: color.ink }}>
                {r.text}
              </Text>
            ))}
            {f.more ? <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary, paddingTop: space.xs }}>{f.more}</Text> : null}
          </View>
          {body}
        </View>
      </Pressable>

      <FeedFoot post={post} around={around} act={act} top={space.md} />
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

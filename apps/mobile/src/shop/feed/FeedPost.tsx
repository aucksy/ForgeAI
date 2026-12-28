/**
 * F153 Gym feed: one post (design D2.4). The person, the workout's name, its numbers and first exercises, and beside
 * them the body with the muscles of this workout lit. At the foot who likes it and one Like button. The opened post
 * (`open`) shows both sides of the body and every set, with the likes under its numbers. Two short forms: the preview of
 * the first page (no `act`), without exercises; and in a list the own post that gym mates do not see yet, one row.
 * Data as props; the words are feedWords.ts.
 */
import { memo, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import { tap } from '@/lib/haptics';
import type { UnitSystem } from '@/lib/units';
import { color, radius, space, type } from '@/theme/tokens';
import type { BodyFigure } from '@/tracker/catalog/bodyMapPaths';
import { BodyMap } from '@/tracker/components/BodyMap';

import { likedByMe, likerNames } from './feedAnswer';
import { litLevels, postSide } from './feedBody';
import { FeedFace } from './FeedFace';
import { readBody, readMuscles } from './feedText';
import type { FeedExercise, FeedMe, FeedPerson, FeedPost as Post } from './feedTypes';
import { dayHeading, FEED_WORDS, likedBy, postLines, postStats, seeAll, seenFrom, setMark, setText } from './feedWords';

/** What a post needs from the feed around it. */
export interface FeedAround {
  me: Pick<FeedMe, 'person' | 'name' | 'branch'>;
  people: Readonly<Record<string, FeedPerson>>;
  /** More than one branch: the branch stands under the name. */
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
const MARK_WIDTH = 72;

export interface FeedPostProps {
  post: Post;
  around: FeedAround;
  /** None = the preview of the first page: the short card, nothing to tap. */
  act?: FeedPostActions;
  open?: boolean;
}

export const FeedPost = memo(function FeedPost({ post, around, act, open = false }: FeedPostProps) {
  const { me, people, units, figure } = around;
  const own = post.person === me.person;
  const name = own ? me.name : (people[String(post.person)]?.name ?? 'A member');
  const branch = around.branches > 1 ? (own ? me.branch : people[String(post.person)]?.branch) : null;
  const exercises = useMemo(() => readBody(post.body), [post.body]);
  const levels = useMemo(() => litLevels(readMuscles(post.muscles)), [post.muscles]);
  const stats = postStats(post, units);
  const lines = postLines(exercises);
  const more = seeAll(exercises.length);
  const wait = own ? seenFrom(post.showAt, around.now) : null;
  const liked = likedByMe(post, me);
  const likes = likedBy(likerNames(post, people, me), post.likes);

  const numbers = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: open ? space.xxl : space.lg, rowGap: space.sm }}>
      {stats.map((s) => (
        <View key={s.label}>
          <Text style={{ fontFamily: type.monoBold, fontSize: open ? type.size.h2 : type.size.h3, color: color.ink }}>{s.value}</Text>
          <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted, marginTop: 1 }}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
  const title = (
    <Text
      accessibilityRole={open ? 'header' : undefined}
      numberOfLines={open ? undefined : 2}
      style={{ fontFamily: type.heading, fontSize: open ? type.size.h1 : type.size.h2, lineHeight: open ? 34 : 28, color: color.ink }}
    >
      {post.name}
    </Text>
  );
  const body = (side?: 'front' | 'back', height = open ? 220 : BODY) => (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <BodyMap levels={levels} figure={figure} height={height} labels={false} side={side} />
    </View>
  );
  const waitLine = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <Icon name="clock" size={16} color={color.inkMuted} />
      <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 19, color: color.inkMuted }}>{wait}</Text>
    </View>
  );
  // Who likes it and the Like button, or from when gym mates see it.
  const foot =
    act && (wait || likes || !own) ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, marginTop: open ? 0 : space.sm }}>
        {wait ? (
          <View style={{ flex: 1 }}>{waitLine}</View>
        ) : likes ? (
          <Pressable onPress={() => act.likers(post)} accessibilityRole="button" accessibilityLabel={likes} style={{ flex: 1, minHeight: 48, justifyContent: 'center' }} testID="feed-post-likers">
            <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 19, color: color.inkMuted }}>{likes}</Text>
          </Pressable>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {own ? null : <LikeButton liked={liked} onPress={() => act.like(post)} testID="feed-like" />}
      </View>
    ) : null;

  // The head of both short forms: the face, and beside it the workout's name (in the preview under the person's name).
  const card = { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, paddingHorizontal: space.lg } as const;
  const head = (withName: boolean) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 }}>
      <FeedFace name={name} uri={around.faceOf(post.person)} />
      <View style={{ flex: 1, minWidth: 0 }}>
        {withName ? (
          <Text numberOfLines={1} style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
            {name}
          </Text>
        ) : null}
        {withName && branch ? (
          <Text numberOfLines={1} style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>
            {branch}
          </Text>
        ) : null}
        <Text numberOfLines={2} style={{ fontFamily: type.heading, fontSize: type.size.h3, lineHeight: 22, color: color.ink }}>
          {post.name}
        </Text>
      </View>
    </View>
  );

  if (!open && !act) {
    return (
      <View accessible accessibilityLabel={[name, branch, post.name, ...stats.map((s) => `${s.label} ${s.value}`)].filter(Boolean).join(', ')} style={{ ...card, flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.md }} testID="feed-post-short">
        <View style={{ flex: 1, minWidth: 0, gap: space.md }}>
          {head(true)}
          {numbers}
        </View>
        {levels.size > 0 ? body(postSide(levels, figure), SHORT_BODY) : null}
      </View>
    );
  }

  if (!open && act && wait) {
    return (
      <View style={card}>
        <Pressable onPress={() => act.open(post)} accessibilityRole="button" accessibilityLabel={`${post.name}. ${wait}`} style={{ paddingTop: space.sm, paddingBottom: space.md, gap: space.xs }} testID="feed-post-open">
          <View style={{ paddingRight: 48 - space.md }}>{head(false)}</View>
          {waitLine}
        </Pressable>
        {/* Beside the row and not in it, so that a screen reader finds both. */}
        <View style={{ position: 'absolute', top: space.sm, right: space.lg }}>
          <More onPress={() => act.menu(post)} label={FEED_WORDS.post.menu} testID="feed-more" />
        </View>
      </View>
    );
  }

  return (
    <View style={open ? { gap: space.lg } : { ...card, paddingTop: space.md, paddingBottom: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
        <Pressable
          onPress={act ? () => act.person(post.person) : undefined}
          disabled={!act}
          accessibilityRole={act ? 'button' : undefined}
          accessibilityLabel={branch ? `${name}, ${branch}` : name}
          style={{ flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md }}
          testID="feed-post-person"
        >
          <FeedFace name={name} uri={around.faceOf(post.person)} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
              {name}
            </Text>
            {branch ? (
              <Text numberOfLines={1} style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>
                {branch}
              </Text>
            ) : null}
          </View>
        </Pressable>
        {act ? <More onPress={() => act.menu(post)} label={FEED_WORDS.post.menu} testID="feed-more" /> : null}
      </View>

      {open ? (
        <>
          <View style={{ gap: space.xs }}>
            {title}
            <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>{dayHeading(post.day)}</Text>
          </View>
          {numbers}
          {foot}
          <View style={{ paddingVertical: space.lg }}>{body()}</View>
          <View style={{ gap: space.xl }}>
            {exercises.map((e, i) => (
              <Sets key={`${i}-${e.name}`} e={e} units={units} />
            ))}
          </View>
        </>
      ) : (
        <Pressable
          onPress={act ? () => act.open(post) : undefined}
          disabled={!act}
          accessibilityRole={act ? 'button' : undefined}
          accessibilityLabel={[post.name, ...stats.map((s) => `${s.label} ${s.value}`), ...lines.map((l) => `${l.sets} ${l.name}`), more].filter(Boolean).join('. ')}
          style={{ flexDirection: 'row', gap: space.lg, paddingTop: space.md }}
          testID="feed-post-open"
        >
          <View style={{ flex: 1, minWidth: 0, gap: space.md }}>
            {title}
            {numbers}
            <View style={{ gap: space.xs }}>
              {lines.map((l, i) => (
                <View key={`${i}-${l.name}`} style={{ flexDirection: 'row', gap: space.sm }}>
                  <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 19, color: color.inkMuted }}>{l.sets}</Text>
                  <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 19, color: color.inkSecondary }}>{l.name}</Text>
                </View>
              ))}
            </View>
            {more && act ? <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{more}</Text> : null}
          </View>
          {levels.size > 0 ? body(postSide(levels, figure)) : null}
        </Pressable>
      )}

      {open ? null : foot}
    </View>
  );
});

/** The three dots at the right of a person's name. */
export function More({ onPress, label, testID }: { onPress: () => void; label: string; testID: string }) {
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

/** One exercise of the opened post: its name, then one line for each set. */
function Sets({ e, units }: { e: FeedExercise; units: UnitSystem }) {
  let n = 0;
  return (
    <View style={{ gap: space.sm }}>
      <Text accessibilityRole="header" style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
        {e.name}
      </Text>
      <View style={{ gap: 6 }}>
        {e.sets.map((s, i) => {
          const mark = setMark(s);
          if (!mark) n += 1;
          return (
            <View key={i} accessible style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.md }}>
              <Text style={{ minWidth: MARK_WIDTH, fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>{mark ?? n}</Text>
              <Text style={{ flex: 1, fontFamily: type.mono, fontSize: type.size.body, color: mark ? color.inkSecondary : color.ink }}>{setText(s, units)}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * F153 Gym feed: a workout from the feed. It is the app's own page of a saved workout (app/session/[id].tsx) with the same
 * parts: the name and the day, the numbers, each exercise with its sets. Only the person and the likes are added. Never
 * draw a part of it here: change the shared part. Data as props.
 */
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { weightUnitOf } from '@/lib/units';
import { color, space, type } from '@/theme/tokens';
import { countingText, ExerciseSetsCard, WorkoutHead, WorkoutStats } from '@/tracker/components/WorkoutDetail';
import { Avatar } from '@/tracker/components/profile/Avatar';

import { postFacts, postLoadMode, postLogType, postRows, workoutStats } from './feedLook';
import { FeedFoot, whoOf, type FeedAround, type FeedPostActions } from './FeedPost';
import { readBody } from './feedText';
import type { FeedPost as Post } from './feedTypes';
import { seenLine } from './feedWords';

export interface FeedWorkoutProps {
  post: Post;
  around: FeedAround;
  act: FeedPostActions;
  /** The reader's own exercise of each catalogue key: a tap on its name opens that page. */
  exerciseIds: ReadonlyMap<string, string>;
  onExercise: (id: string) => void;
}

export function FeedWorkout({ post, around, act, exerciseIds, onExercise }: FeedWorkoutProps) {
  const { units } = around;
  const exercises = useMemo(() => readBody(post.body), [post.body]);
  const facts = useMemo(() => postFacts(post, exercises, units), [post, exercises, units]);
  const { own, name } = whoOf(post, around);
  const wait = own ? seenLine(post.showAt, around.now) : null;
  return (
    <View testID="feed-workout" collapsable={false} style={{ gap: space.lg }}>
      <WorkoutHead title={facts.title} when={facts.date} />
      <View style={{ gap: space.md }}>
        <Pressable onPress={() => act.person(post.person)} accessibilityRole="button" accessibilityLabel={wait ? `${name}. ${wait}` : name} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md }} testID="feed-post-person">
          <Avatar uri={around.faceOf(post.person)} name={name} size={32} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
              {name}
            </Text>
            {wait ? <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>{wait}</Text> : null}
          </View>
        </Pressable>
        <WorkoutStats stats={workoutStats(facts, exercises)} />
        <FeedFoot post={post} around={around} act={act} top={null} />
      </View>
      <View style={{ gap: space.md }}>
        {exercises.map((e, i) => {
          const lt = postLogType(e);
          const id = e.key ? exerciseIds.get(e.key) : undefined;
          return (
            <ExerciseSetsCard
              key={`${i}-${e.name}`}
              name={e.name}
              catalogKey={e.key}
              counting={countingText(lt, postLoadMode(e), weightUnitOf(units))}
              rows={postRows(e, units)}
              lt={lt}
              onOpen={id ? () => onExercise(id) : undefined}
            />
          );
        })}
      </View>
    </View>
  );
}

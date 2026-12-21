/**
 * F438 (part A, task 4.1): one exercise on "Pick exercises". The picture (a tap opens the demo, as in every
 * exercise list), the name and the equipment word; on the right a round badge: an empty ring, or the gym's
 * colour with the pick's number (1 for the first pick: the workout's order). The rest of the row ticks and
 * unticks it (a button beside the picture, never around it).
 */
import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { color, radius, space, type } from '@/theme/tokens';

import type { TrackerExercise } from '../db/exerciseInfo';
import { ExerciseThumb } from './ExerciseThumb';
import { GEAR_LABEL } from './ExercisePickerList';

export const PickRow = memo(function PickRow({
  ex,
  number,
  onToggle,
  onDemo,
}: {
  ex: TrackerExercise;
  /** The pick's number (1, 2, …), or null when not picked. */
  number: number | null;
  onToggle: (ex: TrackerExercise) => void;
  onDemo: (ex: TrackerExercise) => void;
}) {
  const gear = GEAR_LABEL[ex.equipment];
  const picked = number != null;
  // R-874 (19 Dec 2026): the picture is its own button beside the tick area, not inside it, so iPhone screen
  // readers and phone tests can reach both (a button inside a button is hidden on iPhone).
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: 64,
        paddingLeft: space.md,
        borderRadius: radius.md,
        backgroundColor: color.surface,
        borderWidth: 1,
        borderColor: picked ? color.accent : color.border,
      }}
    >
      <ExerciseThumb catalogKey={ex.catalogKey} name={ex.name} size={44} media={{ uri: ex.mediaUri, type: ex.mediaType }} onPress={() => onDemo(ex)} testID="exercise-thumb-show-how-to-do" />
      <Pressable
        onPress={() => onToggle(ex)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: picked }}
        accessibilityLabel={`${ex.name}, ${gear}${picked ? `, number ${number}` : ''}`}
        testID="pick-row"
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          minHeight: 64,
          paddingRight: space.md,
          paddingVertical: space.sm,
          opacity: pressed ? 0.7 : 1,
        })}
      >
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
          {ex.name}
        </Text>
        <Text numberOfLines={1} style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }}>
          {gear}
        </Text>
      </View>
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: picked ? 0 : 2,
          borderColor: color.borderStrong,
          backgroundColor: picked ? color.accent : 'transparent',
        }}
      >
        {picked ? <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.onAccent }}>{number}</Text> : null}
      </View>
      </Pressable>
    </View>
  );
});

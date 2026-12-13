/**
 * The small picture beside an exercise (Phase 2) — still, never animated, so long lists
 * stay calm. Tapping it opens the moving demo (`ExerciseDemoSheet`).
 *
 * Source, in order: the member's own photo (custom exercises), a play badge for their own
 * video, the bundled library picture, else the plain dumbbell mark the app used before.
 */
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui';
import { isLightLook } from '@/theme/brandTokens';
import { color } from '@/theme/tokens';

import { catalogEntry } from '../catalog/exerciseCatalog';
import { thumbChoice } from '../catalog/pictureChoice';
import { Glyph } from './TrackerGlyph';

export interface ThumbMedia {
  uri: string | null;
  type: 'image' | 'video' | null;
}

/** Does this exercise have anything to show when its picture is tapped? */
export function hasDemo(catalogKey: string | null | undefined, custom?: ThumbMedia | null): boolean {
  return Boolean(custom?.uri) || thumbChoice(catalogKey) != null || (catalogEntry(catalogKey)?.steps.length ?? 0) > 0;
}

export function ExerciseThumb({
  catalogKey,
  name,
  size = 38,
  media,
  onPress,
  testID = 'exercise-thumb-show-how-to-do',
}: {
  exerciseId?: string;
  catalogKey: string | null;
  name: string;
  size?: number;
  media?: ThumbMedia | null;
  /** Opens the demo. Omitted (or nothing to show) → a plain, non-tappable picture. */
  onPress?: () => void;
  /** Hidden test name (R-874), passed through to the touchable. */
  testID?: string;
}) {
  // UAT A-09 (30 Oct 2026): rows with no clip thumbnail showed a plain dumbbell next to rows with a
  // drawing. Use the exercise's start picture when it has one, so the list has one look.
  // R-280: the close-up crop of that picture, in the app's colours (the whole start picture shrank
  // a person and a machine to a speck at 38 dp). R-491: the orange-tank close-up wins over the old
  // line drawing, so the list has one look; the drawing only where there is no picture.
  const choice = thumbChoice(catalogKey);
  const bundled = choice?.drawing ? choice : null;
  const still = choice && !choice.drawing ? choice.source : null;
  const tappable = onPress != null && hasDemo(catalogKey, media);
  const r = Math.round(size * 0.28);
  // The member's photo can be gone (replaced mid-workout, or a restore on another phone):
  // fall back to the library drawing or the plain mark instead of a blank square.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  useEffect(() => setFailedUri(null), [media?.uri]);
  const ownPhoto = media?.uri && media.type === 'image' && failedUri !== media.uri ? media.uri : null;

  let body;
  if (ownPhoto) {
    body = (
      <Image
        source={{ uri: ownPhoto }}
        style={{ width: size, height: size, borderRadius: r }}
        contentFit="cover"
        onError={() => setFailedUri(ownPhoto)}
        accessibilityIgnoresInvertColors
      />
    );
  } else if (media?.uri && media.type === 'video') {
    body = (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: r,
          backgroundColor: color.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Glyph name="play" size={Math.round(size * 0.45)} color={color.accent} />
      </View>
    );
  } else if (bundled || still) {
    // A clip's line drawing on the raised surface; a picture (R-280) is drawn on the card colour,
    // so it fills the square.
    body = (
      <Image
        source={bundled ? bundled.source : still}
        style={{
          width: size,
          height: size,
          borderRadius: r,
          backgroundColor: bundled ? color.surfaceRaised : color.surface,
          borderWidth: 1,
          borderColor: color.border,
        }}
        contentFit={bundled ? 'contain' : 'cover'}
        // Light mode: the clip drawings are white lines on nothing; on the light look they are drawn in ink.
        tintColor={bundled && isLightLook() ? color.inkSecondary : undefined}
        accessibilityIgnoresInvertColors
      />
    );
  } else {
    body = (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="dumbbell" size={Math.round(size * 0.47)} color={color.accent} />
      </View>
    );
  }

  if (!tappable) return body;
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Show how to do ${name}`} testID={testID}>
      {body}
    </Pressable>
  );
}

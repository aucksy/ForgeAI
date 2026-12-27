/**
 * R-1287: draws a page as one picture (lib/useOnePicture.ts). The page is there from the start, unseen and closed to
 * taps and to screen readers. After QUIET_MS grey shapes stand in its place; then the page comes in while they go, so
 * the place is never empty in between. Everything stands at its final place.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { FADE_MS, QUIET_MS, type Phase } from '@/lib/firstView';

import { motionMode, useReduceMotion } from './useReduceMotion';

export function OnePicture({ phase, grey, children }: { phase: Phase; grey: ReactNode; children: ReactNode }) {
  const shown = phase === 'shown';
  const reduced = useReduceMotion();
  const [atOnce] = useState(shown);
  const [greyUp, setGreyUp] = useState(!shown);
  const page = useSharedValue(shown ? 1 : 0);
  const shapes = useSharedValue(0);
  // The wait runs beside the app's own work: while the page is being built, nothing else could count these 300 ms.
  useEffect(() => {
    if (atOnce) return;
    const mode = motionMode(false);
    shapes.value = withDelay(QUIET_MS, withTiming(1, { duration: reduced ? 0 : FADE_MS, reduceMotion: mode }), mode);
    // Once, with the first draw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!shown || atOnce) return undefined;
    if (shapes.value > 0 && !reduced) {
      const soft = { duration: FADE_MS, reduceMotion: motionMode(false) };
      page.value = withTiming(1, soft);
      shapes.value = withTiming(0, soft);
    } else {
      page.value = 1;
      shapes.value = 0;
    }
    const gone = setTimeout(() => setGreyUp(false), FADE_MS + 40);
    return () => clearTimeout(gone);
    // Only the moment it turns to 'shown' counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  const pageSeen = useAnimatedStyle(() => ({ opacity: page.value }));
  const shapesSeen = useAnimatedStyle(() => ({ opacity: shapes.value }));
  return (
    <View style={{ flex: 1 }}>
      {/* Drawn as one sheet while it is half clear: else Android shows each card's shadow as a grey frame. */}
      <Animated.View
        needsOffscreenAlphaCompositing
        style={[{ flex: 1 }, pageSeen]}
        pointerEvents={shown ? 'auto' : 'none'}
        accessibilityElementsHidden={!shown}
        importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      >
        {children}
      </Animated.View>
      {greyUp ? (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' }, shapesSeen]}>
          {grey}
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * R-1287: draws a page as one picture (lib/useOnePicture.ts). The page is there from the start, unseen and closed to
 * taps and to screen readers, with the grey shapes over it; then it comes in softly, everything at its final place.
 */
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { FADE_MS, type Phase } from '@/lib/firstView';

import { useCameFromGrey } from './FadeFromGrey';
import { motionMode, useReduceMotion } from './useReduceMotion';

export function OnePicture({ phase, grey, children }: { phase: Phase; grey: ReactNode; children: ReactNode }) {
  const shown = phase === 'shown';
  const reduced = useReduceMotion();
  const fades = useCameFromGrey(phase === 'grey') && shown && !reduced;
  const strength = useSharedValue(0);
  useEffect(() => {
    if (!shown) return;
    strength.value = fades ? withTiming(1, { duration: FADE_MS, reduceMotion: motionMode(false) }) : 1;
    // Only the moment it turns to 'shown' counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  const seen = useAnimatedStyle(() => ({ opacity: strength.value }));
  return (
    <View style={{ flex: 1 }}>
      <Animated.View
        style={[{ flex: 1 }, seen]}
        pointerEvents={shown ? 'auto' : 'none'}
        accessibilityElementsHidden={!shown}
        importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      >
        {children}
      </Animated.View>
      {phase === 'grey' ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' }}>
          {grey}
        </View>
      ) : null}
    </View>
  );
}

/**
 * R-1287: what takes the place of grey shapes comes in softly: opacity only, FADE_MS, no movement, and nothing at all
 * with "reduce motion" on. A part that was drawn at once, without grey shapes before it, does not fade.
 *
 *   const fades = useCameFromGrey(view.routines === 'bars');
 *   {list ? <FadeFromGrey on={fades}>…</FadeFromGrey> : <Skeleton … />}
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { FADE_MS } from '@/lib/firstView';

import { motionMode, useReduceMotion } from './useReduceMotion';

/** True in the one update in which the grey shapes of a place make room for the real part. */
export function useCameFromGrey(grey: boolean): boolean {
  const before = useRef(grey);
  const came = before.current && !grey;
  useEffect(() => {
    before.current = grey;
  }, [grey]);
  return came;
}

/** `on` counts when this part is first drawn; a later change of it does nothing. A tap works during the fade. */
export function FadeFromGrey({ on, style, children }: { on: boolean; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const reduced = useReduceMotion();
  const [fades] = useState(on && !reduced);
  const strength = useSharedValue(fades ? 0 : 1);
  useEffect(() => {
    if (fades) strength.value = withTiming(1, { duration: FADE_MS, reduceMotion: motionMode(false) });
  }, [fades, strength]);
  const seen = useAnimatedStyle(() => ({ opacity: strength.value }));
  // One sheet while it is half clear: else Android shows each card's shadow as a grey frame.
  return (
    <Animated.View needsOffscreenAlphaCompositing style={[style, seen]}>
      {children}
    </Animated.View>
  );
}

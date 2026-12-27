import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { DimensionValue } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { steadyBuild } from '@/lib/qaSteady';
import { isLightLook } from '@/theme/brandTokens';

import { motionMode, useReduceMotion } from './useReduceMotion';

export interface SkeletonProps {
  width: DimensionValue;
  height: number;
  radius?: number;
}

/**
 * Shimmer placeholder: dim plate + looping gradient sweep.
 * Phase 7: with "reduce motion" on it is a still plate — no endless sweep.
 */
export function Skeleton({ width, height, radius = 10 }: SkeletonProps) {
  const [measured, setMeasured] = useState(typeof width === 'number' ? width : 0);
  const progress = useSharedValue(0);
  // R-1287: a still plate too in the test build that films how much a page moves (lib/qaSteady.ts).
  const lessMotion = useReduceMotion();
  const reduced = lessMotion || steadyBuild();

  useEffect(() => {
    if (reduced) {
      cancelAnimation(progress);
      return;
    }
    progress.value = 0;
    progress.value = withRepeat(
      withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.ease), reduceMotion: motionMode(false) }),
      -1,
      false,
      undefined,
      motionMode(false),
    );
    return () => cancelAnimation(progress);
  }, [progress, reduced]);

  const w = measured || 160;
  const sweep = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(progress.value, [0, 1], [-w, w]) }],
  }));

  return (
    <View
      onLayout={
        typeof width === 'number'
          ? undefined
          : (e) => setMeasured(e.nativeEvent.layout.width)
      }
      style={{
        width,
        height,
        borderRadius: radius,
        // R-1287: on the light look a white plate could not be seen, so a page that loads looked empty.
        backgroundColor: isLightLook() ? 'rgba(28, 25, 20, 0.07)' : 'rgba(255, 255, 255, 0.055)',
        overflow: 'hidden',
      }}
    >
      {reduced ? null : (
        <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, width: w * 0.7 }, sweep]}>
          <LinearGradient
            colors={['rgba(255,255,255,0)', isLightLook() ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.07)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{ flex: 1 }}
          />
        </Animated.View>
      )}
    </View>
  );
}

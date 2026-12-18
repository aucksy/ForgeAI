/**
 * F446 (R-1099, design X3): the watch drawing, moved out of the removed welcome watch screen (IntroSlides' WatchArt)
 * for the two watch cards (components/WatchOfferCard.tsx). `height` scales everything (k = height / 300; the
 * drawing is 250 x 300 at k = 1). A watch is hardware: its body and black face stay dark in both looks; the ring is
 * the app's accent. `face: 'rest'` (the only face the cards use) draws the grey track, the accent ring and two words:
 * "REST" above "1:24". With `moving`, the ring sweeps slowly back and forth (6 s each way, linear, between 15% and
 * 55% of the circle hidden); without it the ring stands still (the card passes `!useReduceMotion()`).
 * The picture is hidden from screen readers: the card's hero row carries the spoken label (WATCH_WORDS.pictureLabel).
 */
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { motionMode } from '@/components/ui/useReduceMotion';
import { color, type } from '@/theme/tokens';
import { WATCH_PICTURE } from '@/tracker/services/watchInstall';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The watch's own colours (hardware: the same in the light and dark looks). */
export const WATCH_BAND = '#1A1E28';
export const WATCH_CASE = '#2A303D';
export const WATCH_CROWN = '#3A4152';
export const WATCH_FACE = '#000000';
export const WATCH_TRACK = '#1F232D';
/** The strap's edge: at 0.08 the strap vanished on the card colour (X3). */
export const WATCH_STRAP_EDGE = 'rgba(255,255,255,0.18)';
/** The face words: "REST" grey, "1:24" near white (dark face in both looks). */
const REST_INK = '#9097A8';
const TIME_INK = '#F4F5F7';
/** The ring's hidden share: still, and the two ends of the sweep. */
const STILL_HIDDEN = 0.315;
const SWEEP_FROM = 0.15;
const SWEEP_TO = 0.55;
const SWEEP_MS = 6000;
/** Picture words grow a little with the phone's text size, never out of the face. */
const FACE_TEXT_CAP = 1.2;

export interface WatchPictureProps {
  /** The drawing's height in dp (its width is 250/300 of it). */
  height: number;
  /** What the face shows. Only 'rest' today. */
  face: 'rest';
  /** The ring sweeps (false = still: reduce motion, or a still picture). */
  moving?: boolean;
}

export function WatchPicture({ height, face, moving = false }: WatchPictureProps) {
  const k = height / 300;
  const caseD = 236 * k;
  const faceD = 212 * k;
  const r = 96 * k;
  const stroke = 8 * k;
  const circ = 2 * Math.PI * r;

  const hidden = useSharedValue(STILL_HIDDEN);
  useEffect(() => {
    if (!moving) {
      cancelAnimation(hidden);
      hidden.value = STILL_HIDDEN;
      return undefined;
    }
    hidden.value = SWEEP_FROM;
    hidden.value = withRepeat(
      withTiming(SWEEP_TO, { duration: SWEEP_MS, easing: Easing.linear, reduceMotion: motionMode(false) }),
      -1,
      true,
      undefined,
      motionMode(false),
    );
    return () => cancelAnimation(hidden);
  }, [moving, hidden]);
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: circ * hidden.value }));

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ width: 250 * k, height: 300 * k, alignItems: 'center', justifyContent: 'center' }}
    >
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 75 * k,
          width: 100 * k,
          height: 300 * k,
          borderRadius: 26 * k,
          backgroundColor: WATCH_BAND,
          borderWidth: 1,
          borderColor: WATCH_STRAP_EDGE,
        }}
      />
      <View style={{ width: caseD, height: caseD, borderRadius: caseD / 2, backgroundColor: WATCH_CASE, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', right: -9 * k, top: 100 * k, width: 12 * k, height: 36 * k, borderRadius: 6 * k, backgroundColor: WATCH_CROWN }} />
        <View style={{ width: faceD, height: faceD, borderRadius: faceD / 2, backgroundColor: WATCH_FACE, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={faceD} height={faceD} viewBox={`0 0 ${faceD} ${faceD}`} style={{ position: 'absolute', top: 0, left: 0 }}>
            <Circle cx={faceD / 2} cy={faceD / 2} r={r} fill="none" stroke={WATCH_TRACK} strokeWidth={stroke} />
            <AnimatedCircle
              cx={faceD / 2}
              cy={faceD / 2}
              r={r}
              fill="none"
              stroke={color.accent}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${circ} ${circ}`}
              animatedProps={ringProps}
              transform={`rotate(-90 ${faceD / 2} ${faceD / 2})`}
            />
          </Svg>
          {face === 'rest' ? (
            <>
              <Text
                maxFontSizeMultiplier={FACE_TEXT_CAP}
                numberOfLines={1}
                style={{ fontFamily: type.bodyBold, fontSize: 20 * k, letterSpacing: 0.5, color: REST_INK }}
              >
                {WATCH_PICTURE.rest}
              </Text>
              <Text
                maxFontSizeMultiplier={FACE_TEXT_CAP}
                numberOfLines={1}
                style={{ fontFamily: type.display, fontSize: 52 * k, lineHeight: 58 * k, color: TIME_INK }}
              >
                {WATCH_PICTURE.time}
              </Text>
            </>
          ) : null}
        </View>
      </View>
    </View>
  );
}

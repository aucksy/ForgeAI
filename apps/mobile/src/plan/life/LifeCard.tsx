/**
 * R-1425 (F666): the member card of MettleUp Plus for life, on the page of the gift and on Settings > Plan. A screen reader
 * hears one sentence for all of it. Orange, with every word, the logo and the PLUS label in one dark ink (owner, 31 Dec 2026:
 * "orange"). The logo and the label are the parts of the Workout tab's corner: the logo top left, over the name; the label top
 * right, over the date. The member's name is the biggest word
 * (owner, 30 Dec 2026). A long name goes on to a second line at the same size; only the small words follow the phone's text
 * setting, because the big ones already fill the card.
 */
import { LinearGradient as Fade } from 'expo-linear-gradient';
import { useId } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { CORNER_CAP, CORNER_MARK } from '@/components/brand/BrandCorner';
import { MettleUpLogo } from '@/components/brand/MettleUpLogo';
import { PlanPill } from '@/components/brand/PlanLabel';
import { type } from '@/theme/tokens';

import { LIFE_LOOK } from './lifeLook';

/** The card as it is drawn: 312 x 196, the shape of a bank card. */
const W = 312;
const H = 196;
export const lifeCardHeight = (width: number): number => Math.round((width * H) / W);

/** The small words grow with the phone's text setting, up to this: more does not fit on one line of the card. */
const GROW_MAX = 1.3;

/** The card's outline, in the middle of its rim. The face and the hexagon end here, so no dark dots stand outside the rim. */
const EDGE_LINE = { x: 0.7, y: 0.7, width: W - 1.4, height: H - 1.4, rx: 17.3 } as const;

/** A cut hexagon of light, half off the right side: the brand's shape. */
const HEX: readonly { d: string; o: number; dark?: boolean }[] = [
  { d: 'M238 88L238 -36L345 26Z', o: 0.2 },
  { d: 'M238 88L345 26L345 150Z', o: 0.1 },
  { d: 'M238 88L345 150L238 212Z', o: 0.1, dark: true },
  { d: 'M238 88L238 212L131 150Z', o: 0.05, dark: true },
  { d: 'M238 88L131 150L131 26Z', o: 0.07 },
  { d: 'M238 88L131 26L238 -36Z', o: 0.14 },
];

export interface LifeCardWords {
  /** "One of our first members": under the name, or in the name's place when the profile has none. */
  line: string;
  /** What a screen reader says for the whole card. */
  spoken: string;
}

export function LifeCard({ width, name, day, words, shine }: { width: number; name: string; day: string; words: LifeCardWords; shine?: SharedValue<number> }) {
  const id = `life${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const k = width / W;
  const height = lifeCardHeight(width);
  const grow = Math.min(GROW_MAX, Math.max(1, useWindowDimensions().fontScale));
  const small = { fontFamily: type.bodySemi, fontSize: 11 * k * grow, lineHeight: 15 * k * grow, color: LIFE_LOOK.onCard } as const;
  return (
    <View
      testID="life-card"
      accessible
      accessibilityRole="image"
      accessibilityLabel={words.spoken}
      style={{ width, height, borderRadius: 18 * k, overflow: 'hidden' }}
    >
      <Svg width={width} height={height} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={`${id}face`} x1={0} y1={0} x2={W} y2={H} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor="#FFC491" />
            <Stop offset={0.26} stopColor="#FF9A5C" />
            <Stop offset={0.52} stopColor="#F5732F" />
            <Stop offset={0.53} stopColor="#EC6828" />
            <Stop offset={1} stopColor="#DA551D" />
          </LinearGradient>
          <LinearGradient id={`${id}rim`} x1={0} y1={0} x2={0} y2={H} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor="#FFF1E0" stopOpacity={0.95} />
            <Stop offset={0.35} stopColor="#FFD9A8" stopOpacity={0.35} />
            <Stop offset={1} stopColor="#7A2A0A" stopOpacity={0.55} />
          </LinearGradient>
          <ClipPath id={`${id}cut`}>
            <Rect {...EDGE_LINE} />
          </ClipPath>
        </Defs>
        <Rect {...EDGE_LINE} fill={`url(#${id}face)`} />
        <G clipPath={`url(#${id}cut)`}>
          {HEX.map((f) => (
            <Path key={f.d} d={f.d} fill={f.dark ? '#7A2205' : '#FFFFFF'} fillOpacity={f.o} />
          ))}
        </G>
        <Rect {...EDGE_LINE} fill="none" stroke={`url(#${id}rim)`} strokeWidth={1.4} />
      </Svg>

      <View style={{ position: 'absolute', left: 20 * k, right: 20 * k, top: 19 * k, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <MettleUpLogo height={CORNER_MARK * k} cap={CORNER_CAP * k} ink={LIFE_LOOK.onCard} />
        <PlanPill onCard={{ scale: k * grow, ink: LIFE_LOOK.onCard }} />
      </View>
      <View style={{ position: 'absolute', left: 20 * k, right: 20 * k, bottom: 19 * k, gap: 4 * k }}>
        {/* 2 lines hold 45 letters or more. The card has room for a third, so a very long name (80 letters is the most) is not cut. */}
        <Text allowFontScaling={false} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: type.display, fontSize: 22 * k, lineHeight: 28 * k, letterSpacing: -0.2, color: LIFE_LOOK.onCard }}>
          {name || words.line}
        </Text>
        {/* One line; at big text the day goes under the words. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8 * k }}>
          {name ? (
            <Text allowFontScaling={false} numberOfLines={1} style={small}>
              {words.line}
            </Text>
          ) : null}
          <Text allowFontScaling={false} numberOfLines={1} style={small}>
            {day}
          </Text>
        </View>
      </View>
      {shine ? <Shine at={shine} width={width} height={height} /> : null}
    </View>
  );
}

/** A band of light that goes over the card one time. Off the card before and after. */
function Shine({ at, width, height }: { at: SharedValue<number>; width: number; height: number }) {
  const band = width * 0.34;
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: -band * 1.6 + (width + band * 3.2) * at.value }, { rotate: '18deg' }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: -height * 0.4, width: band, height: height * 1.8 }, style]}>
      <Fade colors={['rgba(255,255,255,0)', 'rgba(255,250,240,0.62)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
    </Animated.View>
  );
}

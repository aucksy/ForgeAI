/**
 * R-1425 (F666): the member card of MettleUp Plus for life. Big on the page of the gift, small on Settings > Plan. It is a
 * picture of a card: its words keep their size, and a screen reader hears one sentence for all of it. The logo and the
 * small PLUS label are the ones in the corner of the Workout tab (the same parts); here the label stands on the logo's own
 * line, because the logo starts at the card's left edge. The member's name is the biggest word (owner, 30 Dec 2026).
 */
import { LinearGradient as Fade } from 'expo-linear-gradient';
import { useId } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { CORNER_CAP, CORNER_MARK } from '@/components/brand/BrandCorner';
import { MettleUpLogo } from '@/components/brand/MettleUpLogo';
import { PlanPill } from '@/components/brand/PlanLabel';
import { space, type } from '@/theme/tokens';

import { LIFE_LOOK } from './lifeLook';

/** The card as it is drawn: 312 x 196, the shape of a bank card. */
const W = 312;
const H = 196;
export const lifeCardHeight = (width: number): number => Math.round((width * H) / W);

/** A cut hexagon of light, half off the right side: the brand's shape, very quiet. */
const HEX: readonly { d: string; o: number; dark?: boolean }[] = [
  { d: 'M238 88L238 -36L345 26Z', o: 0.2 },
  { d: 'M238 88L345 26L345 150Z', o: 0.1 },
  { d: 'M238 88L345 150L238 212Z', o: 0.1, dark: true },
  { d: 'M238 88L238 212L131 150Z', o: 0.05, dark: true },
  { d: 'M238 88L131 150L131 26Z', o: 0.07 },
  { d: 'M238 88L131 26L238 -36Z', o: 0.14 },
];

export interface LifeCardWords {
  /** "One of our first members". */
  line: string;
  /** "Free for life". */
  tag: string;
  /** What a screen reader says for the whole card. */
  spoken: string;
}

export function LifeCard({ width, name, day, words, shine }: { width: number; name: string; day: string; words: LifeCardWords; shine?: SharedValue<number> }) {
  const id = `life${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const k = width / W;
  const height = lifeCardHeight(width);
  const small = { fontFamily: type.bodySemi, fontSize: 11 * k, lineHeight: 15 * k, color: LIFE_LOOK.soft } as const;
  return (
    <View
      testID="life-card"
      accessible
      accessibilityRole="image"
      accessibilityLabel={words.spoken}
      style={{ width, height, borderRadius: 18 * k, overflow: 'hidden', backgroundColor: '#12161C' }}
    >
      <Svg width={width} height={height} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={`${id}face`} x1={0} y1={0} x2={W} y2={H} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor="#1B212A" />
            <Stop offset={0.5} stopColor="#12161C" />
            <Stop offset={1} stopColor={LIFE_LOOK.room} />
          </LinearGradient>
          <RadialGradient id={`${id}warm`} cx={300} cy={215} rx={190} ry={190} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor={LIFE_LOOK.glow} stopOpacity={0.34} />
            <Stop offset={1} stopColor={LIFE_LOOK.glow} stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id={`${id}rim`} x1={0} y1={0} x2={W} y2={H} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor={LIFE_LOOK.peach} />
            <Stop offset={0.5} stopColor={LIFE_LOOK.glow} stopOpacity={0.4} />
            <Stop offset={1} stopColor={LIFE_LOOK.ember} stopOpacity={0.9} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={W} height={H} fill={`url(#${id}face)`} />
        <Rect x={0} y={0} width={W} height={H} fill={`url(#${id}warm)`} />
        {HEX.map((f) => (
          <Path key={f.d} d={f.d} fill={f.dark ? '#000000' : LIFE_LOOK.peach} fillOpacity={f.o * (f.dark ? 1.4 : 0.2)} />
        ))}
        <Rect x={0.7} y={0.7} width={W - 1.4} height={H - 1.4} rx={17.3} fill="none" stroke={`url(#${id}rim)`} strokeWidth={1.4} />
      </Svg>

      <View style={{ position: 'absolute', left: 20 * k, right: 20 * k, top: 19 * k, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm * k }}>
          <MettleUpLogo height={CORNER_MARK * k} cap={CORNER_CAP * k} onLight={false} />
          <PlanPill onCard={k} />
        </View>
        <Text allowFontScaling={false} numberOfLines={1} style={small}>
          {words.tag}
        </Text>
      </View>
      <View style={{ position: 'absolute', left: 20 * k, right: 20 * k, bottom: 19 * k, gap: 4 * k }}>
        {name ? (
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontFamily: type.display, fontSize: 22 * k, lineHeight: 28 * k, letterSpacing: -0.2, color: LIFE_LOOK.ink }}>
            {name}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 * k }}>
          <Text allowFontScaling={false} numberOfLines={1} style={[small, { flexShrink: 1 }]}>
            {words.line}
          </Text>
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
      <Fade colors={['rgba(255,255,255,0)', 'rgba(255,250,240,0.34)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
    </Animated.View>
  );
}

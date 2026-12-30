/**
 * R-1425 (F666): the member card of MettleUp Plus for life. Big on the page of the gift, small on Settings > Plan. It is a
 * picture of a card: its words keep their size, and a screen reader hears one sentence for all of it.
 */
import { LinearGradient as Fade } from 'expo-linear-gradient';
import { useId } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { MARK_BOX, MARK_FACES, WORDMARK_BOX, WORDMARK_METTLE_D, WORDMARK_UP_D } from '@/components/brand/mettleUpMark';
import { type } from '@/theme/tokens';

import { LIFE_LOOK, PLUS_BOX, PLUS_LETTERS } from './lifeLook';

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
  /** "One of the first 200 members". */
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
  const word = (size: number, bold = false) =>
    ({ fontFamily: bold ? type.bodyBold : type.bodySemi, fontSize: size * k, lineHeight: size * k * 1.3, color: LIFE_LOOK.onCard }) as const;
  return (
    <View
      testID="life-card"
      accessible
      accessibilityRole="image"
      accessibilityLabel={words.spoken}
      style={{ width, height, borderRadius: 18 * k, overflow: 'hidden', backgroundColor: LIFE_LOOK.glow }}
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
          <LinearGradient id={`${id}word`} x1={0} y1={0} x2={0} y2={100} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor="#FFFFFF" />
            <Stop offset={0.44} stopColor="#FFEBD3" />
            <Stop offset={0.5} stopColor="#FFC98F" />
            <Stop offset={0.57} stopColor="#FFDDB4" />
            <Stop offset={1} stopColor="#FFF6EA" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={W} height={H} fill={`url(#${id}face)`} />
        {HEX.map((f) => (
          <Path key={f.d} d={f.d} fill={f.dark ? '#7A2205' : '#FFFFFF'} fillOpacity={f.o} />
        ))}
        {/* METTLEUP, pressed into the metal. */}
        <G transform={`translate(20 18) scale(${20 / MARK_BOX.size}) translate(${-MARK_BOX.x} ${-MARK_BOX.y})`}>
          {MARK_FACES.map((f, i) => (
            <Path key={i} d={f.d} fill={LIFE_LOOK.onCard} fillOpacity={0.94 - (i % 3) * 0.1} />
          ))}
        </G>
        <G transform={`translate(47 23.5) scale(${9 / WORDMARK_BOX.h})`}>
          <Path d={WORDMARK_METTLE_D} fill={LIFE_LOOK.onCard} />
          <Path d={WORDMARK_UP_D} fill={LIFE_LOOK.onCard} />
        </G>
        {/* PLUS, raised from the metal. */}
        <G transform={`translate(20 58) scale(${186 / PLUS_BOX.w})`}>
          {PLUS_LETTERS.map((l) => (
            <G key={l.x} transform={`translate(${l.x} 0)`}>
              <Path d={l.d} transform="translate(0 11)" fill="#5A1B05" fillRule="evenodd" />
              <Path d={l.d} transform="translate(0 6)" fill="#8A2F0B" fillRule="evenodd" />
              <Path d={l.d} transform="translate(0 2)" fill="#B9501C" fillRule="evenodd" />
              <Path d={l.d} fill={`url(#${id}word)`} stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={1.4} fillRule="evenodd" />
            </G>
          ))}
        </G>
        <Rect x={0.9} y={0.9} width={W - 1.8} height={H - 1.8} rx={17.2} fill="none" stroke={`url(#${id}rim)`} strokeWidth={1.8} />
      </Svg>

      <Text allowFontScaling={false} numberOfLines={1} style={[word(11, true), { position: 'absolute', right: 20 * k, top: 20.5 * k }]}>
        {words.tag}
      </Text>
      <View style={{ position: 'absolute', left: 20 * k, right: 20 * k, bottom: 16 * k, flexDirection: 'row', alignItems: 'flex-end', gap: 12 * k }}>
        <View style={{ flex: 1 }}>
          {name ? (
            <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: type.display, fontSize: 16 * k, lineHeight: 21 * k, color: LIFE_LOOK.onCard }}>
              {name}
            </Text>
          ) : null}
          <Text allowFontScaling={false} numberOfLines={1} style={word(name ? 11 : 13, !name)}>
            {words.line}
          </Text>
        </View>
        <Text allowFontScaling={false} numberOfLines={1} style={word(11)}>
          {day}
        </Text>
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
      <Fade
        colors={['rgba(255,255,255,0)', 'rgba(255,250,240,0.62)', 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ flex: 1 }}
      />
    </Animated.View>
  );
}

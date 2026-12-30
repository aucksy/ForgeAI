/**
 * R-1425 (F666): the member card of MettleUp Plus for life. Big on the page of the gift, small on Settings > Plan. It is a
 * picture of a card: its words keep their size, and a screen reader hears one sentence for all of it. The logo and PLUS look
 * as in the corner of the Workout tab each day (owner, 30 Dec 2026): the steel name with the small PLUS label under it.
 */
import { LinearGradient as Fade } from 'expo-linear-gradient';
import { useId } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { MARK_BOX, MARK_FACES, WORDMARK_BOX, WORDMARK_FORGE_STOPS, WORDMARK_METTLE_D, WORDMARK_STEEL_STOPS, WORDMARK_UP_D } from '@/components/brand/mettleUpMark';
import { PLAN_LABEL } from '@/plan/planWords';
import { type } from '@/theme/tokens';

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
    ({ fontFamily: bold ? type.bodyBold : type.bodySemi, fontSize: size * k, lineHeight: size * k * 1.3, color: LIFE_LOOK.soft }) as const;
  return (
    <View
      testID="life-card"
      accessible
      accessibilityRole="image"
      accessibilityLabel={words.spoken}
      style={{ width, height, borderRadius: 18 * k, overflow: 'hidden', backgroundColor: '#14191F' }}
    >
      <Svg width={width} height={height} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={`${id}face`} x1={0} y1={0} x2={W} y2={H} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor="#2C333D" />
            <Stop offset={0.3} stopColor="#1C222A" />
            <Stop offset={0.55} stopColor="#14191F" />
            <Stop offset={0.56} stopColor="#11151B" />
            <Stop offset={1} stopColor="#1A1411" />
          </LinearGradient>
          <RadialGradient id={`${id}warm`} cx={270} cy={200} rx={220} ry={220} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor={LIFE_LOOK.glow} stopOpacity={0.55} />
            <Stop offset={1} stopColor={LIFE_LOOK.glow} stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id={`${id}rim`} x1={0} y1={0} x2={W} y2={H} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor="#FFC491" />
            <Stop offset={0.45} stopColor={LIFE_LOOK.glow} stopOpacity={0.55} />
            <Stop offset={1} stopColor={LIFE_LOOK.ember} />
          </LinearGradient>
          {[WORDMARK_STEEL_STOPS, WORDMARK_FORGE_STOPS].map((stops, i) => (
            <LinearGradient key={i} id={`${id}name${i}`} x1={0} y1={WORDMARK_BOX.y} x2={0} y2={WORDMARK_BOX.y + WORDMARK_BOX.h} gradientUnits="userSpaceOnUse">
              {stops.map((t) => (
                <Stop key={t.offset} offset={t.offset} stopColor={t.color} />
              ))}
            </LinearGradient>
          ))}
        </Defs>
        <Rect x={0} y={0} width={W} height={H} fill={`url(#${id}face)`} />
        <Rect x={0} y={0} width={W} height={H} fill={`url(#${id}warm)`} />
        {HEX.map((f) => (
          <Path key={f.d} d={f.d} fill={f.dark ? '#000000' : LIFE_LOOK.peach} fillOpacity={f.o * (f.dark ? 1.6 : 0.32)} />
        ))}
        {/* MettleUp's own logo, as on each tab. */}
        <G transform={`translate(20 18) scale(${30 / MARK_BOX.size}) translate(${-MARK_BOX.x} ${-MARK_BOX.y})`}>
          {MARK_FACES.map((f, i) => (
            <Path key={i} d={f.d} fill={f.fill} />
          ))}
        </G>
        <G transform={`translate(60 25.5) scale(${15 / WORDMARK_BOX.h}) translate(${-WORDMARK_BOX.x} ${-WORDMARK_BOX.y})`}>
          <Path d={WORDMARK_METTLE_D} fill={`url(#${id}name0)`} />
          <Path d={WORDMARK_UP_D} fill={`url(#${id}name1)`} />
        </G>
        <Rect x={0.9} y={0.9} width={W - 1.8} height={H - 1.8} rx={17.2} fill="none" stroke={`url(#${id}rim)`} strokeWidth={1.8} />
      </Svg>

      {/* PLUS, the small label of the Workout tab (PlanPill), in MettleUp's own orange. */}
      <View
        style={{ position: 'absolute', left: 60 * k, top: 52 * k, height: 23 * k, paddingHorizontal: 10 * k, borderRadius: 12 * k, borderWidth: 1.1 * k, borderColor: LIFE_LOOK.glow, backgroundColor: 'rgba(240, 102, 42, 0.16)', alignItems: 'center', justifyContent: 'center' }}
      >
        <Text allowFontScaling={false} style={{ fontFamily: type.bodyBold, fontSize: 13 * k, lineHeight: 17 * k, letterSpacing: 1.2 * k, color: LIFE_LOOK.ember }}>{PLAN_LABEL.text}</Text>
      </View>
      <Text allowFontScaling={false} numberOfLines={1} style={[word(11, true), { position: 'absolute', right: 20 * k, top: 26 * k, color: LIFE_LOOK.peach }]}>
        {words.tag}
      </Text>
      <View style={{ position: 'absolute', left: 20 * k, right: 20 * k, bottom: 16 * k, flexDirection: 'row', alignItems: 'flex-end', gap: 12 * k }}>
        <View style={{ flex: 1 }}>
          {name ? (
            <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: type.display, fontSize: 16 * k, lineHeight: 21 * k, color: LIFE_LOOK.ink }}>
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
        colors={['rgba(255,255,255,0)', 'rgba(255,250,240,0.38)', 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ flex: 1 }}
      />
    </Animated.View>
  );
}

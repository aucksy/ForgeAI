/**
 * R-1425 (F666): confetti from both sides of the card, up and then down, one time. Small hexagons and strips in the metals of
 * the page. It never takes a touch. One clock drives all pieces. With less motion the page does not draw it.
 */
import { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

const PIECES = 46;
const TINTS = ['#FF8A4C', '#FFC27A', '#F0662A', '#FFF1E0', '#C6CBD3'];
const HEX_D = 'M5 0L9.6 2.6L9.6 7.8L5 10.4L0.4 7.8L0.4 2.6Z';

/** A small, repeatable spread: the same burst looks the same each time. */
function spread(i: number, n: number): number {
  const x = Math.sin(i * 78.233 + n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

interface PieceShape {
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  fall: number;
  spin: number;
  size: number;
  hex: boolean;
  tint: string;
}

/** `t` goes from 0 to 1. `y` = where the two sides shoot from. */
export function LifeBurst({ t, y }: { t: SharedValue<number>; y: number }) {
  const { width, height } = useWindowDimensions();
  const pieces = useMemo<PieceShape[]>(
    () =>
      Array.from({ length: PIECES }, (_, i) => {
        const left = i % 2 === 0;
        return {
          x0: left ? -12 : width + 12,
          y0: y + (spread(i, 1) - 0.5) * 60,
          vx: (left ? 1 : -1) * width * (0.12 + spread(i, 2) * 0.72),
          vy: height * (0.2 + spread(i, 3) * 0.34),
          fall: height * (0.75 + spread(i, 4) * 0.45),
          spin: (spread(i, 5) - 0.5) * 900,
          size: 7 + spread(i, 6) * 6,
          hex: spread(i, 7) > 0.45,
          tint: TINTS[i % TINTS.length],
        };
      }),
    [width, height, y],
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Piece key={i} p={p} t={t} />
      ))}
    </View>
  );
}

function Piece({ p, t }: { p: PieceShape; t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const v = t.value;
    // The side push slows down in the air; the fall speeds up.
    const out = 1 - (1 - v) * (1 - v);
    return {
      opacity: v <= 0 || v >= 1 ? 0 : v < 0.7 ? 1 : (1 - v) / 0.3,
      transform: [{ translateX: p.x0 + p.vx * out }, { translateY: p.y0 - p.vy * out * 1.15 + p.fall * v * v }, { rotate: `${p.spin * v}deg` }],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, style]}>
      {p.hex ? (
        <Svg width={p.size} height={p.size} viewBox="0 0 10 10.4">
          <Path d={HEX_D} fill={p.tint} />
        </Svg>
      ) : (
        <View style={{ width: p.size * 0.6, height: p.size * 1.3, borderRadius: 1.5, backgroundColor: p.tint }} />
      )}
    </Animated.View>
  );
}

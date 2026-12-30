/**
 * R-1425 (owner, 30 Dec 2026): "MettleUp Plus" as ONE quiet mark on one line: the hexagon, METTLEUP and PLUS, all letters of the
 * same height, in the same fine metal as the logo in the corner of each tab. PLUS differs only by its colour. The same part
 * draws it on the card of Plus for life and on "Your plan", so it looks the same each day. Never a gym's colours.
 */
import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { isLightLook } from '@/theme/brandTokens';

import {
  MARK_BOX,
  MARK_FACES,
  WORDMARK_BOX,
  WORDMARK_FORGE_ON_LIGHT_STOPS,
  WORDMARK_FORGE_STOPS,
  WORDMARK_METTLE_D,
  WORDMARK_STEEL_ON_LIGHT_STOPS,
  WORDMARK_STEEL_STOPS,
  WORDMARK_UP_D,
  type WordmarkStop,
} from './mettleUpMark';

/** P, L, U and S in the letters of the name (cap height 100, the same corner cuts), each with its place from the left. */
const PLUS_LETTERS: readonly { x: number; d: string }[] = [
  { x: 0, d: 'M9 0L61 0L76 9L76 51L61 60L25 60L25 100L9 100L0 95L0 5ZM25 35L51 35L51 25L25 25Z' },
  { x: 84, d: 'M9 0L25 0L25 75L66 75L66 100L9 100L0 95L0 5Z' },
  { x: 158, d: 'M0 0L25 0L25 75L55 75L55 0L80 0L80 91L65 100L15 100L0 91Z' },
  { x: 246, d: 'M76 0L76 25L25 25L25 38.5L67 38.5L76 43.5L76 95L67 100L0 100L0 75L51 75L51 61.5L9 61.5L0 56.5L0 5L9 0Z' },
];
const PLUS_W = 322;
/** The space between the two words, in the same grid: wider than between two letters. */
const WORD_GAP = 52;

/** PLUS on a dark ground: light copper. On a light ground and on the orange card: dark copper. */
const COPPER: readonly WordmarkStop[] = [
  { offset: 0, color: '#FFF0E0' },
  { offset: 0.44, color: '#FFD0A6' },
  { offset: 0.5, color: '#E09A66' },
  { offset: 0.56, color: '#F0AE7C' },
  { offset: 1, color: '#FFD9B8' },
];
const DARK_COPPER: readonly WordmarkStop[] = [
  { offset: 0, color: '#8A2F0B' },
  { offset: 0.44, color: '#7A2608' },
  { offset: 0.5, color: '#541803' },
  { offset: 0.56, color: '#6A2006' },
  { offset: 1, color: '#8A2F0B' },
];
const INK = '#1B0C05';

/** The name's cap height and the gap after the hexagon, as shares of the hexagon: the sizes of the corner logo (22 and 12). */
const CAP = 12 / 22;
const GAP = 0.32;

export type PlusMarkTone = 'onDark' | 'onLight' | 'onOrange';

/** The whole mark's width for a hexagon of `height`. */
export const plusMarkWidth = (height: number): number => height * (1 + GAP) + (height * CAP * (WORDMARK_BOX.w + WORD_GAP + PLUS_W)) / 100;

/** `height` = the hexagon's square. A picture: the part that holds it says the words. */
export function PlusMark({ height = 22, tone }: { height?: number; tone?: PlusMarkTone }) {
  const on = tone ?? (isLightLook() ? 'onLight' : 'onDark');
  const id = `pm${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const cap = height * CAP;
  const all = WORDMARK_BOX.w + WORD_GAP + PLUS_W;
  const ink = on === 'onOrange' ? INK : null;
  const stops: readonly (readonly [string, readonly WordmarkStop[]])[] = [
    ['s', on === 'onLight' ? WORDMARK_STEEL_ON_LIGHT_STOPS : WORDMARK_STEEL_STOPS],
    ['f', on === 'onLight' ? WORDMARK_FORGE_ON_LIGHT_STOPS : WORDMARK_FORGE_STOPS],
    ['p', on === 'onDark' ? COPPER : DARK_COPPER],
  ];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={height} height={height} viewBox={`${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.size} ${MARK_BOX.size}`}>
        {MARK_FACES.map((f, i) => (
          <Path key={i} d={f.d} fill={ink ?? f.fill} />
        ))}
      </Svg>
      <Svg width={(cap * all) / 100} height={cap} viewBox={`0 0 ${all} 100`} style={{ marginLeft: height * GAP }}>
        <Defs>
          {stops.map(([key, list]) => (
            <LinearGradient key={key} id={`${id}${key}`} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={100}>
              {list.map((s) => (
                <Stop key={s.offset} offset={s.offset} stopColor={s.color} />
              ))}
            </LinearGradient>
          ))}
        </Defs>
        <Path d={WORDMARK_METTLE_D} fill={ink ?? `url(#${id}s)`} />
        <Path d={WORDMARK_UP_D} fill={ink ?? `url(#${id}f)`} />
        {PLUS_LETTERS.map((l) => (
          <G key={l.x} transform={`translate(${WORDMARK_BOX.w + WORD_GAP + l.x} 0)`}>
            <Path d={l.d} fill={`url(#${id}p)`} fillRule="evenodd" />
          </G>
        ))}
      </Svg>
    </View>
  );
}

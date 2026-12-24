/**
 * F438 (part A, design D5): one body part's small drawing on the Workout tab's body-part card. The member's
 * "Body figure", cropped to the part; the part's muscles lit in the app's accent colour (the gym's own colour on
 * a branded gym), with a soft top-to-bottom fade and a faint rim; the rest of the body in the body map's quiet
 * colours (the light look's pair on the light look). Drawing: react-native-body-highlighter (MIT), see
 * catalog/bodyMapPaths. The crops and the lit paths are generated (catalog/bodyPartArt.ts).
 * Not read by screen readers: the tile around it carries the words.
 */
import { memo } from 'react';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { isLightLook } from '@/theme/brandTokens';
import { color } from '@/theme/tokens';

import { BODY_VIEWS, type BodyFigure } from '../catalog/bodyMapPaths';
import { PART_ART } from '../catalog/bodyPartArt';
import { MAP_BODY, MAP_BODY_LIGHT, MAP_IDLE, MAP_IDLE_LIGHT, mapOutline } from '../lib/bodyMapColors';
import type { Part } from '../store/pickStore';

export const BodyPartArt = memo(function BodyPartArt({
  part,
  figure,
  size,
  dark,
}: {
  part: Part;
  figure: BodyFigure;
  size: number;
  /** Always the dark look's colours (as the share picture does). */
  dark?: boolean;
}) {
  const art = PART_ART[figure][part];
  const view = BODY_VIEWS[figure][art.side];
  const light = !dark && isLightLook();
  const body = light ? MAP_BODY_LIGHT : MAP_BODY;
  const idle = light ? MAP_IDLE_LIGHT : MAP_IDLE;
  // Read when drawn: gym branding repaints the tokens.
  const accent = color.accent;
  const grad = `bp-${figure}-${part}`;
  const rim = art.size / 40;
  const lit = view.parts.filter((_, i) => art.lit[i]);
  return (
    <Svg width={size} height={size} viewBox={art.viewBox} accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Defs>
        <LinearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={accent} stopOpacity={1} />
          <Stop offset="1" stopColor={accent} stopOpacity={0.78} />
        </LinearGradient>
      </Defs>
      <Path d={view.outline} fill={body} />
      {/* The soft rim of light round the lit muscles, under them. */}
      {lit.map((p, i) => (
        <Path key={`r${i}`} d={p.d} fill="none" stroke={accent} strokeOpacity={0.28} strokeWidth={rim} strokeLinejoin="round" />
      ))}
      {view.parts.map((p, i) => (
        <Path key={i} d={p.d} fill={p.region === 'body' ? body : art.lit[i] ? `url(#${grad})` : idle} />
      ))}
      <Path d={view.outline} fill="none" stroke={mapOutline(dark)} strokeWidth={1} vectorEffect="non-scaling-stroke" />
    </Svg>
  );
});

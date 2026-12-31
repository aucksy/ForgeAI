/**
 * MettleUp's lockup for the app's own screens (first MettleUp release, 0.56.0): the Forged
 * hex-dumbbell mark + "METTLEUP" in the "steel plate" letters (R-259) with the splash screen's shine
 * at every size (owner, 9 Nov 2026: never flat): polished steel on "METTLE", orange metal on "UP". Replaces the frozen components/ui/Logo
 * (it still draws "FORGEAI" and may not be edited) at the same sizes: `height` is the mark's
 * square, as it was the old mark's, and the name sits to its right at the old name's size.
 *
 * Drawn with plain <Path>s (the M is cut out in the geometry, see mettleUpMark.ts), so it needs no
 * mask or clip support. The mark and the name are MettleUp's own colours and never take a gym's.
 * Each lockup's gradients get their own ids, so two logos on one screen never share (or clash on) one.
 */
import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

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
import { isLightLook } from '@/theme/brandTokens';

export interface MettleUpLogoProps {
  /** The mark's height (and width) in px; the name follows. Default 28, as the old Logo. */
  height?: number;
  /** The name's cap height in px (default `height` x CAP). */
  cap?: number;
  /** Light mode: the stops for a light background. Default: the app's look now (read when drawn). */
  onLight?: boolean;
  /** One colour for the mark and the name, as pressed into a card (R-1425): no shine, no orange. */
  ink?: string;
}

/** The name's cap height as a share of the mark (the old "FORGEAI" in Sora at 0.64 x height). */
const CAP = 0.44;
/** The gap between the mark and the name (as the old Logo). */
const GAP = 0.32;

/** The mark alone, `size` px square. `ink`: in one colour, its faces apart by a little light. */
export function MettleUpMark({ size = 28, ink }: { size?: number; ink?: string }) {
  return (
    <Svg width={size} height={size} viewBox={`${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.size} ${MARK_BOX.size}`}>
      {MARK_FACES.map((f, i) => (
        <Path key={i} d={f.d} fill={ink ?? f.fill} fillOpacity={ink ? 0.94 - (i % 3) * 0.1 : 1} />
      ))}
    </Svg>
  );
}

/** The name's shine: vertical, from the letters' cap line to their baseline (userSpaceOnUse). */
function Shine({ id, stops }: { id: string; stops: readonly WordmarkStop[] }) {
  return (
    <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={WORDMARK_BOX.y} x2={0} y2={WORDMARK_BOX.y + WORDMARK_BOX.h}>
      {stops.map((s) => (
        <Stop key={s.offset} offset={s.offset} stopColor={s.color} />
      ))}
    </LinearGradient>
  );
}

export function MettleUpLogo({ height = 28, cap: capPx, onLight, ink }: MettleUpLogoProps) {
  const light = onLight ?? isLightLook();
  const uid = `mu${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const cap = capPx ?? height * CAP;
  const wordH = (cap * WORDMARK_BOX.h) / 100;
  const wordW = (cap * WORDMARK_BOX.w) / 100;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }} accessible accessibilityRole="image" accessibilityLabel="MettleUp">
      <MettleUpMark size={height} ink={ink} />
      <Svg
        width={wordW}
        height={wordH}
        viewBox={`${WORDMARK_BOX.x} ${WORDMARK_BOX.y} ${WORDMARK_BOX.w} ${WORDMARK_BOX.h}`}
        style={{ marginLeft: height * GAP }}
      >
        <Defs>
          <Shine id={`${uid}s`} stops={light ? WORDMARK_STEEL_ON_LIGHT_STOPS : WORDMARK_STEEL_STOPS} />
          <Shine id={`${uid}f`} stops={light ? WORDMARK_FORGE_ON_LIGHT_STOPS : WORDMARK_FORGE_STOPS} />
        </Defs>
        <Path d={WORDMARK_METTLE_D} fill={ink ?? `url(#${uid}s)`} />
        <Path d={WORDMARK_UP_D} fill={ink ?? `url(#${uid}f)`} />
      </Svg>
    </View>
  );
}

export default MettleUpLogo;

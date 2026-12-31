/**
 * Front and back body drawing with each muscle shaded by how much it was trained (Phase 3).
 * Drawing: react-native-body-highlighter (MIT), see catalog/bodyMapPaths. v0.25.1: the male
 * or female figure, as the member chose in Profile ("Body figure").
 */
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { color, space, type } from '@/theme/tokens';

import { BODY_VIEWS, type BodyFigure, type BodyRegion, type BodyView } from '../catalog/bodyMapPaths';
import type { Muscle } from '../catalog/muscles';
import { capsLitBySide, regionMuscle, type MapLevel } from '../engine/bodyMap';
import { mapOutline, regionFill } from '../lib/bodyMapColors';

/** R-728 (D-77): shown under the drawing when side shoulder work gives a shoulder cap its colour. */
export const SIDE_NOTE = 'Shoulder colour includes your side shoulders.';

function Figure({
  view,
  levels,
  height,
  onPressMuscle,
  palette,
}: {
  view: BodyView;
  levels: ReadonlyMap<Muscle, MapLevel>;
  height: number;
  onPressMuscle?: (m: Muscle) => void;
  palette?: readonly string[];
}) {
  const vb = view.viewBox;
  // R-728 (D-77): a tap opens the muscle whose sets gave the part its colour (a shoulder cap lit
  // by lateral raises opens Side shoulders, so the sheet's number matches the colour).
  const opens = (region: BodyRegion) => {
    const m = onPressMuscle ? regionMuscle(region, levels) : null;
    return m && onPressMuscle ? () => onPressMuscle(m) : undefined;
  };
  return (
    <Svg width={height / 2} height={height} viewBox={`${vb.x} ${vb.y} ${vb.width} ${vb.height}`}>
      {view.parts.map((p, i) => (
        <Path
          key={i}
          d={p.d}
          fill={regionFill(p.region, levels, palette)}
          onPress={opens(p.region)}
        />
      ))}
      {/* R-728: drawn last, so on Android (react-native-svg hit-tests a fill="none" path by its
          whole outline) it took every tap inside the body; it must let taps through. */}
      <Path d={view.outline} fill="none" stroke={mapOutline()} strokeWidth={1} vectorEffect="non-scaling-stroke" pointerEvents="none" />
    </Svg>
  );
}

export function BodyMap({
  levels,
  figure = 'male',
  height = 220,
  labels = true,
  onPressMuscle,
  palette,
  accessibilityLabel,
  side,
}: {
  levels: ReadonlyMap<Muscle, MapLevel>;
  figure?: BodyFigure;
  height?: number;
  labels?: boolean;
  /** F153: only the front or only the back (default: both). */
  side?: 'front' | 'back';
  /** Audit Phase 5: tap a muscle on the drawing (Progress opens its sets and exercises). */
  onPressMuscle?: (m: Muscle) => void;
  /** F59: the colours for levels 0..4 (default: the trained-sets ramp). */
  palette?: readonly string[];
  /** What a screen reader says (default: the trained-muscles map). */
  accessibilityLabel?: string;
}) {
  const views = BODY_VIEWS[figure];
  // R-728 (D-77): side shoulder work colours both shoulder caps (the side of the shoulder shows
  // from the front and the back). When that colour is above a cap's own head, say so, so the
  // lit cap and a "Not trained: Rear shoulders" line under it do not read as a contradiction.
  const sideNote = onPressMuscle != null && capsLitBySide(levels);
  return (
    <View style={{ gap: space.xs }}>
      {/* One element for screen readers (the drawn parts mean nothing one by one) — and the
          label is then visible to device QA, which checks the figure. */}
      <View
        style={{ flexDirection: 'row', justifyContent: 'center', gap: space.lg }}
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel ?? `Body map of the muscles you trained, ${figure} figure, front and back`}
      >
        {[
          { view: views.front, label: 'Front', id: 'front' },
          { view: views.back, label: 'Back', id: 'back' },
        ]
          .filter((v) => side == null || v.id === side)
          .map(({ view, label }) => (
          <View key={label} style={{ alignItems: 'center' }}>
            <Figure view={view} levels={levels} height={height} onPressMuscle={onPressMuscle} palette={palette} />
            {labels ? (
              <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted, marginTop: space.xs }}>
                {label}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
      {sideNote ? (
        <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, textAlign: 'center', lineHeight: 16 }}>
          {SIDE_NOTE}
        </Text>
      ) : null}
    </View>
  );
}

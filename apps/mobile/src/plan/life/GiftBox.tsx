/**
 * R-1425 (F666), design B: the closed gift. Ember metal with a cream ribbon and the MettleUp hexagon as the seal. `open` goes
 * from 0 to 1: the lid flies up and away, then the box sinks and fades while the card comes out of it.
 */
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { MARK_BOX, MARK_FACES } from '@/components/brand/mettleUpMark';

export const GIFT_W = 220;
export const GIFT_H = 216;
const LID_H = 108;

function Metals({ id }: { id: string }) {
  return (
    <Defs>
      <LinearGradient id={`${id}box`} x1={0} y1={0} x2={1} y2={1}>
        <Stop offset={0} stopColor="#FF9A5C" />
        <Stop offset={0.5} stopColor="#EE6A2A" />
        <Stop offset={1} stopColor="#B9410F" />
      </LinearGradient>
      <LinearGradient id={`${id}lid`} x1={0} y1={0} x2={1} y2={1}>
        <Stop offset={0} stopColor="#FFC491" />
        <Stop offset={0.55} stopColor="#FF8A4C" />
        <Stop offset={1} stopColor="#E25C20" />
      </LinearGradient>
      <LinearGradient id={`${id}rib`} x1={0} y1={0} x2={0} y2={1}>
        <Stop offset={0} stopColor="#FFFFFF" />
        <Stop offset={0.5} stopColor="#FFE6C9" />
        <Stop offset={1} stopColor="#FFC98F" />
      </LinearGradient>
    </Defs>
  );
}

export function GiftBox({ open, hop }: { open: SharedValue<number>; hop: SharedValue<number> }) {
  const all = useAnimatedStyle(() => ({ transform: [{ translateY: -14 * hop.value }, { rotate: `${2.4 * hop.value}deg` }] }));
  const lid = useAnimatedStyle(() => {
    const up = Math.min(1, open.value / 0.6);
    return { opacity: open.value < 0.45 ? 1 : Math.max(0, 1 - (open.value - 0.45) / 0.3), transform: [{ translateY: -190 * up }, { translateX: 46 * up }, { rotate: `${28 * up}deg` }] };
  });
  const box = useAnimatedStyle(() => {
    const go = Math.max(0, (open.value - 0.4) / 0.6);
    return { opacity: 1 - go, transform: [{ translateY: 60 * go }, { scale: 1 - 0.12 * go }] };
  });
  return (
    <Animated.View style={[{ width: GIFT_W, height: GIFT_H }, all]}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, box]}>
        <Svg width={GIFT_W} height={GIFT_H} viewBox={`0 0 ${GIFT_W} ${GIFT_H}`}>
          <Metals id="gb" />
          <Rect x={18} y={96} width={184} height={116} rx={12} fill="url(#gbbox)" />
          <Path d="M110 96L202 96L202 200A12 12 0 0 1 190 212L110 212Z" fill="#6E1F04" fillOpacity={0.16} />
          <Rect x={94} y={96} width={32} height={116} fill="url(#gbrib)" />
          {/* The shade of the lid on the box. */}
          <Rect x={18} y={96} width={184} height={16} fill="#3A1003" fillOpacity={0.28} />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, lid]}>
        <Svg width={GIFT_W} height={LID_H} viewBox={`0 0 ${GIFT_W} ${LID_H}`}>
          <Metals id="gl" />
          {/* The bow. */}
          <Path d="M108 58C88 60 52 54 50 34C48 16 74 12 90 28C100 38 106 48 108 58Z" fill="url(#glrib)" />
          <Path d="M112 58C132 60 168 54 170 34C172 16 146 12 130 28C120 38 114 48 112 58Z" fill="url(#glrib)" />
          <Path d="M104 54C90 52 68 48 66 36C65 27 78 26 87 34C95 41 101 48 104 54Z" fill="#B9410F" fillOpacity={0.4} />
          <Path d="M116 54C130 52 152 48 154 36C155 27 142 26 133 34C125 41 119 48 116 54Z" fill="#B9410F" fillOpacity={0.4} />
          <Rect x={8} y={62} width={204} height={40} rx={10} fill="url(#gllid)" />
          <Rect x={92} y={62} width={36} height={40} fill="url(#glrib)" />
          <Rect x={9} y={63} width={202} height={38} rx={9} fill="none" stroke="#FFF1E0" strokeOpacity={0.5} strokeWidth={1.4} />
          {/* The seal. */}
          <G transform={`translate(88 34) scale(${44 / MARK_BOX.size}) translate(${-MARK_BOX.x} ${-MARK_BOX.y})`}>
            <Path d="M256 52L432 154L432 358L256 460L80 358L80 154Z" fill="#1B0C05" />
            {MARK_FACES.map((f, i) => (
              <Path key={i} d={f.d} fill={f.fill} />
            ))}
          </G>
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

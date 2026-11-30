/**
 * R-576 (owner, 15 Nov 2026: "if there's an unusual calculation, there is a reason behind it, and we take them
 * to the reason"): the exercise card's "i".
 *   plain    nothing new behind it: the bare grey "i";
 *   standout a reason the member has not opened yet: the accent colour on a soft accent disc, with a short,
 *            gentle pulse (three beats, then still; never with the phone's "Remove animations" on);
 *   seen     the reason was opened: the accent colour on its disc, still.
 * R-707 (F253, owner O-10: the "i" must show whether it is open): open, every "i" is a solid accent disc with a
 * light "i", and gives one small pop as it opens (none with "Remove animations"). The same icon is every "i"
 * that opens text: the target box, section headings, the easy-week note and the muscle tip. Its box never
 * changes size between looks, so nothing beside it moves.
 * Which look: kgTarget `infoLook` (tested); which state: kgTarget `boxWhy`.
 */
import { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';

import { useReduceMotion } from '@/components/ui/useReduceMotion';
import { infoLook } from '@/tracker/lib/kgTarget';
import { color, radius } from '@/theme/tokens';

import { Glyph } from './TrackerGlyph';

/** How many gentle beats the "i" gives before it keeps still. */
const BEATS = 3;

export function WhyIcon({
  state,
  open,
  testID,
  size = 16,
}: {
  state: 'plain' | 'standout' | 'seen';
  open: boolean;
  testID?: string;
  /** The "i" itself; its disc is 8 dp wider. */
  size?: number;
}) {
  const reduceMotion = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const pulse = state === 'standout' && !open && !reduceMotion;
  useEffect(() => {
    if (!pulse) {
      scale.setValue(1);
      return;
    }
    const beat = Animated.sequence([
      Animated.timing(scale, { toValue: 1.3, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 380, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.delay(260),
    ]);
    const run = Animated.sequence([Animated.delay(400), Animated.loop(beat, { iterations: BEATS })]);
    run.start();
    return () => run.stop();
  }, [pulse, scale]);
  // R-707: one small pop as it opens.
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current && !reduceMotion) {
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.15, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 140, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]).start();
    }
    wasOpen.current = open;
  }, [open, reduceMotion, scale]);
  const look = infoLook(state, open);
  const disc = size + 8;
  return (
    <Animated.View testID={testID} style={{ transform: [{ scale }] }}>
      <View
        style={{
          width: disc,
          height: disc,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: look.disc === 'solid' ? color.accent : look.disc === 'soft' ? color.accentSoft : 'transparent',
          borderWidth: look.border === 'accent' ? 1 : 0,
          borderColor: color.accent,
        }}
      >
        <Glyph
          name="info"
          size={size}
          color={look.glyph === 'onAccent' ? color.onAccent : look.glyph === 'accent' ? color.accent : color.inkMuted}
        />
      </View>
    </Animated.View>
  );
}

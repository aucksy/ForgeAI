/**
 * R-704 (approval item 16, point 1): after a full erase, the first screen (the intro, then the welcome) shows the
 * done line ("Everything erased.") in a short bar for a few seconds, so the member knows it worked once Settings is
 * gone. It looks like the app's Undo bar, with no button. It takes no taps, so it never blocks a button under it,
 * and it is not a live region: the Erase card already announced the same line.
 *
 * The clock started at the erase (`erasedNote.until`), so a redrawn first screen shows only the time left.
 *
 * Phone run 46356187453: after Home and back the bar stayed on screen long after its time. Its fade-out started
 * while the app was coming back and never finished, and a timer can be held while the app is away. So the bar
 * has no fade-out (it simply goes), and it looks at the clock again whenever the app comes back.
 */
import { useEffect, useState } from 'react';
import { AppState, Text, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useReduceMotion } from '@/components/ui/useReduceMotion';
import { color, radius, shadow, space, type } from '@/theme/tokens';

import { erasedNoteLeft } from '../eraseWords';
import { useOnboarding } from '../store/onboardingStore';

export function ErasedNote({ style }: { style?: StyleProp<ViewStyle> }) {
  const note = useOnboarding((s) => s.erasedNote);
  const reduced = useReduceMotion();
  const [, setTick] = useState(0);
  const left = erasedNoteLeft(note, Date.now());

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setTick((n) => n + 1), left);
    return () => clearTimeout(t);
  }, [left]);

  const showing = left > 0;
  useEffect(() => {
    if (!showing) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setTick((n) => n + 1);
    });
    return () => sub.remove();
  }, [showing]);

  if (!note || left <= 0) return null;
  return (
    <Animated.View
      pointerEvents="none"
      entering={reduced ? undefined : FadeIn.duration(200)}
      testID="erased-note"
      style={[
        {
          minHeight: 56,
          justifyContent: 'center',
          paddingHorizontal: space.lg,
          paddingVertical: space.sm,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: color.borderStrong,
          backgroundColor: color.surfaceRaised,
          ...shadow.card,
        },
        style,
      ]}
    >
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{note.line}</Text>
    </Animated.View>
  );
}

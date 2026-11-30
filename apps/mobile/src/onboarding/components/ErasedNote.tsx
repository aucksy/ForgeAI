/**
 * R-704 (approval item 16, point 1): after a full erase, the first screen (the intro, then the welcome) shows the
 * done line ("Everything erased.") in a short bar for a few seconds, so the member knows it worked once Settings is
 * gone. It looks like the app's Undo bar, with no button. It takes no taps, so it never blocks a button under it,
 * and it is not a live region: the Erase card already announced the same line.
 *
 * R-704 G5 (both picture reviewers): on the intro it sits over the example picture, not over the words or buttons,
 * but in the card's own pale look it read as part of that picture. So it leads with a green tick and a green edge,
 * as the app marks a done set, and reads as a message.
 *
 * The clock started at the erase (`erasedNote.until`), so a redrawn first screen shows only the time left.
 *
 * Phone runs 46356187453 and 46360058621: after Home and back the bar stayed on screen long after its time, first
 * with a fade-in and fade-out, then with the fade-in alone. So the bar is a plain view with no animation at all (it
 * simply shows and goes), it looks at the clock again whenever the app comes back, and it logs when it shows and
 * when it goes, so a phone run can tell a held clock from a view left behind.
 */
import { useEffect, useState } from 'react';
import { AppState, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from '@/components/ui';
import { color, radius, shadow, space, type } from '@/theme/tokens';

import { erasedNoteLeft } from '../eraseWords';
import { useOnboarding } from '../store/onboardingStore';

export function ErasedNote({ style }: { style?: StyleProp<ViewStyle> }) {
  const note = useOnboarding((s) => s.erasedNote);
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

  useEffect(() => {
    if (!showing) return;
    console.warn('[erased-note] shown, ms left', left);
    return () => console.warn('[erased-note] gone');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per showing, with the time left when it began
  }, [showing]);

  if (!note || left <= 0) return null;
  return (
    <View
      pointerEvents="none"
      testID="erased-note"
      style={[
        {
          minHeight: 56,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.sm,
          paddingHorizontal: space.lg,
          paddingVertical: space.sm,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: color.good,
          backgroundColor: color.surfaceRaised,
          ...shadow.card,
        },
        style,
      ]}
    >
      <Icon name="check" size={18} color={color.goodText} />
      <Text style={{ flexShrink: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{note.line}</Text>
    </View>
  );
}

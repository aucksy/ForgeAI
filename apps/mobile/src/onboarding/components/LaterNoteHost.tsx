/**
 * Final-merge item 9: the note of showLaterNote as the app draws it: each note on the iPhone, and on Android the notes
 * that its system toast would cut (R-1291). One pill near the bottom, above the tab bar; it never takes a tap and goes
 * away by itself after the time to read it.
 */
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, radius, space, type } from '@/theme/tokens';

import { clearLaterNote, laterNoteMs, useLaterNote } from '../laterNote';

/** The tab bar's own height (TabBar.tsx) and a gap, over the phone's bottom bar. */
const OVER_TAB_BAR = 68;

export function LaterNoteHost() {
  const insets = useSafeAreaInsets();
  const note = useLaterNote((s) => s.note);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => clearLaterNote(note.id), laterNoteMs(note.text));
    return () => clearTimeout(t);
  }, [note]);
  if (!note) return null;
  return (
    <View
      pointerEvents="none"
      testID="later-note"
      style={{ position: 'absolute', left: space.lg, right: space.lg, bottom: Math.max(104, insets.bottom + OVER_TAB_BAR), zIndex: 50, alignItems: 'center' }}
    >
      <View
        style={{
          paddingHorizontal: space.lg,
          paddingVertical: space.sm,
          borderRadius: radius.lg,
          backgroundColor: color.surfaceRaised,
          borderWidth: 1,
          borderColor: color.border,
          maxWidth: '100%',
        }}
      >
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, lineHeight: 20, color: color.ink, textAlign: 'center' }}>{note.text}</Text>
      </View>
    </View>
  );
}

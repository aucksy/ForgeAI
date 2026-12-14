/**
 * Final-merge item 9: the iPhone's toast for showLaterNote (Android uses its system toast, so nothing is drawn here
 * there). One short pill near the bottom, above the tab bar; it never takes a tap and goes away by itself.
 */
import { useEffect } from 'react';
import { Text, View } from 'react-native';

import { color, radius, space, type } from '@/theme/tokens';

import { clearLaterNote, LATER_NOTE_MS, useLaterNote } from '../laterNote';

export function LaterNoteHost() {
  const note = useLaterNote((s) => s.note);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => clearLaterNote(note.id), LATER_NOTE_MS);
    return () => clearTimeout(t);
  }, [note]);
  if (!note) return null;
  return (
    <View
      pointerEvents="none"
      testID="later-note"
      style={{ position: 'absolute', left: space.lg, right: space.lg, bottom: 104, zIndex: 50, alignItems: 'center' }}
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

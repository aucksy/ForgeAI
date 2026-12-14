/**
 * R-1059 (D1, D13): the short note after "Verify later" ("Verify your number anytime on the Gym tab to join <gym>."),
 * "You stay at <gym>. Nothing changes." and "Still offline" (D5). The prototype draws it as a toast on both phones.
 * Android shows the system toast. iPhone has no system toast (final-merge item 9): the app draws the same note
 * itself (LaterNoteHost, mounted once in the root layout so it stays while the welcome gives way to the app), and
 * VoiceOver reads it. Never throws.
 */
import { AccessibilityInfo, Platform, ToastAndroid } from 'react-native';
import { create } from 'zustand';

/** How long the iPhone note stays (the same as Android's long toast, about 3.5 s, plus time to read). */
export const LATER_NOTE_MS = 4500;

export const useLaterNote = create<{ note: { id: number; text: string } | null }>(() => ({ note: null }));
let seq = 0;

export function showLaterNote(text: string): void {
  try {
    if (Platform.OS === 'android') {
      ToastAndroid.show(text, ToastAndroid.LONG);
      return;
    }
    seq += 1;
    useLaterNote.setState({ note: { id: seq, text } });
    AccessibilityInfo.announceForAccessibility(text);
  } catch (e) {
    console.warn('[later-note] could not show the note', e);
  }
}

/** The note's own timer: clears only the note it was set for (a newer note keeps its full time). */
export function clearLaterNote(id: number): void {
  if (useLaterNote.getState().note?.id === id) useLaterNote.setState({ note: null });
}

/**
 * R-1059 (D1, D13): the short note after "Verify later" ("Verify your number anytime on the Gym tab to join <gym>."),
 * "You stay at <gym>. Nothing changes." and "Still offline" (D5). The prototype draws it as a toast on both phones.
 * Android shows the system toast for a short note. iPhone has no system toast (final-merge item 9), and Android 12 and
 * later cut a toast to two lines (R-1291: the next step at the end was never seen): there the app draws the same note
 * itself (LaterNoteHost, mounted once in the root layout so it stays while the welcome gives way to the app), and the
 * screen reader reads it. Never throws.
 */
import { AccessibilityInfo, Platform, ToastAndroid } from 'react-native';
import { create } from 'zustand';

/** The shortest time that a drawn note stays (Android's long toast is about 3.5 s, plus time to read). */
export const LATER_NOTE_MS = 4500;
/** A longer note than this is never a toast: two lines hold about 80 letters. */
export const NOTE_TOAST_MAX = 80;

/** How long a drawn note stays: a second for each 15 letters, never under LATER_NOTE_MS. PURE. */
export function laterNoteMs(text: string): number {
  return Math.max(LATER_NOTE_MS, Math.ceil(text.length / 15) * 1000);
}

export const useLaterNote = create<{ note: { id: number; text: string } | null }>(() => ({ note: null }));
let seq = 0;

export function showLaterNote(text: string): void {
  try {
    // While a drawn note is up, the next one takes its place, as on the iPhone: a toast would lie over it.
    if (Platform.OS === 'android' && text.length <= NOTE_TOAST_MAX && !useLaterNote.getState().note) {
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

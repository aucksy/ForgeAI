/**
 * R-1059 (D1, D13): the short note after "Verify later" ("Verify your number anytime on the Gym tab to join <gym>.").
 * Android shows it as a system toast. iPhone has no toast: the note is read out by VoiceOver, and the Gym tab door
 * she lands on shows the same message on screen (its "Join <gym>" card, builder G's pendingGym). Never throws.
 */
import { AccessibilityInfo, Platform, ToastAndroid } from 'react-native';

export function showLaterNote(text: string): void {
  try {
    if (Platform.OS === 'android') ToastAndroid.show(text, ToastAndroid.LONG);
    else AccessibilityInfo.announceForAccessibility(text);
  } catch (e) {
    console.warn('[later-note] could not show the note', e);
  }
}

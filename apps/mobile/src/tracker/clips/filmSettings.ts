/**
 * R-1295: how a film on an exercise page plays: like a moving picture. It has no sound, it never stops the member's
 * music, it does not keep the screen on, and it does not show in the notification area or on the lock screen. Used by our
 * own clips (ExerciseClip.tsx) and by the member's own video (ExerciseDemoSheet.tsx).
 */
import type { VideoPlayer } from 'expo-video';

/** Before play(): the sound rule must stand when the film starts. */
export function quietFilm(p: VideoPlayer): void {
  p.audioMixingMode = 'mixWithOthers';
  p.muted = true;
  p.loop = true;
  p.keepScreenOnWhilePlaying = false;
  p.showNowPlayingNotification = false;
  p.staysActiveInBackground = false;
}

/** The same for the view: no buttons, no small window, the whole picture. */
export const FILM_VIEW = { nativeControls: false, allowsPictureInPicture: false, contentFit: 'contain' } as const;

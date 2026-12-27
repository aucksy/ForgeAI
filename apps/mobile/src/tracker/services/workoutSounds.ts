/**
 * Workout sounds (Phase 1): a bell when rest is over, a rising chime on a new
 * record. One switch in Profile → Workout ("Workout sounds", on by default).
 *
 * Sounds DUCK the member's music rather than stopping it — a gym phone is usually
 * playing something. On iPhone they play over it (R-715: iOS will not duck with the silent switch kept). Players are created lazily on first use and reused. Never
 * throws: no audio simply means no sound.
 *
 * R-55 (22 Oct 2026): the rest bell is the member's own "Rest-over sound" (restSounds.ts), the same
 * file the screen-off "Rest is over" plays.
 */
import { Platform } from 'react-native';

import { useTrackerPrefs } from '../store/trackerPrefsStore';
import type { RestSoundId } from './restSounds';

type AudioModule = typeof import('expo-audio');
type Player = ReturnType<AudioModule['createAudioPlayer']>;

export type WorkoutSound = 'rest' | 'record';

/** Resolved on first play only (static requires, so the bundler still packs them). */
function restSource(id: RestSoundId): number {
  /* eslint-disable @typescript-eslint/no-require-imports */
  switch (id) {
    case 'bell':
      return require('../../../assets/sounds/rest-bell.wav') as number;
    case 'beep':
      return require('../../../assets/sounds/rest-beep.wav') as number;
    case 'whistle':
      return require('../../../assets/sounds/rest-whistle.wav') as number;
    default:
      return require('../../../assets/sounds/rest-done.wav') as number;
  }
  /* eslint-enable @typescript-eslint/no-require-imports */
}

function recordSource(): number {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../../assets/sounds/record.wav') as number;
}

let audio: AudioModule | null | undefined;
/** One player per file ("rest:bell", "record"). */
const players = new Map<string, Player>();

/**
 * R-715 (30 Nov 2026): the phones that play these sounds. iPhone joined: the rest-over sound and the record
 * chime play there too while the app is open. PURE.
 */
export function soundsHere(os: string): boolean {
  return os === 'android' || os === 'ios';
}

/**
 * The audio mode for a short sound over the member's music. Android ducks it, as before. iPhone mixes: with the
 * silent switch respected ("ambient"), iOS refuses ducking and would fall back to a mode that STOPS the music, so
 * the sound plays over it instead. The silent switch is kept on both (playsInSilentMode false). PURE.
 */
export function audioModeFor(os: string): { playsInSilentMode: false; interruptionMode: 'mixWithOthers' | 'duckOthers'; shouldPlayInBackground: false } {
  return { playsInSilentMode: false, interruptionMode: os === 'ios' ? 'mixWithOthers' : 'duckOthers', shouldPlayInBackground: false };
}

function A(): AudioModule | null {
  if (audio !== undefined) return audio;
  if (!soundsHere(Platform.OS)) {
    audio = null;
    return audio;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    audio = require('expo-audio') as AudioModule;
  } catch {
    audio = null;
  }
  return audio;
}

function play(key: string, source: () => number): void {
  const a = A();
  if (a) playWith(a, Platform.OS, key, source);
}

/** One sound on this sound part and this kind of phone (the tests give their own part). */
export function playWith(a: Pick<AudioModule, 'setAudioModeAsync' | 'createAudioPlayer'>, os: string, key: string, source: () => number): void {
  try {
    // R-1295: before EACH sound, not one time in an app start. On the iPhone a film (an exercise clip, the member's own
    // video) changes the sound mode of the whole app, and then the rest bell would ring aloud on a silent iPhone.
    const ready = a.setAudioModeAsync(audioModeFor(os)).catch((e: unknown) => {
      // Still plays in the phone's default mode; logged so a refused mode can be found.
      console.warn('[workout sound] the audio mode was refused', os, e);
    });
    let p = players.get(key);
    if (!p) {
      p = a.createAudioPlayer(source());
      players.set(key, p);
    }
    const player = p;
    const start = (): void => {
      void player.seekTo(0);
      player.play();
    };
    // iPhone: only after the mode stands, or the first moment would ring aloud. Android plays at once, as before.
    if (os === 'ios') void ready.then(start).catch((e: unknown) => console.warn('[workout sound] could not play', key, e));
    else start();
  } catch (e) {
    console.warn('[workout sound] could not play', key, e);
  }
}

export function playWorkoutSound(kind: WorkoutSound): void {
  const prefs = useTrackerPrefs.getState();
  if (!prefs.sounds) return;
  if (kind === 'record') play('record', recordSource);
  else play(`rest:${prefs.restSound}`, () => restSource(prefs.restSound));
}

/** R-55: Settings → Rest-over sound, a tap on a choice: hear it (also with "Workout sounds" off — it was asked for). */
export function previewRestSound(id: RestSoundId): void {
  play(`rest:${id}`, () => restSource(id));
}

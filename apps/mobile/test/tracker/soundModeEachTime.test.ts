/**
 * R-1295: the app's own sounds set their sound mode before EACH sound (src/tracker/services/workoutSounds.ts). On the
 * iPhone a film (an exercise clip, the member's own video) changes the mode of the whole app; with one mode for an app
 * start the rest bell would then ring aloud on a silent iPhone.
 */
import { describe, expect, it, vi } from 'vitest';

import { playWith } from '@/tracker/services/workoutSounds';

/** A sound part that writes down what it is asked, in order. */
function part(refuse = false) {
  const did: string[] = [];
  const a = {
    setAudioModeAsync: async (m: { interruptionMode?: string; playsInSilentMode?: boolean }) => {
      did.push(`mode ${m.interruptionMode} silent=${m.playsInSilentMode}`);
      await Promise.resolve();
      did.push('mode stands');
      if (refuse) throw new Error('refused');
    },
    createAudioPlayer: () => ({ seekTo: async () => undefined, play: () => void did.push('sound') }),
  } as unknown as Parameters<typeof playWith>[0];
  return { a, did };
}
const settle = () => new Promise<void>((done) => setImmediate(done));

describe('the sound mode is set again before each sound', () => {
  it('iPhone: the mode stands before the first sound and before the second', async () => {
    const { a, did } = part();
    playWith(a, 'ios', 'ios-bell', () => 1);
    await settle();
    // Here a clip plays, and the video part changes the mode of the whole app.
    playWith(a, 'ios', 'ios-bell', () => 1);
    await settle();
    const one = ['mode mixWithOthers silent=false', 'mode stands', 'sound'];
    expect(did).toEqual([...one, ...one]);
  });

  it('iPhone: a refused mode still plays the sound', async () => {
    const { a, did } = part(true);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    playWith(a, 'ios', 'ios-refused', () => 1);
    await settle();
    expect(did[did.length - 1]).toBe('sound');
    warn.mockRestore();
  });

  it('Android: the sound starts at once, as before', async () => {
    const { a, did } = part();
    playWith(a, 'android', 'android-bell', () => 1);
    expect(did).toEqual(['mode duckOthers silent=false', 'sound']);
    await settle();
    playWith(a, 'android', 'android-bell', () => 1);
    expect(did.filter((d) => d === 'sound')).toHaveLength(2);
    expect(did.filter((d) => d.startsWith('mode duck'))).toHaveLength(2);
    await settle();
  });
});

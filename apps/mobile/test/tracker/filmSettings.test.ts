/** R-1295: a film on an exercise page never disturbs the member: no sound, the music goes on, the screen may go off. */
import { describe, expect, it } from 'vitest';

import { FILM_VIEW, quietFilm } from '@/tracker/clips/filmSettings';

describe('how a film plays', () => {
  it('sets each quiet rule, the sound rule first, and does not start the film', () => {
    const set: [string, unknown][] = [];
    const player = new Proxy({}, { set: (_t, k, v) => set.push([String(k), v]) > 0 });
    quietFilm(player as Parameters<typeof quietFilm>[0]);
    expect(set).toEqual([
      ['audioMixingMode', 'mixWithOthers'],
      ['muted', true],
      ['loop', true],
      ['keepScreenOnWhilePlaying', false],
      ['showNowPlayingNotification', false],
      ['staysActiveInBackground', false],
    ]);
    expect(FILM_VIEW).toEqual({ nativeControls: false, allowsPictureInPicture: false, contentFit: 'contain' });
  });
});

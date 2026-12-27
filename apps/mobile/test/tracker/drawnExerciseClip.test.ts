/**
 * R-1295: the exercise clip, drawn for real (test/helpers/draw.ts): still picture, then film; the drawings on a line that
 * does not answer; a film the phone cannot play; "Reduce motion"; one film when the how-to sheet is open. The rules of
 * the folder are in exerciseClips.test.ts, the list in clipList.test.ts.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { draw, phone, type Drawn } from '../helpers/draw';

type Wait = { give: (path: string | null) => void; asked: number };
const h = vi.hoisted(() => ({
  reduced: false,
  focused: true,
  older: null as string | null,
  still: null as unknown as { give: (p: string | null) => void; asked: number },
  film: null as unknown as { give: (p: string | null) => void; asked: number },
  broken: [] as string[],
  refreshed: 0,
  players: [] as { uri: string; did: string[]; fail: () => void }[],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', () => ({ useIsFocused: () => h.focused }));
vi.mock('@/components/ui/useReduceMotion', () => ({ useReduceMotion: () => h.reduced }));
vi.mock('expo-video', async () => {
  const { useMemo } = await import('react');
  return {
    VideoView: 'VideoView',
    useVideoPlayer: (uri: string, setup: (p: object) => void) =>
      useMemo(() => {
        let said: ((e: { status: string; error?: { message: string } }) => void) | null = null;
        const did: string[] = [];
        const player = {
          status: 'loading',
          play: () => void did.push('play'),
          pause: () => void did.push('pause'),
          addListener: (_name: string, f: typeof said) => {
            said = f;
            return { remove: () => void (said = null) };
          },
        };
        setup(player);
        h.players.push({ uri, did, fail: () => said?.({ status: 'error', error: { message: 'no decoder' } }) });
        return player;
      }, [uri]),
  };
});
vi.mock('@/tracker/clips/clipFs', () => ({
  clipLists: () => ({ kept: async () => undefined, refresh: async () => void h.refreshed++ }),
  clipCache: () => ({
    poster: () => (h.still as unknown as { ask: () => Promise<string | null> }).ask(),
    clip: () => (h.film as unknown as { ask: () => Promise<string | null> }).ask(),
    older: async () => h.older,
    broken: async (p: string) => void h.broken.push(p),
  }),
}));

import { ExerciseClip, STILL_WAIT_MS } from '@/tracker/components/ExerciseClip';

/** A download that the test ends. */
function waits(): Wait & { ask: () => Promise<string | null> } {
  let give: (p: string | null) => void = () => undefined;
  const answer = new Promise<string | null>((done) => (give = done));
  const w = { asked: 0, give, ask: () => ((w.asked += 1), answer) };
  return w;
}

let page: Drawn | null = null;
const STAND_IN = createElement('Text', null, 'THE DRAWINGS');
const clip = (more: object = {}) => createElement(ExerciseClip, { catalogKey: 'lateral_raise', name: 'Lateral Raise', fallback: STAND_IN, ...more });
const label = () => (page!.has('exercise-clip') ? page!.byId('exercise-clip').accessibilityLabel : null);
const drawings = () => page!.words().includes('THE DRAWINGS');
const film = () => page!.has('exercise-clip-film');

beforeEach(() => {
  phone.reset();
  Object.assign(h, { reduced: false, focused: true, older: null, still: waits(), film: waits(), broken: [], refreshed: 0, players: [] });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('the exercise clip on a page', () => {
  it('first visit: an empty frame, the still picture, then the film, which plays', async () => {
    page = draw(clip());
    await page.settle();
    expect([label(), film(), drawings()]).toEqual([null, false, false]);
    h.still.give('/clips/still.webp');
    await page.until(() => label() === 'Picture of Lateral Raise');
    h.film.give('/clips/film.mp4');
    await page.until(film);
    // The film has no picture yet: the still picture lies over it.
    expect(label()).toBe('Picture of Lateral Raise');
    (page.byId('exercise-clip-film').onFirstFrameRender as () => void)();
    await page.until(() => label() === 'Moving demo of Lateral Raise');
    expect(h.players.map((p) => [p.uri, p.did])).toEqual([['/clips/film.mp4', ['play']]]);
    expect(h.refreshed).toBe(1);
    expect(drawings()).toBe(false);
  });

  it('no internet on the first visit: the drawings, no error text and no frame', async () => {
    page = draw(clip());
    h.still.give(null);
    h.film.give(null);
    await page.until(drawings);
    expect([label(), page.words()]).toEqual([null, ['THE DRAWINGS']]);
  });

  it(`a line that does not answer: the drawings after ${STILL_WAIT_MS / 1000} seconds, and the clip takes their place when it is there`, async () => {
    page = draw(clip());
    await page.settle();
    expect(drawings()).toBe(false);
    await new Promise((r) => setTimeout(r, STILL_WAIT_MS + 50));
    await page.until(drawings);
    h.still.give('/clips/still.webp');
    await page.until(() => label() === 'Picture of Lateral Raise');
    expect(drawings()).toBe(false);
  });

  it('the phone cannot play the film: the still picture is back, the file goes, and no text shows', async () => {
    page = draw(clip());
    h.still.give('/clips/still.webp');
    h.film.give('/clips/film.mp4');
    await page.until(film);
    (page.byId('exercise-clip-film').onFirstFrameRender as () => void)();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    h.players[0]!.fail();
    await page.until(() => !film());
    warn.mockRestore();
    expect([label(), h.broken, page.words()]).toEqual(['Picture of Lateral Raise', ['/clips/film.mp4'], []]);
  });

  it('a newer number: the old film plays until the new one is complete', async () => {
    h.older = '/clips/old.mp4';
    page = draw(clip());
    await page.until(film);
    expect(h.players.map((p) => p.uri)).toEqual(['/clips/old.mp4']);
    h.film.give('/clips/new.mp4');
    await page.until(() => h.players.length === 2);
    expect(h.players[1]!.uri).toBe('/clips/new.mp4');
  });

  it('"Reduce motion": only the still picture, and the film is never asked for', async () => {
    h.reduced = true;
    h.older = '/clips/old.mp4';
    page = draw(clip());
    h.still.give('/clips/still.webp');
    await page.until(() => label() === 'Picture of Lateral Raise');
    await page.settle();
    expect([film(), h.film.asked, h.players.length]).toEqual([false, 0, 0]);
  });

  it('the how-to sheet opens over the page, or another page comes to the front: the film of the page stops, and goes on after it', async () => {
    page = draw(clip());
    h.film.give('/clips/film.mp4');
    await page.until(film);
    await page.redraw(clip({ paused: true }));
    await page.redraw(clip({ paused: false }));
    h.focused = false;
    await page.redraw(clip({ paused: false, height: 221 }));
    expect(h.players[0]!.did).toEqual(['play', 'pause', 'play', 'pause']);
  });

  it("the member's own photo wins, and an exercise without a clip shows nothing: nothing is asked for", async () => {
    page = draw(clip({ hidden: true }));
    await page.settle();
    expect([label(), drawings()]).toEqual([null, false]);
    page.unmount();
    page = draw(clip({ catalogKey: 'machine_lateral_raise' }));
    await page.settle();
    expect([label(), drawings(), h.still.asked, h.film.asked]).toEqual([null, false, 0, 0]);
  });
});

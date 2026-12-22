/**
 * R-248: the watch card at the first workout start. The rules are pure; the wiring is read as text.
 * F446 (R-1099): the intro screens before the welcome are gone (test/onboarding/f446NoIntro.test.ts); their words
 * check moved to test/tracker/watchCardLook.test.ts.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CARD_DONE, START_KEY, watchStartCardShows, type StartCardInput, type WatchState } from '@/tracker/services/watchInstall';

const read = (p: string) => readFileSync(resolve(__dirname, '../../src', p), 'utf8');
const base: StartCardInput = { state: 'missing', freshStart: true, demo: false, startStored: null, cardStored: null };

describe('R-248 watch card at the first workout start', () => {
  it('shows on a fresh start with a watch that lacks the app, never shown before', () => {
    expect(watchStartCardShows(base)).toBe(true);
  });

  it.each<WatchState>(['none', 'installed', 'unknown'])('no card when Wear OS says %s', (state) => {
    expect(watchStartCardShows({ ...base, state })).toBe(false);
  });

  it('no card on a resume, an edit or a past log (not a fresh start)', () => {
    expect(watchStartCardShows({ ...base, freshStart: false })).toBe(false);
  });

  it('no card with the demo workouts loaded', () => {
    expect(watchStartCardShows({ ...base, demo: true })).toBe(false);
  });

  it('only once: the start mark ends it; the after-workout card being done ends it too', () => {
    expect(watchStartCardShows({ ...base, startStored: CARD_DONE })).toBe(false);
    expect(watchStartCardShows({ ...base, cardStored: CARD_DONE })).toBe(false);
  });

  it('nothing before the marks are read', () => {
    expect(watchStartCardShows({ ...base, startStored: undefined })).toBe(false);
    expect(watchStartCardShows({ ...base, cardStored: undefined })).toBe(false);
  });

  it('has its own mark, apart from the after-workout card', () => {
    expect(START_KEY).toBe('watch_install_start');
  });

  it('the workout screen shows the card, above the first exercise', () => {
    const src = read('app/session/active.tsx');
    expect(src).toContain("import { WatchStartCard } from '@/tracker/components/WatchStartCard'");
    expect(src).toContain('<WatchStartCard startedAt={startedAt} editing={isEditing} />');
  });

  it('the card marks itself shown the moment it appears, and asks Wear OS only on a fresh start', () => {
    const src = read('tracker/components/WatchStartCard.tsx');
    expect(src).toContain('START_WINDOW_MS');
    expect(src.indexOf('setShows(true)')).toBeLessThan(src.indexOf('markStartCardDone()'));
    expect(src.indexOf('if (!freshStart || demo) return undefined')).toBeLessThan(src.indexOf('readWatchStateQuick(START_CARD_WAIT_MS)'));
  });
});

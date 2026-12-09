/**
 * R-947: iPhone keeps exercise clips out of the member's iCloud backup (caches folder), Android keeps
 * them in the documents folder; and the clips of the workout in progress are never removed by the cap.
 */
import { describe, expect, it } from 'vitest';

import { clipDirFor, routineClipKeys } from '@/tracker/clips/clipCache';

const DOCS = 'file:///app/Documents/';
const CACHE = 'file:///app/Library/Caches/';

describe('R-947: where the clips live, on each phone', () => {
  it('iPhone: the caches folder (never backed up to iCloud)', () => {
    expect(clipDirFor('ios', DOCS, CACHE)).toBe(`${CACHE}exercise-clips/`);
  });

  it('Android: the documents folder (not emptied when space runs low)', () => {
    expect(clipDirFor('android', DOCS, CACHE)).toBe(`${DOCS}exercise-clips/`);
  });

  it('iPhone with no caches folder falls back to documents rather than nothing', () => {
    expect(clipDirFor('ios', DOCS, null)).toBe(`${DOCS}exercise-clips/`);
  });
});

describe("R-947: today's routine clips are kept", () => {
  it('takes each exercise of the workout in progress once, skipping ones with no clip key', () => {
    expect(routineClipKeys([{ catalogKey: 'bench_press' }, { catalogKey: null }, {}, { catalogKey: 'squat' }, { catalogKey: 'bench_press' }])).toEqual([
      'bench_press',
      'squat',
    ]);
  });

  it('no workout in progress: nothing is held', () => {
    expect(routineClipKeys([])).toEqual([]);
    expect(routineClipKeys(undefined)).toEqual([]);
  });
});

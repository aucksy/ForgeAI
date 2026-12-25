/**
 * Audit Phase 7 review: a notice or question asked the moment a sheet closes waits for it to
 * slide away (two Android Modals swapping in one frame can lose the new one). The timing rule.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';

import {
  countSheet,
  noteSheetClosed,
  resetSheetClockForTests,
  SHEET_CLOSE_MS,
  SHEET_RECENT_MS,
  sheetOpenNow,
  sheetWaitNow,
  waitAfterSheet,
} from '@/components/ui/sheetClock';

beforeEach(() => resetSheetClockForTests());

describe('waitAfterSheet — wait only while a sheet may still be leaving', () => {
  it('a sheet that closed just now, or within the last 300 ms: wait for its slide-out', () => {
    expect(waitAfterSheet(1000, 1000)).toBe(SHEET_CLOSE_MS);
    expect(waitAfterSheet(1000, 1000 + SHEET_RECENT_MS - 1)).toBe(SHEET_CLOSE_MS);
  });

  it('longer ago (or never): show at once', () => {
    expect(waitAfterSheet(1000, 1000 + SHEET_RECENT_MS)).toBe(0);
    expect(waitAfterSheet(Number.NEGATIVE_INFINITY, 5000)).toBe(0);
  });

  it('a close time from the future (clock change) never makes it wait', () => {
    expect(waitAfterSheet(2000, 1000)).toBe(0);
  });

  it('the wait is about the length of the per-screen delay it replaces (≈ 260 ms)', () => {
    expect(SHEET_CLOSE_MS).toBe(260);
    expect(SHEET_RECENT_MS).toBeGreaterThan(SHEET_CLOSE_MS);
  });
});

describe('the shared close time', () => {
  it('nothing closed yet → no wait; a sheet closes → the next question waits; later → none', () => {
    expect(sheetWaitNow(10_000)).toBe(0);
    noteSheetClosed(10_000);
    expect(sheetWaitNow(10_050)).toBe(SHEET_CLOSE_MS);
    expect(sheetWaitNow(10_000 + SHEET_RECENT_MS + 1)).toBe(0);
  });
});

describe('R-1208: is a sheet open now?', () => {
  it('nothing, then open, then closed; the closing time is noted too', () => {
    expect(sheetOpenNow()).toBe(false);
    const closed = countSheet(true);
    expect(sheetOpenNow()).toBe(true);
    expect(sheetWaitNow()).toBe(0);
    closed?.();
    expect(sheetOpenNow()).toBe(false);
    expect(sheetWaitNow()).toBe(SHEET_CLOSE_MS);
  });

  it('two open: still open until both have closed, in any order', () => {
    const a = countSheet(true);
    const b = countSheet(true);
    a?.();
    expect(sheetOpenNow()).toBe(true);
    b?.();
    expect(sheetOpenNow()).toBe(false);
  });

  it('a hidden sheet counts nothing and notes no closing', () => {
    expect(countSheet(false)).toBeUndefined();
    expect(sheetOpenNow()).toBe(false);
    expect(sheetWaitNow()).toBe(0);
  });

  it('one close too many stays 0, so the next sheet still counts', () => {
    noteSheetClosed();
    noteSheetClosed();
    expect(sheetOpenNow()).toBe(false);
    countSheet(true);
    expect(sheetOpenNow()).toBe(true);
  });

  it('the hook counts when it shows, and takes back when it hides or is taken off the screen while open', () => {
    // React runs what a layout effect gives back in both cases, before ConfirmHost (a normal effect) reads the clock.
    expect(read('components/ui/useCountsAsSheet.ts')).toContain('useLayoutEffect(() => countSheet(visible), [visible]);');
  });
});

const SRC = join(__dirname, '..', '..', '..', 'src');
const read = (f: string): string => readFileSync(join(SRC, f), 'utf8');

describe('R-1208: every sheet of the app is counted', () => {
  /** Files with a Modal of their own that the count leaves out, each with its reason. */
  const NOT_COUNTED: Record<string, string> = {
    'shop/GymHeaderMark.tsx': 'the gym opening; the location sheet asks useGymTheme for it',
    'app/exercise/[id].tsx': 'a page of its own, never over the workout screen',
    'app/photos/index.tsx': 'a page of its own, never over the workout screen',
    'app/photos/compare.tsx': 'a page of its own, never over the workout screen',
    'components/WatchUpdatePrompt.tsx': 'another change is rebuilding this file; it gets the hook after that change (tasks.md, Open from build, 3.5)',
  };
  const files = (readdirSync(SRC, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, '/')).filter((f) => /\.tsx?$/.test(f));
  const withModal = files.filter((f) => /<Modal\b/.test(read(f)));

  it('a file that draws a Modal uses the hook, or is on the list with a reason', () => {
    expect(withModal.length).toBeGreaterThan(8);
    expect(withModal.filter((f) => !(f in NOT_COUNTED) && !/\buseCountsAsSheet\(/.test(read(f)))).toEqual([]);
  });

  it('the list holds no file that has no Modal or uses the hook by now', () => {
    expect(Object.keys(NOT_COUNTED).filter((f) => !withModal.includes(f) || /\buseCountsAsSheet\(/.test(read(f)))).toEqual([]);
  });

  it('no file notes a closing beside the hook: that would count one sheet down twice', () => {
    expect(files.filter((f) => /\buseCountsAsSheet\(/.test(read(f)) && read(f).includes('noteSheetClosed('))).toEqual([]); // old words on purpose
  });
});

describe('R-1208: a sheet that must be answered (iPhone, before the phone asks for the location)', () => {
  const sheet = read('components/ui/Sheet.tsx');

  it('is off when nobody asks for it, so every other sheet closes as before', () => {
    expect(sheet).toContain('mustAnswer = false');
  });

  it('has no close cross, and the back key and a tap beside it do nothing', () => {
    expect(sheet).toContain('onRequestClose={mustAnswer ? stay : onClose}');
    expect(sheet).toContain('const stay = () => {};');
    // The two places that close by a tap are each left out; the dimmed background stays, as a plain view.
    expect(sheet.match(/onPress=\{onClose\}/g)).toHaveLength(2);
    expect(sheet).toMatch(/\{mustAnswer \? \(\s*<View style=\{\{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: SCRIM \}\} \/>\s*\) : \(\s*<Pressable/);
    expect(sheet).toMatch(/\{mustAnswer \? null : \(\s*<Pressable/);
  });
});

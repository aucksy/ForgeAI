/**
 * R-1287 (find of 27 Dec 2026, films c9 and c13): after a tap on Start the tab turned into "Workout in progress ·
 * Resume workout" for up to 2 seconds before the workout opened. It stays as it was until the workout page covers it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { START_COVERED_MS, START_HOLD_MAX_MS, START_OPENS_MS, holdsStart } from '@/tracker/lib/startHold';

const tab = readFileSync(join(__dirname, '../../src/app/(tabs)/workout.tsx'), 'utf8').replace(/\r\n/g, '\n');
const at = 10_000;
const hold = (o: Partial<Parameters<typeof holdsStart>[0]>) => holdsStart({ startedAt: at, openedAt: at + 5, blurredAt: null, now: at + 10, ...o });

describe('the tab after a tap on Start', () => {
  it('stays as it was while the workout page is on its way, also on a slow phone', () => {
    for (const ms of [0, 500, 2000, START_HOLD_MAX_MS - 1]) expect(hold({ now: at + ms })).toBe(true);
  });
  it('turns only after the page covers it', () => {
    expect(hold({ blurredAt: at + 2000, now: at + 2000 + START_COVERED_MS - 1 })).toBe(true);
    expect(hold({ blurredAt: at + 2000, now: at + 2000 + START_COVERED_MS })).toBe(false);
  });
  it('shows "Resume workout" when the page never came', () => {
    expect(hold({ now: at + START_HOLD_MAX_MS })).toBe(false);
  });
  it('a start on the watch opens no page: the card shows almost at once', () => {
    const watch = { openedAt: Number.NEGATIVE_INFINITY };
    expect(hold({ ...watch, now: at + START_OPENS_MS - 1 })).toBe(true);
    expect(hold({ ...watch, now: at + START_OPENS_MS })).toBe(false);
  });
  it('a page that was opened for the workout before does not count', () => {
    expect(hold({ openedAt: at - 60_000, now: at + START_OPENS_MS })).toBe(false);
  });
  it('a workout that comes back after a restart is no start', () => {
    expect(hold({ startedAt: null })).toBe(false);
  });
});

describe('the Workout tab [source-text check: no test draws the page]', () => {
  it('reads "open" through the hold, and only a phone that knows that no workout is open can start one', () => {
    expect(tab).toContain('none: hydrated && !activeNow && opening == null');
    expect(tab).toContain('const active = activeNow && !leaving;');
  });
  it('the busy sign stays on Start, and a second tap does nothing', () => {
    expect(tab).toContain('starting={starting || settling || (leaving && startTapped.current)}');
    expect(tab).toContain("pointerEvents={leaving ? 'none' : 'auto'}");
  });
});

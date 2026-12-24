/**
 * R-1167 (openspec apple-watch-screens, task B.11): what −15s, +15s and the orange line of the Apple Watch do to the
 * phone's rest, by the table "On the phone" in design.md section 7. The way through the link is in appleWatchLink.test.ts.
 */
import { describe, expect, it } from 'vitest';

import { parseRestAsk, type RestAsk } from '@/tracker/services/appleWatch/linkTypes';
import { restFromWatch as rule, type RestStep, type TimerNow } from '@/tracker/services/appleWatch/restFromWatch';

const T = 1_766_500_000_000;
const NOW = T + 30_000;
const none: ReadonlySet<string> = new Set();
/** A button that changes the length: it was tapped before its wanted end. */
const ask = (endsAt: number, startedAt = T, id = 'x'): RestAsk => ({ id, startedAt, endsAt, at: endsAt - 1000 });
/** The orange line, tapped at `at` of the watch's clock. */
const end = (at: number, startedAt = T): RestAsk => ({ id: 'end', startedAt, endsAt: at, at });
/** A rest of 90 seconds that began at T. */
const running: TimerNow = { startedAt: T, endsAt: T + 90_000, durationSec: 90 };
/** The timer keeps the start of a rest that is over. */
const noRest: TimerNow = { startedAt: T, endsAt: null, durationSec: 90 };
/** The iPhone app was started again. */
const fresh: TimerNow = { startedAt: null, endsAt: null, durationSec: 90 };
/** With the set of that rest ticked, and one before it. */
const restFromWatch = (a: RestAsk, timer: TimerNow, used: ReadonlySet<string>, now: number, done: readonly number[] | null = [T - 200_000, T]): RestStep =>
  rule(a, timer, used, done, now);

describe('the table "On the phone" (design.md 7), line by line', () => {
  it('a rest runs that is the same, and he wants no rest or the wanted end has passed: skip', () => {
    expect(restFromWatch(end(NOW), running, none, NOW + 500)).toEqual({ skip: true });
    expect(restFromWatch(ask(NOW - 1), running, none, NOW)).toEqual({ skip: true });
  });

  it("the watch's clock 2 seconds ahead: the orange line is no short rest with a bell, and +15s counts", () => {
    expect(restFromWatch(end(NOW + 1900), running, none, NOW)).toEqual({ skip: true });
    expect(restFromWatch(end(NOW + 1900), noRest, none, NOW)).toEqual({ skip: true });
    expect(restFromWatch(ask(T + 106_800, T + 1800), running, none, NOW)).toEqual({ addSec: 16.8 });
  });

  it('the same, and the wanted end is still to come: the difference', () => {
    expect(restFromWatch(ask(T + 105_000), running, none, NOW)).toEqual({ addSec: 15 });
  });

  it('a newer rest runs: nothing', () => {
    const newer: TimerNow = { startedAt: T + 20_000, endsAt: T + 110_000, durationSec: 90 };
    expect(restFromWatch(ask(T + 105_000), newer, none, NOW)).toBe('nothing');
    expect(restFromWatch(end(NOW), newer, none, NOW)).toBe('nothing');
  });

  it('no rest runs, and he wants no rest: skip, also when the phone knows nothing', () => {
    expect(restFromWatch(end(NOW), noRest, none, NOW)).toEqual({ skip: true });
    expect(restFromWatch(end(NOW), fresh, none, NOW, [])).toEqual({ skip: true });
    expect(restFromWatch(end(NOW), fresh, none, NOW, null)).toEqual({ skip: true });
  });

  it('the wanted end has passed: nothing', () => {
    expect(restFromWatch(ask(NOW), noRest, none, NOW)).toBe('nothing');
    expect(restFromWatch(ask(NOW), fresh, none, NOW, [])).toBe('nothing');
  });

  it('a set was ticked later than that rest began: nothing', () => {
    expect(restFromWatch(ask(T + 105_000), noRest, none, NOW, [T, T + 1900])).toBe('nothing');
    // The set of that rest itself, with a clock that differs, is not "later".
    expect(restFromWatch(ask(T + 105_000), noRest, none, NOW, [T + 1899])).toEqual({ restart: true });
  });

  it('the rest is known: it starts again', () => {
    const late = T + 95_000;
    // It ran out here a moment ago; he had started it by hand, so no set belongs to it.
    expect(restFromWatch(ask(T + 105_000), noRest, none, late, [])).toEqual({ restart: true });
    // Its set came when its time was over (the timer holds the rest before it), or the iPhone app was started again.
    expect(restFromWatch(ask(T + 105_000), { ...noRest, startedAt: T - 200_000 }, none, late)).toEqual({ restart: true });
    expect(restFromWatch(ask(T + 105_000), fresh, none, late)).toEqual({ restart: true });
  });

  it('with no workout open no rest starts again', () => {
    expect(restFromWatch(ask(T + 105_000), noRest, none, NOW, null)).toBe('nothing');
  });

  it('else: waits', () => {
    expect(restFromWatch(ask(T + 105_000), fresh, none, NOW, [T - 200_000])).toBe('wait');
    expect(restFromWatch(ask(T + 105_000), fresh, none, NOW, [])).toBe('wait');
  });
});

describe('restFromWatch', () => {
  it('-15s and +15s reach the phone: the difference to the wanted end', () => {
    expect(restFromWatch(ask(T + 105_000), running, none, NOW)).toEqual({ addSec: 15 });
    expect(restFromWatch(ask(T + 120_000), running, none, NOW)).toEqual({ addSec: 30 });
    expect(restFromWatch(ask(T + 75_000), running, none, NOW)).toEqual({ addSec: -15 });
  });

  it('a part of a second lands on the wanted ms', () => {
    const step = restFromWatch(ask(T + 104_687), running, none, NOW);
    if (typeof step === 'string' || !('addSec' in step)) throw new Error('no addSec');
    expect(T + 90_000 + step.addSec * 1000).toBe(T + 104_687);
  });

  it('the orange line ends the rest, also at this very ms', () => {
    expect(restFromWatch(ask(NOW - 500), running, none, NOW)).toEqual({ skip: true });
    expect(restFromWatch(ask(NOW), running, none, NOW)).toEqual({ skip: true });
    expect(restFromWatch(ask(NOW + 1), running, none, NOW)).toEqual({ addSec: (NOW + 1 - T - 90_000) / 1000 });
  });

  it('a repeat changes nothing, also after he changed the rest on the phone', () => {
    const used = new Set(['x']);
    expect(restFromWatch(ask(T + 105_000), running, used, NOW)).toBe('nothing');
    expect(restFromWatch(ask(NOW - 1), running, used, NOW)).toBe('nothing');
    expect(restFromWatch(ask(T + 105_000), noRest, used, NOW)).toBe('nothing');
    // Another id with the end that the phone has already.
    expect(restFromWatch(ask(T + 90_000, T, 'y'), running, used, NOW)).toBe('nothing');
  });

  it('a rest button for another rest: a newer rest stays as it is', () => {
    const newer: TimerNow = { startedAt: T + 20_000, endsAt: T + 110_000, durationSec: 90 };
    expect(restFromWatch(ask(T + 105_000), newer, none, NOW)).toBe('nothing');
    expect(restFromWatch(ask(NOW - 1), newer, none, NOW)).toBe('nothing');
  });

  it('less than 1.9 seconds off is the same rest, more is not', () => {
    for (const off of [-1899, 1899]) expect(restFromWatch(ask(T + 105_000, T + off), running, none, NOW)).toEqual({ addSec: 15 });
    expect(restFromWatch(ask(T + 105_000, T - 1900), running, none, NOW)).toBe('nothing');
    expect(restFromWatch(ask(T + 105_000, T + 1900), running, none, NOW)).toBe('wait');
  });

  it('waits for its set, also during an older rest, and then counts', () => {
    const older: TimerNow = { startedAt: T - 60_000, endsAt: T + 40_000, durationSec: 100 };
    expect(restFromWatch(ask(T + 105_000), fresh, none, NOW, [T - 60_000])).toBe('wait');
    expect(restFromWatch(ask(T + 105_000), older, none, NOW, [T - 60_000])).toBe('wait');
    expect(restFromWatch(ask(T + 105_000), running, none, NOW)).toEqual({ addSec: 15 });
  });

  it('is dropped when its rest is over', () => {
    const older: TimerNow = { startedAt: T - 60_000, endsAt: T + 40_000, durationSec: 100 };
    expect(restFromWatch(ask(NOW), noRest, none, NOW)).toBe('nothing');
    expect(restFromWatch(ask(NOW - 1), older, none, NOW)).toBe('nothing');
  });

  it('a rest with no known start has the start that the watch was told', () => {
    expect(restFromWatch(ask(T + 105_000), { ...running, startedAt: null }, none, NOW)).toEqual({ addSec: 15 });
  });
});

describe('parseRestAsk', () => {
  it('reads the button, and a broken one as none', () => {
    expect(parseRestAsk({ ...ask(T), more: 1 })).toEqual(ask(T));
    for (const bad of [null, 'x', {}, { ...ask(T), id: '' }, { ...ask(T), endsAt: '1' }, { id: 'x', endsAt: T, at: T }, { id: 'x', startedAt: T, endsAt: T }]) expect(parseRestAsk(bad)).toBeNull();
  });
});

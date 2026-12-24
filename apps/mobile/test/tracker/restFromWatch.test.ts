/**
 * R-1167 (openspec apple-watch-screens, task B.11): what −15s, +15s and the orange line of the Apple Watch do to the
 * phone's rest, by the table "On the phone" in design.md section 7. The way through the link is in appleWatchLink.test.ts.
 */
import { describe, expect, it } from 'vitest';

import { parseRestAsk, type RestAsk } from '@/tracker/services/appleWatch/linkTypes';
import { restFromWatch, type TimerNow } from '@/tracker/services/appleWatch/restFromWatch';

const T = 1_766_500_000_000;
const NOW = T + 30_000;
const none: ReadonlySet<string> = new Set();
const ask = (endsAt: number, startedAt = T, id = 'x'): RestAsk => ({ id, startedAt, endsAt });
/** A rest of 90 seconds that began at T. */
const running: TimerNow = { startedAt: T, endsAt: T + 90_000, durationSec: 90 };
/** The timer keeps the start of a rest that is over. */
const noRest: TimerNow = { startedAt: T, endsAt: null, durationSec: 90 };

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

  it('1 second off is the same rest, more is not', () => {
    for (const off of [-1000, 1000]) expect(restFromWatch(ask(T + 105_000, T + off), running, none, NOW)).toEqual({ addSec: 15 });
    expect(restFromWatch(ask(T + 105_000, T - 1001), running, none, NOW)).toBe('nothing');
    expect(restFromWatch(ask(T + 105_000, T + 1001), running, none, NOW)).toBe('wait');
  });

  it('waits for its set, also during an older rest, and then counts', () => {
    const older: TimerNow = { startedAt: T - 60_000, endsAt: T + 40_000, durationSec: 100 };
    expect(restFromWatch(ask(T + 105_000), { startedAt: null, endsAt: null, durationSec: 90 }, none, NOW)).toBe('wait');
    expect(restFromWatch(ask(T + 105_000), older, none, NOW)).toBe('wait');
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
    expect(parseRestAsk({ ...ask(T), at: T })).toEqual(ask(T));
    for (const bad of [null, 'x', {}, { ...ask(T), id: '' }, { ...ask(T), endsAt: '1' }, { id: 'x', endsAt: T }]) expect(parseRestAsk(bad)).toBeNull();
  });
});

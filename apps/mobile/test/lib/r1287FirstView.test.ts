/** R-1287 (task 1.1): a page opens in one go. The limits, the rules and the read rounds of src/lib/firstView.ts. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  firstViewRounds,
  FIRST_VIEW_CAP_MS,
  heldValue,
  isNewVisit,
  mayShow,
  NOTICE_GRACE_MS,
  phaseAt,
  QUIET_MS,
  readTogether,
  type FirstViewState,
  type Reads,
} from '@/lib/firstView';

import { fakeClock, type FakeClock } from '../helpers/fakeClock';

interface Page {
  up: string;
  folders: string[];
  goal: number | null;
}
const wait = <V>(ms: number, v: V): Promise<V> => new Promise((r) => setTimeout(() => r(v), ms));
const fail = (ms: number): Promise<never> => new Promise((_r, j) => setTimeout(() => j(new Error('no')), ms));
const never = <V>(): Promise<V> => new Promise<V>(() => undefined);
const reads = (up: number, folders: number, goal: number, tag = ''): Reads<Page> => ({
  up: () => wait(up, `Push${tag}`),
  folders: () => wait(folders, [`Mine${tag}`]),
  goal: () => wait(goal, 4),
});

let clock: FakeClock;
beforeEach(() => {
  clock = fakeClock();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  clock.stop();
  vi.restoreAllMocks();
});

describe('readTogether', () => {
  it('gives one result, whatever the order of the answers', async () => {
    const orders = [[10, 20, 30], [10, 30, 20], [20, 10, 30], [20, 30, 10], [30, 10, 20], [30, 20, 10]];
    for (const [a, b, c] of orders) {
      const done = vi.fn();
      const p = readTogether(reads(a, b, c), { capMs: 800 });
      void p.then(done);
      await clock.advance(29);
      expect(done).not.toHaveBeenCalled();
      await clock.advance(1);
      expect(await p).toEqual({ values: { up: 'Push', folders: ['Mine'], goal: 4 }, answers: { up: 'ok', folders: 'ok', goal: 'ok' } });
    }
  });

  it('counts a failed read, and one that throws at once, as answered', async () => {
    const p = readTogether<Page>(
      { up: () => fail(5), folders: () => { throw new Error('at once'); }, goal: () => wait(10, null) },
      { capMs: 800 },
    );
    await clock.advance(10);
    expect(await p).toEqual({ values: { goal: null }, answers: { up: 'failed', folders: 'failed', goal: 'ok' } });
  });

  it('stops at the limit; a later answer goes to onLate, once, and does not change the result', async () => {
    const onLate = vi.fn();
    const p = readTogether<Page>({ up: () => wait(900, 'Push'), folders: () => fail(1000), goal: () => wait(799, 4) }, { capMs: 800, onLate });
    await clock.advance(800);
    const r = await p;
    expect(r).toEqual({ values: { goal: 4 }, answers: { up: 'wait', folders: 'wait', goal: 'ok' } });
    expect(onLate).not.toHaveBeenCalled();
    await clock.advance(5000);
    expect(onLate.mock.calls).toEqual([['up', { ok: true, value: 'Push' }], ['folders', { ok: false }]]);
    expect(r.answers.up).toBe('wait');
  });
});

describe('the rules', () => {
  it('quiet, then grey from 300 ms, then shown for good', () => {
    expect(phaseAt({ shown: false, openedAt: 1000, now: 1000 + QUIET_MS - 1 })).toBe('quiet');
    expect(phaseAt({ shown: false, openedAt: 1000, now: 1000 + QUIET_MS })).toBe('grey');
    expect(phaseAt({ shown: true, openedAt: 1000, now: 1000 })).toBe('shown');
  });

  it('gives the guests 120 ms, never past the limit', () => {
    const at = (allAnsweredAt: number | null, guestsReady: boolean, now: number) => mayShow({ allAnsweredAt, guestsReady, openedAt: 0, now });
    expect(at(null, true, FIRST_VIEW_CAP_MS - 1)).toBe(false);
    expect(at(100, true, 100)).toBe(true);
    expect(at(100, false, 100 + NOTICE_GRACE_MS - 1)).toBe(false);
    expect(at(100, false, 100 + NOTICE_GRACE_MS)).toBe(true);
    expect(at(760, false, 799)).toBe(false);
    expect(at(760, false, 800)).toBe(true);
    expect(at(null, false, 800)).toBe(true);
  });

  it('holds a late value until the next visit, and shows the answer to a tap at once', () => {
    expect(heldValue({ held: null, value: 'late', open: true, now: false })).toBe(null);
    expect(heldValue({ held: 'tip', value: null, open: true, now: true })).toBe(null);
    expect(heldValue({ held: null, value: 'late', open: false, now: false })).toBe('late');
  });

  it('59 s away is no visit, 60 s is one', () => {
    expect(isNewVisit(59_000)).toBe(false);
    expect(isNewVisit(60_000)).toBe(true);
  });
});

describe('the rounds of a page', () => {
  const page = (o: { guestsReady?: boolean; placeKeys?: (keyof Page)[] } = {}) => {
    const seen: FirstViewState<Page>[] = [];
    const drawn: [number, string][] = [];
    const rounds = firstViewRounds<Page>(['up', 'folders', 'goal'], {
      ...o,
      onChange: (s) => seen.push(s),
      onDrawn: (ms, late) => drawn.push([ms, late.join(',')]),
    });
    return { seen, drawn, rounds };
  };

  it('is drawn once, in one update, without grey on a fast phone', async () => {
    const { seen, drawn, rounds } = page();
    rounds.visit(reads(30, 80, 50));
    await clock.advance(2000);
    expect(seen.length).toBe(1);
    expect(seen[0]).toEqual({ phase: 'shown', data: { up: 'Push', folders: ['Mine'], goal: 4 }, answers: { up: 'ok', folders: 'ok', goal: 'ok' }, open: true, faded: false });
    expect(drawn).toEqual([[80, '']]);
  });

  it('a weak phone: grey at 300 ms, shown at 800 ms, a kept place filled later, the rest at the next visit', async () => {
    const { seen, drawn, rounds } = page({ placeKeys: ['up'] });
    rounds.visit(reads(1200, 100, 1500));
    await clock.advance(299);
    expect(seen.length).toBe(0);
    await clock.advance(1);
    expect(seen.map((s) => s.phase)).toEqual(['grey']);
    await clock.advance(500);
    expect(rounds.state()).toMatchObject({ phase: 'shown', open: true, faded: true, answers: { up: 'wait', folders: 'ok', goal: 'wait' } });
    expect(drawn).toEqual([[800, 'up,goal']]);
    await clock.advance(3000);
    expect(rounds.state().data).toEqual({ up: 'Push', folders: ['Mine'] });
    expect(rounds.state().answers.goal).toBe('wait');
    // The next visit: the late value is part of its first picture, also when it is slow again.
    rounds.visit(reads(50, 50, 5000));
    expect(rounds.state()).toMatchObject({ phase: 'shown', open: false });
    await clock.advance(800);
    expect(rounds.state()).toMatchObject({ phase: 'shown', open: true, data: { up: 'Push', goal: 4 } });
    // Never grey or quiet again.
    expect(seen.map((s) => s.phase).filter((p) => p !== 'shown')).toEqual(['grey']);
  });

  it('a kept place without an answer counts as failed at 3 seconds, and its later answer waits for the next visit', async () => {
    const { seen, rounds } = page({ placeKeys: ['up'] });
    rounds.visit(reads(3500, 10, 10));
    await clock.advance(2999);
    expect(rounds.state().answers.up).toBe('wait');
    await clock.advance(1);
    expect(rounds.state().answers.up).toBe('failed');
    const before = seen.length;
    await clock.advance(1000);
    expect(seen.length).toBe(before);
    expect(rounds.state().data.up).toBeUndefined();
    rounds.visit(reads(4000, 10, 10));
    await clock.advance(800);
    expect(rounds.state()).toMatchObject({ data: { up: 'Push' }, answers: { up: 'ok' }, open: true });
  });

  it('"Try again" on a part that failed at 3 seconds: the answer shows at once, also a late one', async () => {
    const { rounds } = page({ placeKeys: ['up'] });
    rounds.visit(reads(60_000, 10, 10));
    await clock.advance(3000);
    rounds.reread(reads(1500, 10, 10));
    await clock.advance(1500);
    expect(rounds.state()).toMatchObject({ data: { up: 'Push' }, answers: { up: 'ok' } });
  });

  it('waits for the guests 120 ms, or shows with them at once', async () => {
    const { rounds } = page({ guestsReady: false });
    rounds.visit(reads(10, 10, 10));
    await clock.advance(129);
    expect(rounds.state().open).toBe(false);
    await clock.advance(1);
    expect(rounds.state().open).toBe(true);
    const b = page({ guestsReady: false });
    b.rounds.visit(reads(10, 10, 10));
    await clock.advance(40);
    b.rounds.guests(true);
    expect(b.rounds.state().open).toBe(true);
    // Never past the limit.
    const c = page({ guestsReady: false });
    c.rounds.visit(reads(760, 10, 10));
    await clock.advance(799);
    expect(c.rounds.state().open).toBe(false);
    await clock.advance(1);
    expect(c.rounds.state().open).toBe(true);
  });

  it('an answer of a new visit shows in that visit', async () => {
    const { rounds } = page();
    rounds.visit(reads(10, 10, 10));
    await clock.advance(20);
    rounds.visit(reads(40, 10, 10, ' 2'));
    expect(rounds.state()).toMatchObject({ open: false, data: { up: 'Push' } });
    await clock.advance(40);
    expect(rounds.state()).toMatchObject({ open: true, data: { up: 'Push 2', folders: ['Mine 2'] } });
  });

  it('a second round wins over one that still runs, and a failed part keeps its former value', async () => {
    const { rounds } = page();
    rounds.visit(reads(300, 10, 10, ' old'));
    await clock.advance(50);
    rounds.visit(reads(20, 20, 20, ' new'));
    await clock.advance(1000);
    expect(rounds.state().data).toEqual({ up: 'Push new', folders: ['Mine new'], goal: 4 });
    rounds.visit({ ...reads(20, 20, 20), folders: () => fail(20) });
    await clock.advance(20);
    expect(rounds.state()).toMatchObject({ data: { up: 'Push', folders: ['Mine new'] }, answers: { folders: 'failed' } });
  });

  it('reads again after a change on the page: at once, also late, and `open` stays', async () => {
    const { seen, rounds } = page();
    rounds.visit(reads(10, 10, 10));
    await clock.advance(20);
    rounds.reread(reads(10, 900, 10, ' 2'));
    await clock.advance(5000);
    expect(rounds.state().data).toMatchObject({ up: 'Push 2', folders: ['Mine 2'] });
    expect(seen.every((s) => s.open)).toBe(true);
  });

  it('a read again during the first round keeps the limit of the visit', async () => {
    const { rounds } = page();
    rounds.visit({ ...reads(10, 10, 10), up: () => never() });
    await clock.advance(600);
    rounds.reread({ ...reads(10, 10, 10), up: () => never() });
    await clock.advance(200);
    expect(rounds.state()).toMatchObject({ phase: 'shown', open: true, data: { folders: ['Mine'] } });
  });

  it('stores nothing after the screen closed', async () => {
    const { seen, rounds } = page({ placeKeys: ['up'] });
    rounds.visit(reads(10, 10, 900));
    rounds.stop();
    await clock.advance(5000);
    expect(seen).toEqual([]);
  });
});

describe('the hooks', () => {
  const src = (f: string) => readFileSync(resolve(__dirname, '../../src/lib', f), 'utf8');
  it('keep the rules in one place', () => {
    expect(src('useFirstView.ts')).toContain('firstViewRounds<T>(');
    expect(src('useFirstView.ts')).toContain('if (steadyBuild()) console.log(`[stable]');
    expect(src('useHeldValue.ts')).toContain('heldValue({');
    expect(src('useVisit.ts')).toContain('isNewVisit(Date.now() - leftAt)');
  });
});

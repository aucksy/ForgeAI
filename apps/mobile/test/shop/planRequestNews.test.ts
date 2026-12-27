/** R-1206 (F401): "the desk answered" counts once for each answer, and a waiting request is read again on a clock. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bumpPlanRequestNews, planRequestPushArrived, resetPlanRequestNewsForTests, usePlanRequestNews, WAITING_READ_MS, WAITING_READS, watchWaiting } from '@/shop/planRequestNews';
import { noteIdFromTap } from '@/shop/pushPlan';

const n = (): number => usePlanRequestNews.getState().n;
const push = (kind: string, noteId: string) => ({ request: { content: { data: { body: JSON.stringify({ kind: 'gym-message', push: kind, noteId, gymId: 'g1' }) } } } });

beforeEach(() => {
  resetPlanRequestNewsForTests();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the pop-up of an answered request', () => {
  it('counts once, also when two listeners hear it', () => {
    expect(noteIdFromTap(push('plan_request', '71'))).toBe('71');
    planRequestPushArrived(push('plan_request', '71'));
    planRequestPushArrived(push('plan_request', '71'));
    expect(n()).toBe(1);
    planRequestPushArrived(push('plan_request', '72'));
    expect(n()).toBe(2);
  });

  it('negative: every other note, and junk, changes nothing', () => {
    for (const kind of ['order', 'gym_reply', 'workout_plan', 'message']) planRequestPushArrived(push(kind, '9'));
    planRequestPushArrived(null);
    planRequestPushArrived({});
    expect(n()).toBe(0);
  });

  it('one answer that a read found counts once', () => {
    bumpPlanRequestNews('answer:r1:approved');
    bumpPlanRequestNews('answer:r1:approved');
    expect(n()).toBe(1);
  });
});

describe('a waiting request is read again', () => {
  it('every 30 seconds, 20 times, then no more', async () => {
    const read = vi.fn(async () => undefined);
    watchWaiting({ read, inFront: () => true });
    expect(read).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(WAITING_READ_MS);
    expect(read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(WAITING_READ_MS * 60);
    expect(read).toHaveBeenCalledTimes(WAITING_READS);
  });

  it('stopped: no read; in the background: no read; a read that fails does not end it', async () => {
    const read = vi.fn(async () => undefined);
    watchWaiting({ read, inFront: () => true })();
    await vi.advanceTimersByTimeAsync(WAITING_READ_MS * 3);
    expect(read).toHaveBeenCalledTimes(0);

    let front = false;
    watchWaiting({ read, inFront: () => front });
    await vi.advanceTimersByTimeAsync(WAITING_READ_MS * 2);
    expect(read).toHaveBeenCalledTimes(0);
    front = true;
    await vi.advanceTimersByTimeAsync(WAITING_READ_MS);
    expect(read).toHaveBeenCalledTimes(1);

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const bad = vi.fn(async () => {
      throw new Error('no');
    });
    const stop = watchWaiting({ read: bad, inFront: () => true });
    await vi.advanceTimersByTimeAsync(WAITING_READ_MS * 2);
    expect(bad).toHaveBeenCalledTimes(2);
    stop();
    warn.mockRestore();
  });

  it('never two at a time: the next wait begins after a slow read', async () => {
    let end: () => void = () => undefined;
    const read = vi.fn(() => new Promise<void>((resolve) => (end = resolve)));
    watchWaiting({ read, inFront: () => true });
    await vi.advanceTimersByTimeAsync(WAITING_READ_MS * 4);
    expect(read).toHaveBeenCalledTimes(1);
    end();
    await vi.advanceTimersByTimeAsync(WAITING_READ_MS);
    expect(read).toHaveBeenCalledTimes(2);
  });
});

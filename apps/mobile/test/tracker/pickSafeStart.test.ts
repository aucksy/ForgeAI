/** F438 part A, task 4.4 (review.md items 1-3): "Start workout" on "Pick exercises" never replaces an open workout. */
import { describe, expect, it, vi } from 'vitest';

import { START_FAILED, runGuarded } from '@/lib/guardedAction';
import { pickSafeCreate, pickSafeStart, type PickStartSteps } from '@/tracker/services/pickStart';

function steps(over: Partial<PickStartSteps> = {}) {
  const log: string[] = [];
  const s: PickStartSteps = {
    hydrate: vi.fn(async () => void log.push('hydrate')),
    ask: vi.fn(async () => {
      log.push('ask');
      return 'none' as const;
    }),
    resume: vi.fn(() => void log.push('resume')),
    start: vi.fn(async () => void log.push('start')),
    show: vi.fn(() => void log.push('show')),
    clearPicks: vi.fn(() => void log.push('clear')),
    ...over,
  };
  return { s, log };
}

describe('pickSafeStart', () => {
  it('start with picks: hydrate, ask, build and open, show, then clear the picks', async () => {
    const { s, log } = steps();
    expect(await pickSafeStart(s)).toBe('started');
    expect(log).toEqual(['hydrate', 'ask', 'start', 'show', 'clear']);
  });
  it('negative: a workout is open, Start on Pick exercises does not replace it (Resume keeps it)', async () => {
    const { s, log } = steps({ ask: vi.fn(async () => 'resume' as const) });
    expect(await pickSafeStart(s)).toBe('resumed');
    expect(s.start).not.toHaveBeenCalled();
    expect(s.clearPicks).not.toHaveBeenCalled();
    expect(log).toContain('resume');
  });
  it('start fails: the error reaches the caller and the picks are kept', async () => {
    const { s } = steps({ start: vi.fn(async () => Promise.reject(new Error('storage refused'))) });
    let shown: string | null = null;
    const r = await runGuarded({ current: false }, () => pickSafeStart(s).then(() => undefined), () => (shown = START_FAILED));
    expect(r).toBe('failed');
    expect(shown).toBe("Couldn't start the workout. Try again.");
    expect(s.show).not.toHaveBeenCalled();
    expect(s.clearPicks).not.toHaveBeenCalled();
  });
  it('double tap on start: the guard runs the start once', async () => {
    const { s } = steps();
    const guard = { current: false };
    const [a, b] = await Promise.all([runGuarded(guard, () => pickSafeStart(s).then(() => 'left' as const), () => undefined), runGuarded(guard, () => pickSafeStart(s).then(() => 'left' as const), () => undefined)]);
    expect([a, b].sort()).toEqual(['busy', 'ok']);
    expect(s.start).toHaveBeenCalledTimes(1);
  });
});

describe('pickSafeCreate (F438 build fix, 18 Dec 2026: "Create" must never do nothing)', () => {
  it('create with no open workout: the picked workout starts, then the new-exercise form opens', async () => {
    const { s, log } = steps();
    const openForm = vi.fn(() => void log.push('form'));
    expect(await pickSafeCreate({ ...s, openForm })).toBe('started');
    expect(log).toEqual(['hydrate', 'ask', 'start', 'show', 'clear', 'form']);
  });
  it('create, a workout is open, the member taps "Resume workout": the form still opens, for the open workout', async () => {
    // The case that did nothing before the fix: Resume opened the workout and the form never came.
    const { s, log } = steps();
    s.ask = vi.fn(async () => {
      log.push('ask');
      return 'resume' as const;
    });
    const openForm = vi.fn(() => void log.push('form'));
    expect(await pickSafeCreate({ ...s, openForm })).toBe('resumed');
    expect(openForm).toHaveBeenCalledTimes(1);
    expect(log.slice(-2)).toEqual(['resume', 'form']);
    // Nothing replaced and the picks stay.
    expect(s.start).not.toHaveBeenCalled();
    expect(s.clearPicks).not.toHaveBeenCalled();
  });
  it('negative: the start fails, so no form opens and the error reaches the caller', async () => {
    const { s } = steps({ start: vi.fn(async () => Promise.reject(new Error('storage refused'))) });
    const openForm = vi.fn();
    let shown: string | null = null;
    const r = await runGuarded({ current: false }, () => pickSafeCreate({ ...s, openForm }).then(() => 'left' as const), () => (shown = START_FAILED));
    expect(r).toBe('failed');
    expect(shown).toBe("Couldn't start the workout. Try again.");
    expect(openForm).not.toHaveBeenCalled();
  });
});

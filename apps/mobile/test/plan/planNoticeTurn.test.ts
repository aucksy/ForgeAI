/** R-801 (C-69): the free month's pop-up waits for its turn. The pure rule, then source reads (no React render here). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openAfterQuiet, PLAN_NOTICE_WAIT_MS, planNoticeFree, type AppFront, type PlanNoticeMoment } from '@/plan/planNoticeTurn';

const read = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

const QUIET: PlanNoticeMoment = {
  onTabs: true,
  workoutOpen: false,
  welcomeOpening: false,
  phoneUpdateUp: false,
  watchUpdateUp: false,
  gymPopupUp: false,
  questionOpen: false,
};

describe('planNoticeFree', () => {
  it('opens on a main tab with nothing else up', () => {
    expect(planNoticeFree(QUIET)).toBe(true);
  });
  it.each<[string, Partial<PlanNoticeMoment>]>([
    ['not on a main tab (a join page, the summary)', { onTabs: false }],
    ['a workout is open', { workoutOpen: true }],
    ['the gym welcome plays', { welcomeOpening: true }],
    ['the phone update is up', { phoneUpdateUp: true }],
    ['the watch update is up', { watchUpdateUp: true }],
    ['a gym pop-up waits or is up', { gymPopupUp: true }],
    ['a question is open', { questionOpen: true }],
  ])('waits: %s', (_name, wrong) => {
    expect(planNoticeFree({ ...QUIET, ...wrong })).toBe(false);
  });
});

describe('openAfterQuiet', () => {
  /** A stand-in for AppState: the app in front, away, and back. */
  const phone = (first: string) => {
    const hear = new Set<(state: string) => void>();
    const front: AppFront = {
      currentState: first,
      addEventListener: (_type, listener) => {
        hear.add(listener);
        return { remove: () => void hear.delete(listener) };
      },
    };
    return { front, listeners: () => hear.size, go: (state: string) => hear.forEach((l) => l(state)) };
  };
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens once, after 4 seconds in front', () => {
    const open = vi.fn();
    openAfterQuiet(phone('active').front, open);
    vi.advanceTimersByTime(PLAN_NOTICE_WAIT_MS - 1);
    expect(open).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(open).toHaveBeenCalledTimes(1);
  });
  it('they leave after 2 seconds and come back through a gym QR: nothing opens at the return, the 4 seconds start from zero', () => {
    const open = vi.fn();
    const p = phone('active');
    openAfterQuiet(p.front, open);
    vi.advanceTimersByTime(2000);
    p.go('background');
    vi.advanceTimersByTime(60_000);
    p.go('active');
    expect(open).not.toHaveBeenCalled();
    vi.advanceTimersByTime(PLAN_NOTICE_WAIT_MS - 1);
    expect(open).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(open).toHaveBeenCalledTimes(1);
  });
  it('waits while the app starts behind another one', () => {
    const open = vi.fn();
    const p = phone('background');
    openAfterQuiet(p.front, open);
    vi.advanceTimersByTime(60_000);
    expect(open).not.toHaveBeenCalled();
    p.go('active');
    vi.advanceTimersByTime(PLAN_NOTICE_WAIT_MS);
    expect(open).toHaveBeenCalledTimes(1);
  });
  it('the stop ends the wait and hears the phone no more', () => {
    const open = vi.fn();
    const p = phone('active');
    const stop = openAfterQuiet(p.front, open);
    stop();
    expect(p.listeners()).toBe(0);
    p.go('active');
    vi.advanceTimersByTime(60_000);
    expect(open).not.toHaveBeenCalled();
  });
});

describe('[source-text check] the wiring', () => {
  const notice = read('plan/PlanNotice.tsx');
  it('waits 4 seconds, works the day out again, and marks it as seen only then', () => {
    expect(PLAN_NOTICE_WAIT_MS).toBe(4000);
    expect(notice).toContain('planNoticeFree({');
    const timer = notice.indexOf('return openAfterQuiet(AppState, () => {');
    const again = notice.indexOf('duePopUp(memberAccessNow(), useMemberPlan.getState())');
    const seen = notice.indexOf('markSeen(now.kind, now.lastDay)');
    expect(timer).toBeGreaterThan(-1);
    expect(again).toBeGreaterThan(timer);
    expect(seen).toBeGreaterThan(again);
  });
  it('a phone update that draws nothing does not hold it', () => {
    expect(notice).toContain('useAppUpdate((s) => s.popup && s.kind != null)');
  });
  it('the watch pop-up says when it is up', () => {
    expect(read('components/WatchUpdatePrompt.tsx')).toContain('useWatchPopupUp.setState({ up: visible })');
  });
  it('the watch pop-up lets a question that just closed slide away first', () => {
    const watch = read('components/WatchUpdatePrompt.tsx');
    expect(watch).toContain('const wait = sheetWaitNow();');
    expect(watch).toContain('const visible = wanted && ready;');
  });
});

/** R-801 (C-69): the free month's pop-up waits for its turn. The pure rule, then source reads (no React render here). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { PLAN_NOTICE_WAIT_MS, planNoticeFree, type PlanNoticeMoment } from '@/plan/planNoticeTurn';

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

describe('[source-text check] the wiring', () => {
  const notice = read('plan/PlanNotice.tsx');
  it('waits 4 seconds, works the day out again, and marks it as seen only then', () => {
    expect(PLAN_NOTICE_WAIT_MS).toBe(4000);
    expect(notice).toContain('planNoticeFree({');
    expect(notice).toContain('}, PLAN_NOTICE_WAIT_MS);');
    const timer = notice.indexOf('setTimeout(');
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
});

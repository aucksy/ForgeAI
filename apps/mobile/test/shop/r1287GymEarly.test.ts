/**
 * R-1287 (find of 27 Dec 2026, film A-c3): the Gym tab opened from the kept plan, and "Renew my plan" was asked only
 * after the gym's fresh answer. It came late each time, and pushed "Message your gym" down.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EARLY_MS, askEarly, takeEarly } from '@/shop/gymEarly';
import { GYM_READY_CAP_MS, GYM_READY_KEYS, gymGate } from '@/shop/gymReady';

const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');

describe('an answer that was asked early', () => {
  it('goes to the part once: the gym gets one call, not two', async () => {
    const ask = vi.fn(async () => 'plans');
    askEarly('plan', 'k1', ask, 1000);
    expect(await takeEarly('plan', 'k1', ask, 1500)).toBe('plans');
    expect(ask).toHaveBeenCalledTimes(1);
    await takeEarly('plan', 'k1', ask, 1600);
    expect(ask).toHaveBeenCalledTimes(2);
  });
  it('never goes to another member', async () => {
    askEarly('pay', 'k1', async () => 'fee of the first', 1000);
    expect(await takeEarly('pay', 'k2', async () => 'fee of the second', 1100)).toBe('fee of the second');
  });
  it('is asked again when it is old, also after the clock was set', async () => {
    for (const now of [1000 + EARLY_MS, 1000 - EARLY_MS]) {
      askEarly('report', 'k1', async () => 'old', 1000);
      expect(await takeEarly('report', 'k1', async () => 'new', now)).toBe('new');
    }
  });
  it('that failed is heard by the part that takes it, and by nobody else', async () => {
    askEarly('renewInfo', 'k1', async () => Promise.reject(new Error('no line')), 1000);
    await expect(takeEarly('renewInfo', 'k1', async () => 'x', 1001)).rejects.toThrow('no line');
  });
});

describe('the first picture waits for "Renew my plan" and a fee', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const open = () => {
    const gate = gymGate(() => undefined);
    gate.begin();
    gate.report('money', false);
    for (const k of GYM_READY_KEYS) gate.report(k, true);
    return gate;
  };
  it('while they are asked, the page is not drawn', () => {
    expect(open().state().ready).toBe(false);
  });
  it('the fresh plan comes, its buttons still wait, then all is drawn at once', () => {
    const gate = open();
    gate.report('plan', false); // the part is drawn and takes the early answer
    gate.report('money', true);
    expect(gate.state().ready).toBe(false);
    gate.report('plan', true);
    expect(gate.state()).toMatchObject({ ready: true, open: true });
  });
  it('a slow gym never holds the page longer than the limit', () => {
    const gate = open();
    vi.advanceTimersByTime(GYM_READY_CAP_MS);
    expect(gate.state().ready).toBe(true);
  });
});

describe('the membership card [source-text check: no test draws it]', () => {
  const card = src('shop/MembershipCard.tsx');
  it('asks early only when the kept answer says she is a member, and only for the first picture', () => {
    expect(card).toMatch(/if \(first\) \{\n\s+setAnswered\(true\);[^\n]*\n\s+if \(keptOk\.answer\.ok\) \{\n\s+if \(keptOk\.planRoom > 0 && !keptOk\.answer\.pass\) setPlanRoom\(keptOk\.planRoom\);\n\s+else setMoneyAsked\(true\);\n\s+askMoneyEarly\(/);
  });
  it('says "money" before "membership", so the page never opens between the two', () => {
    expect(card.indexOf("useReportReady('money'")).toBeGreaterThan(-1);
    expect(card.indexOf("useReportReady('money'")).toBeLessThan(card.indexOf("useReportReady('membership'"));
  });
  it('each part takes the early answer', () => {
    expect(src('shop/PlanRequestPanel.tsx')).toContain("takeEarly('plan', link.memberKey");
    expect(src('shop/PlanRequestPanel.tsx')).toContain("takeEarly('renewInfo', link.memberKey");
    expect(src('shop/PayPanel.tsx')).toContain("takeEarly('pay', link.memberKey");
    expect(src('shop/GymReportPanel.tsx')).toContain("takeEarly('report', link.memberKey");
  });
});

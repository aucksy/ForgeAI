/**
 * R-775 (D-66, tracker T125): an online payment's receipt was made by a 5-minute sweep that ran only
 * while the Today page was open, and the payment sheet promised "made by itself in a minute" after
 * a failed save, which was untrue (the failed save keeps a 5-minute claim on the payment). Now the
 * panel shell mounts one shared job (crm/pay/paidOnlineJob.tsx) on every admin page, the sheet asks
 * it for one more sweep just after the claim ends, and the words say what really happens.
 * Design: docs/designs/R-775.md.
 */
import fs from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SRC = path.resolve(__dirname, '..', '..', 'src', 'crm');
const read = (p: string): string => fs.readFileSync(path.join(SRC, p), 'utf8');

// G5 member-words pass: a full sentence with who paid, and the panel (not "it is made") does the work.
const NEW_WORDS = 'The member paid online, but the receipt was not saved. The admin panel makes it by itself within 10 minutes if it stays open.';
const OLD_WORDS = 'Paid online, but the receipt was not saved here. It will be made by itself in a minute.';

type Job = {
  CLAIM_MS: number;
  registerPaidSweep: (fn: () => void) => () => void;
  sweepSoon: (ms: number) => void;
};
// A path in a variable until the build adds the file (a literal path to a missing file fails the typecheck).
const JOB = '../../src/crm/pay/paidOnlineJob';
const load = async (): Promise<Job> => (await import(/* @vite-ignore */ JOB)) as unknown as Job;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
});

describe('R-775 the shared receipt sweep', () => {
  it('the claim window matches the server (5 minutes)', async () => {
    const { CLAIM_MS } = await load();
    expect(CLAIM_MS).toBe(5 * 60_000);
    expect(fs.readFileSync(path.resolve(__dirname, '..', '..', '..', '..', 'deploy', 'panel', 'pay.js'), 'utf8')).toMatch(
      /const CLAIM_MS = 5 \* 60000;/,
    );
  });

  it('sweepSoon runs the registered sweep once, at the earliest asked time', async () => {
    const { registerPaidSweep, sweepSoon } = await load();
    const sweep = vi.fn();
    const off = registerPaidSweep(sweep);
    sweepSoon(315_000);
    sweepSoon(400_000);
    vi.advanceTimersByTime(314_000);
    expect(sweep).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2_000);
    expect(sweep).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(200_000);
    expect(sweep).toHaveBeenCalledTimes(1);
    off();
  });

  it('an earlier ask replaces a later one; no sweep registered = nothing runs and nothing throws', async () => {
    const { registerPaidSweep, sweepSoon } = await load();
    sweepSoon(10_000);
    expect(() => vi.advanceTimersByTime(20_000)).not.toThrow();
    const sweep = vi.fn();
    const off = registerPaidSweep(sweep);
    sweepSoon(300_000);
    sweepSoon(60_000);
    vi.advanceTimersByTime(61_000);
    expect(sweep).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(300_000);
    expect(sweep).toHaveBeenCalledTimes(1);
    off();
    sweepSoon(1_000);
    vi.advanceTimersByTime(2_000);
    expect(sweep).toHaveBeenCalledTimes(1);
  });
});

describe('R-775 where the sweep lives, and the words', () => {
  it('the panel shell mounts the job; the Today card only reads the shared list', () => {
    expect(read('CrmApp.tsx')).toMatch(/<PaidOnlineJob\b[^>]*\/>/);
    const card = read('pay/PaidOnline.tsx');
    expect(card).not.toMatch(/startVisiblePoll\(/);
    expect(card).toMatch(/useStuckPaid\(/);
  });

  it('the sheet\'s extra sweep is never dropped by one already running, and never runs with the tab hidden', () => {
    const job = read('pay/paidOnlineJob.tsx');
    expect(job).toMatch(/if \(running\.current\) again\.current = true;/);
    expect(job).toMatch(/\} while \(again\.current\);/);
    expect(job).toMatch(/document\.hidden\) return;/);
  });

  it('a failed save asks for a sweep after the claim ends, and says so truthfully (English and Hinglish)', () => {
    const sheet = read('pay/CollectOnline.tsx');
    expect(sheet).toMatch(/sweepSoon\(CLAIM_MS \+ 15_000\)/);
    expect(sheet).toContain(NEW_WORDS);
    expect(sheet).not.toContain(OLD_WORDS);
    const hi = read('lang/hinglish.ts');
    expect(hi).toContain(`'${NEW_WORDS}'`);
    expect(hi).not.toContain(OLD_WORDS);
  });

  it('the owner is told in What\'s new: the 4 Dec 2026 deploy carries the line', () => {
    const src = read('logic/whatsNew.ts');
    expect(src).not.toMatch(/id: 'pending-online-receipts-any-page'/);
    expect(src).toContain('the admin panel now makes the receipt by itself on any page');
  });
});

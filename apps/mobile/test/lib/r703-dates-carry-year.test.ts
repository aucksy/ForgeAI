/**
 * R-703 (fix list #129, audit family B-41): every What's new date carries its year, so a feature's new dots
 * never come back a year later. Before: '6 Nov' had no year and newDots guessed "the latest 6 Nov not after
 * today", so a line of 6 Nov 2026 a member never opened lit its dots again on 6 Nov 2027 for 30 more days.
 * The family's guard: every stored date is 'D Mon YYYY', a date with no readable year never lights a dot, and
 * the real log read a year after its entries lights nothing. The screen keeps 'Version 0.80.0 · 25 Nov'.
 */
import { describe, expect, it } from 'vitest';

import { featuresOf, litFeatures } from '@/lib/newDots';
import { entryHeading, WHATS_NEW_LOG, type WhatsNewEntry } from '@/lib/whatsNew';

/** An instant given in India time. */
const ist = (s: string): number => Date.parse(`${s}+05:30`);
const none = new Set<string>();
const IST_MS = 330 * 60_000;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const sleepLine = { text: 'Sleep', go: { label: 'Sleep and workouts', href: '/settings/health' as const }, feature: true as const };
const lit = (log: readonly WhatsNewEntry[], now: number) => litFeatures({ log, now, seen: none }).map((f) => f.id);

describe('R-703: every stored What’s new date carries its year', () => {
  it('each entry of the real log is dated like "25 Nov 2026"', () => {
    for (const e of WHATS_NEW_LOG) expect(e.date, e.version).toMatch(/^\d{1,2} [A-Z][a-z]{2} \d{4}$/);
  });
});

describe('R-703: an old note never shows a dot', () => {
  const log: WhatsNewEntry[] = [{ version: '0.73.0', date: '6 Nov 2026', lines: [sleepLine] }];
  it('in its own 30 days it is lit, as before', () => {
    expect(lit(log, ist('2026-11-07T12:00:00'))).toEqual(['0.73.0|/settings/health']);
  });
  it('a year later, on the same day, it is not lit', () => {
    expect(lit(log, ist('2027-11-06T12:00:00'))).toEqual([]);
  });
  it('a year later its day is still in 2026', () => {
    expect(featuresOf(log)[0]?.liveAt).toBe(ist('2026-11-06T00:00:00'));
  });
  it('the real log, a year after each feature line, lights nothing', () => {
    let checked = 0;
    for (const e of WHATS_NEW_LOG) {
      if (!e.lines.some((l) => l.feature && l.go)) continue;
      const m = /^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/.exec(e.date);
      expect(m, e.version).toBeTruthy();
      const month = MONTHS.indexOf(m![2].toLowerCase());
      expect(month, e.version).toBeGreaterThanOrEqual(0);
      // The same day and month one year after the entry's own year, at noon in India. Only this entry's
      // features count: a later entry may rightly be new on that day (code review, G5).
      const later = Date.UTC(Number(m![3]) + 1, month, Number(m![1]), 12) - IST_MS;
      const own = lit(WHATS_NEW_LOG, later).filter((id) => id.startsWith(`${e.version}|`));
      expect(own, `${e.version} a year later`).toEqual([]);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('R-703: a date with no readable year never lights a dot', () => {
  it('"6 Nov" (no year) lights nothing, even on that very day', () => {
    const log: WhatsNewEntry[] = [{ version: '0.73.0', date: '6 Nov', lines: [sleepLine] }];
    expect(lit(log, ist('2026-11-07T12:00:00'))).toEqual([]);
  });
  it('an unreadable date lights nothing (as before)', () => {
    const log: WhatsNewEntry[] = [{ version: '0.73.0', date: 'soon', lines: [sleepLine] }];
    expect(lit(log, ist('2026-11-07T12:00:00'))).toEqual([]);
  });
});

describe('R-703: the What’s new header keeps its words', () => {
  it('an entry dated "25 Nov 2026" reads "Version 0.80.0 · 25 Nov", no year added', () => {
    expect(entryHeading({ version: '0.80.0', date: '25 Nov 2026' })).toBe('Version 0.80.0 · 25 Nov');
    expect(entryHeading({ version: '0.80.0', date: '25 Nov' })).toBe('Version 0.80.0 · 25 Nov');
  });
});

/**
 * R-1167 (openspec apple-watch-screens, task B.24): "How hard was it?" has the same numbers on the Apple Watch as on the
 * phone. 9.5 was missing on the watch. The Android watch has the same test in watchContract.test.ts.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { RPE_CHOICES } from '@/tracker/lib/rpe';

const LOG_RULES = resolve(__dirname, '../../../modules/forge-rest/ios/Link/Sources/WatchLink/LogRules.swift');

/** The numbers in `static let efforts: [Double] = [...]`; null = there is no such line. */
const watchEfforts = (code: string): number[] | null => {
  const m = /\bstatic let efforts: \[Double\] = \[([^\]]*)\]/.exec(code);
  return m ? m[1].split(',').map((n) => Number(n.trim())) : null;
};

describe('"How hard was it?" on the Apple Watch', () => {
  it('has the list of the phone (rpe.ts RPE_CHOICES), in its order', () => {
    expect(watchEfforts(readFileSync(LOG_RULES, 'utf8'))).toEqual([...RPE_CHOICES]);
  });

  it('finds a list without 9.5, and a list that is gone', () => {
    expect(watchEfforts('  static let efforts: [Double] = [6, 6.5, 7, 7.5, 8, 8.5, 9, 10]\n')).not.toEqual([...RPE_CHOICES]);
    expect(watchEfforts('  static let efforts: [Double] = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10]\n')).toEqual([...RPE_CHOICES]);
    expect(watchEfforts('  static let numbers = 9\n')).toBeNull();
  });
});

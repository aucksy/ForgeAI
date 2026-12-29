/**
 * R-870 (openspec/changes/plus-buying-safe, design D8): each phone reads its own switch. Buying in Google Play can go on
 * while the iPhone waits for Apple, and the other way round. A new file that reads a switch must be read by a person first,
 * so the files that read one stand in a list here.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

import { planOnThisPhone } from '@forgeai/theme';

const BOTH = [false, true];

describe('R-870: each phone reads its own switch', () => {
  it('iPhone: the same answer for both values of the Android switch', () => {
    for (const gate of BOTH)
      for (const iphone of BOTH)
        for (const prices of BOTH) {
          const want = { split: gate && iphone, buyShown: gate && iphone && prices };
          for (const android of BOTH) expect(planOnThisPhone('ios', gate, android, iphone, prices)).toEqual(want);
        }
  });

  it('Android: the same answer for both values of the iPhone switch and with or without Apple prices', () => {
    for (const gate of BOTH)
      for (const android of BOTH) {
        const want = { split: gate, buyShown: gate && android };
        for (const iphone of BOTH) for (const prices of BOTH) expect(planOnThisPhone('android', gate, android, iphone, prices)).toEqual(want);
      }
  });

  it('only these files of the app read a switch', () => {
    const src = join(__dirname, '..', '..', 'src');
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(300); // the whole app was read
    const readers = (name: string): string[] =>
      files
        .filter((f) => {
          // Words in a comment are not a read.
          const code = readFileSync(join(src, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
          return new RegExp(`\\b${name}\\b`).test(code);
        })
        .map((f) => relative('.', f).replace(/\\/g, '/'))
        .sort();
    expect(readers('MEMBER_PAYMENTS_LIVE')).toEqual(['app/plus.tsx', 'plan/locked.ts', 'plan/memberPlan.ts', 'plan/memberPlanStore.ts', 'plan/planSync.ts', 'plan/playBilling.ts']);
    expect(readers('IPHONE_PAYMENTS_LIVE')).toEqual(['onboarding/plusWords.ts', 'plan/memberPlan.ts']);
  });
});

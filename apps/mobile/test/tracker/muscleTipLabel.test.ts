/**
 * R-1300 (T3): the second "Not now" on a suggestion puts it away for good, so the button says so to everybody, not only to
 * a screen reader.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, it } from 'vitest';

import { tipNotNowLabels } from '@/tracker/engine/muscleBalance';

it('still works: the first time it reads "Not now"', () => {
  expect(tipNotNowLabels(false)).toEqual({ text: 'Not now', spoken: 'Not now. Ask again in 4 weeks' });
});

it('G3: the second time it reads "Don\'t show again"', () => {
  expect(tipNotNowLabels(true)).toEqual({ text: "Don't show again", spoken: "Don't show again" });
});

it('G3: the button draws these words', () => {
  const card = readFileSync(join(__dirname, '../../src/tracker/components/MuscleTipNote.tsx'), 'utf8');
  expect(card).toContain('tipNotNowLabels(lastNotNow)');
  expect(card).not.toContain('>Not now</Text>');
});

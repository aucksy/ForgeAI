/**
 * R-1300: the button that puts a "Smart suggestion" away, drawn for real (test/helpers/draw.ts). Before, only the rule of
 * the label was tested, and the source text was searched for its call: nobody saw "Don't show again" on the button.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/lib/haptics', () => ({ tap: () => undefined }));
vi.mock('@/tracker/components/WhyIcon', () => ({ WhyIcon: () => null }));
vi.mock('@/tracker/components/TrackerSheet', () => ({ TrackerSheet: () => null }));

import { MuscleTipNote } from '@/tracker/components/MuscleTipNote';
import type { MuscleTip } from '@/tracker/services/muscleTips';

import { draw, phone, type Drawn } from '../helpers/draw';

const LINE = 'None of your routines trains your calves. Add 3 sets of Standing Calf Raise to your Legs routine?';
const TIP = { kind: 'add', group: 'calves', line: LINE, why: { title: 'Why we suggest this', rows: [] } } as unknown as MuscleTip;

let page: Drawn | null = null;
beforeEach(() => phone.reset());
afterEach(() => {
  page?.unmount();
  page = null;
});

it.each([
  ['the first time', false, 'Not now', 'Not now. Ask again in 4 weeks'],
  ['after one "Not now"', true, "Don't show again", "Don't show again"],
])('%s: the button says what its tap does, on the page and to a screen reader', async (_when, lastNotNow, label, spoken) => {
  const did: string[] = [];
  page = draw(
    createElement(MuscleTipNote, {
      tip: TIP,
      lastNotNow,
      onApply: async () => void did.push('added'),
      onNotNow: () => void did.push('put away'),
      onSkip: () => void did.push('skipped'),
    }),
  );
  await page.settle();
  expect(page.words()).toEqual(['Smart suggestion', LINE, 'Add', label, 'I skip this on purpose']);
  expect(page.byId('muscle-tip-note-not-now').accessibilityLabel).toBe(spoken);
  await page.tap('muscle-tip-note-not-now');
  expect(did).toEqual(['put away']);
});

/**
 * R-1301: the page after a crash, drawn for real (test/helpers/draw.ts), for one screen and for the whole layout. Before,
 * the kit's parts were empty in the test, so nobody saw the order of the page or tapped "Go back" and "Go to Workout".
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ canGoBack: true, done: [] as string[] }));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', () => ({
  router: { canGoBack: () => h.canGoBack, back: () => void h.done.push('back'), replace: (to: string) => void h.done.push(to) },
}));
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());

import { ScreenCrashFallback } from '@/components/ScreenErrorBoundary';

import { draw, phone, type Drawn } from '../helpers/draw';

const TITLE = 'Something went wrong on this screen.';
const SAFE = 'Your workout is safe.';
const ADDRESS = 'If this happens again, write to contact@mettleup.fit.';

let page: Drawn | null = null;
async function open(noNavigation = false): Promise<Drawn> {
  page = draw(createElement(ScreenCrashFallback, { noNavigation, onRetry: () => void h.done.push('retry'), onLeave: () => void h.done.push('left') }));
  await page.settle();
  return page;
}
beforeEach(() => {
  phone.reset();
  Object.assign(h, { canGoBack: true, done: [] });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('one screen crashed', () => {
  it('"Try again" comes first, and the address stands under the buttons', async () => {
    expect((await open()).words()).toEqual([TITLE, SAFE, 'Try again', 'Go back', 'Go to Workout', ADDRESS]);
  });

  it('there is no page to go back to: no "Go back"', async () => {
    h.canGoBack = false;
    expect((await open()).words()).toEqual([TITLE, SAFE, 'Try again', 'Go to Workout', ADDRESS]);
  });

  it.each([
    ['Try again', ['retry']],
    ['Go back', ['back', 'left']],
    ['Go to Workout', ['/workout', 'left']],
  ])('still works: "%s"', async (button, done) => {
    const p = await open();
    await p.tap(button);
    expect(h.done).toEqual(done);
  });
});

describe('the whole layout crashed (no pages are left to open)', () => {
  it('only "Try again", then the address', async () => {
    const p = await open(true);
    expect(p.words()).toEqual([TITLE, SAFE, 'Try again', ADDRESS]);
    await p.tap('Try again');
    expect(h.done).toEqual(['retry']);
  });
});

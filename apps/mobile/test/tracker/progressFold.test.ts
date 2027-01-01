/**
 * F679 (owner, 31 Dec 2026: "I want all those cards collapsed, and your progress can be a expendable kind of a bar"):
 * the bar "Your progress" on Profile, drawn for real (test/helpers/draw.ts).
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/lib/haptics', () => ({ tap: () => undefined }));

import { draw, type Drawn } from '../helpers/draw';

type Part = { props: { style: { transform: { rotate: string }[] }; children: { props: { name: string } } } };
const BAR = 'profile-progress-bar';
const TITLE = 'Your progress';
const SUB = 'Charts, exercises, records, body and reports';

describe('F679: the bar "Your progress"', () => {
  let page: Drawn | null = null;
  /** A fresh load of the file = the app was fully closed and started again. */
  const start = async () => {
    vi.resetModules();
    return (await import('@/tracker/components/profile/ProgressFold')).ProgressFold;
  };
  const show = (Fold: Awaited<ReturnType<typeof start>>): Drawn => (page = draw(createElement(Fold, null, createElement('Text', null, 'Charts'))));
  const expanded = () => (page?.byId(BAR).accessibilityState as { expanded: boolean }).expanded;
  let Fold: Awaited<ReturnType<typeof start>>;
  beforeEach(async () => void (Fold = await start()));
  afterEach(() => {
    page?.unmount();
    page = null;
  });

  it('is closed after a start of the app, and says what is inside', () => {
    expect(show(Fold).words()).toEqual([TITLE, SUB]);
    expect(expanded()).toBe(false);
  });

  it('a tap shows the rows under it, a second tap hides them', async () => {
    const p = show(Fold);
    await p.tap(BAR);
    expect(p.words()).toEqual([TITLE, SUB, 'Charts']);
    expect(expanded()).toBe(true);
    await p.tap(BAR);
    expect(p.words()).toEqual([TITLE, SUB]);
    expect(expanded()).toBe(false);
  });

  it('the arrow points down when closed and up when open, never to the right as a row that opens a page', async () => {
    const p = show(Fold);
    // The arrow is the last of the three parts of the bar. It has no name of its own: an iPhone test can not see one inside a button.
    const turn = () => {
      const arrow = (p.byId(BAR).children as Part[])[2].props;
      expect(arrow.children.props.name).toBe('chevron-right');
      return arrow.style.transform[0].rotate;
    };
    expect(turn()).toBe('90deg');
    await p.tap(BAR);
    expect(turn()).toBe('-90deg');
    await p.tap(BAR);
    expect(turn()).toBe('90deg');
  });

  it('stays as the member left it while the app runs, and is closed after a new start', async () => {
    await show(Fold).tap(BAR);
    page?.unmount();
    expect(show(Fold).words()).toContain('Charts');
    page?.unmount();
    expect(show(await start()).words()).not.toContain('Charts');
  });

  it('is a button with one clear label for a screen reader', () => {
    const p = show(Fold).byId(BAR);
    expect(p.accessibilityRole).toBe('button');
    expect(p.accessibilityLabel).toBe(`${TITLE}. ${SUB}`);
  });
});

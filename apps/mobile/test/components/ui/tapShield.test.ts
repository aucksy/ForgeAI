/**
 * R-1353: a quick second tap on a pop-up never reaches the page behind it. The shield is drawn for real; the test asks
 * it, as React asks each view around the finger, if it takes the tap for itself.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('../../helpers/draw')).nativePart());
vi.mock('@/components/NewDot', () => ({ NewDot: 'NewDot' }));
vi.mock('@/components/ui', () => ({ Icon: 'Icon' }));
vi.mock('@/lib/haptics', () => ({ tap: () => undefined }));
vi.mock('@/theme/brandTokens', () => ({ isLightLook: () => false }));

import { ToggleRow } from '@/components/settings/SettingRow';
import { TapShield } from '@/components/ui/TapShield';
import { countSheet, resetSheetClockForTests, SHEET_RECENT_MS } from '@/components/ui/sheetClock';

type Asks = { props: { onStartShouldSetResponderCapture: () => boolean; style: unknown; children: unknown } };
const shield = TapShield({ children: createElement('Page') }) as unknown as Asks;
const takesTheTap = (): boolean => shield.props.onStartShouldSetResponderCapture();

beforeEach(() => {
  vi.useFakeTimers();
  resetSheetClockForTests();
});
afterEach(() => vi.useRealTimers());

describe('two quick taps on a row of a pop-up', () => {
  it('the second tap, 100 ms after the pop-up closed, stops at the shield', () => {
    const close = countSheet(true);
    expect(takesTheTap()).toBe(false);
    close?.();
    vi.advanceTimersByTime(100);
    expect(takesTheTap()).toBe(true);
  });

  it('later the page takes each tap again', () => {
    countSheet(true)?.();
    vi.advanceTimersByTime(SHEET_RECENT_MS - 1);
    expect(takesTheTap()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(takesTheTap()).toBe(false);
  });

  it('a question that opens in the same moment does not end it: the page behind stays closed', () => {
    countSheet(true)?.();
    vi.advanceTimersByTime(200);
    countSheet(true);
    expect(takesTheTap()).toBe(true);
  });

  it('an open pop-up takes each tap', () => {
    countSheet(true);
    expect(takesTheTap()).toBe(false);
  });

  it('with no pop-up since the start of the app each tap goes to the page', () => {
    expect(takesTheTap()).toBe(false);
  });
});

describe('an on/off switch of a settings row under the second tap', () => {
  const changed = vi.fn<(on: boolean) => void>();
  const row = ToggleRow({ title: 'Rest sound', value: false, onChange: changed }) as unknown as { props: { right: { props: { onValueChange: (on: boolean) => void } } } };
  const flip = (): void => row.props.right.props.onValueChange(true);
  beforeEach(() => changed.mockClear());

  it('100 ms after the pop-up closed the setting stays as it was; 300 ms after it the switch works', () => {
    countSheet(true)?.();
    vi.advanceTimersByTime(100);
    flip();
    expect(changed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SHEET_RECENT_MS - 100);
    flip();
    expect(changed.mock.calls).toEqual([[true]]);
  });

  it('with no pop-up the switch works at once', () => {
    flip();
    expect(changed.mock.calls).toEqual([[true]]);
  });
});

describe('where the shield stands', () => {
  const layout = readFileSync(join(__dirname, '..', '..', '..', 'src', 'app', '_layout.tsx'), 'utf8').replace(/\r\n/g, '\n');

  it('around all pages, and it fills the screen', () => {
    expect(layout).toMatch(/<TapShield>\n\s*<Stack\n[\s\S]*<\/Stack>\n\s*<\/TapShield>/);
    expect(shield.props.style).toEqual({ flex: 1 });
  });

  it('the questions, the feedback button and the saving banner stay outside of it', () => {
    const after = layout.slice(layout.indexOf('</TapShield>'));
    for (const host of ['<ConfirmHost />', '<NearCheckInHost />', '<FeedbackButtonHost />', '<SaveProblemBanner />']) expect(after).toContain(host);
  });
});

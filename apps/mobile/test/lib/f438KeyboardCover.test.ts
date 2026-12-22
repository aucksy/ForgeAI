import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { ABOVE_KEYBOARD_GAP, scrollAboveKeyboard } from '@/lib/keyboardRoom';
import { LIST_END_GAP, scrollIntoSight } from '@/tracker/lib/scrollIntoSight';

// F438 build (20 Dec 2026, iPhone try-out 50607538547, picture step-283): on iPhone the keyboard covered the set box
// that had the cursor (Triceps set 1 at 665-707 dp, keyboard top near 573 dp), so the member could not see the number
// and a tap on the next box hit a key (weight "2031", reps empty). The list now scrolls that box above the keyboard.

describe('scrollAboveKeyboard', () => {
  it('his case: a box behind the keyboard scrolls up until it ends above the bar on the keyboard', () => {
    expect(scrollAboveKeyboard(707, 573)).toBe(707 + ABOVE_KEYBOARD_GAP - 573);
  });

  it('a box that already shows above the keyboard and its bar does not move the list', () => {
    expect(scrollAboveKeyboard(400, 573)).toBe(0);
    expect(scrollAboveKeyboard(573 - ABOVE_KEYBOARD_GAP, 573)).toBe(0);
  });

  it('no keyboard edge, or a number that is not real, never scrolls', () => {
    expect(scrollAboveKeyboard(707, 0)).toBe(0);
    expect(scrollAboveKeyboard(Number.NaN, 573)).toBe(0);
    expect(scrollAboveKeyboard(707, Number.POSITIVE_INFINITY)).toBe(0);
  });
});

// 0.86.0 (22 Dec 2026, whole iPhone run 50984956156, f438b-routine): the row was at 474-516 dp, the list ended at 486 dp
// and the keyboard began at 638 dp. The old rule saw nothing to do (516 + 72 = 588, still above the keyboard), so the row stayed half hidden.
describe('scrollIntoSight', () => {
  it('the run\'s case: a row the list cuts off moves up until it ends above the list\'s own end', () => {
    expect(scrollAboveKeyboard(516, 638)).toBe(0);
    expect(scrollIntoSight(516, 638, 486)).toBe(516 + LIST_END_GAP - 486);
  });

  it('the bigger of the two moves wins: a short bar leaves the keyboard rule in charge', () => {
    expect(scrollIntoSight(707, 573, 560)).toBe(707 + ABOVE_KEYBOARD_GAP - 573);
  });

  it('negative: a row in full sight does not move', () => {
    expect(scrollIntoSight(400, 638, 486)).toBe(0);
    expect(scrollIntoSight(486 - LIST_END_GAP, 638, 486)).toBe(0);
  });

  it('a list end that is not known counts the keyboard alone', () => {
    expect(scrollIntoSight(707, 573, Number.NaN)).toBe(707 + ABOVE_KEYBOARD_GAP - 573);
    expect(scrollIntoSight(516, 638, 0)).toBe(0);
    expect(scrollIntoSight(Number.NaN, 638, 486)).toBe(0);
  });
});

describe('the live workout screen uses it on iPhone only', () => {
  const src = readFileSync(join(__dirname, '../../src/app/session/active.tsx'), 'utf8');
  const start = src.indexOf("Keyboard.addListener('keyboardDidShow'");
  const body = src.slice(start, src.indexOf('return () => sub.remove();', start));

  it('when the iPhone keyboard has opened, the box with the cursor is measured and the list scrolls by the room asked', () => {
    expect(start).toBeGreaterThan(0);
    expect(src.slice(start - 120, start)).toContain("if (Platform.OS !== 'ios') return;");
    expect(body).toContain('TextInput.State?.currentlyFocusedInput?.()');
    expect(body).toContain('scrollRef.current?.getNativeScrollRef?.()');
    expect(body).toContain('reveal(h > 0 ? top + h : Number.NaN)');
    expect(body).toContain('scrollIntoSight(y + h, e.endCoordinates.screenY, listBottom)');
    expect(body).toContain('scrollRef.current?.scrollTo({ y: scrollY.current + by, animated: true })');
  });

  it('negative: with nothing to move (0), the list is not scrolled', () => {
    expect(body).toContain('if (by > 0)');
  });
});

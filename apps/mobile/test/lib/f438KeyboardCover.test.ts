import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { ABOVE_KEYBOARD_GAP, scrollAboveKeyboard } from '@/lib/keyboardRoom';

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

describe('the live workout screen uses it on iPhone only', () => {
  const src = readFileSync(join(__dirname, '../../src/app/session/active.tsx'), 'utf8');
  const start = src.indexOf("Keyboard.addListener('keyboardDidShow'");
  const body = src.slice(start, src.indexOf('return () => sub.remove();', start));

  it('when the iPhone keyboard has opened, the box with the cursor is measured and the list scrolls by the room asked', () => {
    expect(start).toBeGreaterThan(0);
    expect(src.slice(start - 120, start)).toContain("if (Platform.OS !== 'ios') return;");
    expect(body).toContain('TextInput.State?.currentlyFocusedInput?.()');
    expect(body).toContain('scrollAboveKeyboard(y + h, e.endCoordinates.screenY)');
    expect(body).toContain('scrollRef.current?.scrollTo({ y: scrollY.current + by, animated: true })');
  });

  it('negative: with nothing to move (0), the list is not scrolled', () => {
    expect(body).toContain('if (by > 0)');
  });
});

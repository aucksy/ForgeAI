import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// F438 build (20 Dec 2026, iPhone try-out 50579614474, picture step-833; the same code is on main): after a set was
// ticked, the number keyboard stayed open with no "Done" above it and covered "Finish workout". A tick now closes it.
const src = readFileSync(join(__dirname, '../../src/tracker/components/SetRow.tsx'), 'utf8');
const onTick = src.slice(src.indexOf('const onTick = (): void => {'), src.indexOf('afterTick(exKey, set.key);'));

describe('a tick closes the number keyboard', () => {
  it('a saved tick (and an untick) closes the keyboard', () => {
    expect(src).toContain("import { AccessibilityInfo, Animated, Keyboard, Pressable, Text, useWindowDimensions, View } from 'react-native';");
    expect(onTick.indexOf('Keyboard.dismiss();')).toBeGreaterThan(onTick.indexOf('clearNote();'));
    expect(onTick.indexOf('Keyboard.dismiss();')).toBeLessThan(onTick.indexOf('if (wasDone) {'));
    // iPhone (try-out 50597527237): Keyboard.dismiss alone left the number keyboard open; the set's boxes blur too.
    expect(onTick).toContain('for (const r of [wRef, rRef, tRef, dRef]) r.current?.blur();');
  });
  it('negative: a missing number keeps the keyboard, with the cursor in that box', () => {
    const missing = onTick.slice(onTick.indexOf('if (missing) {'), onTick.indexOf('clearNote();'));
    expect(missing).toContain('focusMissing(missing);');
    expect(missing).not.toContain('Keyboard.dismiss();');
    expect(missing).not.toContain('.blur();');
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { dropCursor, holdCursor, letGoOfMachineBox } from '@/tracker/components/machineBoxCursor';
import { machineBoxText, parseMachineValue, typedMachineText, withMachineField } from '@/tracker/engine/cardioMachine';

// F438 build (20 Dec 2026, iPhone try-out 50579614474, picture step-833; the same code is on main): after a set was
// ticked, the number keyboard stayed open with no "Done" above it and covered "Finish workout". A tick now closes it.
const src = readFileSync(join(__dirname, '../../src/tracker/components/SetRow.tsx'), 'utf8');
const onTick = src.slice(src.indexOf('const onTick = (): void => {'), src.indexOf('afterTick(exKey, set.key);'));

describe('a tick closes the number keyboard', () => {
  it('a saved tick (and an untick) closes the keyboard', () => {
    expect(src).toMatch(/import \{[^}]*\bKeyboard\b[^}]*\} from 'react-native';/);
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
    expect(missing).not.toContain('letGoOfMachineBox();');
  });
});

// R-1133: a tick let go of the set's own boxes, but not of the Speed, Incline or Level box under them.
describe('a tick lets go of a Speed, Incline or Level box too', () => {
  const box = () => {
    const b = { blurs: 0, current: null as { blur: () => void } | null };
    b.current = { blur: () => void (b.blurs += 1) };
    return b;
  };
  it('the box with the cursor lets go, and only once', () => {
    const incline = box();
    holdCursor(incline);
    letGoOfMachineBox();
    letGoOfMachineBox();
    expect(incline.blurs).toBe(1);
  });
  it('from Speed to Incline: Speed leaving late does not hide Incline', () => {
    const speed = box();
    const incline = box();
    holdCursor(speed);
    holdCursor(incline);
    dropCursor(speed);
    letGoOfMachineBox();
    expect([speed.blurs, incline.blurs]).toEqual([0, 1]);
  });
  it('negative: no box has the cursor, or its set was removed: nothing happens', () => {
    const incline = box();
    holdCursor(incline);
    dropCursor(incline);
    letGoOfMachineBox();
    expect(incline.blurs).toBe(0);
    holdCursor(incline);
    incline.current = null;
    letGoOfMachineBox();
    expect(incline.blurs).toBe(0);
  });
  it('a half-typed number is not lost: "8." is saved as 8 with its key, before the box lets go', () => {
    const kept = typedMachineText('8', '8.', 'speed');
    const saved = withMachineField(null, 'speed', parseMachineValue(kept, 'speed'), 'metric');
    expect(machineBoxText(saved, 'speed', 'metric')).toBe('8');
  });
  it('the tick and the boxes use it, on both phones (source check)', () => {
    const own = onTick.indexOf('r.current?.blur();');
    expect(own).toBeGreaterThan(0);
    expect(onTick.indexOf('letGoOfMachineBox();')).toBeGreaterThan(own);
    expect(onTick.indexOf('letGoOfMachineBox();')).toBeLessThan(onTick.indexOf('Keyboard.dismiss();'));
    expect(onTick).not.toContain('Platform.OS');
    const row = readFileSync(join(__dirname, '../../src/tracker/components/MachineDetailsRow.tsx'), 'utf8');
    expect(row).toMatch(/<TapSelectInput\s+ref=\{boxRef\}/);
    expect(row).toContain('onFocus={() => holdCursor(boxRef)}');
    expect(row).toContain('onBlur={() => dropCursor(boxRef)}');
  });
});

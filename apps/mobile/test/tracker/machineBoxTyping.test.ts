/** C-50 (R-1133): a treadmill, bike or rower box shows only what the app saves. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { machineBoxText, parseMachineValue, speedFromShown, takeMachineKey, typedMachineText, withMachineField } from '@/tracker/engine/cardioMachine';

describe('C-50: what a box shows after a key', () => {
  it('a number above the top is not taken: 45 as an incline keeps 4', () => {
    expect(typedMachineText('4', '45', 'incline')).toBe('4');
    expect(typedMachineText('4', '40', 'incline')).toBe('40');
  });
  it('a second decimal point is not taken: "8.5." keeps 8.5', () => {
    expect(typedMachineText('8.5', '8.5.', 'speed')).toBe('8.5');
    expect(typedMachineText('8,5', '8,5,', 'speed')).toBe('8,5');
  });
  it('the start of a number stays: "8,", a lone point, and an empty box', () => {
    expect(typedMachineText('8', '8,', 'speed')).toBe('8,');
    expect(typedMachineText('', '.', 'speed')).toBe('.');
    expect(typedMachineText('', ',', 'speed')).toBe(',');
    expect(typedMachineText('4', '', 'incline')).toBe('');
  });
  it('level 100 goes in, 101 keeps 10', () => {
    expect(typedMachineText('10', '100', 'level')).toBe('100');
    expect(typedMachineText('10', '101', 'level')).toBe('10');
  });
  it('letters and signs are left out, as before', () => {
    expect(typedMachineText('', '-8 km', 'speed')).toBe('8');
  });
  it('speed 45 goes in as km/h and not as miles', () => {
    expect(typedMachineText('4', '45', 'speed')).toBe('45');
    expect(typedMachineText('4', '45', 'speed', true)).toBe('4');
    expect(typedMachineText('4', '40', 'speed', true)).toBe('40');
  });
  it('a speed typed as 40 mph shows 64.4 in km/h, and can be deleted letter by letter', () => {
    const machine = withMachineField(null, 'speed', 40, 'imperial');
    let text = machineBoxText(machine, 'speed', 'metric');
    expect(text).toBe('64.4');
    while (text !== '') {
      const shorter = text.slice(0, -1);
      text = typedMachineText(text, shorter, 'speed');
      expect(text).toBe(shorter);
      if (text === '') break;
    }
  });
  it('an older set above the top (68.5 km/h, 43.5 mph) can be deleted key by key, and nothing above the top goes in (review 2)', () => {
    for (const [shown, miles] of [['68.5', false], ['68,5', false], ['43.5', true]] as const) {
      let text: string = shown;
      while (text !== '') {
        const shorter = text.slice(0, -1);
        const got = typedMachineText(text, shorter, 'speed', miles);
        expect(got).toBe(shorter);
        if (got !== shorter) break;
        text = got;
      }
    }
    expect(typedMachineText('68', '685', 'speed')).toBe('68');
    expect(typedMachineText('68.5', '685', 'speed')).toBe('68.5');
    expect(typedMachineText('68.5', '69', 'speed')).toBe('68.5');
    expect(typedMachineText('10.5', '105', 'incline')).toBe('10.5');
  });
  it('the top speed is the same in both units: no km/h goes in that the miles box refuses after a change of units', () => {
    expect(typedMachineText('6', '65', 'speed')).toBe('6');
    expect(typedMachineText('64.', '64.5', 'speed')).toBe('64.');
    const top = withMachineField(null, 'speed', parseMachineValue('64.4', 'speed'), 'metric');
    const inMiles = machineBoxText(top, 'speed', 'imperial');
    expect(typedMachineText('', inMiles, 'speed', true)).toBe(inMiles);
  });
  it('every number a box takes is saved and comes back the same', () => {
    for (const [text, field, units] of [['64.4', 'speed', 'metric'], ['40', 'speed', 'imperial'], ['40', 'incline', 'metric'], ['100', 'level', 'metric']] as const) {
      const value = parseMachineValue(typedMachineText('', text, field, units === 'imperial'), field, units === 'imperial');
      expect(machineBoxText(withMachineField(null, field, value, units), field, units)).toBe(text);
    }
    expect(speedFromShown(40, 'imperial')).toBeGreaterThan(64);
  });
  it('two fast keys with no redraw between them: a refused second key keeps the first (review 3)', () => {
    // The phone sends each new text of the box; `newest` is what the box took last. Nothing is drawn in between.
    const type = (drawn: string, sent: readonly string[], field: 'speed' | 'incline'): string => {
      const newest = { current: drawn };
      let kept = drawn;
      for (const t of sent) kept = takeMachineKey(newest, t, field);
      expect(newest.current).toBe(kept);
      return kept;
    };
    expect(type('', ['4', '45'], 'incline')).toBe('4');
    expect(type('17', ['4', '45'], 'incline')).toBe('4');
    expect(type('8', ['8.', '8.5', '8.5.'], 'speed')).toBe('8.5');
    expect(type('', ['4', '40'], 'incline')).toBe('40');
    expect(type('4', ['', '6'], 'incline')).toBe('6');
  });
  it('the box types through it and saves what it shows (source check)', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'src/tracker/components/MachineDetailsRow.tsx'), 'utf8');
    expect(src).toContain('const newest = useRef(stored);');
    expect(src).toMatch(/newest\.current = stored;\s*setText\(stored\);/);
    expect(src).toMatch(/const kept = takeMachineKey\(newest, t, field, miles\);\s*setText\(kept\);\s*onValue\(parseMachineValue\(kept, field, miles\)\);/);
    expect(src).toContain("miles={units === 'imperial'}");
  });
});

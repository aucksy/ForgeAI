/**
 * #50 / R-320: a finished workout is copied to the member's MettleUp account (the one backup). F438 part B dropped
 * the call from the Finish screen by mistake (found by the 1b build chat, 18 Dec 2026). This keeps it there.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '..', '..', 'src/app/session/finish.tsx'), 'utf8');

describe('Finish screen: the workout reaches the cloud copy', () => {
  it('copies once the summary data is there', () => {
    expect(src).toMatch(/if \(data\) copySoon\('finished a workout', 1500\);/);
  });
  it('copies again after "Save as routine", so the new routine is in the copy too', () => {
    const save = src.indexOf('saveFirstRoutine(data');
    const copy = src.indexOf("copySoon('saved a routine'");
    expect(save).toBeGreaterThan(-1);
    expect(copy).toBeGreaterThan(save);
  });
  it('NEGATIVE: a failed routine save does not copy (only the success path does)', () => {
    expect(src.split("copySoon('saved a routine'").length - 1).toBe(1);
    const fail = src.indexOf("console.warn('[finish] could not save the routine'");
    const copy = src.indexOf("copySoon('saved a routine'");
    expect(copy).toBeLessThan(fail);
  });
});

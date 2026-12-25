/** F472 (R-1133): on iPhone a typed number sits in the middle of its box, as the grey suggested number does. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { boxTopPad } from '@/tracker/components/boxText';

describe('F472: the space above a typed number', () => {
  it('iPhone: a set box 44 high with text of 16 gets 10', () => {
    expect(boxTopPad('ios', 44, 16)).toBe(10);
  });
  it('iPhone: the space above and below the number differ by less than 2', () => {
    for (const [box, font] of [[44, 11], [44, 15], [44, 16], [44, 20], [40, 14], [40, 18]]) {
      const above = boxTopPad('ios', box, font);
      const below = box - 2 - font * 1.276 - above;
      expect(below - above).toBeGreaterThanOrEqual(0);
      expect(below - above).toBeLessThan(2);
    }
  });
  it('Android does not change: 0', () => {
    expect(boxTopPad('android', 44, 16)).toBe(0);
    expect(boxTopPad('android', 40, 14)).toBe(0);
  });
  it('a font taller than the box never gives less than 0', () => {
    expect(boxTopPad('ios', 44, 60)).toBe(0);
  });
  it('the set boxes and the treadmill boxes both use it (source check)', () => {
    for (const f of ['SetRow.tsx', 'MachineDetailsRow.tsx']) {
      const src = readFileSync(join(__dirname, '..', '..', 'src/tracker/components', f), 'utf8');
      expect(src, f).toMatch(/paddingTop: boxTopPad\(Platform\.OS, /);
      expect(src, f).not.toMatch(/paddingVertical: 0\b/);
    }
  });
});

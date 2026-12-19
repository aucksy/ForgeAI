/**
 * F438 lab round 3 (run 50479133785, picture lab-tab-pick-tiles-800): on the small body-part tiles the tick badge sat
 * on the word, so a ticked "Chest" read "Ches✓t" and "Arms" read "Arm✓s". Fails on the old code: the badge sat at
 * top/right space.xs inside every tile.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '..', '..', 'src/tracker/components/BodyPartCard.tsx'), 'utf8');

describe('F438: the tick on a ticked body-part tile', () => {
  it('his case: on a small tile the tick sits on the corner, off the word', () => {
    expect(src).toContain('top: small ? -6 : space.xs,');
    expect(src).toContain('right: small ? -6 : space.xs,');
  });
  it('still works: a big tile keeps its tick inside, and the tile still says it is ticked', () => {
    expect(src).toContain('width: small ? 18 : 20,');
    expect(src).toContain('accessibilityState={{ checked }}');
  });
  it('negative: no tile puts the tick inside at the same place for both sizes again', () => {
    expect(src).not.toMatch(/position: 'absolute',\s*top: space\.xs,\s*right: space\.xs,/);
  });
});

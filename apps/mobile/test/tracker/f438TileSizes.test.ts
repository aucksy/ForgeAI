// F438 (main chat, 19 Dec 2026): (1) a ticked tile keeps its size, so the buttons under the tiles never move;
// (2) on the small tiles all 6 words fit at 360 dp and text 1.0, so "Shoulders" is no smaller than the other 5.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '../../src/tracker/components/BodyPartCard.tsx'), 'utf8');

describe('F438 body-part tile sizes', () => {
  it('takes 1 dp of padding off a ticked tile for its 1 dp thicker border', () => {
    expect(src).toContain('borderWidth: checked ? 2 : 1,');
    expect(src).toContain('paddingVertical: (small ? space.xs : space.sm) - (checked ? 1 : 0),');
    expect(src).toContain('paddingHorizontal: (small ? 2 : space.xs) - (checked ? 1 : 0),');
  });

  it('gives the word on a small tile about 65 dp at 360 dp: 20 dp picture, 2 dp gaps, 4 dp between tiles', () => {
    expect(src).toContain('size={small ? 20 : 72}');
    expect(src).toContain('gap: small ? 2 : space.xs,');
    expect(src).toContain("const SMALL_GRID = { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm } as const;");
    // Both small-tile grids (the short card and the opened row) use the one grid built on it (1b proof find,
    // 20 Dec 2026: the grid also measures the longest word); the big tiles keep their own grid.
    expect(src.split('<View style={SMALL_GRID} onLayout=').length - 1).toBe(1);
    expect(src.split('{smallGrid}').length - 1).toBe(2);
    // The maths, in dp at 360 dp wide: screen 360 - 2 x 20 = 320; card 320 - 2 x (1 + 12) = 294;
    // tile (294 - 2 x 4) / 3 = 95.3; word 95.3 - 2 x (1 + 2) - 20 - 2 = 67.3 (needs about 62 at 13 sp).
    const tile = (360 - 2 * 20 - 2 * (1 + 12) - 2 * 4) / 3;
    expect(tile - 2 * (1 + 2) - 20 - 2).toBeGreaterThan(62 + 2);
  });

  it('still lets a word shrink at large text instead of being cut', () => {
    expect(src).toContain('adjustsFontSizeToFit');
    expect(src).toContain('minimumFontScale={0.7}');
  });
});

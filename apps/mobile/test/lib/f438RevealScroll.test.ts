import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { revealScrollBy } from '@/lib/screenBottom';
import { sharedTileWordSize } from '@/tracker/lib/bodyPartCard';

// F438, 1b proof find (20 Dec 2026): with 3 or more routines, the opened "Train by body part" card's hint and 2
// buttons fell below the screen's edge at his settings (lab-tab-four-800-open.png). The page now scrolls to show them.
const view = { viewTop: 0, viewBottom: 800, margin: 16 };

describe('revealScrollBy', () => {
  it('scrolls the cut-off part into view (his case: buttons below the edge)', () => {
    expect(revealScrollBy({ ...view, boxTop: 600, boxBottom: 930 })).toBe(146);
  });
  it('does not scroll when the opened card already shows', () => {
    expect(revealScrollBy({ ...view, boxTop: 300, boxBottom: 700 })).toBe(0);
  });
  it('never pushes the card top off the top edge (card taller than the window)', () => {
    expect(revealScrollBy({ ...view, boxTop: 100, boxBottom: 1200 })).toBe(84);
  });
  it('never scrolls up', () => {
    expect(revealScrollBy({ ...view, boxTop: -50, boxBottom: 900 })).toBe(0);
  });
});

describe('the closed body-part row asks the page to show it when it opens', () => {
  const src = readFileSync(join(__dirname, '../../src/tracker/components/BodyPartCard.tsx'), 'utf8');
  const screen = readFileSync(join(__dirname, '../../src/components/ui/Screen.tsx'), 'utf8');
  it('only on open, after the opened card is drawn', () => {
    expect(src).toContain('wantReveal.current = !open;');
    expect(src).toContain('reveal?.(cardRef.current);');
  });
  it('the scrolling page gives the reveal to its children', () => {
    expect(screen).toContain('<ScreenReveal.Provider value={reveal}>');
  });
  // F438 build (20 Dec 2026, run 50578950882, 7 routines): the card was the page's last box and the scroll asked for at
  // once stopped at the page's old end; the 2 buttons stayed cut. The scroll now waits for the page's new length.
  it('the scroll waits for the page to take its new length (or 300 ms at most)', () => {
    expect(screen).toContain('onContentSizeChange={runPendingReveal}');
    expect(screen).toContain('timer: setTimeout(runPendingReveal, REVEAL_WAIT_MS)');
    expect(screen).toContain('export const REVEAL_WAIT_MS = 300;');
  });
  // Owner phone, try-out 50607538547 (link-1.png, text 1.3): the card grew in 2 steps and one scroll stopped short.
  it('for 1 s after the opening, every new page length checks again (the reveal stays armed)', () => {
    expect(screen).toContain('export const REVEAL_WINDOW_MS = 1000;');
    expect(screen).toContain('until: Date.now() + REVEAL_WINDOW_MS');
    const run = screen.slice(screen.indexOf('const runPendingReveal = useCallback'), screen.indexOf('}, [revealNow]);'));
    expect(run).toContain('if (Date.now() > p.until)');
    expect(run).toContain('revealNow(p.node);');
  });
  it('negative: a check inside the window does not disarm it; only the end of the window does', () => {
    const run = screen.slice(screen.indexOf('const runPendingReveal = useCallback'), screen.indexOf('}, [revealNow]);'));
    expect(run.match(/pendingReveal\.current = null;/g)?.length).toBe(1);
    expect(run.indexOf('pendingReveal.current = null;')).toBeLessThan(run.indexOf('revealNow(p.node);'));
  });
  it('negative: the reveal itself no longer scrolls at once', () => {
    const body = screen.slice(screen.indexOf('const reveal = useCallback'), screen.indexOf('}, [runPendingReveal]);'));
    expect(body).not.toContain('scrollTo(');
    expect(body).not.toContain('measureInWindow');
  });
});

// F438, 1b proof find 2 (20 Dec 2026): at his text size "Shoulders" shrank alone. All 6 small words now share one size.
describe('sharedTileWordSize', () => {
  const at360 = { gridW: 296, base: 13, gap: 4 }; // tile (296 - 8) / 3 = 96 dp, word room 68 dp
  it('keeps the normal size when the longest word fits (360 dp, text 1.0: "Shoulders" about 62 dp)', () => {
    expect(sharedTileWordSize({ ...at360, wordW: 62 })).toBe(13);
  });
  it('his settings (text 1.3, "Shoulders" about 80 dp): one smaller size for all 6, so the longest fits', () => {
    const size = sharedTileWordSize({ ...at360, wordW: 80 });
    expect(size).toBe(11);
    expect((80 * size) / 13).toBeLessThanOrEqual(68);
  });
  it('uses the normal size until both widths are measured', () => {
    expect(sharedTileWordSize({ ...at360, wordW: 0 })).toBe(13);
    expect(sharedTileWordSize({ gridW: 0, wordW: 80, base: 13, gap: 4 })).toBe(13);
  });
  it('never goes under 70% of the normal size (the word then shrinks on its own, as before)', () => {
    expect(sharedTileWordSize({ ...at360, wordW: 300 })).toBeCloseTo(9.1);
  });
});

describe('the small tiles get the shared size', () => {
  const src = readFileSync(join(__dirname, '../../src/tracker/components/BodyPartCard.tsx'), 'utf8');
  it('both small grids (closed row and short card) use the one measured grid', () => {
    expect(src.match(/\{smallGrid\}/g)?.length).toBe(2);
    expect(src).toContain('wordSize={small ? wordSize : undefined}');
  });
});

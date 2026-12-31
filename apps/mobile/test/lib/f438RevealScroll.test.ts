import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { revealScrollBy, revealTargetY } from '@/lib/screenBottom';
import { BIG_TILE_USED, sharedTileWordSize } from '@/tracker/lib/bodyPartCard';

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

// F438 build find (21 Dec 2026, owner whole run 50686836291, lab-buttons-link2.xml): at his settings the buttons were
// still about 25 dp short. A 2nd check, made while the 1st scroll was still moving, added its gap to an out-of-date
// scroll position. The target is now in page terms, so every check asks for the same end point.
describe('revealTargetY', () => {
  // His page (dp): the scrolling part is 647 tall, 24 under the status bar; the opened card sits at 1100-1420 in the page.
  const his = { boxTop: 1100, boxBottom: 1420, viewHeight: 647, topCover: 24, margin: 12 };
  it('his case: the target shows the whole card with the margin under it', () => {
    expect(revealTargetY({ ...his, current: 600 })).toBe(785);
  });
  it('his case, mid-scroll: a check made while the page is at 700 asks for the same end point (785), not less', () => {
    expect(revealTargetY({ ...his, current: 700 })).toBe(785);
    expect(revealTargetY({ ...his, current: 700 })).toBe(revealTargetY({ ...his, current: 600 }));
  });
  it('no scroll once the page is at the target, and never a scroll up', () => {
    expect(revealTargetY({ ...his, current: 785 })).toBeNull();
    expect(revealTargetY({ ...his, current: 900 })).toBeNull();
  });
  it('a card taller than the window keeps its top below the status bar', () => {
    expect(revealTargetY({ boxTop: 500, boxBottom: 1400, viewHeight: 647, topCover: 24, margin: 12, current: 0 })).toBe(464);
  });
  it('nothing moves before the scrolling part has a height', () => {
    expect(revealTargetY({ ...his, viewHeight: 0, current: 0 })).toBeNull();
  });
});

describe('the page scrolls to the target in page terms', () => {
  const screen = readFileSync(join(__dirname, '../../src/components/ui/Screen.tsx'), 'utf8');
  const now = screen.slice(screen.indexOf('const revealNow = useCallback'), screen.indexOf('}, [insets.top, reduced]);'));
  it('measures the box inside the page content and scrolls to the target itself', () => {
    expect(now).toContain('getInnerViewRef');
    expect(now).toContain('node.measureLayout(');
    expect(now).toContain('revealTargetY({');
    expect(now).toContain('scrollTo({ y: to,');
    expect(screen).toContain('scrollH.current = e.nativeEvent.layout.height;');
  });
  it('negative: no target built from the moving scroll position plus a screen gap', () => {
    expect(now).not.toContain('offsetY.current + by');
    expect(now).not.toContain('measureInWindow');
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
    // R-1156: the same moment also keeps the box with the cursor above the iPhone keyboard; the reveal comes first.
    expect(screen).toMatch(/onContentSizeChange=\{\(\) => \{\s*runPendingReveal\(\);/);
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
    expect(src).toContain('wordSize={small ? wordSize : bigWordSize}');
  });
});

// Proof find 1221 (21 Dec 2026, lab run 50655215015, picture lab-tab-full-none-800): on the new member's FULL card
// "Shoulders" still shrank alone. The 6 big words now share one size too.
describe('the big tiles get one shared size', () => {
  const src = readFileSync(join(__dirname, '../../src/tracker/components/BodyPartCard.tsx'), 'utf8');
  // 360 dp: the card's tile row is 294 dp, tiles (294 - 16) / 3 = 92.7 dp, word room 92.7 - 12 = 80.7 dp.
  const big = { gridW: 294, base: 15, gap: 8, used: BIG_TILE_USED };
  it('keeps 15 when the longest word fits', () => {
    expect(sharedTileWordSize({ ...big, wordW: 75 })).toBe(15);
  });
  it('his case: "Shoulders" wider than its room gives one smaller size, and the word then fits', () => {
    const size = sharedTileWordSize({ ...big, wordW: 84 });
    expect(size).toBeLessThan(15);
    expect((84 * size) / 15).toBeLessThanOrEqual(80.7);
  });
  it('the big room is not the small room (the big tile has no picture beside the word)', () => {
    expect(sharedTileWordSize({ ...big, wordW: 75 })).not.toBe(sharedTileWordSize({ gridW: 294, base: 15, gap: 8, wordW: 75 }));
  });
  it('the full card measures its own row and longest word, and every big tile takes that size', () => {
    expect(src).toContain('setBigGridW(e.nativeEvent.layout.width)');
    expect(src).toContain('setBigWordW(e.nativeEvent.layout.width)');
    expect(src).toContain('used: BIG_TILE_USED');
    expect(src).toContain('fontSize: wordSize ?? (small ? type.size.sub : type.size.body)');
  });
  it('negative: no tile keeps a fixed size of its own', () => {
    expect(src).not.toContain(': type.size.body, color: color.ink }}\n      >\n        {PART_LABEL[part]}');
    expect(src).not.toContain('wordSize={small ? wordSize : undefined}');
  });
});

// Proof find 1221 (picture lab-tab-pick-rows-800): the Pick exercises chip rows stopped at the page margin and cut
// the last chip ("Dumb"). They now run to the screen's edges.
describe('Pick exercises chip rows reach the screen edges', () => {
  const pick = readFileSync(join(__dirname, '../../src/app/session/pick.tsx'), 'utf8');
  it('both rows widen past the page margin, and pad back so the first chip lines up', () => {
    expect(pick.match(/style=\{pillRowEdge\(\)\}\s+contentContainerStyle=\{pillRow\(\)\}/g)?.length).toBe(2);
    expect(pick).toContain('const pillRowEdge = () => ({ marginHorizontal: -space.screenX })');
    expect(pick).toContain('paddingHorizontal: space.screenX, paddingVertical: space.xs');
  });
  it('the list around them is edge to edge too, and its rows keep the page margin', () => {
    expect(pick).toContain('style={{ marginHorizontal: -space.screenX }}');
    expect(pick).toContain('contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: space.xl + bubbleRoom }}');
  });
});

/**
 * R-934 (6 Dec 2026, owner unlocked the shared page frame): every page's last button and row scroll fully clear of
 * the phone's bottom bar (Android navigation bar, iPhone home indicator). One rule, used by the shared page frame
 * (components/ui/Screen), the end-of-list spacer (components/BubbleRoom) and the pages that pin their own bottom bar.
 * Before it the frame ended with a fixed space only, so with the round Help button off, on the screens where it never
 * shows, and on the welcome flow, the last row sat under the bar (phone run 47626599069, inv-04-switch.png). PURE.
 */
import { space } from '@/theme/tokens';
import { headerScrolls } from '@/tracker/lib/narrowWindow';

/**
 * Does something under this root Stack screen already hold the phone's bottom bar? R-872's strip (screenStrip) holds
 * it whenever it is drawn (its height includes the inset); the tab group's tab bar pads itself by the inset.
 */
export function bottomHeldBelow(p: { strip: number; routeName: string }): boolean {
  return p.strip > 0 || p.routeName === '(tabs)';
}

/** The room (dp) at the end of a scrolling page: a fixed gap, plus the bar's height unless something holds it. */
export function screenEndRoom(p: { insetBottom: number; held: boolean }): number {
  return space.xxl + (p.held ? 0 : Math.max(0, p.insetBottom));
}

/**
 * TF-030 (phone run 47667618700, split window 291 x 411 dp): the room under a pinned bottom bar (a page that owns its
 * bottom, scroll={false}). Where something below holds the phone's bottom bar (R-872's strip, which keeps its own
 * clear gap above the round button) the bar ends flush: a gap of its own on top of the strip's took the exercise
 * picker's list under 120 dp. Elsewhere it keeps the bar's height, never less than a small gap. PURE.
 */
export function pinnedBarEnd(p: { insetBottom: number; held: boolean }): number {
  return p.held ? 0 : Math.max(space.md, p.insetBottom);
}

/**
 * TF-030 (owner-profile phone run 47695315968, forced sideways 252 x 360 dp, text 1.3): with the picker's title gone
 * its list was still 102 dp (least 120). A page that does not scroll (scroll={false}, it pins its own list and bar)
 * in a short window keeps a small top gap and a small gap under its header row: 4 dp + 8 dp instead of 16 + 20.
 * Scrolling pages and tall windows are unchanged. PURE.
 */
export function fixedPageGaps(p: { winH: number; scroll: boolean }): { top: number; underHeader: number } {
  const compact = !p.scroll && headerScrolls(p.winH);
  return compact ? { top: space.xs, underHeader: space.sm } : { top: space.lg, underHeader: space.xl };
}

/**
 * F438 (1b proof find, 20 Dec 2026): when a closed row opens near the bottom of a scrolling page, how far down the
 * page must scroll so the whole opened box shows. 0 when it already shows. Never so far that the box's top leaves
 * the top edge (a box taller than the window keeps its top on screen). Never a scroll up.
 */
export function revealScrollBy(p: { boxTop: number; boxBottom: number; viewTop: number; viewBottom: number; margin: number }): number {
  const below = p.boxBottom + p.margin - p.viewBottom;
  if (below <= 0) return 0;
  const roomAbove = Math.max(0, p.boxTop - p.margin - p.viewTop);
  return Math.round(Math.min(below, roomAbove));
}

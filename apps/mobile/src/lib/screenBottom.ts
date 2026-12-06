/**
 * R-934 (6 Dec 2026, owner unlocked the shared page frame): every page's last button and row scroll fully clear of
 * the phone's bottom bar (Android navigation bar, iPhone home indicator). One rule, used by the shared page frame
 * (components/ui/Screen), the end-of-list spacer (components/BubbleRoom) and the pages that pin their own bottom bar.
 * Before it the frame ended with a fixed space only, so with the round Help button off, on the screens where it never
 * shows, and on the welcome flow, the last row sat under the bar (phone run 47626599069, inv-04-switch.png). PURE.
 */
import { space } from '@/theme/tokens';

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

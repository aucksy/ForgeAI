/**
 * Press-and-hold, then drag, to reorder routines in a folder (15 Oct 2026; owner asked, Hevy does
 * it: "tap and hold on a routine to activate drag-and-drop"). The maths, PURE so it is tested here
 * and run unchanged inside the animation (worklet) code:
 *  - `dropIndex`: where the dragged card would land, from the cards' heights and how far it moved;
 *  - `shiftFor`: how far each other card slides to make the gap;
 *  - `movedIds`: the new order to save;
 *  - `edgeSpeed` / `autoScrollStep`: the list scrolling by itself near an edge (R-725).
 */

/**
 * The index the card at `from` lands on after moving `dy` pixels (down is +). It crosses a
 * neighbour when its middle passes the neighbour's middle — the feel of every native reorder list.
 */
export function dropIndex(heights: readonly number[], gap: number, from: number, dy: number): number {
  'worklet';
  const n = heights.length;
  if (n === 0 || from < 0 || from >= n) return from;
  let to = from;
  if (dy > 0) {
    let travelled = 0;
    for (let i = from + 1; i < n; i += 1) {
      const need = travelled + gap + heights[i] / 2;
      if (dy > need) {
        to = i;
        travelled += gap + heights[i];
      } else break;
    }
  } else if (dy < 0) {
    let travelled = 0;
    for (let i = from - 1; i >= 0; i -= 1) {
      const need = travelled + gap + heights[i] / 2;
      if (-dy > need) {
        to = i;
        travelled += gap + heights[i];
      } else break;
    }
  }
  return to;
}

/** How far card `i` slides while the card at `from` hovers over `to` (it fills the gap left). */
export function shiftFor(i: number, from: number, to: number, draggedHeight: number, gap: number): number {
  'worklet';
  if (from < 0 || i === from) return 0;
  if (to > from && i > from && i <= to) return -(draggedHeight + gap);
  if (to < from && i < from && i >= to) return draggedHeight + gap;
  return 0;
}

/**
 * R-725 (F283, 30 Nov 2026): how fast (dp a second, up is -) the list scrolls by itself while a held
 * card's finger is at `fingerY` and the list's box runs from `top` to `bottom` on screen. Nothing in the
 * middle; inside the `zone` next to an edge it speeds up the closer the finger gets, and is fastest at
 * and past the edge (`max`). Only the way the finger went (`travelled` since the lift, more than a
 * small wobble): a card lifted near an edge does not scroll on the lift alone, nor towards the edge
 * it is moving away from. A short box keeps a still middle (each zone is at most a third of it).
 */
export function edgeSpeed(fingerY: number, travelled: number, top: number, bottom: number, zone = 64, max = 800): number {
  'worklet';
  const ARM = 16;
  if (!(bottom > top)) return 0;
  const inner = Math.min(zone, (bottom - top) / 3);
  if (travelled < -ARM && fingerY < top + inner) {
    return -max * Math.min(1, Math.max(0.1, (top + inner - fingerY) / inner));
  }
  if (travelled > ARM && fingerY > bottom - inner) {
    return max * Math.min(1, Math.max(0.1, (fingerY - (bottom - inner)) / inner));
  }
  return 0;
}

/**
 * R-725: the next scroll place for one frame of the auto-scroll: `speed` (dp a second) times the
 * frame's time (a long frame counts as 50 ms, so a stall never jumps), never past `lo` / `hi`, and
 * never back from a place already past an end (a list shorter than the planned place stays put).
 */
export function autoScrollStep(y: number, speed: number, dtMs: number, lo: number, hi: number): number {
  'worklet';
  const dt = Math.min(Math.max(dtMs, 0), 50);
  const next = y + (speed * dt) / 1000;
  if (speed > 0) return Math.max(y, Math.min(next, hi));
  if (speed < 0) return Math.min(y, Math.max(next, lo));
  return y;
}

/**
 * R-725 (feel review, 1 Dec 2026): how far the held card is drawn from its place (`dy`, down is +), so it stays
 * inside the list's box. The finger may go past an edge (over the clock or the Finish bar, where the list scrolls
 * fastest), but the card stops at the edge: its name stays in sight, and it lands where it is shown. `top` and
 * `bottom` are the box's edges measured from the card's own top at the lift (so `top` is 0 or less), in the list's
 * own frame: no screen places and no finger grab are needed (device run 46489844636 showed a screen-frame clamp
 * stopping the card 290 px short of the bottom). `h` is the card's height. No room set, or too little, leaves it be.
 */
export function heldDy(dy: number, h: number, top: number, bottom: number): number {
  'worklet';
  if (!(h > 0) || bottom - top <= h) return dy;
  return Math.min(Math.max(dy, top), bottom - h);
}

/** The ids with the one at `from` moved to `to`. Null when nothing moved. */
export function movedIds(ids: readonly string[], from: number, to: number): string[] | null {
  if (from === to || from < 0 || to < 0 || from >= ids.length || to >= ids.length) return null;
  const out = [...ids];
  const [id] = out.splice(from, 1);
  out.splice(to, 0, id);
  return out;
}

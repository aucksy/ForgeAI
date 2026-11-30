/**
 * R-725 (F283 + A-64, 30 Nov 2026). Owner, in the gym: "While you hold and drag an exercise near the top or
 * bottom edge of the screen, the list scrolls by itself, faster the closer you are to the edge, so you can move
 * it anywhere in a long workout." And A-64: "Dragging an exercise up in a live workout sometimes drops it at the
 * bottom".
 *
 * Family (G0): the drag list worked out the drop place only when the finger moved, and the workout screen set the
 * held card's offset from a scroll remembered from before the cards folded. Anything else that moves the list
 * (the fold, a scroll, an auto-scroll) was not counted. The device proof is part u725 (qa/run-device-qa.sh).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as order from '../../src/tracker/lib/dragOrder';

const SRC = join(__dirname, '../../src');
const read = (f: string): string => readFileSync(join(SRC, f), 'utf8');

type Edge = (fingerY: number, travelled: number, top: number, bottom: number, zone?: number, max?: number) => number;
type Step = (y: number, speed: number, dtMs: number, lo: number, hi: number) => number;
type Held = (dy: number, h: number, top: number, bottom: number) => number;
const pick = <T>(name: string): T => (order as unknown as Record<string, T>)[name];
const edgeSpeed: Edge = (...a) => pick<Edge>('edgeSpeed')(...a);
const autoScrollStep: Step = (...a) => pick<Step>('autoScrollStep')(...a);
const heldDy: Held = (...a) => pick<Held>('heldDy')(...a);

// The list's box on screen (dp): top edge 150, bottom edge 750.
const TOP = 150;
const BOTTOM = 750;

describe('R-725 the list scrolls while a held card nears an edge (F283)', () => {
  it('does not scroll while the finger is in the middle of the list', () => {
    expect(edgeSpeed(450, -200, TOP, BOTTOM)).toBe(0);
    expect(edgeSpeed(450, 200, TOP, BOTTOM)).toBe(0);
  });

  it('scrolls up near the top edge and down near the bottom edge', () => {
    expect(edgeSpeed(TOP + 20, -300, TOP, BOTTOM)).toBeLessThan(0);
    expect(edgeSpeed(BOTTOM - 20, 300, TOP, BOTTOM)).toBeGreaterThan(0);
  });

  it('goes faster the closer the finger is to the edge, fastest at and past it', () => {
    const far = Math.abs(edgeSpeed(TOP + 50, -300, TOP, BOTTOM));
    const near = Math.abs(edgeSpeed(TOP + 10, -300, TOP, BOTTOM));
    const at = Math.abs(edgeSpeed(TOP, -300, TOP, BOTTOM));
    const past = Math.abs(edgeSpeed(TOP - 80, -300, TOP, BOTTOM));
    expect(near).toBeGreaterThan(far);
    expect(at).toBeGreaterThan(near);
    expect(past).toBe(at);
    expect(edgeSpeed(BOTTOM + 80, 300, TOP, BOTTOM)).toBe(past);
    // Never faster than the cap (800 dp a second by default, or the one passed).
    expect(past).toBeLessThanOrEqual(800);
    expect(Math.abs(edgeSpeed(TOP - 80, -300, TOP, BOTTOM, 64, 500))).toBe(500);
  });

  it('only scrolls the way the finger went: a card lifted at the bottom edge and moved up does not scroll down', () => {
    // Lifted 10 dp above the bottom edge, then moved up 30 dp: still inside the bottom zone.
    expect(edgeSpeed(BOTTOM - 40, -30, TOP, BOTTOM)).toBe(0);
    // Lifted 10 dp under the top edge and not moved yet: nothing scrolls on the lift alone.
    expect(edgeSpeed(TOP + 10, 0, TOP, BOTTOM)).toBe(0);
    expect(edgeSpeed(TOP + 10, -40, TOP, BOTTOM)).toBeLessThan(0);
  });

  it('a short list box keeps a middle where nothing scrolls', () => {
    expect(edgeSpeed(200, -100, 150, 250)).toBe(0);
  });

  it('each frame moves by speed x time, a long frame counts as 50 ms, and never past the ends', () => {
    expect(autoScrollStep(1000, -800, 16, 0, 3000)).toBeCloseTo(1000 - 12.8, 5);
    expect(autoScrollStep(1000, 800, 400, 0, 3000)).toBeCloseTo(1040, 5);
    expect(autoScrollStep(10, -800, 50, 0, 3000)).toBe(0);
    expect(autoScrollStep(2990, 800, 50, 0, 3000)).toBe(3000);
    expect(autoScrollStep(1000, 0, 16, 0, 3000)).toBe(1000);
    // Already past an end (the list is shorter than the planned place): stays, never jumps back.
    expect(autoScrollStep(3500, 800, 16, 0, 3000)).toBe(3500);
    expect(autoScrollStep(3500, -800, 16, 0, 3000)).toBeLessThan(3500);
  });
});

describe('R-725 the drop lands where the held card is shown (A-64)', () => {
  it('the drop place is worked out again when the list moves, not only when the finger does', () => {
    const d = read('tracker/components/DragList.tsx');
    expect(d).toContain('useAnimatedReaction(');
    expect(d).toMatch(/useAnimatedReaction\(\s*\(\)\s*=>[\s\S]{0,200}dy\.value \+ extra\.value/);
  });

  it('the release works the drop place out fresh, never from a value set on the last finger move', () => {
    const d = read('tracker/components/DragList.tsx');
    expect(d).not.toContain('runOnJS(onDrop)(from.value, to.value)');
    const end = d.indexOf('.onEnd(');
    expect(end).toBeGreaterThan(-1);
    expect(d.slice(end, end + 600)).toContain('dropIndex(heights.value, gap, from.value, dy.value + extra.value)');
  });

  it('the workout screen never sets the held card from a scroll remembered before the cards folded', () => {
    const a = read('app/session/active.tsx');
    expect(a).not.toContain('dragShift.value = scrollY.current - desired');
    // The planned place is scrolled to once the spacers are drawn, and that place is what counts.
    expect(a).toMatch(/scrollTo\(\{ y: desired, animated: false \}\);\s*scrollY\.current = desired;/);
  });
});

// Feel review (1 Dec 2026), pictures r725-03, r725-04, r725-07 (the held card slid under the clock and the Finish
// bar) and r725-08, r725-11 (after the drop the list showed another card).
describe('R-725 the held card stays in sight, and so does the card just let go', () => {
  // A folded card 120 dp tall whose top sat 300 dp below the list's top at the lift, in a list 600 dp tall:
  // it may go up 300 dp and down until its bottom meets the list's bottom (300 dp below its top, less its height).
  // Measured in the list's own frame: device run 46489844636 showed a screen-frame box stopping it 290 px short.
  const H = 120;
  const UP = -300;
  const DOWN = 300;

  it('in the middle of the list the card follows the finger', () => {
    expect(heldDy(50, H, UP, DOWN)).toBe(50);
    expect(heldDy(-120, H, UP, DOWN)).toBe(-120);
  });

  it('past the top edge (over the clock) the card stops with its top on the edge', () => {
    expect(heldDy(-450, H, UP, DOWN)).toBe(UP);
    expect(heldDy(UP, H, UP, DOWN)).toBe(UP);
  });

  it('past the bottom edge (over the Finish bar) the card stops with its bottom on the edge', () => {
    expect(heldDy(400, H, UP, DOWN)).toBe(DOWN - H);
  });

  it('a list shorter than the card, or no room set yet, leaves the card under the finger', () => {
    expect(heldDy(-450, H, -50, 50)).toBe(-450);
    expect(heldDy(-450, H, 0, 0)).toBe(-450);
    expect(heldDy(-450, 0, UP, DOWN)).toBe(-450);
  });

  it('the finger past the edge still scrolls the list at full speed (the card stopping does not slow it)', () => {
    expect(Math.abs(edgeSpeed(40, -300, TOP, BOTTOM))).toBe(Math.abs(edgeSpeed(TOP, -300, TOP, BOTTOM)));
  });

  it('the drag list draws (and drops) the held card at the stopped place, and the workout screen gives the room', () => {
    const d = read('tracker/components/DragList.tsx');
    expect(d).toContain('dy.value = heldDy(e.translationY, h, box.value.top, box.value.bottom);');
    // The screen still hears the real finger, so past the edge it scrolls fastest.
    expect(d).toContain('runOnJS(onMove)(e.absoluteY, e.translationY)');
    const a = read('app/session/active.tsx');
    expect(a).toContain('edges={dragEdges}');
    // The room is set from the held card's place in the list (its folded top stays at lift.screenY), never from
    // screen places, and is cleared at each new lift.
    expect(a).toContain('dragEdges.value = { top: -l.screenY, bottom: vh - l.screenY };');
    expect(a).toContain('dragEdges.value = { top: 0, bottom: 0 };');
    expect(a).not.toContain('dragEdges.value = { top: y, bottom: y + h };');
  });

  it('after the drop the moved card is scrolled to once the full cards are laid out, not on a fixed short timer', () => {
    const a = read('app/session/active.tsx');
    expect(a).not.toContain('setTimeout(() => useWorkoutUi.getState().requestScroll(key), 150)');
    expect(a).toContain('settleTo.current = { key, since: Date.now(), t: null };');
    // Each row's new place pushes the scroll on.
    expect(a).toContain('if (settleTo.current && !lift.current) settleScroll();');
  });
});

describe('R-725 family guard: every press-and-hold list', () => {
  // A drag list whose screen cannot scroll it yet, with the reason. Anything else must pass onDragMove.
  const NO_AUTO_SCROLL: Record<string, string> = {
    // The Workout tab's scroll belongs to the frozen Screen component (no ref, no onScroll). Move up / Move down
    // in each routine's menu still reach any place. Later card (R-725 gate_log, C).
    'tracker/components/WorkoutRoutines.tsx': 'Workout tab scroll is owned by Screen',
  };

  const users = (): string[] => {
    const out: string[] = [];
    const walk = (dir: string, rel: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        const r = rel ? `${rel}/${name}` : name;
        if (statSync(full).isDirectory()) walk(full, r);
        else if (/\.tsx$/.test(name) && readFileSync(full, 'utf8').includes('<DragList')) out.push(r);
      }
    };
    walk(SRC, '');
    return out.sort();
  };

  it('the list of drag lists that cannot scroll yet is honest (each still is a drag list)', () => {
    const u = users();
    for (const f of Object.keys(NO_AUTO_SCROLL)) expect(u).toContain(f);
    expect(u).toContain('app/session/active.tsx');
  });

  it('every other drag list scrolls while a card is held (passes onDragMove)', () => {
    const missing = users().filter((f) => !(f in NO_AUTO_SCROLL) && !read(f).includes('onDragMove={'));
    expect(missing).toEqual([]);
  });

  it('the drag list reports the finger to its screen, and the workout screen scrolls by it', () => {
    const d = read('tracker/components/DragList.tsx');
    expect(d).toMatch(/onDragMove\?: \(absoluteY: number, travelled: number\) => void/);
    expect(d).toContain('e.absoluteY, e.translationY');
    const a = read('app/session/active.tsx');
    expect(a).toContain('edgeSpeed(');
    expect(a).toContain('autoScrollStep(');
    // The loop stops when the card is let go.
    expect(a).toContain('cancelAnimationFrame(');
  });
});

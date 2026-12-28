/**
 * Charts spaced by the real date — Phase 3. PURE.
 *
 * Hevy's complaint #10 (113 upvotes): "charts not spaced by date". The frozen `LineChart`
 * and `Sparkline` put every point an equal step apart by its INDEX, so workouts on 1, 2 and
 * 31 January were drawn evenly — a one-day gap looked the same as a four-week one, and a
 * month off made a lift look like it jumped overnight. These positions follow the calendar.
 */
import { daysBetween } from '@/lib/date';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Even spacing by index: the fallback for labels that are not dates, or one crowded day. */
function evenXs(n: number, left: number, width: number): number[] {
  if (n === 1) return [left + width / 2];
  return Array.from({ length: n }, (_, i) => left + (i / (n - 1)) * width);
}

/**
 * x of each point, from its day offset within the span of the dates. Points arrive oldest
 * first. One point sits in the middle. Points on the SAME day (two workouts that day) step
 * apart within that day instead of stacking into a vertical line — so a day that is all
 * there is spreads its points evenly across the chart.
 */
export function dateXs(dates: readonly string[], left: number, width: number): number[] {
  const n = dates.length;
  if (n === 0) return [];
  if (n === 1 || !dates.every((d) => ISO.test(d))) return evenXs(n, left, width);
  let first = dates[0];
  for (const d of dates) if (d < first) first = d;
  const offs: number[] = [];
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && dates[j + 1] === dates[i]) j += 1;
    const base = daysBetween(first, dates[i]);
    const run = j - i + 1;
    for (let k = 0; k < run; k++) offs.push(base + (k * 0.8) / run);
    i = j + 1;
  }
  let span = 0;
  for (const o of offs) if (o > span) span = o;
  if (span <= 0) return evenXs(n, left, width);
  return offs.map((o) => left + (o / span) * width);
}

/** Index of the point whose x is nearest (the press-and-drag readout), or -1 when empty. */
export function nearestIndex(xs: readonly number[], x: number): number {
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < xs.length; i++) {
    const dist = Math.abs(xs[i] - x);
    if (dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * The y range and grid lines of a line chart, so that EVERY point sits between two grid lines:
 * the padded data range is widened out to whole steps (a 105 kg low point gets a 0 line under
 * it instead of hanging below the last line, owner's emulator, 12 Oct 2026). Never below 0 when
 * no value is. At most 5 lines. `step` comes from the frozen `niceTicks` (passed in, so this
 * stays a pure tracker helper). PURE.
 */
export function coveringTicks(lo: number, hi: number, stepOf: (lo: number, hi: number) => number, dataMin: number): { lo: number; hi: number; ticks: number[] } {
  let a = dataMin >= 0 ? Math.max(0, lo) : lo;
  let b = hi > a ? hi : a + 1;
  let step = stepOf(a, b);
  if (!(step > 0) || !Number.isFinite(step)) step = (b - a) / 3 || 1;
  let from = Math.floor(a / step + 1e-9) * step;
  let to = Math.ceil(b / step - 1e-9) * step;
  while ((to - from) / step > 4.0001) {
    step *= 2;
    from = Math.floor(a / step + 1e-9) * step;
    to = Math.ceil(b / step - 1e-9) * step;
  }
  if (to <= from) to = from + step;
  const ticks: number[] = [];
  for (let v = from; v <= to + step * 1e-6; v += step) ticks.push(Math.round(v * 1000) / 1000);
  a = ticks[0];
  b = ticks[ticks.length - 1];
  return { lo: a, hi: b, ticks };
}

/** How far (px) the latest value's label may move away from its dot to get clear of the line. */
const LABEL_REACH = 40;

/**
 * Where the latest value's label sits (its base line): clear of the whole piece of the line that runs
 * under it, on the nearer free side of the last dot, inside the plot. `labelLeft` = the label's left
 * edge. R-1352: the old rule looked at one point only, so with many points the line went through the
 * number. No free side near = beside the dot, on the side away from the point before it. PURE.
 */
export function lastLabelY(pts: readonly { x: number; y: number }[], labelLeft: number, top: number, bottom: number): number {
  const n = pts.length;
  const lastY = pts[n - 1].y;
  let high = lastY;
  let low = lastY;
  for (let i = n - 2; i >= 0; i--) {
    const p = pts[i];
    const next = pts[i + 1];
    const inside = p.x >= labelLeft;
    // The point under the label, or where the line comes in at its left edge.
    const y = inside || next.x <= p.x ? p.y : p.y + ((next.y - p.y) * (labelLeft - p.x)) / (next.x - p.x);
    high = Math.min(high, y);
    low = Math.max(low, y);
    if (!inside) break;
  }
  const above = high - 10;
  const below = low + 16;
  const fits = [above, below]
    .filter((y) => y >= top + 10 && y <= bottom - 2 && Math.abs(y - lastY) <= LABEL_REACH)
    .sort((a, b) => Math.abs(a - lastY) - Math.abs(b - lastY));
  if (fits.length > 0) return fits[0];
  const fallingIn = n > 1 && pts[n - 2].y < lastY - 0.5;
  let y = fallingIn ? lastY + 16 : lastY - 10;
  if (y > bottom - 2) y = lastY - 10;
  if (y < top + 10) y = lastY + 16;
  return Math.max(top + 10, Math.min(bottom - 2, y));
}

/**
 * A touch shorter than this (ms), that did not move, is a TAP; longer is a hold (13 Oct 2026 audit,
 * B6). Only a tap on the picked point (or bar) puts it away — a hold and release keeps it.
 */
export const TAP_MAX_MS = 250;

/**
 * 13 Oct 2026 — what one finished touch on a line chart leaves picked (an index, or null):
 *  - a touch outside the plot (on the axis labels) clears it;
 *  - a drag keeps the point it ended on (`now`);
 *  - a SHORT tap (`heldMs` under `TAP_MAX_MS`) on the point already picked clears it (a second tap
 *    = "put it away"); a finger held on it and lifted keeps it (audit B6);
 *  - a tap on another point picks that one, and it STAYS after the finger lifts;
 *  - a touch another view TOOK (`taken`: the page scrolled under the finger) leaves what was
 *    picked before it — never a point the finger only brushed on its way to scroll (audit B4);
 *  - R-311 (owner, 3 Nov 2026: "when I tap and lift my finger off, that kg amount pop up goes away"):
 *    a touch the page took although the page did NOT move (`scrolled: false`, a tap whose finger
 *    wobbled past the phone's scroll slop) is a tap after all, so the point it landed on stays.
 * `before`: picked when the finger went down; `at`: the point under it then; `heldMs`: how long it
 * was down (absent = a tap). PURE.
 */
export function chartTap(t: {
  before: number | null;
  at: number | null;
  moved: boolean;
  outside: boolean;
  now: number | null;
  heldMs?: number;
  taken?: boolean;
  scrolled?: boolean;
}): number | null {
  if (t.taken && t.scrolled !== false) return t.before;
  if (t.outside) return null;
  if (t.moved) return t.now;
  if (t.at == null) return t.before;
  if (t.at !== t.before) return t.at;
  return (t.heldMs ?? 0) < TAP_MAX_MS ? null : t.before;
}

/**
 * A short key that changes when a chart's points change (another range, metric or entry), so
 * a picked point is cleared — and stays the same when a screen rebuilds the same points. PURE.
 * `reset` (13 Oct 2026 audit, B10): what the chart shows (metric, range), so switching between two
 * metrics with identical numbers still clears the pick, as it clears the readout above the chart.
 */
export function chartDataKey(data: readonly { x: string; y: number }[], reset = ''): string {
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum = (sum * 31 + Math.round(data[i].y * 1000) + i) % 2147483647;
  return `${data.length}|${data[0]?.x ?? ''}|${data[data.length - 1]?.x ?? ''}|${sum}|${reset}`;
}

/**
 * R-397 (owner, 7 Nov 2026: tapping the picked point's box did not open the workout): may the chart take
 * a touch that is already moving? Never while the finger went down on the box (`onBox`): a real finger
 * always moves a few pixels in a tap, and the chart taking the touch then cancelled the box's press (the
 * cloud tests tap without any movement, so they never saw it). PURE.
 */
export function chartTakesMove(t: { inspecting: boolean; onBox: boolean }): boolean {
  return t.inspecting && !t.onBox;
}

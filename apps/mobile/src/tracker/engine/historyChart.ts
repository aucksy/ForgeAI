/**
 * Redesign R2 — the Profile's history chart, as Hevy draws it (PLAN §3 item 4). PURE.
 *
 *  - Range "Last 3 months" (R-500, owner 14 Nov 2026; was "Last 12 weeks") = full weekly points
 *    (weeks start Monday, the app's week), the last one this week (owner rule, 16 Oct 2026), the
 *    first one the Monday of the week holding today minus 90 days — the exercise charts' "3 months"
 *    start (`threeMonthsFrom`), so 13 or 14 weeks; "Last 12 months" = the 12 months ending today
 *    (rolling, as Statistics), in monthly bars, the first one cut to the span; "All time" = one bar per
 *    month from the first workout's month to this month (Hevy's rule).
 *  - Chips: Duration · Kg lifted · Reps. Kg lifted is the ONE volume rule (`engine/volume.ts`,
 *    read per set by `volumeService.getSessionTotalsBetween`), so a bar equals the weekly
 *    chart, the month report and the finish screen for the same days (tested). Reps are the
 *    working sets' reps; duration is each workout's length (one with no end time adds 0, as
 *    in the reports).
 *  - The big number is the TOTAL of the range the member picked ("All time" = everything since
 *    the first workout); a tapped bar shows that bar ("12,480 kg 3–9 Mar"); the same bar again,
 *    or "Show … total", goes back to the total. It used to show the latest bar, so "All time"
 *    read as this month and "Last 12 weeks" read 0 on a Monday (owner, 12 Oct 2026).
 */
import { addDays, threeMonthsFrom, tinyDateWithYear, todayISO, twelveMonthsFrom, weekStartISO } from '@/lib/date';
import { fmtCompact, fmtInt, fmtTotalTime, trimNum } from '@/lib/format';
import { fmtVol, kgToShown, weightUnitOf, type UnitSystem } from '@/lib/units';

import { TAP_MAX_MS } from '../lib/chartTime';

/** R-132: 'sets' (working sets) is a Progress tab mode; Profile's chips stay Duration · Kg lifted · Reps. */
export type ChartMetric = 'duration' | 'volume' | 'reps' | 'sets';
/**
 * R-500: the id 'weeks' stays for "Last 3 months" (it is still drawn in weeks), so a member's saved
 * choice (trackerPrefsStore.chartRange) carries over with no migration.
 */
export type ChartRange = 'weeks' | 'year' | 'all';

export const CHART_RANGES: readonly { id: ChartRange; label: string }[] = [
  { id: 'weeks', label: 'Last 3 months' },
  { id: 'year', label: 'Last 12 months' },
  { id: 'all', label: 'All time' },
];

/** The first time: Kg lifted over the last 3 months (the owner checks it every time). */
export const DEFAULT_METRIC: ChartMetric = 'volume';
export const DEFAULT_RANGE: ChartRange = 'weeks';

export function isChartMetric(v: unknown): v is ChartMetric {
  return v === 'duration' || v === 'volume' || v === 'reps' || v === 'sets';
}
export function isChartRange(v: unknown): v is ChartRange {
  return v === 'weeks' || v === 'year' || v === 'all';
}

/** One workout's totals. */
export interface ChartSession {
  dateISO: string;
  durationSec: number;
  volumeKg: number;
  reps: number;
  /** R-132: working sets (warm-ups never count); 0 when not read. */
  sets?: number;
}

/** One bar: a week or a month, with every metric's total. */
export interface ChartBar {
  kind: 'week' | 'month';
  /** First and last day it covers ('YYYY-MM-DD'). */
  start: string;
  end: string;
  workouts: number;
  durationSec: number;
  volumeKg: number;
  reps: number;
  sets: number;
}

function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}
function shiftMonthStart(ym01: string, delta: number): string {
  const y = Number(ym01.slice(0, 4));
  const m = Number(ym01.slice(5, 7)) - 1 + delta;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${String(yy).padStart(4, '0')}-${String(mm + 1).padStart(2, '0')}-01`;
}
function monthEnd(ym01: string): string {
  return addDays(shiftMonthStart(ym01, 1), -1);
}

/** The empty bars of a range. `first` = the first workout's day (All time). PURE. */
export function chartBuckets(range: ChartRange, today: string, first: string | null): ChartBar[] {
  const bar = (kind: ChartBar['kind'], start: string, end: string): ChartBar => ({ kind, start, end, workouts: 0, durationSec: 0, volumeKg: 0, reps: 0, sets: 0 });
  if (range === 'weeks') {
    // R-500: "Last 3 months" — whole Monday weeks from the week holding today minus 90 days (the
    // exercise charts' 3 months) to this week: 14 weeks, or 13 when today is a Sunday.
    const last = weekStartISO(today);
    const out: ChartBar[] = [];
    for (let start = weekStartISO(threeMonthsFrom(today)); start <= last; start = addDays(start, 7)) out.push(bar('week', start, addDays(start, 6)));
    return out;
  }
  const thisMonth = monthStart(today);
  if (range === 'year') {
    // 16 Oct 2026 audit (C2-1): "Last 12 months" is the 12 months ending today (rolling, as on
    // Statistics), not the last 12 calendar months — on 1 Oct that was 1 Nov to 1 Oct, 11 months
    // and a day. So the first bar is the part of its month inside the span ("2–31 Oct 2025"),
    // and there are 13 bars unless today is a month's last day.
    const from = twelveMonthsFrom(today);
    const out: ChartBar[] = [];
    for (let m = monthStart(from); m <= thisMonth; m = shiftMonthStart(m, 1)) out.push(bar('month', m < from ? from : m, monthEnd(m)));
    return out;
  }
  if (!first) return [];
  const from = monthStart(first) > thisMonth ? thisMonth : monthStart(first);
  const out: ChartBar[] = [];
  for (let m = from; m <= thisMonth; m = shiftMonthStart(m, 1)) out.push(bar('month', m, monthEnd(m)));
  return out;
}

/** The days a range reads (for the database read). null = nothing to read. PURE. */
export function chartSpan(range: ChartRange, today: string, first: string | null): { from: string; to: string } | null {
  const b = chartBuckets(range, today, first);
  return b.length === 0 ? null : { from: b[0].start, to: b[b.length - 1].end };
}

/** The bars of a range, filled. PURE. */
export function chartBars(sessions: readonly ChartSession[], range: ChartRange, today: string, first: string | null = null): ChartBar[] {
  const firstDay = first ?? sessions.reduce<string | null>((m, s) => (m == null || s.dateISO < m ? s.dateISO : m), null);
  const bars = chartBuckets(range, today, firstDay);
  if (bars.length === 0) return bars;
  // Bars are in order and touch end to end: find each workout's bar by its start.
  const index = new Map<string, ChartBar>(bars.map((b) => [b.kind === 'week' ? b.start : monthStart(b.start), b]));
  for (const s of sessions) {
    const key = range === 'weeks' ? weekStartISO(s.dateISO) : monthStart(s.dateISO);
    const b = index.get(key);
    // C2-1: a bar can start mid-month (the first of "Last 12 months").
    if (!b || s.dateISO < b.start || s.dateISO > b.end) continue;
    b.workouts += 1;
    b.durationSec += Math.max(0, s.durationSec);
    b.volumeKg += Math.max(0, s.volumeKg);
    b.reps += Math.max(0, s.reps);
    b.sets += Math.max(0, s.sets ?? 0);
  }
  return bars;
}

/** The numbers a bar (or a whole range) carries. */
export type ChartTotals = Pick<ChartBar, 'workouts' | 'durationSec' | 'volumeKg' | 'reps' | 'sets'>;

/** A bar's number for a chip. PURE. */
export function barValue(b: ChartTotals, metric: ChartMetric): number {
  return metric === 'duration' ? b.durationSec : metric === 'reps' ? b.reps : metric === 'sets' ? b.sets : b.volumeKg;
}

/** The whole range added up: what the big number shows until a bar is tapped. PURE. */
export function rangeTotals(bars: readonly ChartBar[]): ChartTotals {
  const t: ChartTotals = { workouts: 0, durationSec: 0, volumeKg: 0, reps: 0, sets: 0 };
  for (const b of bars) {
    t.workouts += b.workouts;
    t.durationSec += b.durationSec;
    t.volumeKg += b.volumeKg;
    t.reps += b.reps;
    t.sets += b.sets;
  }
  return t;
}

/**
 * Tap a bar: shows it; the same bar again goes back to the range's total (null). PURE.
 * 13 Oct 2026 audit (B6): only a SHORT tap (under `TAP_MAX_MS`) on the shown bar puts it away — a
 * finger held on it and lifted keeps it, as on the line charts (`chartTap`). `heldMs`: how long the
 * finger was down (0 = a tap).
 */
export function tapBar(selected: number | null, tapped: number, heldMs = 0): number | null {
  if (selected !== tapped) return tapped;
  return heldMs < TAP_MAX_MS ? null : selected;
}

/**
 * 13 Oct 2026 audit (B2) — what the card draws under its numbers once bars are read: 'none' (the
 * "No workouts yet" line) ONLY for a member with no workouts at all, else 'bars' — a range with no
 * workout in it draws its empty bars with the normal caption ("Kg lifted in the last 3 months · 0
 * workouts"), never "No workouts yet" to a member with a long history. `workoutsEver`: the
 * member's workout count (Profile's header), null while it is unknown. PURE.
 */
export function chartCardBody(bars: readonly ChartBar[], workoutsEver: number | null): 'none' | 'bars' {
  if (bars.length === 0) return 'none'; // All time before the first workout: nothing to draw
  if (workoutsEver === 0 && bars.every((b) => b.workouts === 0)) return 'none';
  return 'bars';
}

/**
 * The big number (13 Oct 2026 audit, B3): a dash until there are bars (loading, or a failed read)
 * — never a "0 kg" that reads as a real total; then the tapped bar's number, or the range's. PURE.
 */
export function chartBigNumberText(bars: readonly ChartBar[] | null, selected: number | null, metric: ChartMetric, units: UnitSystem): string {
  if (!bars) return '—';
  const bar = selected != null && selected >= 0 && selected < bars.length ? bars[selected] : null;
  return chartValueText(barValue(bar ?? rangeTotals(bars), metric), metric, units);
}

/**
 * Where the bars sit (13 Oct 2026 audit, B9). Each bar's x used to be rounded on its own while the
 * slot was fractional (354.5 / 12 = 29.54 dp), so the gaps alternated 7 / 8 px. Now the SLOT is a
 * whole number of device pixels (`scale` = PixelRatio.get()), every bar sits at slot × index, and
 * the pixels left over (under one slot) are split either side — every gap identical, the chart
 * still filling its width. `left`: from the plot's left edge; `xs`: each bar's left edge, also from
 * the plot's left edge. Bars as before: 62% of the slot, 2 to 28 dp. PURE.
 */
export function barLayout(plotW: number, count: number, scale: number): { slot: number; barW: number; left: number; xs: number[] } {
  const k = scale > 0 && Number.isFinite(scale) ? scale : 1;
  const dev = (v: number): number => Math.round(v * k) / k; // nearest device pixel
  if (count <= 0 || !(plotW > 0)) return { slot: 0, barW: 0, left: 0, xs: [] };
  const slotPx = Math.max(1, Math.floor((plotW * k + 1e-6) / count));
  const slot = slotPx / k;
  const barPx = Math.min(slotPx - 1, Math.max(Math.round(2 * k), Math.round(Math.min(28, slot * 0.62) * k)));
  const barW = Math.max(1, barPx) / k;
  const leftPx = Math.floor((plotW * k - slotPx * count) / 2);
  const innerPx = Math.floor((slotPx - Math.max(1, barPx)) / 2);
  const xs = Array.from({ length: count }, (_, i) => dev((leftPx + slotPx * i + innerPx) / k));
  return { slot, barW, left: leftPx / k, xs };
}

/** The bar to show: the tapped one, else the latest (-1 when there are none). PURE. */
export function shownBar(bars: readonly ChartBar[], selected: number | null): number {
  if (bars.length === 0) return -1;
  return selected != null && selected >= 0 && selected < bars.length ? selected : bars.length - 1;
}

/** The big number: "9,201 kg", "6h 20m", "1,240 reps". PURE. */
export function chartValueText(v: number, metric: ChartMetric, units: UnitSystem): string {
  if (metric === 'volume') return fmtVol(v, units);
  if (metric === 'duration') return v <= 0 ? '0 min' : fmtTotalTime(v);
  const n = Math.round(v);
  if (metric === 'sets') return `${fmtInt(n)} ${n === 1 ? 'set' : 'sets'}`;
  return `${fmtInt(n)} ${n === 1 ? 'rep' : 'reps'}`;
}

/** The y axis: "200k kg", "12h", "1.2k". PURE. */
export function chartAxisText(v: number, metric: ChartMetric, units: UnitSystem): string {
  if (metric === 'volume') return `${fmtCompact(kgToShown(v, units))} ${weightUnitOf(units)}`;
  if (metric === 'duration') {
    if (v <= 0) return '0';
    return v >= 3600 ? `${trimNum(v / 3600)}h` : `${Math.round(v / 60)}m`;
  }
  return fmtCompact(v);
}

/** Round axis top and step, so the gridlines fall on round numbers. PURE. */
export function chartTicks(max: number, metric: ChartMetric, units: UnitSystem): number[] {
  if (!(max > 0)) return [0];
  // Work in what the member reads (lb, hours), then back.
  const scale = metric === 'volume' ? kgToShown(1, units) : metric === 'duration' ? (max >= 3600 ? 1 / 3600 : 1 / 60) : 1;
  const top = max * scale;
  const raw = top / 2;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? 10 * mag;
  const ticks: number[] = [];
  for (let t = 0; t <= top + step * 0.001; t += step) ticks.push(t / scale);
  if (ticks[ticks.length - 1] < max) ticks.push((ticks[ticks.length - 1] * scale + step) / scale);
  return ticks;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (iso: string) => Number(iso.slice(8, 10));
const mon = (iso: string) => MON[Number(iso.slice(5, 7)) - 1];

/**
 * What period a bar is, beside the big number: a week "5–11 Oct" (or "28 Sep–4 Oct"), a month
 * "Oct" — with its year when it isn't this year. PURE.
 */
/**
 * R-404 (owner, 8 Nov 2026): the x-axis end label of one point. A month point reads as its month and
 * year ("Nov 2025", the box's words), never the day it starts ("9 Nov" on Last 12 months, whose first
 * month starts mid-month); a week reads as its Monday ("17 Aug"). PURE.
 */
export function chartAxisDateText(b: ChartBar): string {
  if (b.kind === 'month') return `${mon(b.start)} ${b.start.slice(0, 4)}`;
  return `${day(b.start)} ${mon(b.start)}`;
}

export function chartPeriodText(b: ChartBar, today: string): string {
  const year = b.end.slice(0, 4) !== today.slice(0, 4) ? ` ${b.end.slice(0, 4)}` : '';
  // A month always says its year: on Year and All time the bars run across years, and a bare
  // "Oct" under the big number could be any October (12 Oct 2026 design pass).
  // C2-1: the first bar of "Last 12 months" starts mid-month — it says so ("2–31 Oct 2025").
  // Wave-1 review (item 3): a bar of ONE day names it once ("31 Oct 2025", never "31–31 Oct 2025").
  if (b.start === b.end) return `${day(b.start)} ${mon(b.start)}${b.kind === 'month' ? ` ${b.start.slice(0, 4)}` : year}`;
  if (b.kind === 'month') return day(b.start) === 1 ? `${mon(b.start)} ${b.start.slice(0, 4)}` : `${day(b.start)}–${day(b.end)} ${mon(b.start)} ${b.start.slice(0, 4)}`;
  const same = b.start.slice(0, 7) === b.end.slice(0, 7);
  return same ? `${day(b.start)}–${day(b.end)} ${mon(b.end)}${year}` : `${day(b.start)} ${mon(b.start)}–${day(b.end)} ${mon(b.end)}${year}`;
}

/**
 * The line under the big number, saying exactly what it counts: "Kg lifted in Jan 2023 · 19
 * workouts", "Time trained in 5–11 Oct · 3 workouts", "Reps in Oct 2026 · 1 workout". The owner read
 * "1,67,252 kg  Jan 2023" as an all-time total; it was one month (12 Oct 2026). PURE.
 */
export function chartCaptionText(b: ChartBar, metric: ChartMetric, units: UnitSystem, today: string): string {
  return `${what(metric, units)} in ${chartPeriodText(b, today)} · ${workoutsText(b.workouts)}`;
}

const what = (metric: ChartMetric, units: UnitSystem): string =>
  metric === 'volume' ? `${weightUnitOf(units) === 'lb' ? 'Lb' : 'Kg'} lifted` : metric === 'duration' ? 'Time trained' : metric === 'sets' ? 'Sets' : 'Reps';
const workoutsText = (n: number): string => `${fmtInt(n)} ${n === 1 ? 'workout' : 'workouts'}`;

/** The range in words: "the last 3 months", "the last 12 months", "Jan 2023" (All time). PURE. */
export function chartRangeWords(range: ChartRange, bars: readonly ChartBar[]): string {
  if (range === 'weeks') return 'the last 3 months';
  if (range === 'year') return 'the last 12 months';
  return bars.length > 0 ? `${mon(bars[0].start)} ${bars[0].start.slice(0, 4)}` : 'your first workout';
}

/**
 * The line under the range's total: "Kg lifted since 13 Jul · 27 workouts" (Last 3 months), "Kg lifted
 * in the last 12 months · 98 workouts", "Kg lifted since Jan 2023 · 509 workouts". PURE.
 *
 * D-05 slice 3 (R-792, 9 Dec 2026): "Last 3 months" is drawn in whole Monday weeks (owner rule, R-500), so
 * it covers 91 to 97 days, while Statistics' "Last 3 months" is exactly 91. The line names the Monday it
 * counts from (with its year when that is not this year), so the two screens never put the same words
 * on different days.
 */
export function chartTotalCaptionText(bars: readonly ChartBar[], range: ChartRange, metric: ChartMetric, units: UnitSystem, today: string = todayISO()): string {
  const when =
    range === 'all'
      ? `since ${chartRangeWords(range, bars)}`
      : range === 'weeks' && bars.length > 0
        ? `since ${tinyDateWithYear(bars[0].start, today)}`
        : `in ${chartRangeWords(range, bars)}`;
  return `${what(metric, units)} ${when} · ${workoutsText(rangeTotals(bars).workouts)}`;
}

/** The way back from a tapped bar: "Show all-time total", "Show 3-month total". PURE. */
export function chartBackText(range: ChartRange): string {
  return range === 'weeks' ? 'Show 3-month total' : range === 'year' ? 'Show 12-month total' : 'Show all-time total';
}

/** Before a tap, the same line says what a tap does: "Tap a point to see one week" (R-319: a line now). PURE. */
export function chartHintText(range: ChartRange): string {
  return `Tap a point to see one ${range === 'weeks' ? 'week' : 'month'}`;
}

/** A label under the bars: "5 Oct" for a week, "May '22" for a month. PURE. */
export function chartXText(b: ChartBar): string {
  if (b.kind === 'week') return `${day(b.start)} ${mon(b.start)}`;
  return `${mon(b.start)} '${b.start.slice(2, 4)}`;
}

/** Which bars get a label: about `want` of them, evenly, always the last. PURE. */
export function chartXLabelIndexes(n: number, want = 5): number[] {
  if (n <= 0) return [];
  if (n <= want) return Array.from({ length: n }, (_, i) => i);
  const step = Math.ceil((n - 1) / (want - 1));
  const out: number[] = [];
  for (let i = n - 1; i >= 0; i -= step) out.unshift(i);
  return out;
}

/** The chip names (the app's words: "Kg lifted", never "volume"). PURE. */
export function chartMetricLabel(metric: ChartMetric, units: UnitSystem): string {
  if (metric === 'duration') return 'Duration';
  if (metric === 'reps') return 'Reps';
  if (metric === 'sets') return 'Sets';
  const w = `${weightUnitOf(units)} lifted`;
  return w[0].toUpperCase() + w.slice(1);
}

/** What a screen reader says for the whole chart. PURE. */
export function chartSummary(bars: readonly ChartBar[], metric: ChartMetric, range: ChartRange, units: UnitSystem, today: string): string {
  const name = chartMetricLabel(metric, units);
  const rangeName = CHART_RANGES.find((r) => r.id === range)?.label ?? '';
  if (bars.length === 0 || bars.every((b) => barValue(b, metric) === 0)) return `${name}, ${rangeName.toLowerCase()}. No workouts yet.`;
  let best = bars[0];
  for (const b of bars) if (barValue(b, metric) > barValue(best, metric)) best = b;
  return `${name}, ${rangeName.toLowerCase()}. Total ${chartValueText(barValue(rangeTotals(bars), metric), metric, units)}. Highest ${chartValueText(barValue(best, metric), metric, units)}, ${chartPeriodText(best, today)}.`;
}

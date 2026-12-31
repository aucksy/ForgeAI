/**
 * Where a live card's PREVIOUS comes from — the one muted line under the exercise name (13 Oct 2026,
 * the owner's Hevy comparison). PURE.
 *
 *  - Idea 1, the card has a previous: "Previous: 3 Oct · Push 1A" — the day of the workout PREVIOUS
 *    quotes (with its year when it isn't this year) and that workout's name (its title, else its
 *    routine's name; no name → the day alone). It is the workout of the "Previous values" scope,
 *    because it IS the workout PREVIOUS comes from. Spoken "Previous is from 3 October, Push 1A".
 *  - Idea 2, "Same routine" / "Same folder" found nothing, but the exercise was done in another
 *    workout: R-637 (owner, 28 Nov 2026: "First time here can go ... date and then ... the name") —
 *    the SAME form, naming that other workout ("Previous: 3 Oct · Legs B"). Information only: its
 *    numbers never reach PREVIOUS, a hint or a tick.
 *  - Neither (never done, or "Any workout" with no history): no line.
 */
import { fromISO, tinyDateWithYear, todayISO } from '@/lib/date';
import { trimNum } from '@/lib/format';
import { weightUnitOf, type UnitSystem } from '@/lib/units';

import { setW } from '../components/setRowLayout';
import { distanceToUnit, fmtDuration, shownDistUnit, weightIsEach, type DistUnit, type LoadMode, type LogType } from '../engine/logTypes';
import type { DraftExercise, PrevSet } from '../store/activeWorkoutStore';
import { MONTH_NAMES } from './months';

/** The line and what a screen reader says for it. */
export interface SourceLine {
  text: string;
  spoken: string;
  /**
   * R-750 G5 (picture check, 1 Dec 2026): how many lines the card may draw before "…". The carried line ("Your Barbell
   * Bench Press · 24 Nov: 8, 8, 8, 8 reps") lost its "reps" on two lines, leaving numbers with no label; it may take 3.
   * Unset = 2 (the "Previous: ..." lines, R-637).
   */
  maxLines?: number;
}

/** "3 October", or "3 October 2025" when it isn't this year — the spoken day. PURE. */
export function spokenDay(iso: string, today: string = todayISO()): string {
  const d = fromISO(iso);
  const base = `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
  return iso.slice(0, 4) === today.slice(0, 4) ? base : `${base} ${iso.slice(0, 4)}`;
}

/** Idea 1: "Previous: 3 Oct · Push 1A" (no name: "Previous: 3 Oct"); null without a source. PURE. */
export function lastFromLine(from: DraftExercise['lastFrom'] | null | undefined, today: string = todayISO()): SourceLine | null {
  if (!from?.dateISO) return null;
  const name = from.name?.trim() || null;
  const day = tinyDateWithYear(from.dateISO, today);
  const said = spokenDay(from.dateISO, today);
  return name
    ? { text: `Previous: ${day} · ${name}`, spoken: `Previous is from ${said}, ${name}` }
    : { text: `Previous: ${day}`, spoken: `Previous is from ${said}` };
}

const NBSP = '\u00A0';
/** A workout name this long or shorter is kept whole on one line. */
export const NAME_KEEP_WHOLE = 16;

/** A last word this short ("B", "2", "Day") is never left alone on a line, however long the word before it. */
const SHORT_LAST_WORD = 3;

/**
 * The name's words held together: all of them when short, else the last two (so no word stands alone). R-637
 * review item 7 (30 Nov 2026): when the last two are too long to hold, a short last word ("Supercalifragilistic
 * B") still goes with the word before it; two long words ("Hypertrophy Specialization") may break between them,
 * since holding them would break a word in the middle.
 */
function glueName(name: string): string {
  if (name.length <= NAME_KEEP_WHOLE) return name.replace(/ /g, NBSP);
  const cut = name.lastIndexOf(' ');
  if (cut <= 0) return name;
  const tail = name.slice(name.lastIndexOf(' ', cut - 1) + 1);
  const last = name.slice(cut + 1);
  return tail.length <= NAME_KEEP_WHOLE || last.length <= SHORT_LAST_WORD ? `${name.slice(0, cut)}${NBSP}${last}` : name;
}

/**
 * R-637 G5 (b, feel review 30 Nov 2026): the line as drawn. Over two lines it split the workout's name ("Previous:
 * 22 Feb · Push" with "A" alone below). The day keeps its words and the "·" together, and the name keeps its words
 * together (a long name: at least its last two), with no-break spaces. So the line breaks only after "Previous:"
 * or after "·": "Previous: 22 Feb ·" / "Push A". `text` keeps plain spaces (it is what tests and other screens
 * read); only the card draws this. PURE.
 */
export function shownSourceText(text: string): string {
  const m = /^(Previous:) (.+?)(?: · (.+))?$/.exec(text);
  if (!m) return text;
  const day = m[2].replace(/ /g, NBSP);
  return m[3] == null ? `${m[1]} ${day}` : `${m[1]} ${day}${NBSP}· ${glueName(m[3])}`;
}

const repsWord = (n: number): string => `${n} ${n === 1 ? 'rep' : 'reps'}`;

/**
 * The best working set of a workout, in typed form (as PREVIOUS reads them), for the way the
 * exercise is logged: the heaviest weight (then most reps) on weight × reps and weighted moves;
 * the most reps on bodyweight; the least help (then most reps) on assisted; the longest time; the
 * longest distance (then the quicker time). null when there is no set worth naming. PURE.
 */
export function bestSetOf(sets: readonly PrevSet[], lt: LogType): PrevSet | null {
  const pos = (v: number | null | undefined): number => (v != null && Number.isFinite(v) && v > 0 ? v : 0);
  // How each type ranks two sets (a positive number = `a` is better).
  const better = (a: PrevSet, b: PrevSet): number => {
    switch (lt) {
      case 'reps':
        return pos(a.reps) - pos(b.reps) || a.weightKg - b.weightKg;
      case 'assisted':
        return b.weightKg - a.weightKg || pos(a.reps) - pos(b.reps);
      case 'time':
        return pos(a.durationSec) - pos(b.durationSec);
      case 'distance':
        return pos(a.distanceM) - pos(b.distanceM);
      case 'time_distance':
        return pos(a.distanceM) - pos(b.distanceM) || pos(b.durationSec) - pos(a.durationSec);
      default:
        return a.weightKg - b.weightKg || pos(a.reps) - pos(b.reps);
    }
  };
  const worth = (s: PrevSet): boolean => {
    if (lt === 'time') return pos(s.durationSec) > 0;
    if (lt === 'distance') return pos(s.distanceM) > 0;
    if (lt === 'time_distance') return pos(s.distanceM) > 0 || pos(s.durationSec) > 0;
    return pos(s.reps) > 0;
  };
  let best: PrevSet | null = null;
  for (const s of sets) {
    if (!worth(s)) continue;
    if (!best || better(s, best) > 0) best = s;
  }
  return best;
}

/**
 * One set in words, as the line says it: "100 kg × 5", "22.5 kg each × 8", "12 reps",
 * "+10 kg × 8", "8 reps with 20 kg assistance", "1:30", "2.4 km", "2.4 km in 12:00". Weights in
 * the member's unit (`units`); distances as the card shows them. null when it holds nothing. PURE.
 */
export function setInWords(p: PrevSet, lt: LogType, units: UnitSystem, mode: LoadMode = 'one', distUnit: DistUnit = 'km'): string | null {
  const unit = weightUnitOf(units);
  const w = (kg: number): string => `${setW(kg, units)} ${unit}`;
  const dist = (m: number): string => `${trimNum(distanceToUnit(m, distUnit))} ${shownDistUnit(distUnit)}`;
  const reps = p.reps > 0 ? p.reps : 0;
  switch (lt) {
    case 'reps':
    case 'weighted':
      if (reps === 0) return null;
      return p.weightKg > 0 ? `+${w(p.weightKg)} × ${reps}` : repsWord(reps);
    case 'assisted':
      if (reps === 0) return null;
      return p.weightKg > 0 ? `${repsWord(reps)} with ${w(p.weightKg)} assistance` : repsWord(reps);
    case 'time':
      return p.durationSec ? fmtDuration(p.durationSec) : null;
    case 'distance':
      return p.distanceM ? dist(p.distanceM) : null;
    case 'time_distance': {
      const d = p.distanceM ? dist(p.distanceM) : '';
      const t = p.durationSec ? fmtDuration(p.durationSec) : '';
      return d && t ? `${d} in ${t}` : d || t || null;
    }
    default:
      if (reps === 0) return null;
      return `${w(p.weightKg)}${weightIsEach(mode) ? ' each' : ''} × ${reps}`;
  }
}

/** `setInWords` with {w} (weight), {r} (reps) and {reps} ("8 reps") in place of the numbers, for the phone's native part. PURE. */
export function setWordsForm(lt: LogType, units: UnitSystem, mode: LoadMode = 'one'): { w: string | null; bare: string | null } {
  const unit = weightUnitOf(units);
  switch (lt) {
    case 'reps':
      return { w: null, bare: '{reps}' };
    case 'weighted':
      return { w: `+{w} ${unit} × {r}`, bare: '{reps}' };
    case 'assisted':
      return { w: `{reps} with {w} ${unit} assistance`, bare: '{reps}' };
    case 'weight_reps':
      return { w: `{w} ${unit}${weightIsEach(mode) ? ' each' : ''} × {r}`, bare: null };
    default:
      return { w: null, bare: null };
  }
}

/**
 * Idea 2 (R-637): done only in another workout — the same words as idea 1, naming that workout
 * ("Previous: 3 Oct · Legs B"; no name → "Previous: 3 Oct"). null when there is nothing to say. PURE.
 */
export function firstTimeLine(e: DraftExercise['elsewhere'] | null | undefined, today: string = todayISO()): SourceLine | null {
  if (!e?.dateISO) return null;
  return lastFromLine({ dateISO: e.dateISO, name: e.name ?? null }, today);
}

/**
 * The card's one line: idea 1 when it has a previous, else idea 2, else none. PURE.
 * R-727 (30 Nov 2026): a card new to the routine now has that other workout AS its previous, so idea 1
 * names it; idea 2 is left only for drafts saved before the update.
 */
export function cardSourceLine(
  ex: Pick<DraftExercise, 'previousSets' | 'lastFrom' | 'elsewhere' | 'logType' | 'loadMode' | 'distUnit' | 'startFrom'>,
  units: UnitSystem,
  today: string = todayISO(),
): SourceLine | null {
  if (ex.previousSets.length > 0) return lastFromLine(ex.lastFrom, today);
  return startFromLine(ex.startFrom, units, today) ?? firstTimeLine(ex.elsewhere, today);
}

/**
 * R-750 (F249): a card swapped in with "Use my <old move> numbers" names where its numbers came from:
 * "Your Bench Press · 26 Nov: 60 kg × 8, 8, 7" (sets at one weight share it; another weight starts a new group after
 * "; "). The weight only when `showKg` (a close variation); else the reps only: "Your Bench Press · 26 Nov: 8, 8, 7
 * reps". null when there is nothing to say. PURE.
 */
export function startFromLine(sf: DraftExercise['startFrom'] | null | undefined, units: UnitSystem, today: string = todayISO()): SourceLine | null {
  if (!sf?.dateISO || sf.raw.length === 0) return null;
  const sets = sf.raw.filter((p) => p.reps > 0);
  if (sets.length === 0) return null;
  let what: string;
  let said: string;
  const repsOnly = !sf.showKg || sets.every((p) => !(p.weightKg > 0));
  if (repsOnly) {
    const list = sets.map((p) => p.reps).join(', ');
    what = `${list} reps`;
    said = what;
  } else {
    // Runs of one weight: "100 kg × 5, 5; 70 kg × 8" (an assist: "8, 7 reps with 25 kg assistance").
    const runs: PrevSet[][] = [];
    for (const p of sets) {
      const last = runs[runs.length - 1];
      if (last && Math.abs(last[0].weightKg - p.weightKg) < 1e-6) last.push(p);
      else runs.push([p]);
    }
    const one = (run: PrevSet[]): string => {
      const head = setInWords({ ...run[0], reps: 1 }, sf.logType, units, sf.loadMode) ?? '';
      const reps = run.map((p) => p.reps).join(', ');
      if (sf.logType === 'assisted') return run[0].weightKg > 0 ? `${reps} reps with ${head.replace(/^1 rep with /, '')}` : `${reps} reps`;
      if (!(run[0].weightKg > 0)) return `${reps} reps`;
      return `${head.replace(/ × 1$/, '')} × ${reps}`;
    };
    what = runs.map(one).join('; ');
    said = what.replace(/ × /g, ' for ');
  }
  const day = tinyDateWithYear(sf.dateISO, today);
  return { text: `Your ${sf.name} · ${day}: ${what}`, spoken: `Your ${sf.name} from ${spokenDay(sf.dateISO, today)}: ${said}`, maxLines: 3 };
}

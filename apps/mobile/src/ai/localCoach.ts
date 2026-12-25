/**
 * NO-KEY FALLBACK COACH — deterministic intent parser for en/hi(latin)/hinglish.
 * Uses the exact same repos/services and returns the same card kinds as the
 * cloud tools, so the demo shines fully offline.
 */
import * as exerciseRepo from '@/db/repos/exerciseRepo';
import * as nutritionRepo from '@/db/repos/nutritionRepo';
import * as prRepo from '@/db/repos/prRepo';
import * as userRepo from '@/db/repos/userRepo';
import * as workoutRepo from '@/db/repos/workoutRepo';
import { addDays, todayISO } from '@/lib/date';
import { fmtInt, trimNum } from '@/lib/format';
import { displayUnits, liftedWords } from '@/lib/units';
import { getTodaysWorkoutWithTargets } from '@/tracker/services/coachTargets';
import { getExerciseOverview, overviewFacts } from '@/tracker/services/exerciseStats';
import { countWord } from '@/lib/words';
import { getRecentSessionDetailsWithVolume, getWeeklyVolumeKg } from '@/tracker/services/volumeService';
import { targetLine } from '@/tracker/engine/progression';
import * as routineRepo from '@/tracker/db/routineRepo';
import { getMeaningfulPrs } from '@/tracker/services/records';
import type { Exercise, NutritionDay } from '@/types/models';

import {
  buildWorkoutLoggedCard,
  logWorkoutCore,
  nutritionSnapshot,
  skippedNote,
  summarizeWorkoutRange,
  type LoggedWorkout,
  type WorkoutExerciseInput,
} from '@/ai/tools';
import type { CoachCard } from '@/ai/types';
import { UNIT_WORD, cdeltaNum, cunit, cvol, cw, cwTight, typedToKg } from '@/ai/unitText';

export interface LocalReply {
  text: string;
  cards: CoachCard[];
}

type Flavour = 'en' | 'hin';

function pick(f: Flavour, en: string, hin: string): string {
  return f === 'hin' ? hin : en;
}

function detectFlavour(raw: string): Flavour {
  if (/[ऀ-ॿ]/.test(raw)) return 'hin';
  const hin =
    /\b(aaj|kal|kya|hai|hain|kitna|kitni|kiya|kiye|kari|karna|karu|karun|khaya|khayi|khaye|mera|meri|nahi|bacha|bachi|baaki|baki|wala|kaisa|kaise|hua|gaya|gayi|aur|bhai|yaar|batao|bata|dikhao|dikha|wazan|vajan|abhi|thoda|zyada|maara|mara|lagaya)\b/i;
  return hin.test(raw) ? 'hin' : 'en';
}

// ------------------------------------------------------------ workout parse

interface ParsedSet {
  weightKg: number;
  reps: number;
}

const NUM = '\\d+(?:\\.\\d+)?';
const REP_LIST =
  '\\d{1,2}(?:\\s*reps?)?(?:\\s*(?:,|and|aur|then|phir|&|\\s)\\s*\\d{1,2}(?:\\s*reps?)?)*';

// Alternatives (tried in order at each position):
//  B  "3 sets of 10 at 60 kg"
//  B2 "3x10 @ 60" / "3 x 10 at 60kg"
//  A  "80x8" / "80 kg x 8"
//  C  "80 kg for 8, 7 and 6" / "80 kg 8 8 8" / "80 kg ke 8 8"
//  D  "80 for 8, 7 and 6" (no kg, explicit 'for')
// v0.27.0: the unit word may also be "lb"/"lbs"/"pound(s)". An explicit word wins whatever
// the setting; a bare number is read in the member's unit (typedToKg) and stored as kg.
const SET_EXPR = new RegExp(
  `(?<bcount>\\d{1,2})\\s*sets?\\s*(?:of|x)?\\s*(?<breps>\\d{1,2})\\s*(?:reps?)?\\s*(?:at|@|with|pe|par|me|mein)\\s*(?<bweight>${NUM})\\s*(?<bunit>${UNIT_WORD})?` +
    '|' +
    `(?<ccount>\\d{1,2})\\s*x\\s*(?<creps>\\d{1,2})\\s*(?:reps?)?\\s*(?:@|at)\\s*(?<cweight>${NUM})\\s*(?<cunit>${UNIT_WORD})?` +
    '|' +
    `(?<aweight>${NUM})\\s*(?<aunit>${UNIT_WORD})?\\s*x\\s*(?<areps>\\d{1,2})\\b` +
    '|' +
    `(?<lweight>${NUM})\\s*(?<lunit>${UNIT_WORD})\\b[\\s,]*(?:ke liye|ke|for|me|mein|par|pe|:)?\\s*(?<lreps>${REP_LIST})` +
    '|' +
    `(?<dweight>${NUM})\\s*(?:ke liye|for)\\s+(?<dreps>${REP_LIST})`,
  'gi',
);

const NAME_FILLERS = new Set([
  'i', 'did', 'do', 'just', 'me', 'my', 'maine', 'mene', 'ne', 'aaj', 'today', 'kal',
  'yesterday', 'log', 'logged', 'karo', 'add', 'kiya', 'kiye', 'kia', 'kar', 'kari', 'the',
  'a', 'an', 'then', 'phir', 'fir', 'aur', 'and', 'also', 'plus', 'uske', 'baad', 'with',
  'at', 'of', 'ka', 'ki', 'ke', 'set', 'sets', 'rep', 'reps', 'for', 'x', 'session',
  'workout', 'done', 'complete', 'completed', 'finished', 'maara', 'mara', 'maare',
  'lagaya', 'lagaye', 'hai', 'tha', 'par', 'pe', 'abhi', 'it', 'was', 'were', 'is', 'on',
]);

function cleanExerciseName(raw: string): string {
  const words = raw
    .toLowerCase()
    .replace(/[^a-z\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !NAME_FILLERS.has(w));
  return words.join(' ').trim();
}

export function parseWorkout(input: string): WorkoutExerciseInput[] {
  const text = input.replace(/×/g, 'x');
  const out: WorkoutExerciseInput[] = [];
  let cursor = 0;
  SET_EXPR.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = SET_EXPR.exec(text))) {
    const g = m.groups ?? {};
    const nameRaw = text.slice(cursor, m.index);
    cursor = SET_EXPR.lastIndex;

    const sets: ParsedSet[] = [];
    if (g.bcount) {
      const count = parseInt(g.bcount, 10);
      const reps = parseInt(g.breps, 10);
      const weightKg = typedToKg(parseFloat(g.bweight), g.bunit);
      for (let i = 0; i < Math.min(count, 10); i++) sets.push({ weightKg, reps });
    } else if (g.ccount) {
      const count = parseInt(g.ccount, 10);
      const reps = parseInt(g.creps, 10);
      const weightKg = typedToKg(parseFloat(g.cweight), g.cunit);
      for (let i = 0; i < Math.min(count, 10); i++) sets.push({ weightKg, reps });
    } else if (g.aweight) {
      sets.push({ weightKg: typedToKg(parseFloat(g.aweight), g.aunit), reps: parseInt(g.areps, 10) });
    } else {
      const weightKg = typedToKg(parseFloat(g.lweight ?? g.dweight ?? ''), g.lunit);
      const repList = (g.lreps ?? g.dreps ?? '').match(/\d{1,2}/g) ?? [];
      for (const r of repList) sets.push({ weightKg, reps: parseInt(r, 10) });
    }

    const valid = sets.filter(
      (s) =>
        Number.isFinite(s.weightKg) && s.weightKg > 0 && s.weightKg <= 500 &&
        Number.isFinite(s.reps) && s.reps >= 1 && s.reps <= 50,
    );
    if (!valid.length) continue;

    const name = cleanExerciseName(nameRaw);
    if (name) out.push({ name, sets: valid });
    else if (out.length) out[out.length - 1].sets.push(...valid);
  }
  return out.filter((e) => e.sets.length > 0);
}

// --------------------------------------------------------------- food parse

interface FoodItem {
  label: string;
  aliases: string[];
  kcal: number;
  p: number;
  c: number;
  f: number;
  serving: string;
}

const FOOD_DB: FoodItem[] = [
  { label: 'Roti', aliases: ['roti', 'chapati', 'chapatti', 'phulka', 'fulka'], kcal: 100, p: 3, c: 18, f: 2, serving: '1 roti' },
  { label: 'Tandoori Roti', aliases: ['tandoori roti'], kcal: 120, p: 4, c: 24, f: 1, serving: '1 roti' },
  { label: 'Naan', aliases: ['naan', 'butter naan'], kcal: 280, p: 7, c: 45, f: 7, serving: '1 naan' },
  { label: 'Plain Paratha', aliases: ['paratha', 'parantha'], kcal: 210, p: 4, c: 26, f: 10, serving: '1 paratha' },
  { label: 'Aloo Paratha', aliases: ['aloo paratha', 'aloo parantha'], kcal: 290, p: 5, c: 40, f: 12, serving: '1 paratha' },
  { label: 'Steamed Rice', aliases: ['rice', 'chawal', 'white rice', 'steamed rice'], kcal: 200, p: 4, c: 45, f: 1, serving: '1 bowl' },
  { label: 'Jeera Rice', aliases: ['jeera rice'], kcal: 250, p: 5, c: 45, f: 6, serving: '1 bowl' },
  { label: 'Dal', aliases: ['dal', 'daal', 'dal tadka', 'dal fry', 'moong dal', 'arhar dal', 'toor dal'], kcal: 150, p: 9, c: 20, f: 3, serving: '1 katori' },
  { label: 'Dal Makhani', aliases: ['dal makhani'], kcal: 280, p: 11, c: 25, f: 15, serving: '1 katori' },
  { label: 'Paneer Bhurji', aliases: ['paneer bhurji'], kcal: 290, p: 14, c: 6, f: 22, serving: '1 plate' },
  { label: 'Paneer Tikka', aliases: ['paneer tikka'], kcal: 280, p: 20, c: 8, f: 18, serving: '150 g' },
  { label: 'Palak Paneer', aliases: ['palak paneer'], kcal: 280, p: 12, c: 10, f: 20, serving: '1 bowl' },
  { label: 'Paneer Butter Masala', aliases: ['paneer butter masala', 'shahi paneer', 'paneer makhani'], kcal: 360, p: 12, c: 14, f: 28, serving: '1 bowl' },
  { label: 'Paneer', aliases: ['paneer'], kcal: 265, p: 18, c: 4, f: 20, serving: '100 g' },
  { label: 'Butter Chicken', aliases: ['butter chicken', 'murgh makhani'], kcal: 430, p: 27, c: 10, f: 30, serving: '1 bowl' },
  { label: 'Chicken Curry', aliases: ['chicken curry', 'chicken masala', 'chicken'], kcal: 280, p: 26, c: 8, f: 15, serving: '1 bowl' },
  { label: 'Grilled Chicken', aliases: ['grilled chicken', 'chicken breast', 'grilled chicken breast'], kcal: 240, p: 45, c: 0, f: 5, serving: '150 g' },
  { label: 'Chicken Tikka', aliases: ['chicken tikka', 'tandoori chicken'], kcal: 230, p: 32, c: 4, f: 9, serving: '150 g' },
  { label: 'Chicken Biryani', aliases: ['chicken biryani', 'biryani'], kcal: 600, p: 28, c: 70, f: 22, serving: '1 plate' },
  { label: 'Veg Biryani', aliases: ['veg biryani', 'vegetable biryani'], kcal: 450, p: 10, c: 70, f: 14, serving: '1 plate' },
  { label: 'Fish Curry', aliases: ['fish curry', 'fish'], kcal: 250, p: 25, c: 6, f: 14, serving: '1 bowl' },
  { label: 'Boiled Egg', aliases: ['egg', 'anda', 'ande', 'boiled egg', 'eggs'], kcal: 70, p: 6, c: 1, f: 5, serving: '1 egg' },
  { label: 'Egg White', aliases: ['egg white', 'egg whites'], kcal: 17, p: 4, c: 0, f: 0, serving: '1 white' },
  { label: 'Omelette', aliases: ['omelette', 'omelet', 'anda bhurji', 'egg bhurji'], kcal: 180, p: 12, c: 2, f: 14, serving: '2-egg' },
  { label: 'Oats', aliases: ['oats', 'oatmeal', 'porridge', 'daliya'], kcal: 190, p: 7, c: 33, f: 4, serving: '1 bowl' },
  { label: 'Whey Protein', aliases: ['whey protein', 'whey', 'protein shake', 'protein scoop', 'scoop of whey'], kcal: 120, p: 24, c: 3, f: 2, serving: '1 scoop' },
  { label: 'Milk', aliases: ['milk', 'doodh', 'dudh'], kcal: 150, p: 8, c: 12, f: 8, serving: '1 glass' },
  { label: 'Curd', aliases: ['curd', 'dahi', 'yogurt', 'yoghurt'], kcal: 100, p: 5, c: 7, f: 5, serving: '1 katori' },
  { label: 'Greek Yogurt', aliases: ['greek yogurt', 'greek yoghurt'], kcal: 90, p: 10, c: 5, f: 3, serving: '100 g' },
  { label: 'Plain Dosa', aliases: ['dosa', 'plain dosa'], kcal: 170, p: 4, c: 28, f: 5, serving: '1 dosa' },
  { label: 'Masala Dosa', aliases: ['masala dosa'], kcal: 300, p: 6, c: 45, f: 11, serving: '1 dosa' },
  { label: 'Idli', aliases: ['idli', 'idly'], kcal: 60, p: 2, c: 12, f: 1, serving: '1 idli' },
  { label: 'Sambar', aliases: ['sambar', 'sambhar'], kcal: 130, p: 6, c: 20, f: 3, serving: '1 katori' },
  { label: 'Poha', aliases: ['poha'], kcal: 270, p: 6, c: 45, f: 8, serving: '1 plate' },
  { label: 'Upma', aliases: ['upma'], kcal: 250, p: 6, c: 40, f: 8, serving: '1 plate' },
  { label: 'Chole', aliases: ['chole', 'chana masala', 'chana', 'chickpeas'], kcal: 220, p: 10, c: 30, f: 7, serving: '1 katori' },
  { label: 'Rajma', aliases: ['rajma', 'kidney beans'], kcal: 210, p: 10, c: 30, f: 5, serving: '1 katori' },
  { label: 'Salad', aliases: ['salad', 'green salad'], kcal: 60, p: 2, c: 10, f: 1, serving: '1 bowl' },
  { label: 'Banana', aliases: ['banana', 'kela', 'kele'], kcal: 105, p: 1, c: 27, f: 0, serving: '1 banana' },
  { label: 'Apple', aliases: ['apple', 'seb'], kcal: 95, p: 1, c: 25, f: 0, serving: '1 apple' },
  { label: 'Peanut Butter', aliases: ['peanut butter', 'pb'], kcal: 95, p: 4, c: 3, f: 8, serving: '1 tbsp' },
  { label: 'Bread', aliases: ['bread', 'brown bread', 'toast', 'bread slice'], kcal: 75, p: 3, c: 13, f: 1, serving: '1 slice' },
  { label: 'Veg Sandwich', aliases: ['sandwich', 'veg sandwich'], kcal: 250, p: 8, c: 35, f: 9, serving: '1 sandwich' },
  { label: 'Paneer Sandwich', aliases: ['paneer sandwich'], kcal: 320, p: 14, c: 34, f: 14, serving: '1 sandwich' },
  { label: 'Maggi', aliases: ['maggi', 'instant noodles', 'noodles'], kcal: 350, p: 8, c: 50, f: 13, serving: '1 pack' },
  { label: 'Samosa', aliases: ['samosa', 'samose'], kcal: 260, p: 4, c: 28, f: 15, serving: '1 samosa' },
  { label: 'Veg Momos', aliases: ['momos', 'momo', 'veg momos'], kcal: 300, p: 9, c: 45, f: 8, serving: '6 pcs' },
  { label: 'Chicken Momos', aliases: ['chicken momos', 'chicken momo'], kcal: 330, p: 16, c: 42, f: 10, serving: '6 pcs' },
  { label: 'Banana Shake', aliases: ['banana shake', 'shake', 'milkshake'], kcal: 250, p: 8, c: 40, f: 7, serving: '1 glass' },
  { label: 'Soya Chunks', aliases: ['soya chunks', 'soya', 'soybean chunks'], kcal: 170, p: 26, c: 15, f: 1, serving: '50 g dry' },
  { label: 'Ghee', aliases: ['ghee'], kcal: 45, p: 0, c: 0, f: 5, serving: '1 tsp' },
];

const NUM_WORDS: Record<string, number> = {
  ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4,
  paanch: 5, panch: 5, five: 5, che: 6, cheh: 6, six: 6, saat: 7, seven: 7,
  aath: 8, eight: 8, nine: 9, nau: 9, ten: 10, das: 10, half: 0.5, adha: 0.5, aadha: 0.5,
};
const QTY_PATTERN = `\\d+(?:\\.\\d+)?|${Object.keys(NUM_WORDS).join('|')}`;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Aliases sorted longest-first so "butter chicken" wins over "chicken". */
const ALIAS_INDEX: { alias: string; item: FoodItem }[] = FOOD_DB.flatMap((item) =>
  item.aliases.map((alias) => ({ alias, item })),
).sort((a, b) => b.alias.length - a.alias.length);

interface FoodMatch {
  item: FoodItem;
  qty: number;
}

function parseFoods(t: string): FoodMatch[] {
  let text = ` ${t} `;
  const matches: FoodMatch[] = [];
  for (const { alias, item } of ALIAS_INDEX) {
    const re = new RegExp(`(?:(${QTY_PATTERN})\\s+)?\\b${escapeRegex(alias)}(?:es|s)?\\b`, 'i');
    const m = re.exec(text);
    if (!m) continue;
    const qtyRaw = m[1]?.toLowerCase();
    const qty = qtyRaw ? (NUM_WORDS[qtyRaw] ?? parseFloat(qtyRaw)) : 1;
    if (!Number.isFinite(qty) || qty <= 0 || qty > 20) continue;
    matches.push({ item, qty });
    text = text.slice(0, m.index) + ' '.repeat(m[0].length) + text.slice(m.index + m[0].length);
  }
  return matches;
}

// ------------------------------------------------------------------ intents

function isTodaysWorkout(t: string): boolean {
  if (/\blog\b/.test(t)) return false;
  return (
    t === 'next workout' || // the "Next workout" prompt sends its own label (R-1112)
    /(what|which|show).*(workout|training|exercise|lift)/.test(t) ||
    /\b(today'?s?|aaj)\b.*\b(workout|plan|training|session|exercises?)\b/.test(t) ||
    /\b(workout|plan|training)\b.*\b(today|aaj)\b/.test(t) ||
    /aaj\s+(kya|konsa|kaunsa)/.test(t) ||
    /kya\s+karna\s+hai/.test(t) ||
    /(push|pull|leg|legs|upper|lower)\s+day/.test(t) ||
    /what should i (lift|do|train)/.test(t) ||
    /how much should i lift/.test(t) ||
    /kitna\s+(uthau|uthau?n|uthana|lift)/.test(t)
  );
}

function isPrQuery(t: string): boolean {
  return /\b(prs?|personal records?|records|best lifts?|max lifts?|maxes)\b/.test(t);
}

function isNutritionQuery(t: string): boolean {
  if (!/(calorie|calories|kcal|protein|carb|fat|macro|nutrition|diet)/.test(t)) return false;
  if (/\b(ate|had|khaya|khayi|khaye|drank|piya|having|finished|liya)\b/.test(t)) return false;
  return /(how much|how many|kitna|kitni|remaining|left|baaki|baki|bacha|bachi|to go|today|aaj|so far|status|summary|check|\?)/.test(t);
}

function isRemainingQuery(t: string): boolean {
  return /(remaining|left|baaki|baki|bacha|bachi|to go)/.test(t);
}

function summaryDays(t: string): number | null {
  const week = /(week|weekly|hafta|hafte|saptah)/.test(t);
  const month = /(month|monthly|mahina|mahine|maheena|maheene)/.test(t);
  if (!week && !month) return null;
  const intent = /(summary|recap|report|review|kaisa|kesa|kaise|stats|overview|progress|how (was|did)|dikha|batao)/.test(t);
  if (!intent) return null;
  return month ? 30 : 7;
}

function isImprovement(t: string): boolean {
  return /(improve|improvement|improved|progress|stronger|strength badh|sudhar|behtar|better hua|kitna aage|gains)/.test(t);
}

/** Body weight in stored kg ("weight 82.5", "weight 180 lb" — a bare number in the member's unit). */
export function parseBodyWeight(t: string): number | null {
  if (!/(body\s*weight|weight|wazan|vajan)/.test(t)) return null;
  if (/(bench|squat|deadlift|press|curl|row|pulldown|pull|push|lift|set|rep|x\s*\d)/.test(t)) return null;
  const m = t.match(new RegExp(`(\\d{2,3}(?:\\.\\d+)?)\\s*(${UNIT_WORD})?`));
  if (!m) return null;
  const w = typedToKg(parseFloat(m[1]), m[2]);
  return w >= 25 && w <= 250 ? w : null;
}

function isLogWorkoutHint(t: string): boolean {
  return (
    /\blog\b.*\b(workout|session|exercise|lift|training)\b/.test(t) ||
    /\b(workout|training)\b.*\blog\b/.test(t) ||
    /\b(kiya|kiye|kari|maara|mara|lagaya|train kiya)\b/.test(t)
  );
}

function isLogMealHint(t: string): boolean {
  return (
    /\blog\b.*\b(meal|food|khana|lunch|dinner|breakfast)\b/.test(t) ||
    /\b(meal|food)\b.*\blog\b/.test(t) ||
    /(food photo|upload.*photo|photo.*meal)/.test(t)
  );
}

// ------------------------------------------------------------------ replies

async function todaysWorkoutReply(f: Flavour): Promise<LocalReply> {
  const tw = await getTodaysWorkoutWithTargets();
  const top = tw.targets
    // R-1154 (S8): suggestions off: the line names the sets and the range only.
    .filter((t) => !t.free || t.off)
    .slice(0, 3)
    .map((t) => `${t.exerciseName} ${targetLine(t)}`)
    .join(' · ');
  const text = pick(
    f,
    `${tw.headline}${top ? `\nKey lifts: ${top}. Full plan below 👇` : ''}`,
    `Aaj ${tw.dayName} hai! ${tw.headline}${top ? `\nMain lifts: ${top}. Pura plan neeche 👇` : ''}`,
  );
  return { text, cards: [{ kind: 'workout_plan', text: tw.headline, payload: tw }] };
}

async function logWorkoutReply(
  entries: WorkoutExerciseInput[],
  f: Flavour,
): Promise<LocalReply> {
  let logged: LoggedWorkout;
  try {
    logged = await logWorkoutCore(entries);
  } catch (e) {
    // Only timed / distance exercises were named: say where to log them.
    const msg = e instanceof Error ? e.message : '';
    if (msg.includes('logged by time or distance')) return { text: msg, cards: [] };
    throw e;
  }
  const card = buildWorkoutLoggedCard(logged);
  const names = logged.detail.exercises.map((e) => e.exercise.name).join(', ');
  const vol = cvol(logged.detail.totalVolumeKg);
  const prLine = logged.newPrs.length
    ? pick(
        f,
        ` 🏆 New record: ${logged.newPrs.map((p) => `${p.exerciseName} ${cwTight(p.value)}`).join(', ')}!`,
        ` 🏆 Naya record: ${logged.newPrs.map((p) => `${p.exerciseName} ${cwTight(p.value)}`).join(', ')}!`,
      )
    : '';
  const skipped = skippedNote(logged.skipped);
  const text = pick(
    f,
    `Logged: ${names} — ${vol} lifted. Solid work.${prLine}${skipped ? `\n${skipped}` : ''}`,
    `Log ho gaya: ${names} — ${vol} lifted. Badhiya kaam!${prLine}${skipped ? `\n${skipped}` : ''}`,
  );
  return { text, cards: card ? [card] : [] };
}

async function logMealReply(matches: FoodMatch[], f: Flavour): Promise<LocalReply> {
  const totals = matches.reduce(
    (acc, m) => ({
      kcal: acc.kcal + m.item.kcal * m.qty,
      p: acc.p + m.item.p * m.qty,
      c: acc.c + m.item.c * m.qty,
      f: acc.f + m.item.f * m.qty,
    }),
    { kcal: 0, p: 0, c: 0, f: 0 },
  );
  const description = matches
    .map((m) => `${m.qty !== 1 ? `${trimNum(m.qty)} ` : ''}${m.item.label}`)
    .join(' + ');
  const meal = await nutritionRepo.logMeal({
    dateISO: todayISO(),
    description,
    calories: Math.round(totals.kcal),
    proteinG: Math.round(totals.p),
    carbsG: Math.round(totals.c),
    fatG: Math.round(totals.f),
    source: 'text',
  });
  const snap = await nutritionSnapshot(meal.dateISO);
  const text = pick(
    f,
    `Logged: ${description} ≈ ${fmtInt(meal.calories)} kcal, ${Math.round(meal.proteinG)}g protein. You're ${snap.remaining.proteinG}g away from your protein goal with ${fmtInt(snap.remaining.calories)} kcal left today.`,
    `Log kar diya: ${description} ≈ ${fmtInt(meal.calories)} kcal, ${Math.round(meal.proteinG)}g protein. Protein goal se sirf ${snap.remaining.proteinG}g door ho — ${fmtInt(snap.remaining.calories)} kcal aur bache hain aaj.`,
  );
  return {
    text,
    cards: [
      {
        kind: 'meal_logged',
        text: `${meal.description} — ${fmtInt(meal.calories)} kcal · ${Math.round(meal.proteinG)}g protein`,
        payload: meal,
      },
    ],
  };
}

async function nutritionReply(t: string, f: Flavour): Promise<LocalReply> {
  const snap = await nutritionSnapshot(todayISO());
  const d = snap.day;
  const card: CoachCard = {
    kind: 'nutrition_summary',
    text: `${fmtInt(d.calories)} / ${fmtInt(snap.targets.calories)} kcal · ${Math.round(d.proteinG)} / ${snap.targets.proteinG}g protein`,
    payload: snap,
  };
  if (isRemainingQuery(t)) {
    const text = pick(
      f,
      `You have ${fmtInt(snap.remaining.calories)} kcal and ${snap.remaining.proteinG}g protein left today (${fmtInt(d.calories)} kcal, ${Math.round(d.proteinG)}g protein down so far).`,
      `Aaj abhi ${fmtInt(snap.remaining.calories)} kcal aur ${snap.remaining.proteinG}g protein bacha hai (${fmtInt(d.calories)} kcal, ${Math.round(d.proteinG)}g protein ho chuka hai).`,
    );
    return { text, cards: [card] };
  }
  const text = pick(
    f,
    `So far today: ${fmtInt(d.calories)} kcal · ${Math.round(d.proteinG)}g protein · ${Math.round(d.carbsG)}g carbs · ${Math.round(d.fatG)}g fat across ${d.mealCount} meal${d.mealCount === 1 ? '' : 's'}. ${snap.remaining.proteinG}g protein to go — keep it coming.`,
    `Aaj ab tak: ${fmtInt(d.calories)} kcal · ${Math.round(d.proteinG)}g protein · ${Math.round(d.carbsG)}g carbs · ${Math.round(d.fatG)}g fat (${d.mealCount} meal). Protein target ke liye ${snap.remaining.proteinG}g aur chahiye.`,
  );
  return { text, cards: [card] };
}

async function summaryReply(days: number, f: Flavour): Promise<LocalReply> {
  const to = todayISO();
  const from = addDays(to, -(days - 1));
  const w = await summarizeWorkoutRange(from, to);
  const nutrition = await nutritionRepo.getNutritionRange(from, to);
  const logged = nutrition.filter((d: NutritionDay) => d.mealCount > 0);
  const avgKcal = logged.length
    ? Math.round(logged.reduce((n: number, d: NutritionDay) => n + d.calories, 0) / logged.length)
    : 0;
  const avgP = logged.length
    ? Math.round(logged.reduce((n: number, d: NutritionDay) => n + d.proteinG, 0) / logged.length)
    : 0;
  const label = days >= 30 ? pick(f, 'Last 30 days', 'Pichle 30 din') : pick(f, 'This week', 'Is hafte');
  const topName = w.topExercises[0]?.name;
  const text = pick(
    f,
    `${label}: ${countWord(w.sessions, 'workout')}, ${cvol(w.totalVolumeKg)} lifted${topName ? ` (biggest mover: ${topName})` : ''}. Nutrition averaged ${fmtInt(avgKcal)} kcal & ${avgP}g protein/day.`,
    `${label}: ${countWord(w.sessions, 'workout')}, ${cvol(w.totalVolumeKg)} lifted${topName ? ` (sabse zyada: ${topName})` : ''}. Nutrition average ${fmtInt(avgKcal)} kcal aur ${avgP}g protein/din raha.`,
  );
  const rows = [
    { label: 'Workouts', value: `${w.sessions}` },
    { label: liftedWords(displayUnits(), true), value: cvol(w.totalVolumeKg) },
    ...w.topExercises.slice(0, 3).map((e) => ({
      label: e.name,
      value: `${cvol(e.volumeKg)} · ${countWord(e.sets, 'set')}`,
    })),
    { label: 'Avg calories', value: `${fmtInt(avgKcal)} kcal/day` },
    { label: 'Avg protein', value: `${avgP} g/day` },
  ];
  return { text, cards: [{ kind: 'stats', text: `${label} summary`, payload: rows }] };
}

async function prReply(f: Flavour): Promise<LocalReply> {
  const prs = await getMeaningfulPrs(); // no "Plank 0 kg" or negative assisted records
  if (!prs.length) {
    return {
      text: pick(
        f,
        'No records yet — log a few workouts and we will start tracking them.',
        'Abhi tak koi record nahi hai — kuch workouts log karo, phir track karte hain.',
      ),
      cards: [],
    };
  }
  const top = prs
    .slice(0, 3)
    .map((p) => `${p.exerciseName} ${cwTight(p.value)}`)
    .join(', ');
  const text = pick(
    f,
    `You have ${countWord(prs.length, 'record')}. Latest highlights: ${top}. Full list below 👇`,
    `Tumhare ${prs.length} records hain. Latest: ${top}. Puri list neeche 👇`,
  );
  return {
    text,
    cards: [{ kind: 'pr_list', text: `${prs.length} personal records`, payload: prs }],
  };
}

async function improvementReply(f: Flavour): Promise<LocalReply> {
  const today = todayISO();
  const weekly = await getWeeklyVolumeKg(8);
  const half = Math.floor(weekly.length / 2);
  const older = weekly.slice(0, half).reduce((n, p) => n + p.volumeKg, 0);
  const recent = weekly.slice(half).reduce((n, p) => n + p.volumeKg, 0);
  const volDelta = older > 0 ? Math.round(((recent - older) / older) * 100) : 0;

  const prs = await getMeaningfulPrs(); // no "Plank 0 kg" or negative assisted records
  const cutoff = addDays(today, -30);
  const recentPrs = prs.filter((p) => p.dateISO >= cutoff);

  const bw = await userRepo.getBodyWeightHistory(90);
  const bwDelta = bw.length >= 2 ? cdeltaNum(bw[bw.length - 1].weightKg - bw[0].weightKg) : null;

  const parts: string[] = [];
  parts.push(
    pick(
      f,
      `${liftedWords(displayUnits(), true)} is ${volDelta >= 0 ? 'up' : 'down'} ${Math.abs(volDelta)}% over the last month vs the month before`,
      `${liftedWords(displayUnits(), true)} pichle mahine se ${Math.abs(volDelta)}% ${volDelta >= 0 ? 'upar' : 'neeche'} hai`,
    ),
  );
  parts.push(
    pick(
      f,
      `${countWord(recentPrs.length, 'record')} in the last 30 days`,
      `pichle 30 din me ${recentPrs.length} record`,
    ),
  );
  if (bwDelta !== null) {
    parts.push(
      pick(
        f,
        `body weight ${bwDelta >= 0 ? '+' : ''}${bwDelta} ${cunit()} over ~3 months`,
        `body weight ~3 mahine me ${bwDelta >= 0 ? '+' : ''}${bwDelta} ${cunit()}`,
      ),
    );
  }
  const text = pick(
    f,
    `Solid trajectory: ${parts.join(' · ')}. That's progressive overload doing its job.`,
    `Kaafi accha improve kiya hai: ${parts.join(' · ')}. Progressive overload kaam kar raha hai 💪`,
  );
  const rows = [
    { label: `${liftedWords(displayUnits(), true)}, last 4 weeks vs the 4 before`, value: `${volDelta >= 0 ? '+' : ''}${volDelta}%` },
    { label: 'Records in the last 30 days', value: `${recentPrs.length}` },
    ...(bwDelta !== null
      ? [{ label: 'Body weight (90d)', value: `${bwDelta >= 0 ? '+' : ''}${bwDelta} ${cunit()}` }]
      : []),
  ];
  return { text, cards: [{ kind: 'stats', text: 'Progress check', payload: rows }] };
}

async function bodyWeightReply(weightKg: number, f: Flavour): Promise<LocalReply> {
  const entry = await userRepo.logBodyWeight(todayISO(), weightKg);
  const history = await userRepo.getBodyWeightHistory(60);
  const prev = history.filter((h) => h.dateISO < entry.dateISO).pop();
  const deltaLine = prev
    ? (() => {
        const d = cdeltaNum(entry.weightKg - prev.weightKg);
        if (d === 0) return pick(f, 'Steady since last check-in.', 'Pichli baar jitna hi hai.');
        return pick(
          f,
          `${d > 0 ? 'Up' : 'Down'} ${Math.abs(d)} ${cunit()} since ${prev.dateISO}.`,
          `${prev.dateISO} se ${Math.abs(d)} ${cunit()} ${d > 0 ? 'zyada' : 'kam'}.`,
        );
      })()
    : '';
  const text = pick(
    f,
    `Body weight logged: ${cw(entry.weightKg)}. ${deltaLine}`.trim(),
    `Weight log ho gaya: ${cw(entry.weightKg)}. ${deltaLine}`.trim(),
  );
  return { text, cards: [] };
}

function workoutGuidance(f: Flavour): LocalReply {
  if (cunit() === 'lb') {
    return {
      text: pick(
        f,
        'Tell me what you lifted and I will log it — e.g. "Bench press 185 lb for 8, 7 and 6" or "squat 3 sets of 10 at 225".',
        'Batao kya uthaya, main log kar dunga — jaise "Bench press 185 lb 8, 7 aur 6 reps" ya "squat 225 lb 3 sets of 10".',
      ),
      cards: [],
    };
  }
  return {
    text: pick(
      f,
      'Tell me what you lifted and I will log it — e.g. "Bench press 80 kg for 8, 7 and 6" or "squat 3 sets of 10 at 100".',
      'Batao kya uthaya, main log kar dunga — jaise "Bench press 80 kg 8, 7 aur 6 reps" ya "squat 100 kg 3 sets of 10".',
    ),
    cards: [],
  };
}

function mealGuidance(f: Flavour): LocalReply {
  return {
    text: pick(
      f,
      'Tell me what you ate and I will estimate the macros — e.g. "2 rotis, dal and butter chicken". (Photo estimation needs a cloud AI key in Settings.)',
      'Batao kya khaya, main macros estimate kar dunga — jaise "2 roti, dal aur butter chicken". (Photo se estimate ke liye Settings me AI key chahiye.)',
    ),
    cards: [],
  };
}

// ------------------------------------------------------- muscles-trained query

/** True when a set expression is present even if no exercise name was parsed. */
function hasSetExpression(t: string): boolean {
  SET_EXPR.lastIndex = 0; // shared /g/ regex — reset before and after .test
  const hit = SET_EXPR.test(t);
  SET_EXPR.lastIndex = 0;
  return hit;
}

function isMusclesTrained(t: string): boolean {
  return (
    /\b(muscles?|muscle groups?|body ?parts?)\b/.test(t) &&
    /(today|aaj|train|trained|training|work|worked|hit|kiya|kiye|maara|mara)\b/.test(t)
  );
}

async function musclesTrainedReply(f: Flavour): Promise<LocalReply> {
  const today = todayISO();
  const sessions = await workoutRepo.getSessionsBetween(today, today);
  const muscles: string[] = [];
  for (const s of sessions) {
    const detail = await workoutRepo.getSessionDetail(s.id);
    if (!detail) continue;
    for (const e of detail.exercises) {
      if (!muscles.includes(e.exercise.muscleGroup)) muscles.push(e.exercise.muscleGroup);
    }
  }
  if (muscles.length === 0) {
    return {
      text: pick(
        f,
        "Nothing logged yet today — rest so far. Tell me when you lift and I'll track the muscles worked.",
        'Aaj abhi tak kuch log nahi hua — rest chal raha hai. Jab lift karo bata dena, main muscles track kar dunga.',
      ),
      cards: [],
    };
  }
  const list = muscles.join(', ');
  return {
    text: pick(f, `Today you've trained: ${list}.`, `Aaj aapne train kiya: ${list}.`),
    cards: [],
  };
}

// ------------------------------------------------- parity intents (read-only)

/** "what routines do I have", "my split", "my program" — but not a log request. */
function isRoutinesQuery(t: string): boolean {
  if (/\blog\b/.test(t)) return false;
  return /\b(routines?|my split|workout split|my program|my programme)\b/.test(t);
}

async function routinesReply(f: Flavour): Promise<LocalReply> {
  // C3-10: every folder's routines, as the Routines screen lists them.
  const routines = await routineRepo.listAllRoutines();
  if (!routines.length) {
    return {
      text: pick(
        f,
        "You don't have any saved routines yet. Create one from the Workout tab → Routines.",
        'Abhi koi saved routine nahi hai. Workout tab → Routines se ek bana lo.',
      ),
      cards: [],
    };
  }
  const lines = routines
    .map(
      (r) =>
        `${r.name} (${r.dayType}) — ${r.exercises.length} exercise${r.exercises.length === 1 ? '' : 's'}`,
    )
    .join('\n');
  const text = pick(
    f,
    `You have ${routines.length} routine${routines.length === 1 ? '' : 's'}:\n${lines}`,
    `Tumhare ${routines.length} routine hain:\n${lines}`,
  );
  const rows = routines.map((r) => ({
    label: r.name,
    value: `${r.dayType} · ${r.exercises.length} ex`,
  }));
  return { text, cards: [{ kind: 'stats', text: 'Your routines', payload: rows }] };
}

/** "what's my streak", "consistency" — not a log request. */
function isStreakQuery(t: string): boolean {
  if (/\blog\b/.test(t)) return false;
  return /\b(streak|consistency)\b/.test(t);
}

async function streakReply(f: Flavour): Promise<LocalReply> {
  const days = await workoutRepo.getStreakDays(todayISO());
  const text =
    days > 0
      ? pick(
          f,
          `You're on a ${days}-day training streak. Keep it alive 🔥`,
          `${days}-din ka training streak chal raha hai. Isko banaye rakho 🔥`,
        )
      : pick(
          f,
          'No active streak right now — log a workout today to start one.',
          'Abhi koi active streak nahi — aaj ek workout log karke shuru karo.',
        );
  return { text, cards: [] };
}

/** "how did my last workout go", "pichla workout" — not a log or a range summary. */
function isLastWorkoutQuery(t: string): boolean {
  if (/\blog\b/.test(t)) return false;
  // "last WEEK of training" etc. is a range summary — leave it to summaryDays.
  if (/\b(week|weekly|hafta|hafte|month|monthly|mahina|mahine)\b/.test(t)) return false;
  return /\b(last|previous|recent|pichla|pichle)\b[\s\w]*\b(workout|session|training|lift|gym)\b/.test(
    t,
  );
}

async function lastWorkoutReply(f: Flavour): Promise<LocalReply> {
  const recent = await getRecentSessionDetailsWithVolume(1);
  const s = recent[0];
  if (!s) {
    return {
      text: pick(f, 'No workouts logged yet.', 'Abhi tak koi workout log nahi hua.'),
      cards: [],
    };
  }
  const names = s.exercises.map((e) => e.exercise.name).join(', ');
  const setCount = s.exercises.reduce(
    (n, e) => n + e.sets.filter((x) => !x.isWarmup).length,
    0,
  );
  const text = pick(
    f,
    `Your previous workout (${s.dateISO}, ${s.dayType}): ${countWord(s.exercises.length, 'exercise')}, ${countWord(setCount, 'set')}, ${cvol(s.totalVolumeKg)} lifted — ${names}.`,
    `Pichla workout (${s.dateISO}, ${s.dayType}): ${countWord(s.exercises.length, 'exercise')}, ${countWord(setCount, 'set')}, ${cvol(s.totalVolumeKg)} lifted — ${names}.`,
  );
  return {
    text,
    cards: [
      {
        kind: 'workout_logged',
        text: `${s.dayType} · ${cvol(s.totalVolumeKg)}`,
        payload: { ...s, newPrs: [] },
      },
    ],
  };
}

/**
 * Find one exercise clearly named in the message. Conservative on purpose:
 * only names/aliases ≥4 chars matched at word boundaries, longest wins — so a
 * generic progress question doesn't false-match a short substring ("row").
 */
async function matchExerciseInMessage(raw: string): Promise<Exercise | null> {
  const msg = raw.toLowerCase();
  const all = await exerciseRepo.getAllExercises();
  let best: { ex: Exercise; len: number } | null = null;
  for (const ex of all) {
    const candidates = [ex.name, ...ex.aliases]
      .map((s) => s.toLowerCase().trim())
      .filter((s) => s.length >= 4);
    for (const c of candidates) {
      const re = new RegExp(`(?:^|[^a-z])${escapeRegex(c)}(?:[^a-z]|$)`);
      if (re.test(msg) && (!best || c.length > best.len)) best = { ex, len: c.length };
    }
  }
  return best?.ex ?? null;
}

async function exerciseProgressReply(ex: Exercise, f: Flavour): Promise<LocalReply> {
  // Phase 2: timed, distance, bodyweight-reps and assisted exercises answer with their own
  // numbers (longest hold, best pace, most reps, least help) — never "0kg × 0".
  const overview = await getExerciseOverview(ex.id).catch(() => null);
  if (overview && !overview.weightStats) {
    if (overview.history.length === 0) {
      return {
        text: pick(
          f,
          `No logged sets for ${ex.name} yet — log a few and I'll track your progress.`,
          `${ex.name} ke abhi koi set log nahi — kuch log karo, phir progress track karte hain.`,
        ),
        cards: [],
      };
    }
    const shown = overviewFacts(overview);
    const facts = shown.map((t) => `${t.label.toLowerCase()} ${t.value}`).join(', ');
    return {
      text: pick(f, `${ex.name}: ${facts}.`, `${ex.name}: ${facts}.`),
      cards: [{ kind: 'stats', text: ex.name, payload: shown.map((t) => ({ label: t.label, value: t.value })) }],
    };
  }
  // No fallback to the frozen weight × reps stats: they'd disagree with every screen.
  const stats = overview?.weightStats ?? null;
  if (!stats || !stats.sessionsCount || stats.progress.length === 0) {
    return {
      text: pick(
        f,
        `No logged sets for ${ex.name} yet — log a few and I'll track your progress.`,
        `${ex.name} ke abhi koi set log nahi — kuch log karo, phir progress track karte hain.`,
      ),
      cards: [],
    };
  }
  const first = stats.progress[0];
  const last = stats.progress[stats.progress.length - 1];
  const e1rmDelta = cdeltaNum(last.e1rmKg - first.e1rmKg);
  const e1rmNow = Math.round(last.e1rmKg * 10) / 10;
  const tight = cunit() === 'kg' ? 'kg' : ' lb';
  const best = stats.bestSet
    ? `${cwTight(stats.bestSet.weightKg)} × ${stats.bestSet.reps}`
    : '—';
  const dir =
    e1rmDelta > 0
      ? pick(f, 'up', 'upar')
      : e1rmDelta < 0
        ? pick(f, 'down', 'neeche')
        : pick(f, 'flat', 'same');
  const text = pick(
    f,
    `${ex.name}: best set ${best}, estimated 1-rep max ${cwTight(e1rmNow)} — ${dir} ${Math.abs(e1rmDelta)}${tight} over your last ${countWord(stats.progress.length, 'workout')}.`,
    `${ex.name}: best set ${best}, estimated 1-rep max ${cwTight(e1rmNow)} — pichle ${stats.progress.length} workouts me ${Math.abs(e1rmDelta)}${tight} ${dir}.`,
  );
  const rows = [
    { label: pick(f, 'Best set', 'Best set'), value: best },
    { label: 'Estimated 1-rep max', value: cw(e1rmNow) },
    { label: pick(f, 'Change', 'Badlav'), value: `${e1rmDelta >= 0 ? '+' : ''}${e1rmDelta} ${cunit()}` },
    { label: pick(f, 'Workouts', 'Workouts'), value: `${stats.sessionsCount}` },
  ];
  return { text, cards: [{ kind: 'stats', text: `${ex.name} progress`, payload: rows }] };
}

// -------------------------------------------------------------------- main

/**
 * Deterministic local coach. Returns null when no intent matches — the
 * orchestrator then sends a generic help reply.
 */
export async function localCoachReply(text: string): Promise<LocalReply | null> {
  const raw = text.trim();
  if (!raw) return null;
  const t = raw.toLowerCase().replace(/\s+/g, ' ');
  const f = detectFlavour(raw);

  if (isTodaysWorkout(t)) return todaysWorkoutReply(f);
  if (isRoutinesQuery(t)) return routinesReply(f);
  if (isLastWorkoutQuery(t)) return lastWorkoutReply(f);
  if (isStreakQuery(t)) return streakReply(f);
  // Before isLogWorkoutHint so Hinglish "kaunse muscles kiye aaj" isn't hijacked
  // into workout-logging guidance by the "kiye" verb.
  if (isMusclesTrained(t)) return musclesTrainedReply(f);
  if (isPrQuery(t)) return prReply(f);
  if (isNutritionQuery(t)) return nutritionReply(t, f);

  const days = summaryDays(t);
  if (days !== null) return summaryReply(days, f);

  // Progress question: if a specific lift is named ("am I progressing on bench?"),
  // answer for THAT exercise; otherwise fall back to the global trend.
  if (isImprovement(t)) {
    const named = await matchExerciseInMessage(raw);
    return named ? exerciseProgressReply(named, f) : improvementReply(f);
  }

  const bodyWeight = parseBodyWeight(t);
  if (bodyWeight !== null) return bodyWeightReply(bodyWeight, f);

  // A QUESTION that merely contains a set expression ("should I bench 80 kg for 8?",
  // "kya main 80 kg x 8 karu?") must NOT be logged — parseWorkout would coin a junk
  // exercise ("should bench") + fake sets in the offline source of truth. Route
  // interrogatives to guidance instead of writing.
  const isQuestion = /\?\s*$/.test(raw) || /\b(should|shall|can i|could|would|kya|karu|karun|karoon)\b/.test(t);
  const workout = isQuestion ? [] : parseWorkout(t);
  if (workout.length) return logWorkoutReply(workout, f);

  // A set expression with no exercise name ("3 sets of 10 at 60") parses to no
  // sets — guide instead of falling through to the generic help reply.
  if (hasSetExpression(t) || isLogWorkoutHint(t)) return workoutGuidance(f);

  const foods = parseFoods(t);
  const eatVerb = /\b(ate|had|eat|eaten|having|khaya|khayi|khaye|kha liya|breakfast|lunch|dinner|snack|meal|log)\b/.test(t);
  const question = /(how|what|kitna|kitni|kya\b|kab|should|\?)/.test(t);
  if (foods.length && (eatVerb || !question)) return logMealReply(foods, f);

  if (isLogMealHint(t)) return mealGuidance(f);

  return null;
}

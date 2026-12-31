/**
 * Every word a member reads about the gym leaderboard (R-133), in one pure place so a test can hold
 * them to the member-words rules: plain English for a gym member on a phone, never "volume",
 * "session", "PR" or "sync". The numbers' shapes live in leaderboard.ts.
 */
import { groupInt } from '@/lib/numberFormat';
import { fmtVol, kgToShown, weightUnitOf, type UnitSystem } from '@/lib/units';

import type { BoardChallenge, BoardMeasure } from './leaderboard';

export const BOARD_WORDS = {
  title: 'Leaderboard · last 30 days',
  tabWorkouts: 'Workouts',
  empty: 'No workouts logged yet. Yours will show here after your next one.',
  notListed: 'You are not on the list yet. Log a workout to join.',
  kgNote:
    'Your number here counts the weight on the bar, dumbbells or machine. Pull-ups and dips count only the weight you add. Assisted pull-ups and dips count 0.',
  kgEmpty: 'Nobody has logged a weight yet. Log a set with a weight to start this list.',
  kgNotListed: 'You are not on this list yet. Log a set with a weight to join.',
  you: 'You',
  hit: (prizeDays: number): string =>
    prizeDays > 0
      ? `You hit the goal: ${prizeDays} free ${prizeDays === 1 ? 'day' : 'days'}. Show this screen at the desk.`
      : 'You hit the goal. Show this screen at the desk.',
  // Settings → Your gym → What my gym can see
  // The join screen (R-133, owner 26 Oct: automatic + a line at join).
  // R-630 G5 feel review (29 Nov 2026): say what joining alone sends, so it never reads as the share box's summary.
  joinNote:
    "When you join, your gym's leaderboard gets 2 numbers for each day: how many workouts you did and the total weight you lifted. Other members see your name only if you switch it on.",
  seesRow: 'What my gym can see',
  seesRowSub: 'Your name on the leaderboard',
  seesRowSubOn: 'Your name shows on the leaderboard',
  seesTitle: 'What my gym can see',
  // R-910 (owner approved, 5 Dec 2026): one true paragraph for every case (privacy notice 4B: what the gym always gets).
  seesIntro:
    "Your gym's staff always see your name, join date, check-ins, when you last opened the app, and how many workouts and kg you log each day. Other members see 'A member' unless you switch your name on. Your body weight and photos are never sent to your gym. Your gym gets your notes only in a workout report you agree to send.",
  /** The same with Feed: "Other members see ..." follows the one switch. */
  seesIntroShare:
    "Your gym's staff always see your name, join date, check-ins, when you last opened the app, and how many workouts and kg you log each day. Other members see your name and workouts only if you share with gym mates. Your body weight and photos are never sent to your gym. Your gym gets your notes only in a workout report you agree to send.",
  machinesLine:
    "If your gym turns on Busy machines, the app sends which of the gym's machines you used, and the day and hour. Your gym sees only totals, never your name.",
  machinesSwitch: 'Share which machines I use',
  machinesCaption: 'Off: the app sends nothing about the machines you use.',
  nameSwitch: "Show my name on my gym's leaderboard",
  nameCaption: "Off: other members see 'A member'. On: they see your first name and the first letter of your last name. Your gym's staff always see your name.",
  notLive: "Your gym's leaderboard is not switched on yet.",
  // R-910 (owner approved, 5 Dec 2026): MettleUp's server deletes (when the phone is online); the gym keeps its records.
  leaveSub:
    'Your workouts stay in the app. We delete your workout numbers and messages at your gym when you leave, or as soon as your phone is back online. Your gym keeps your membership, payment and check-in records.',
} as const;

/** Does the challenge block say what counts? Only a kg challenge that still runs: an ended one shows its kept result. PURE. */
export function kgNoteInChallenge(c: Pick<BoardChallenge, 'measure' | 'endsOn'> | null, today: string): boolean {
  return c != null && c.measure === 'kg' && c.endsOn >= today;
}

/** "1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd". PURE. */
export function rankText(n: number): string {
  const v = Math.max(0, Math.floor(n));
  const lastTwo = v % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${v}th`;
  switch (v % 10) {
    case 1:
      return `${v}st`;
    case 2:
      return `${v}nd`;
    case 3:
      return `${v}rd`;
    default:
      return `${v}th`;
  }
}

/** The second tab: "Kg lifted", or "Lb lifted" for a member who counts in pounds. */
export function kgTabLabel(u: UnitSystem): string {
  const w = `${weightUnitOf(u)} lifted`;
  return w[0]!.toUpperCase() + w.slice(1);
}

/** "1 workout" / "12 workouts" / "12,480 kg" (lb for a member who counts in pounds). */
export function valueText(measure: BoardMeasure, value: number, u: UnitSystem): string {
  if (measure === 'kg') return fmtVol(value, u);
  const n = Math.round(value);
  return `${groupInt(n)} ${n === 1 ? 'workout' : 'workouts'}`;
}

/** "12" or "9,400": the number alone, in a list whose tab names what it counts. PURE. */
export function valueNumber(measure: BoardMeasure, value: number, u: UnitSystem): string {
  return valueText(measure, value, u).replace(/\s\S+$/, '');
}

/** "You: 7th · 12 workouts". */
export function youLine(rank: number, value: number, measure: BoardMeasure, u: UnitSystem): string {
  return `${BOARD_WORDS.you}: ${rankText(rank)} · ${valueText(measure, value, u)}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** "2026-11-30" → "30 Nov". PURE. */
export function dayText(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month}` : iso;
}

/**
 * "12 of 16 workouts" / "41,200 of 60,000 kg" (in lb for a member who counts in pounds) / "5 of 12 visits" (R-561: a
 * check-in challenge counts the days the member checked in at the gym).
 */
export function progressText(c: Pick<BoardChallenge, 'measure' | 'goal' | 'myValue'>, u: UnitSystem): string {
  if (c.measure === 'kg') return `${groupInt(kgToShown(c.myValue, u))} of ${groupInt(kgToShown(c.goal, u))} ${weightUnitOf(u)}`;
  if (c.measure === 'checkins') return `${groupInt(c.myValue)} of ${groupInt(c.goal)} ${c.goal === 1 ? 'visit' : 'visits'}`;
  return `${groupInt(c.myValue)} of ${groupInt(c.goal)} workouts`;
}

/** The line under the challenge's title: "12 of 16 workouts · ends 30 Nov", or "… · Ended 30 Nov". `today` is a day, "YYYY-MM-DD". */
export function challengeLine(c: BoardChallenge, today: string, u: UnitSystem): string {
  const progress = progressText(c, u);
  if (c.endsOn < today) return `${progress} · Ended ${dayText(c.endsOn)}`;
  if (c.startsOn > today) return `Starts ${dayText(c.startsOn)} · ${progress}`;
  return `${progress} · ends ${dayText(c.endsOn)}`;
}

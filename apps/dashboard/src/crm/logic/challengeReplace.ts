/**
 * F673 (31 Dec 2026): what stands in the way of a new challenge, and the questions before a save. PURE.
 *
 * - `replacePlan`: the running challenge that must end, the later ones that must move or go, and the finished one that
 *   blocks the days. The server works out the same moves (0237 owner_replace_challenge); both read one file of cases:
 *   supabase/tests/challenge-move-cases.json.
 * - `saveQuestions`: more than 30 free days (a typing slip costs the gym real money), and a workout offer that runs too.
 * Words and rules: openspec/changes/challenge-days-right, D13, D14, D19, D20.
 */
import { t } from '../lang/lang';

import { draftFromChallenge, prizeWords, type Challenge, type ChallengeDraft, type ChallengePayload, type TypeLimits } from './challenges';
import { addDays, diffDays, formatDayShort, isValidDateISO, type DateISO } from './dates';

// ---------------------------------------------------------------- numbers in words

const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** 45 -> "forty-five", 365 -> "three hundred and sixty-five". From 0 to 999; "" for anything else. PURE. */
export function numberInWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) return '';
  if (n < 20) return ONES[n]!;
  if (n < 100) return n % 10 === 0 ? TENS[n / 10]! : `${TENS[Math.floor(n / 10)]}-${ONES[n % 10]}`;
  const rest = n % 100;
  return `${ONES[Math.floor(n / 100)]} hundred${rest ? ` and ${numberInWords(rest)}` : ''}`;
}

// ---------------------------------------------------------------- the questions before a save

/** From this many free days on, the owner is asked one time. */
const ASK_ABOVE_DAYS = 30;

/** "Each member with a gym membership who reaches the goal gets 45 (forty-five) free days. Is that right?", or null. PURE. */
export function bigPrizeQuestion(prizeDays: number, savedPrize: number | null): string | null {
  if (prizeDays <= ASK_ABOVE_DAYS || prizeDays === savedPrize) return null;
  return t('Each member with a gym membership who reaches the goal gets {days} ({words}) free days. Is that right?', { days: prizeDays, words: numberInWords(prizeDays) });
}

/** The questions before this challenge is saved, in order. `savedPrize`: the free days that are saved now (a change). PURE. */
export function saveQuestions(p: Pick<ChallengePayload, 'prizeDays'>, savedPrize: number | null, offerRuns: boolean): string[] {
  const twice =
    offerRuns && p.prizeDays > 0 && !(savedPrize !== null && savedPrize > 0)
      ? t('Your workout offer gives free days too. One member could win both and get free days two times. Start the challenge too?')
      : null;
  return [bigPrizeQuestion(p.prizeDays, savedPrize), twice].filter((q): q is string => q !== null);
}

/** Before a workout offer starts, while a challenge with free days runs or is planned (owner_offers `challengePrize`). PURE. */
export function offerTwiceQuestion(challengeTitle: string | null | undefined): string | null {
  if (!challengeTitle) return null;
  return t('The challenge “{title}” gives free days too. One member could win both and get free days two times. Start the offer too?', { title: challengeTitle });
}

// ---------------------------------------------------------------- what is in the way

export interface LaterMove {
  c: Challenge;
  startsOn: DateISO;
  endsOn: DateISO;
}

export interface ReplacePlan {
  /** The running challenge that shares a day with the new one. */
  old: Challenge | null;
  /** The later ones in the way, in order of their first day, with the days they would move to. */
  later: LaterMove[];
  /** A finished challenge that used some of the days. It can not be moved. */
  finished: Challenge | null;
}

/** A moved challenge starts after so many free days: the members' app shows a finished challenge for 7 days, and only while no
 * other one runs. The server moves them the same way (0237). */
export const RESULT_DAYS = 7;

const shares = (a: { startsOn: DateISO; endsOn: DateISO }, from: DateISO, to: DateISO) => a.startsOn <= to && a.endsOn >= from;

/** What stands in the way of this new challenge. PURE. */
export function replacePlan(list: readonly Challenge[], p: Pick<ChallengePayload, 'startsOn' | 'endsOn'> & { id?: string }): ReplacePlan {
  const others = list.filter((c) => c.status !== 'cancelled' && c.id !== p.id);
  const old = others.find((c) => c.status === 'running' && !c.settling && shares(c, p.startsOn, p.endsOn)) ?? null;
  const finished =
    others
      .filter((c) => (c.status === 'ended' || c.settling === true) && shares(c, p.startsOn, p.endsOn))
      .sort((a, b) => (a.endsOn < b.endsOn ? 1 : -1))[0] ?? null;
  const later: LaterMove[] = [];
  let upto = p.endsOn;
  const coming = others
    .filter((c) => c.status === 'upcoming')
    .sort((a, b) => (a.startsOn < b.startsOn ? -1 : a.startsOn > b.startsOn ? 1 : a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)));
  for (const c of coming) {
    // Shares a day with the new one, or with one that was moved before it (those stand from its last day on to `upto`).
    if (!shares(c, p.startsOn, upto)) continue;
    const startsOn = addDays(upto, 1 + RESULT_DAYS);
    const endsOn = addDays(startsOn, diffDays(c.startsOn, c.endsOn));
    later.push({ c, startsOn, endsOn });
    upto = endsOn;
  }
  return { old, later, finished };
}

/** The form of "Replace this challenge": the running one's numbers, as a new challenge. PURE. */
export function replaceDraft(c: Challenge, today: DateISO, limits: TypeLimits): ChallengeDraft {
  const first = addDays(today, -limits.pastDays);
  return { ...draftFromChallenge(c), id: null, startsOn: c.startsOn < first ? first : c.startsOn };
}

/** The days are taken by something that no button can move, in words; null when nothing blocks. PURE. */
export function blockedWords(plan: ReplacePlan, p: Pick<ChallengePayload, 'startsOn'>, today: DateISO): string | null {
  if (plan.finished) return t('“{title}” ran until {day}. Pick a first day after that.', { title: plan.finished.title, day: formatDayShort(plan.finished.endsOn) });
  if (plan.old && p.startsOn > today) return t('To replace the running challenge, pick today or an earlier day.');
  return null;
}

/** Under "First day", when that day has passed: which workouts count. PURE. */
export function pastStartWords(measure: ChallengePayload['measure'], startsOn: DateISO, today: DateISO): string | null {
  if (!isValidDateISO(startsOn) || startsOn >= today) return null;
  const day = formatDayShort(startsOn);
  return measure === 'checkins'
    ? t('Visits since {day} count, also those from before you made this challenge.', { day })
    : t('Workouts since {day} count, also those from before you made this challenge.', { day });
}

const fromTo = (from: DateISO, to: DateISO): string => t('{start} to {end}', { start: formatDayShort(from), end: formatDayShort(to) });

/** For the button "Move": "12 to 25 Nov" in one month, "28 Jan to 10 Feb" over two. PURE. */
const shortSpan = (from: DateISO, to: DateISO): string =>
  from.slice(0, 7) === to.slice(0, 7) ? t('{start} to {end}', { start: String(Number(from.slice(8))), end: formatDayShort(to) }) : fromTo(from, to);

/** What happens to the running challenge and its members when the owner saves, one line each. PURE. */
export function endsWords(old: Challenge, p: ChallengePayload): string[] {
  const out: string[] = [];
  const n = old.entrants;
  const ends = t('“{old}” ends when you save.', { old: old.title });
  out.push(`${ends} ${n === 0 ? t('Nobody takes part in it yet.') : n === 1 ? t('1 member takes part in it.') : t('{n} members take part in it.', { n })}`);
  const reached = old.hitters.length;
  if (reached > 0 && old.prizeDays > 0) {
    const prize = prizeWords(old.prizeDays).toLowerCase();
    let line =
      reached === 1
        ? t('1 member already reached the goal of “{old}”. That member will not get its {prize}.', { old: old.title, prize })
        : t('{n} members already reached the goal of “{old}”. They will not get its {prize}.', { old: old.title, n: reached, prize });
    if (old.measure === p.measure && p.startsOn <= old.startsOn) {
      const k = old.hitters.filter((h) => h.value >= p.goal).length;
      if (k > 0) line += ` ${k === 1 ? t('1 of these members has already reached the new goal too.') : t('{n} of these members have already reached the new goal too.', { n: k })}`;
    }
    out.push(line);
  }
  const day = formatDayShort(p.startsOn);
  const visits = p.measure === 'checkins';
  out.push(visits ? t('In the new challenge, visits since {day} count.', { day }) : t('In the new challenge, workouts since {day} count.', { day }));
  if (p.startsOn > old.startsOn) out.push(visits ? t('Visits before {day} do not count in the new challenge.', { day }) : t('Workouts before {day} do not count in the new challenge.', { day }));
  return out;
}

/** One line for each later challenge in the way. PURE. */
export function laterWords(later: readonly LaterMove[]): string[] {
  return later.map((m) => t('“{title}” ({days}) is on some of the same days.', { title: m.c.title, days: fromTo(m.c.startsOn, m.c.endsOn) }));
}

/** The two choices for the later ones: "Move the later challenge: 6 to 19 Feb" / "Cancel the later challenge". PURE. */
export function laterChoices(later: readonly LaterMove[]): { value: 'move' | 'cancel'; label: string }[] {
  const [one] = later;
  if (later.length === 1 && one) {
    return [
      { value: 'move', label: t('Move the later challenge: {days}', { days: shortSpan(one.startsOn, one.endsOn) }) },
      { value: 'cancel', label: t('Cancel the later challenge') },
    ];
  }
  return [
    { value: 'move', label: t('Move the later challenges') },
    { value: 'cancel', label: t('Cancel the later challenges') },
  ];
}

/** Under "Move": why the moved one does not start on the next day. PURE. */
export const gapWords = (): string => t('Members see the result of a challenge in the app for 7 days. So the next one starts after that.');

/** With more than one later challenge, where each would go. PURE. */
export function movedWords(later: readonly Pick<LaterMove, 'c' | 'startsOn' | 'endsOn'>[]): string[] {
  return later.map((m) => t('“{title}” now runs {days}.', { title: m.c.title, days: fromTo(m.startsOn, m.endsOn) }));
}

/** The toast after it: what is on, what has ended, where the later ones are now. PURE. */
export function replacedToast(p: Pick<ChallengePayload, 'title'>, plan: Pick<ReplacePlan, 'old' | 'later'>, way: 'move' | 'cancel'): string {
  const head = plan.old
    ? t('“{title}” is on. “{old}” has ended.', { title: p.title, old: plan.old.title })
    : t('Challenge saved. Members see it in the MettleUp app within 10 minutes.');
  const rest = way === 'move' ? movedWords(plan.later) : plan.later.map((m) => t('“{title}” is cancelled.', { title: m.c.title }));
  return [head, ...rest].join(' ');
}

/** The answer was lost: is the new challenge there all the same? PURE. */
export function isSavedAlready(list: readonly Challenge[], p: ChallengePayload, oldId: string | null): boolean {
  return list.some(
    (c) =>
      c.id !== oldId && c.status !== 'cancelled' && c.title === p.title && c.measure === p.measure && c.goal === p.goal &&
      c.startsOn === p.startsOn && c.endsOn === p.endsOn && c.prizeDays === p.prizeDays,
  );
}

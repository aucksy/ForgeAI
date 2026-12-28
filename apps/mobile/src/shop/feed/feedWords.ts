/**
 * F153 Gym feed: every word a member reads in the feed (design D2.4 and D2.5), in one place. PURE.
 * "Kg lifted" (never the V word), day headings with the date (never "Today"), and no hour of a workout anywhere:
 * the only clock times are when gym mates see a post and how old the kept feed is.
 */
import { dayName, monthTitle, tinyDate, toISO } from '@/lib/date';
import { fmtInt, fmtTotalTime } from '@/lib/format';
import { M_PER_MILE, fmtW, kgToShown, liftedWords, type UnitSystem } from '@/lib/units';
import { countWord } from '@/lib/words';
import { fmtDurationWords } from '@/tracker/engine/logTypes';
import { clockTime } from '@/tracker/services/finishCheck';

import { feedSetCount } from './feedText';
import { FEED_EXERCISES_SHOWN, type FeedClosedState, type FeedExercise, type FeedPostText, type FeedSet, type FeedWeek } from './feedTypes';

/** A sentence that ends with a name: "Asha R." already has its full stop. */
const stop = (s: string): string => (s.endsWith('.') ? s : `${s}.`);

/** "28 December". */
const longDate = (iso: string): string => `${Number(iso.slice(8, 10))} ${monthTitle(iso.slice(0, 7)).split(' ')[0]}`;

const plural = (n: number, one: string): string => countWord(n, one, fmtInt);

// ------------------------------------------------------------------ words with a number, a name or a date in them

/** The line under the first page's heading: how many people share. */
export function firstPageCount(count: number, gym: string): string {
  if (count <= 0) return `Be the first at ${gym} to share.`;
  return count === 1 ? `1 person at ${gym} shares workouts.` : `${fmtInt(count)} people at ${gym} share their workouts.`;
}

/** The line over the feed: "12 people share". */
export function sharingCount(count: number): string {
  if (count <= 0) return 'Nobody shares yet';
  return count === 1 ? '1 person shares' : `${fmtInt(count)} people share`;
}

/** A day heading: "Monday, 28 December". */
export function dayHeading(day: string): string {
  return `${dayName(day)}, ${longDate(day)}`;
}

/** "Liked by Asha R. and 2 others"; null without a like. `names`: those the phone knows, `likes`: the server's number. */
export function likedBy(names: readonly string[], likes: number): string | null {
  const n = Math.max(likes, names.length);
  if (n === 0) return null;
  const [a, b] = names;
  if (!a) return `Liked by ${n === 1 ? '1 person' : `${fmtInt(n)} people`}`;
  if (n === 1) return `Liked by ${a}`;
  if (n === 2 && b) return `Liked by ${a} and ${b}`;
  return `Liked by ${a} and ${n === 2 ? '1 other' : `${fmtInt(n - 1)} others`}`;
}

/** The numbers of a post with their labels: Time, Kg lifted (or Lb lifted), Records; one that is 0 is left out. */
export function postStats(p: Pick<FeedPostText, 'minutes' | 'kg' | 'records'>, u: UnitSystem): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  if (p.minutes > 0) out.push({ label: 'Time', value: fmtTotalTime(p.minutes * 60) });
  if (p.kg >= 0.5) out.push({ label: liftedWords(u, true), value: fmtInt(kgToShown(p.kg, u)) });
  if (p.records > 0) out.push({ label: 'Records', value: fmtInt(p.records) });
  return out;
}

/** The short lines of a post, at most 3: "3 sets" and the exercise's name. */
export function postLines(exercises: readonly FeedExercise[]): { sets: string; name: string }[] {
  return exercises.slice(0, FEED_EXERCISES_SHOWN).map((e) => ({ sets: plural(feedSetCount(e), 'set'), name: e.name }));
}

/** "See all 12 exercises"; null when the post shows them all. */
export function seeAll(exercises: number): string | null {
  return exercises > FEED_EXERCISES_SHOWN ? `See all ${fmtInt(exercises)} exercises` : null;
}

/** "5.25 km", "500 m"; for pounds "3.26 mi". */
function distance(m: number, u: UnitSystem): string {
  const two = (n: number): string => String(Math.round(n * 100) / 100);
  if (u === 'imperial' && m >= M_PER_MILE / 10) return `${two(m / M_PER_MILE)} mi`;
  return m >= 1000 ? `${two(m / 1000)} km` : `${Math.round(m)} m`;
}

/** One set in the opened post: "12.5 kg × 10", "+10 kg × 8", "12 reps", "45 s", "5 km". Its mark is `setMark`. */
export function setText(s: FeedSet, u: UnitSystem): string {
  if (s.sec > 0) return fmtDurationWords(s.sec);
  if (s.metres > 0) return distance(s.metres, u);
  if (s.load === 'none') return plural(s.reps, 'rep');
  const w = `${fmtW(s.kg, u)} × ${s.reps}`;
  return s.load === 'added' ? `+${w}` : s.load === 'help' ? `assist ${w}` : w;
}

/** "Warm-up", "Drop set", or null for a normal set. */
export function setMark(s: Pick<FeedSet, 'mark'>): string | null {
  return s.mark === 'warmup' ? 'Warm-up' : s.mark === 'drop' ? 'Drop set' : null;
}

/**
 * When gym mates see a post, on this phone's clock and in the phone's own way to write a time: "22:00",
 * "10:00 pm", "10:00 tomorrow"; null when that moment is over. `showAt` is Indian time ("2026-12-28T22:00").
 */
export function showTime(showAt: string | null, now: number, use24Hour?: boolean | null): string | null {
  const at = showAt ? Date.parse(`${showAt}:00+05:30`) : NaN;
  if (!Number.isFinite(at) || at <= now) return null;
  // "10:00" and "pm" stay on one line.
  const clock = clockTime(at, at, use24Hour).replace(/ (?=[ap]m$)/, '\u00a0');
  const day = toISO(new Date(at));
  if (day === toISO(new Date(now))) return clock;
  const n = new Date(now);
  const next = toISO(new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1));
  return day === next ? `${clock} tomorrow` : `${clock}, ${tinyDate(day)}`;
}

/** On an own post that gym mates do not see yet: "Gym mates see this from 22:00"; null when they see it. */
export function seenFrom(showAt: string | null, now: number, use24Hour?: boolean | null): string | null {
  const t = showTime(showAt, now, use24Hour);
  return t ? `Gym mates see this from ${t}` : null;
}

/** The quiet line on the finished workout: "Your gym mates will see this workout from 22:00."; null when it is over. */
export function finishLine(showAt: string | null, now: number, use24Hour?: boolean | null): string | null {
  const t = showTime(showAt, now, use24Hour);
  return t ? `Your gym mates will see this workout from ${t}.` : null;
}

/** The kept feed without internet: "No internet. As of 28 Dec, 18:40." */
export function offlineLine(answerAt: number, use24Hour?: boolean | null): string {
  return `No internet. As of ${tinyDate(toISO(new Date(answerAt)))}, ${clockTime(answerAt, answerAt, use24Hour)}.`;
}

/** "Shares since 14 Dec" on a profile. */
export function sharesSince(day: string): string {
  return `Shares since ${tinyDate(day)}`;
}

/** What a screen reader says for one bar: "Week of 14 December, 3 hours 10 minutes". */
export function weekLabel(w: FeedWeek): string {
  const week = `Week of ${longDate(w.from)}`;
  if (!w.shared) return `${week}, not shared yet`;
  const min = Math.round(w.minutes);
  if (min <= 0) return `${week}, no workouts`;
  const h = Math.floor(min / 60);
  return `${week}, ${[h > 0 ? plural(h, 'hour') : '', min % 60 > 0 ? plural(min % 60, 'minute') : ''].filter(Boolean).join(' ')}`;
}

/** The button and menu row "Block Asha R.". */
export function blockName(name: string): string {
  return `Block ${name}`;
}

/** The button after a report: "Block Asha R. too". */
export function blockToo(name: string): string {
  return `Block ${name} too`;
}

/** The question before a block. */
export function blockAsk(name: string): { title: string; body: string } {
  return { title: `Block ${name}?`, body: `You will not see each other in the Gym feed. We do not tell ${stop(name)}` };
}

/** A post of this member was removed: by the gym's team or by MettleUp. */
export function removedLine(by: 'gym' | 'hq'): string {
  return `${by === 'gym' ? 'Your gym' : 'MettleUp'} removed this workout from the feed. It is still in your own app.`;
}

/** Which workout was removed, over `removedLine`: "Push 1, Monday, 28 December". */
export function removedWhich(name: string, day: string): string {
  return `${name}, ${dayHeading(day)}`;
}

/** Nobody else shares yet: the heading over the own post. */
export function firstAtGym(gym: string): string {
  return `You are the first at ${gym}`;
}

// ------------------------------------------------------------------ the states in which the feed is not open

/** What a button of a closed state does. */
export type FeedClosedAction = 'verify' | 'verifyOther' | 'desk' | 'renew' | 'help' | 'off';

/** The words of a closed state. */
export interface FeedClosedWords {
  title: string;
  body: string | null;
  buttons: { label: string; action: FeedClosedAction }[];
}

const DESK = { label: 'Ask the front desk', action: 'desk' } as const;
const HELP = { label: 'Write to MettleUp', action: 'help' } as const;

/** The page of a closed state; null = no Feed tab at all. `wasOn`: this member shared before (only `hold` asks). */
export function closedWords(state: FeedClosedState, wasOn: boolean): FeedClosedWords | null {
  switch (state) {
    case 'verify':
      return {
        title: 'Verify your gym membership to open the feed',
        body: 'Then only real members of your gym see your workouts.',
        buttons: [{ label: 'Verify with WhatsApp', action: 'verify' }],
      };
    case 'not_on_list':
      return {
        title: "Your gym's list does not have your number",
        body: 'Ask the front desk to add it, or verify another number.',
        buttons: [{ label: 'Verify another number', action: 'verifyOther' }, DESK],
      };
    case 'shared':
      return {
        title: 'Another person at your gym has the same number',
        body: 'Ask the front desk to give you your own number. Then the feed opens.',
        buttons: [DESK],
      };
    case 'minor':
      return {
        title: 'The Gym feed is for members of 18 or older',
        body: 'Is your birthday wrong at the gym? Ask the front desk to change it.',
        buttons: [DESK],
      };
    case 'no_plan':
      return { title: 'The feed opens when your plan starts', body: null, buttons: [DESK] };
    case 'ended':
      return { title: 'Your plan ended', body: "Renew it to see your gym's feed again.", buttons: [{ label: 'Renew my plan', action: 'renew' }] };
    case 'stopped':
      return { title: 'Your gym has stopped your posts', body: 'Ask the front desk why, or write to MettleUp.', buttons: [DESK, HELP] };
    case 'hold':
      return {
        title: "Your gym's feed is resting right now",
        body: 'Your posts are safe.',
        buttons: wasOn ? [{ label: 'Turn the Gym feed off', action: 'off' }] : [],
      };
    case 'gym_off':
    case 'no_list':
      return null;
  }
}

// ------------------------------------------------------------------ words that never change

/** All fixed words of the feed, by the place where they stand. */
export const FEED_WORDS = {
  /** The parts of the Gym tab. */
  tabs: { feed: 'Feed', gym: 'My gym', shop: 'Shop' },
  /** The first page (state `off`). Its count line is `firstPageCount`. */
  first: {
    title: 'See what your gym mates train',
    preview: 'This is how gym mates see you',
    noWorkout: 'Your next workout will be your first post.',
    showPhoto: 'Show my photo',
    see: 'They see: your name, your photo, the day, your exercises and sets, and how long you trained.',
    neverSee: 'They never see: your phone number, age, body weight, notes, or the hour you trained.',
    team: "Your gym's team can see your posts and remove them.",
    deal: 'You see their workouts only while you share yours. You can turn this off at any time, and your posts are deleted.',
    yes: 'Share and see',
    notNow: 'Not now',
    wrongName: 'Wrong name? The front desk can change it.',
    terms: 'Terms',
    failed: "We couldn't turn it on. Please try again.",
  },
  /** A post and the opened post. */
  post: { menu: 'More for this post', like: 'Like', liked: 'Liked', likers: 'Liked by' },
  /** The menu of a post or a person. The row to block is `blockName`. */
  menu: {
    reportPost: 'Report this post',
    reportPerson: 'Report this person',
    write: 'Write to MettleUp',
    hide: 'Hide from the Gym feed',
    share: 'Share in the Gym feed',
    openMine: 'Open my workout',
  },
  /** The question before an own workout is hidden. */
  hide: {
    title: 'Hide this workout?',
    body: 'Gym mates will not see it, and its likes are deleted. It stays in your own app.',
    yes: 'Hide',
    no: 'Cancel',
  },
  /** The report sheet. */
  report: {
    postTitle: 'What is wrong with this post?',
    personTitle: 'What is wrong with this profile?',
    rude: 'Rude or sexual',
    photo: 'The photo is not okay',
    pretends: 'Pretends to be someone else',
    other: 'Something else',
    thanks: "Thank you. The gym's team and MettleUp will look at it within 24 hours.",
    done: 'Done',
    already: 'We have your report.',
  },
  /** The block question is `blockAsk`. */
  block: { yes: 'Block', no: 'Cancel', unblock: 'Unblock', title: 'Blocked people', none: 'You have not blocked anybody.' },
  /** A person's profile. */
  profile: {
    workouts: 'Workouts in 12 weeks',
    hours: 'Hours each week',
    longest: 'Longest week:',
    notShared: 'Not shared yet',
    none: 'No workouts yet',
    closed: 'This member is not in the feed right now.',
    back: 'Back to the feed',
  },
  /** "How gym mates see you". */
  me: {
    /** The button over the feed. */
    open: 'My page',
    title: 'How gym mates see you',
    showPhoto: 'Show my photo',
    changePhoto: 'Change my photo',
    usePhoto: 'Use my profile photo',
    badPhoto: 'This photo could not be used. Choose another one.',
    changeLine: 'Change my line',
    lineHint: 'Gym mates will see this line.',
    lineRefused: 'Please change this line. Gym mates will see it.',
    likes: 'Tell me about likes',
    blocked: 'Blocked people',
    write: 'Write to MettleUp',
    off: 'Turn the Gym feed off',
  },
  /** The question before the feed is turned off. */
  off: {
    title: 'Turn the Gym feed off?',
    body: "Your posts, likes and photo will be deleted, and you will not see your gym mates' workouts.",
    yes: 'Turn it off',
    no: 'Keep it on',
    waiting: 'Your posts will be deleted as soon as your phone is online.',
  },
  /** The finished workout. Its first line is `finishLine`. */
  finish: { keep: 'Keep this workout to myself', kept: 'This workout is only yours.', share: 'Share it with my gym mates' },
  /** The row in Settings, "What my gym can see". */
  settings: { title: 'Gym feed', caption: 'Gym mates see your workouts, and you see theirs' },
  /** The other states of the feed. */
  state: {
    firstBody: 'Gym mates see your workouts when they join in.',
    tell: 'Tell a gym mate',
    onePost: 'New workouts show here by themselves.',
    end: 'You have seen the workouts of the past 90 days.',
    needsInternet: "You need internet to see your gym's feed.",
    failed: "Couldn't load your gym's feed.",
    tryAgain: 'Try again',
    postGone: 'This workout is no longer in the feed.',
    gone: 'This is no longer in the feed.',
    gotIt: 'Got it',
  },
} as const;

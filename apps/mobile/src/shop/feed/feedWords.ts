/**
 * F153 Gym feed: every word a member reads in the feed (design D2.4 and D2.5), in one place. PURE.
 * "Kg lifted" (never the V word), the date as on the app's own card (never "Today"), and no hour of a workout anywhere:
 * the only clock times are when gym mates see a post and how old the kept feed is.
 */
import { tinyDate, toISO } from '@/lib/date';
import { fmtInt, fmtTotalTime } from '@/lib/format';
import { kgToShown, type UnitSystem, workoutLiftedWords } from '@/lib/units';
import { countWord, recordsLabel } from '@/lib/words';
import { feedDate } from '@/tracker/services/feedCard';
import { clockTime } from '@/tracker/services/finishCheck';

import { feedSetCount } from './feedText';
import { FEED_EXERCISES_SHOWN, type FeedClosedState, type FeedExercise, type FeedPostText } from './feedTypes';

/** A sentence that ends with a name: "Asha R." already has its full stop. */
const stop = (s: string): string => (s.endsWith('.') ? s : `${s}.`);

const plural = (n: number, one: string): string => countWord(n, one, fmtInt);

// ------------------------------------------------------------------ words with a number, a name or a date in them

/** The line under the switch. It names the photo when the photo goes too. PURE. */
export function sharesCaption(withPhoto: boolean): string {
  return withPhoto ? FEED_WORDS.share.captionPhoto : FEED_WORDS.share.caption;
}

/** The line under the switch and under the ranking: how many people share. */
export function sharingCount(count: number, gym: string): string {
  if (count <= 0) return `Be the first at ${gym} to share.`;
  return count === 1 ? `1 person at ${gym} shares workouts.` : `${fmtInt(count)} people at ${gym} share their workouts.`;
}

/** "They see: ..." in the details under the switch. */
export function theySee(photo: boolean): string {
  return `They see: your ${photo ? 'name, photo' : 'name'} and bio, the totals and chart of your Profile, the day, your exercises and sets, and how long you trained.`;
}

/**
 * "Liked by you and 2 others"; null without a like. `names`: the others that the phone knows, `likes`: the server's
 * number with everybody in it, `mine`: this member likes it.
 */
export function likedBy(names: readonly string[], likes: number, mine: boolean): string | null {
  const others = Math.max(likes - (mine ? 1 : 0), names.length);
  const [a, b] = names;
  if (mine) {
    if (others === 0) return 'Liked by you';
    if (others === 1) return `Liked by you and ${a ?? '1 other'}`;
    return `Liked by you and ${fmtInt(others)} others`;
  }
  if (others === 0) return null;
  if (!a) return `Liked by ${others === 1 ? '1 person' : `${fmtInt(others)} people`}`;
  if (others === 1) return `Liked by ${a}`;
  if (others === 2) return `Liked by ${a} and ${b ?? '1 other'}`;
  return `Liked by ${a} and ${fmtInt(others - 1)} others`;
}

/** The numbers of a post with their labels: Time, Total kg lifted (or lb; F680), Records; one that is 0 is left out. */
export function postStats(p: Pick<FeedPostText, 'minutes' | 'kg' | 'records'>, u: UnitSystem): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  if (p.minutes > 0) out.push({ label: 'Time', value: fmtTotalTime(p.minutes * 60) });
  if (p.kg >= 0.5) out.push({ label: workoutLiftedWords(u, true), value: fmtInt(kgToShown(p.kg, u)) });
  if (p.records > 0) out.push({ label: recordsLabel(p.records), value: fmtInt(p.records) });
  return out;
}

/** Once on the profile of a gym mate: body weight is private, so it is not in the number (F680). */
export function noBodyWeight(u: UnitSystem): string {
  return `${workoutLiftedWords(u, true)} does not count body weight.`;
}

/** The short lines of a post, at most 3: "3 sets" and the exercise's name. */
export function postLines(exercises: readonly FeedExercise[]): { sets: string; name: string }[] {
  return exercises.slice(0, FEED_EXERCISES_SHOWN).map((e) => ({ sets: plural(feedSetCount(e), 'set'), name: e.name }));
}

/** "See all 12 exercises"; null when the post shows them all. */
export function seeAll(exercises: number): string | null {
  return exercises > FEED_EXERCISES_SHOWN ? `See all ${fmtInt(exercises)} exercises` : null;
}

/**
 * When gym mates see a post, on this phone's clock and in the phone's own way to write a time: "at 22:00",
 * "at 10:00 pm", "tomorrow at 10:00 am"; null when that moment is over. `showAt` is Indian time ("2026-12-28T22:00").
 */
export function showTime(showAt: string | null, now: number, use24Hour?: boolean | null): string | null {
  const at = showAt ? Date.parse(`${showAt}:00+05:30`) : NaN;
  if (!Number.isFinite(at) || at <= now) return null;
  // "10:00" and "pm" stay on one line.
  const clock = `at ${clockTime(at, at, use24Hour).replace(/ (?=[ap]m$)/, '\u00a0')}`;
  const day = toISO(new Date(at));
  if (day === toISO(new Date(now))) return clock;
  const n = new Date(now);
  const next = toISO(new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1));
  return day === next ? `tomorrow ${clock}` : `on ${tinyDate(day)} ${clock}`;
}

/** Under the name on an own post, in place of the date: "Gym mates see it at 10:00 pm"; null when they see it. */
export function seenLine(showAt: string | null, now: number, use24Hour?: boolean | null): string | null {
  const t = showTime(showAt, now, use24Hour);
  return t ? `Gym mates see it ${t}` : null;
}

/** On the finished workout: "In the Gym feed at 10:00 pm"; null when it is over. */
export function finishLine(showAt: string | null, now: number, use24Hour?: boolean | null): string | null {
  const t = showTime(showAt, now, use24Hour);
  return t ? `In the Gym feed ${t}` : null;
}

/** The kept feed without internet: "No internet. As of 28 Dec, 18:40." */
export function offlineLine(answerAt: number, use24Hour?: boolean | null): string {
  return `No internet. As of ${tinyDate(toISO(new Date(answerAt)))}, ${clockTime(answerAt, answerAt, use24Hour)}.`;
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
  return { title: `Block ${name}?`, body: `You will not see each other in Feed and in the ranking. We do not tell ${stop(name)} You can unblock them in Gym feed settings.` };
}

/** A post of this member was removed: by the gym's team or by MettleUp. */
export function removedLine(by: 'gym' | 'hq'): string {
  return `${by === 'gym' ? 'Your gym' : 'MettleUp'} removed this workout from the feed. It is still in your own app.`;
}

/** Which workout was removed, over `removedLine`: "Push 1, Monday, 28 Dec 2026". */
export function removedWhich(name: string, day: string): string {
  return `${name}, ${feedDate(day)}`;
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
        title: 'Verify your gym membership to see your gym mates',
        body: 'This keeps the feed for real members of your gym.',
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
        body: 'Ask the front desk to give you your own number. Then you can see your gym mates.',
        buttons: [DESK],
      };
    case 'minor':
      return {
        title: 'Feed is for members aged 18 or older',
        body: 'Is your birthday wrong at the gym? Ask the front desk to change it.',
        buttons: [DESK],
      };
    case 'no_plan':
      return { title: 'Feed opens for you when your plan starts', body: null, buttons: [DESK] };
    case 'ended':
      return { title: 'Your plan ended', body: 'Renew it to open Feed again.', buttons: [{ label: 'Renew my plan', action: 'renew' }] };
    case 'stopped':
      return { title: 'Your gym has stopped your posts', body: 'Ask the front desk why, or write to MettleUp.', buttons: [DESK, HELP] };
    case 'hold':
      return {
        title: 'Sharing at your gym is paused right now',
        body: 'We keep your posts. The front desk can tell you more.',
        buttons: wasOn ? [{ label: 'Stop sharing', action: 'off' }] : [],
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
  tabs: { feed: 'Feed', shop: 'Shop', gym: 'My gym' },
  /** The one switch for Feed and the ranking. Its other lines are `sharingCount` and `theySee`. */
  share: {
    title: 'Share my workouts with gym mates',
    caption: 'They see your name, profile and workouts. You see theirs.',
    /** With "Show my photo" on: that switch stands in the closed row, so the first line names the photo. */
    captionPhoto: 'They see your name, photo, profile and workouts. You see theirs.',
    /** The row that opens the rest. */
    details: 'What gym mates see about you',
    noWorkout: 'Your next workout will be your first post.',
    showPhoto: 'Show my photo',
    neverSee: 'They never see: your phone number, age, body weight, notes, or the hour you trained.',
    team: "Your gym's team can see your posts and photo, and can remove posts.",
    off: 'Turn it off at any time in Settings. This deletes your posts, likes and photo from the feed.',
    /** Only for a gym with a ranking. */
    ranking: "Your gym's ranking also shows your name, workouts and kg of the past 30 days.",
    wrongName: 'Wrong name? The front desk can change it.',
    /** Under the switch while it is off, in each place: the tap is the yes to the papers. Two names are links. */
    agree: 'By turning this on, you agree to our',
    terms: 'Terms',
    and: 'and',
    privacy: 'Privacy notice',
    failed: "We couldn't turn it on. Please try again.",
  },
  /** The page behind the row in Feed; the words of its numbers are in boardWords.ts. */
  ranking: { title: 'Ranking', days: 'Past 30 days', later: 'Gym mates show here after their next workout.', times: 'Gym mates see new workouts at 10:00 am, 3:00 pm and 10:00 pm.', needsInternet: 'You need internet to see the ranking.', failed: "Couldn't load the ranking." },
  /** A post, and the page of a workout. */
  post: { menu: 'More for this post', like: 'Like', liked: 'Liked', likers: 'Liked by' },
  /** The menu of a post or a person. The row to block is `blockName`. */
  menu: {
    /** The three dots on a gym mate's page. */
    person: 'More for this person',
    reportPost: 'Report this post',
    reportPerson: 'Report this person',
    write: 'Write to MettleUp',
    hide: 'Hide from the Gym feed',
    share: 'Share in the Gym feed',
    openMine: 'Open my workout',
    settings: 'Gym feed settings',
  },
  /** The question before an own workout is hidden. */
  hide: {
    title: 'Hide this workout?',
    body: 'Gym mates will not see it, and its likes are deleted. It stays in your own app. You can share it again.',
    yes: 'Hide',
    no: 'Cancel',
  },
  /** The workout of an own post is not on this phone: its title, then the two forms. */
  notHere: {
    title: "We can't find this workout on your phone",
    hide: 'To take it out of the Gym feed, turn off sharing in Gym feed settings. This deletes all your posts from the feed.',
    settings: 'Open Gym feed settings',
    notNow: 'Not now',
    open: 'It may be on the phone where you logged it.',
  },
  /** The report sheet. */
  report: {
    postTitle: 'What is wrong with this post?',
    personTitle: 'What is wrong with this profile?',
    /** The sheet's title once a reason is tapped. */
    sentTitle: 'Report sent',
    rude: 'Rude or sexual',
    photo: 'The photo is not okay',
    pretend: 'Pretends to be someone else',
    other: 'Something else',
    thanks: 'Thank you. We will look at it within 24 hours.',
    done: 'Done',
    already: 'We have your report.',
  },
  /** The block question is `blockAsk`. */
  block: { yes: 'Block', no: 'Cancel', unblock: 'Unblock', title: 'Blocked people', none: 'You have not blocked anybody.', full: 'You have blocked 100 people. Unblock somebody first.' },
  /** A gym mate's page: the app's own Profile page. */
  profile: { title: 'Profile', none: 'New workouts will show here.', closed: 'This member is not in the feed right now.', back: 'Back to the feed' },
  /** "Gym feed settings", the row that opens it from "What my gym can see", and the line on "Your profile". */
  settings: {
    title: 'Gym feed settings',
    showPhoto: 'Show my photo',
    likes: 'Tell me about likes',
    blocked: 'Blocked people',
    row: 'Gym feed settings',
    rowCaption: 'Your photo, likes and blocked people',
    profileLine: 'Gym mates see your photo and bio.',
    /** In its place when the word filter refused the bio. */
    lineRefused: 'Please change this line. Gym mates will see it.',
    /** A switch that the server did not take. */
    failed: "Couldn't save this. Please try again.",
  },
  /** The question before the feed is turned off. */
  off: {
    title: 'Stop sharing?',
    body: "Your posts, likes and photo will be deleted from the feed. You will no longer see your gym mates' workouts or the ranking.",
    /** For a gym without the ranking in its pack. */
    bodyNoRanking: "Your posts, likes and photo will be deleted from the feed. You will no longer see your gym mates' workouts.",
    yes: 'Stop sharing',
    no: 'Keep sharing',
    waiting: 'Your posts will be deleted as soon as your phone is online.',
  },
  /** The finished workout. Its first line is `finishLine`. */
  finish: { hide: 'Hide', kept: 'Only you see this workout', share: 'Share it' },
  /** The other states of the feed. */
  state: {
    tell: 'Tell a gym mate',
    /** People share, but nobody has a workout in the feed. */
    /** Others share, and none of their posts shows yet. */
    noPosts: 'New workouts show here at 10:00 am, 3:00 pm and 10:00 pm.',
    needsInternet: "You need internet to see your gym's feed.",
    failed: "Couldn't load your gym's feed.",
    tryAgain: 'Try again',
    postGone: 'This workout is no longer in the feed.',
    gone: 'This is no longer in the feed.',
    gotIt: 'Got it',
  },
} as const;

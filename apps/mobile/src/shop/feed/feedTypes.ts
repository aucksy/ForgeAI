/**
 * F153 Gym feed: the shapes that feedText, feedAnswer, feedWords and the screens share.
 * Types and limits only (openspec/changes/gym-feed/design.md, D1.2, D1.4, D2.1).
 */
import type { ChartBar } from '@/tracker/engine/historyChart';
import type { LoadMode, LogType } from '@/tracker/engine/logTypes';
import type { Muscle, MuscleMap } from '@/tracker/catalog/muscles';

import type { RankPair } from './ranking';

/** The most exercises in the text of a post; the phone leaves out the rest. */
export const FEED_MAX_EXERCISES = 40;
/** The most sets of one exercise in the text of a post. */
export const FEED_MAX_SETS = 30;
/** The most bytes (UTF-8) of a post's exercises text. */
export const FEED_MAX_BODY_BYTES = 6000;
/** The most letters of a post's muscles text. */
export const FEED_MAX_MUSCLES_CHARS = 120;
/** Posts in one answer, and posts kept on the phone. */
export const FEED_PAGE = 40;
/** Exercises a post shows before "See all 12 exercises". */
export const FEED_EXERCISES_SHOWN = 3;

// ------------------------------------------------------------------ a workout before it becomes a post

/** One done set as the phone has it. */
export interface FeedWorkoutSet {
  /** Kg as saved: signed on a body weight exercise (+10 belt, -20 machine help, 0 body weight alone). */
  weightKg: number;
  reps: number;
  isWarmup: boolean;
  isDrop?: boolean;
  durationSec?: number | null;
  distanceM?: number | null;
  /** The set's own counting; null = as the exercise. */
  loadMode?: LoadMode | null;
}

/** One exercise of that workout. */
export interface FeedWorkoutExercise {
  name: string;
  /** The catalogue key; null for the member's own exercise. */
  key: string | null;
  logType: LogType;
  loadMode: LoadMode;
  muscles: MuscleMap;
  sets: readonly FeedWorkoutSet[];
}

/** A finished workout, the input of `feedItemFrom`. It has no field for body weight, start or end, on purpose. */
export interface FeedWorkout {
  id: string;
  /** "2026-12-28". */
  day: string;
  name: string;
  minutes: number;
  records: number;
  exercises: readonly FeedWorkoutExercise[];
}

/** What one post carries to the server (without `op`): the item of `member_feed_send` and of `member_feed_on`. */
export interface FeedItem {
  id: string;
  day: string;
  name: string;
  min: number;
  kg: number;
  rec: number;
  mus: string;
  ex: string;
}

// ------------------------------------------------------------------ the text of a post, read back

/** w = weight and reps, r = reps, t = seconds, d = metres. */
export type FeedKind = 'w' | 'r' | 't' | 'd';

/** One set read from the text of a post. */
export interface FeedSet {
  mark: 'warmup' | 'drop' | null;
  /** bar = plain weight; added = on top of body weight; help = machine help; none = no weight in this set. */
  load: 'bar' | 'added' | 'help' | 'none';
  /** Never negative; 0 when there is no weight. */
  kg: number;
  reps: number;
  sec: number;
  metres: number;
}

/** One exercise read from the text of a post. */
export interface FeedExercise {
  name: string;
  key: string | null;
  kind: FeedKind;
  sets: FeedSet[];
}

/** The muscles of a post for `BodyMap` (`levels`): 2 = main, 1 = also. */
export type FeedMuscles = Map<Muscle, 1 | 2>;

// ------------------------------------------------------------------ the server's answers

/** Why the feed is not open for this member. */
export type FeedClosedState =
  | 'hold'
  | 'gym_off'
  | 'no_list'
  | 'verify'
  | 'shared'
  | 'not_on_list'
  | 'minor'
  | 'stopped'
  | 'no_plan'
  | 'ended';

/** Every state of the caller. */
export type FeedState = FeedClosedState | 'off' | 'on';

/** The member as gym mates see them. */
export interface FeedMe {
  person: number;
  name: string;
  branch: string | null;
  /** null = no photo in the feed. */
  photoV: number | null;
  line: string | null;
  likesPush: boolean;
}

/** One person who shares. */
export interface FeedPerson {
  person: number;
  name: string;
  /** null when the gym has one branch. */
  branch: string | null;
  photoV: number | null;
}

/** One line of the server's list: which post stands here, and its likes. */
export interface FeedListRow {
  id: number;
  v: number;
  likes: number;
  /** The persons who like it, at most 50. */
  likers: number[];
}

/** The content of a post. */
export interface FeedPostText {
  id: number;
  person: number;
  v: number;
  day: string;
  name: string;
  minutes: number;
  kg: number;
  records: number;
  /** For `readMuscles`. */
  muscles: string;
  /** For `readBody`. */
  body: string;
  /** "2026-12-28T22:00" in Indian time, only on an own post that gym mates do not see yet. */
  showAt: string | null;
  /** Never from the server: the member liked it, and it was deleted at that moment. One line stands in its place. */
  gone?: true;
}

/** A post as the screens draw it: content and likes. */
export interface FeedPost extends FeedPostText {
  likes: number;
  likers: number[];
}

/** One photo in an answer: JPEG as base64. */
export interface FeedPhoto {
  person: number;
  v: number;
  data: string;
}

/** One line for the member that was not shown yet: a post of theirs was removed. */
export interface FeedNotice {
  by: 'gym' | 'hq';
  name: string;
  day: string;
}

/** `member_feed` when the member shares. */
export interface FeedOnAnswer {
  state: 'on';
  me: FeedMe;
  gym: string;
  branches: number;
  list: FeedListRow[];
  posts: FeedPostText[];
  people: FeedPerson[];
  photos: FeedPhoto[];
  morePhotos: boolean;
  more: boolean;
  /** People of the gym who share, this member too. */
  count: number;
  notice: FeedNotice[];
  /** The clock of the server (ms); null when it is not in the answer. */
  now: number | null;
  /** The own place for the row in Feed: null = no number yet, undefined = not in this answer (an older page). */
  rank: RankPair | null | undefined;
  /** Only when the phone asked for it (`mine: true`): the own workouts with a post in the past 30 days, and those kept private. */
  mine: { posts: string[]; kept: string[] } | null;
}

/** `member_feed` when the member does not share. `count` = the people they would see. */
export interface FeedOffAnswer {
  state: 'off';
  gym: string;
  count: number;
  name: string;
  branch: string | null;
}

/** `member_feed` for everybody else. */
export interface FeedClosedAnswer {
  state: FeedClosedState;
  gym: string;
}

export type FeedAnswer = FeedOnAnswer | FeedOffAnswer | FeedClosedAnswer;

/** The feed on the phone: what `feedStore` keeps and `FeedPart` draws. */
export interface FeedList {
  me: FeedMe;
  gym: string;
  branches: number;
  count: number;
  more: boolean;
  /** In the server's order. */
  posts: FeedPost[];
  /** By person id. */
  people: Record<string, FeedPerson>;
}

/** What the phone tells the server that it has already. `before` only for an older page. */
export interface FeedAsk {
  before?: [day: string, id: number];
  posts: [id: number, v: number][];
  faces: [person: number, v: number][];
}

/** A person's profile: the person and their line. */
export interface FeedProfilePerson extends FeedPerson {
  line: string | null;
}

/** `member_feed_person`. */
export type FeedPersonAnswer =
  | { state: 'closed' }
  | {
      state: 'on';
      person: FeedProfilePerson;
      /** The text for the numbers and the chart (`sumFrom`), of the newest visible post; null = none, or an older page. */
      sum: string | null;
      /** Visible posts of each month, {"2026-12": 12}, as `getMonthCounts` gives it for the own Profile; {} on an older page. */
      months: Record<string, number>;
      list: FeedListRow[];
      posts: FeedPostText[];
      people: FeedPerson[];
      photos: FeedPhoto[];
      more: boolean;
    };

export type FeedReportReason = 'rude' | 'photo' | 'pretend' | 'other';

/** A report that the server must still hear. */
export interface FeedReport {
  kind: 'post' | 'person';
  id: number;
  reason: FeedReportReason;
  /** When it was made (ms). */
  at: number;
}
/** `gone`: the post or the person is not there any more. */
export type FeedReportAnswer = 'saved' | 'already' | 'gone';

/** One line of "Blocked people". `block` is a number of the block, never of the person. */
export interface FeedBlocked {
  block: number;
  name: string;
}

/** The numbers and the chart of a gym mate's page, read from the text `sum` of their newest post (`sumFrom`). */
export interface FeedSum {
  workouts: number;
  /** Weeks in a row; 0 when the newest week with a workout is older than the week before this one. */
  streak: number;
  records: number;
  /** The weeks of "Last 3 months", as on the own Profile. */
  bars: ChartBar[];
}

/** What the server did with one item. */
export type FeedSendResult = 'ok' | 'kept' | 'old' | 'many' | 'refused' | 'none';

/** One line of the answer of `member_feed_send`. */
export interface FeedSendDone {
  /** The workout's id on the phone. */
  id: string;
  result: FeedSendResult;
  post: number | null;
  v: number | null;
  /** When gym mates see it, Indian time ("2026-12-28T22:00"); null for a post that is not there or kept private. */
  showAt: string | null;
}

/** The answer of `member_feed_send`. */
export interface FeedSendAnswer {
  done: FeedSendDone[];
  /** The clock of the server (ms); null when it is not in the answer. */
  now: number | null;
}

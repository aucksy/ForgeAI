/**
 * R-1402 (openspec gym-feed, design D1.8): the page "Gym feed" of the panel. This file reads the server's answers
 * (supabase/migrations/0239_gym_feed.sql, owner_feed and its four changes) and holds the words. A value that is not as
 * it should be gives null or is left out: the page never breaks on it. The gym never learns who reported, and that a
 * report is only with HQ: the answer does not have it. PURE.
 */
import { t } from '../lang/lang';
import { addDays, formatDayShort, isValidDateISO, type DateISO } from './dates';

/**
 * Is the app version with the feed in both stores? Until then nobody can turn it on, so the page says so in place of the
 * message for the WhatsApp group. Task 3.11 sets it to true in the panel deploy of live step 5 (design D3.6).
 */
export const FEED_APP_OUT: boolean = false;

/** After "Turn off", the posts are kept this long (0239: _feed_tidy). */
export const FEED_KEEP_DAYS = 30;
export const STOP_REASON = { min: 3, max: 200 } as const;

export type FeedReason = 'rude' | 'photo' | 'pretend' | 'other';
export type FeedSide = 'gym' | 'hq';

interface FeedWho {
  gym: string;
  roster: string;
  name: string;
  /** null with one branch. */
  branch: string | null;
}

export interface FeedReport extends FeedWho {
  id: number;
  kind: 'post' | 'person';
  reason: FeedReason;
  /** What was reported, as it was at that moment. */
  workout: string | null;
  /** Only the exercise names that the member made up. */
  exercises: string[];
  line: string | null;
  photo: string | null;
  on: DateISO | null;
  /** 'hq': MettleUp answered it; the gym has no button. */
  state: 'open' | 'hq';
  decision: 'removed' | 'kept' | null;
}

export interface FeedPost extends FeedWho {
  id: number;
  person: number;
  day: DateISO;
  workout: string;
  min: number;
  kg: number;
  likes: number;
}

export interface FeedRemoved extends FeedWho {
  id: number;
  person: number;
  day: DateISO;
  workout: string;
  on: DateISO | null;
  by: FeedSide;
  who: string | null;
}

export interface FeedStopped extends FeedWho {
  reason: string;
  by: FeedSide;
  who: string | null;
  on: DateISO | null;
}

export interface FeedAnswer {
  /** The owner: may stop a member and switch the feed on or off. */
  canStop: boolean;
  on: boolean;
  /** The day the owner turned it off; null with `on` false = MettleUp has it closed for all gyms. */
  offAt: DateISO | null;
  sharing: number;
  members: number;
  reports: FeedReport[];
  posts: FeedPost[];
  more: boolean;
  removed: FeedRemoved[];
  /** person -> the picture for an <img>. */
  photos: ReadonlyMap<number, string>;
  stopped: FeedStopped[];
}

type Row = Record<string, unknown>;
const isObj = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isObj) : []);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const idOf = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);
const dayOf = (v: unknown): DateISO | null => (typeof v === 'string' && isValidDateISO(v) ? v : null);
const REASONS: readonly FeedReason[] = ['rude', 'photo', 'pretend', 'other'];

/** A picture from the server as an <img> address: a small JPEG in base64, nothing else. */
export function photoSrc(v: unknown): string | null {
  return typeof v === 'string' && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(v) ? `data:image/jpeg;base64,${v}` : null;
}

function whoOf(r: Row): FeedWho | null {
  const gym = text(r.gym);
  const roster = text(r.roster);
  return gym && roster ? { gym, roster, name: text(r.name) ?? 'A member', branch: text(r.branch) } : null;
}

function reportFrom(r: Row): FeedReport | null {
  const id = idOf(r.id);
  const who = whoOf(r);
  if (id === null || !who || (r.kind !== 'post' && r.kind !== 'person')) return null;
  const copy = isObj(r.copy) ? r.copy : {};
  return {
    ...who,
    id,
    kind: r.kind,
    reason: REASONS.includes(r.reason as FeedReason) ? (r.reason as FeedReason) : 'other',
    workout: text(copy.workout),
    exercises: (Array.isArray(copy.ex) ? copy.ex : []).map(text).filter((x): x is string => x !== null),
    line: text(copy.line),
    photo: photoSrc(r.photo),
    on: dayOf(r.on),
    state: r.state === 'hq' ? 'hq' : 'open',
    decision: r.decision === 'removed' || r.decision === 'kept' ? r.decision : null,
  };
}

function postFrom(r: Row): FeedPost | null {
  const id = idOf(r.id);
  const who = whoOf(r);
  const day = dayOf(r.day);
  if (id === null || !who || !day) return null;
  return { ...who, id, person: idOf(r.person) ?? 0, day, workout: text(r.workout) ?? 'Workout', min: count(r.min), kg: count(r.kg), likes: count(r.likes) };
}

const sideOf = (v: unknown): FeedSide => (v === 'hq' ? 'hq' : 'gym');

function removedFrom(r: Row): FeedRemoved | null {
  const p = postFrom(r);
  if (!p) return null;
  const { min: _min, kg: _kg, likes: _likes, ...post } = p;
  return { ...post, on: dayOf(r.on), by: sideOf(r.by), who: text(r.who) };
}

/** The list of stopped members (owner_feed and owner_feed_stop give the same). */
export function stoppedFrom(raw: unknown): FeedStopped[] {
  return rows(raw).flatMap((r) => {
    const who = whoOf(r);
    return who ? [{ ...who, reason: text(r.reason) ?? '', by: sideOf(r.by), who: text(r.who), on: dayOf(r.on) }] : [];
  });
}

const kept = <T,>(list: (T | null)[]): T[] => list.filter((x): x is T => x !== null);

/** owner_feed's answer, checked; null when it is not one. */
export function feedFrom(raw: unknown): FeedAnswer | null {
  if (!isObj(raw) || !Array.isArray(raw.posts) || typeof raw.on !== 'boolean') return null;
  const photos = new Map<number, string>();
  for (const p of Array.isArray(raw.photos) ? raw.photos : []) {
    const person = Array.isArray(p) ? idOf(p[0]) : null;
    const src = Array.isArray(p) ? photoSrc(p[1]) : null;
    if (person !== null && src) photos.set(person, src);
  }
  return {
    canStop: raw.canStop === true,
    on: raw.on,
    offAt: dayOf(raw.offAt),
    sharing: count(raw.sharing),
    members: count(raw.members),
    reports: kept(rows(raw.reports).map(reportFrom)),
    posts: kept(rows(raw.posts).map(postFrom)),
    more: raw.more === true,
    removed: kept(rows(raw.removed).map(removedFrom)),
    photos,
    stopped: stoppedFrom(raw.stopped),
  };
}

/** "Show more": the next page behind what is there. A post that is in both stands once. */
export function withMore(now: FeedAnswer, next: FeedAnswer): FeedAnswer {
  const have = new Set(now.posts.map((p) => p.id));
  return { ...next, posts: [...now.posts, ...next.posts.filter((p) => !have.has(p.id))], photos: new Map([...now.photos, ...next.photos]) };
}

/** What "Show more" asks with: the day and id of the post at the end. */
export function beforeOf(a: Pick<FeedAnswer, 'posts'>): [DateISO, string] | null {
  const end = a.posts[a.posts.length - 1];
  return end ? [end.day, String(end.id)] : null;
}

export const isStopped = (a: Pick<FeedAnswer, 'stopped'>, w: Pick<FeedWho, 'gym' | 'roster'>): boolean => a.stopped.some((s) => s.gym === w.gym && s.roster === w.roster);

// ---------------------------------------------------------------- words (in the owner's language)

/** Short words that stay on one line together ("1 h 5 min", "17 Oct"). */
export const keep = (s: string): string => s.replace(/ /g, '\u00a0');

export function sharingWords(a: Pick<FeedAnswer, 'sharing' | 'members'>): string {
  // A person can share and have left the app's member list a moment ago: never "13 of 12".
  const members = Math.max(a.members, a.sharing);
  return a.sharing === 1 ? t('1 of {members} members in the app shares their workouts', { members }) : t('{n} of {members} members in the app share their workouts', { n: a.sharing, members });
}

export function reasonWords(r: FeedReason): string {
  if (r === 'rude') return t('Rude or sexual');
  if (r === 'photo') return t('The photo is not okay');
  if (r === 'pretend') return t('Pretends to be someone else');
  return t('Something else');
}

/** What was reported, in one short line for each thing. */
export function reportedLines(r: FeedReport): string[] {
  if (r.kind === 'person') return [r.photo ? t('Profile photo and name') : t('Profile name'), ...(r.line ? [t('Profile line: “{line}”', { line: r.line })] : [])];
  return [t('Workout: “{name}”', { name: r.workout ?? 'Workout' }), ...(r.exercises.length ? [t('Exercise names that the member wrote: {names}', { names: r.exercises.join(', ') })] : [])];
}

/** When an open report must be answered: the app promises 24 hours, and the server gives the day. '' for an answered one. */
export function answerBy(r: Pick<FeedReport, 'state' | 'on'>, today: DateISO): string {
  if (r.state !== 'open' || !r.on) return '';
  const end = addDays(r.on, 1);
  if (today < end) return t('Please answer by {day}.', { day: keep(formatDayShort(end)) });
  return today === end ? t('Please answer now.') : t('The 24 hours are over. Please answer now.');
}

/** "1 h 5 min", "45 min"; '' for 0. */
export function timeWords(min: number): string {
  const m = Math.round(min);
  if (m <= 0) return '';
  if (m < 60) return t('{m} min', { m });
  return m % 60 === 0 ? t('{h} h', { h: m / 60 }) : t('{h} h {m} min', { h: Math.floor(m / 60), m: m % 60 });
}

/** "1 h 5 min · 4,250 kg lifted · 3 likes": a number that is 0 is left out; a narrow phone breaks it only after a dot. */
export function postNumbers(p: Pick<FeedPost, 'min' | 'kg' | 'likes'>): string {
  return [
    timeWords(p.min),
    p.kg > 0 ? t('{kg} kg lifted', { kg: Math.round(p.kg).toLocaleString('en-IN') }) : '',
    p.likes === 1 ? t('1 like') : p.likes > 1 ? t('{n} likes', { n: p.likes }) : '',
  ]
    .filter(Boolean)
    .map(keep)
    .join('\u00a0· ');
}

/** "Removed by MettleUp" / "Removed by Sunita on 28 Dec". */
export function removedWords(r: Pick<FeedRemoved, 'by' | 'who' | 'on'>): string {
  if (r.by === 'hq') return t('Removed by MettleUp. Only MettleUp can put it back.');
  const day = r.on ? keep(formatDayShort(r.on)) : '';
  if (r.who && day) return t('Removed by {who} on {day}', { who: r.who, day });
  return day ? t('Removed on {day}', { day }) : t('Removed');
}

export function stoppedWords(s: Pick<FeedStopped, 'by' | 'who' | 'on'>): string {
  if (s.by === 'hq') return t('Stopped by MettleUp. Only MettleUp can allow them again.');
  const day = s.on ? keep(formatDayShort(s.on)) : '';
  if (s.who && day) return t('Stopped by {who} on {day}', { who: s.who, day });
  return day ? t('Stopped on {day}', { day }) : t('Stopped');
}

/** The line of the card while the feed is off. */
export function offWords(a: Pick<FeedAnswer, 'offAt'>): string {
  if (!a.offAt) return t('MettleUp has closed the Gym feed for all gyms for now. Members do not see it.');
  return t('The Gym feed is off. Posts will be deleted on {day}.', { day: keep(formatDayShort(addDays(a.offAt, FEED_KEEP_DAYS))) });
}

export const inviteMessage = (): string =>
  t('Hi everyone! Our gym has a feed in the MettleUp app now. Turn it on under Gym, then Feed, and we can see each other’s workouts. Only members of our gym can see it.');

/** The reason as the server keeps it, or null when it is too short or too long. */
export function stopReason(typed: string): string | null {
  const s = typed.replace(/\s+/g, ' ').trim();
  return s.length >= STOP_REASON.min && s.length <= STOP_REASON.max ? s : null;
}

/** Plain words for a refusal of the feed's own, or null for any other. After these the page reads the list again. */
export function feedErrorWords(err: unknown): string | null {
  const msg = err instanceof Error ? err.message : isObj(err) && 'message' in err ? String(err.message) : String(err);
  if (/\bOWNER_ONLY\b/.test(msg)) return t('Only the owner can do this.');
  if (/\bNOT_ALLOWED\b/.test(msg)) return t('Only the owner and the front desk can open this page.');
  if (/\bDECIDED\b/.test(msg)) return t('Somebody answered this report already. The list is up to date now.');
  if (/\bBY_METTLEUP\b/.test(msg)) return t('MettleUp decided this, so the gym cannot change it.');
  if (/\bTOO_LATE\b/.test(msg)) return t('This workout was removed more than 30 days ago, so it cannot come back.');
  return null;
}

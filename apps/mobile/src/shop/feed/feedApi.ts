/** F153 Gym feed: the calls to the server (design D1.4). A gym server without the feed answers `missing`: no words, no error. */
import { GYM_READ_MS, GYM_WRITE_MS, gymCall } from '../gymApi';
import { feedAnswerFrom, feedBlockFrom, feedBlockedFrom, feedLikeFrom, feedMeFrom, feedPersonFrom, feedReportFrom, feedSendFrom } from './feedAnswer';
import type { FeedAnswer, FeedAsk, FeedBlocked, FeedItem, FeedMe, FeedPersonAnswer, FeedReport, FeedReportAnswer, FeedSendAnswer } from './feedTypes';
import { rankingAnswerFrom, type OwnNumbers, type RankingAnswer } from './ranking';

/** `offline`: no internet. `failed`: a slow server, or an answer that cannot be read. The others are the server's own words. */
export type FeedNo = 'missing' | 'offline' | 'failed' | 'CLOSED' | 'INVALID' | 'SLOW_DOWN' | 'BAD_KEY' | 'PHOTO' | 'LINE' | 'FULL';
export type FeedCall<T> = { ok: true; data: T } | { ok: false; why: FeedNo };

const SAID: readonly FeedNo[] = ['CLOSED', 'INVALID', 'SLOW_DOWN', 'BAD_KEY', 'PHOTO', 'LINE', 'FULL'];

async function ask<T>(fn: string, args: Record<string, unknown>, ms: number, read: (raw: unknown) => T | null): Promise<FeedCall<T>> {
  const r = await gymCall(fn, args, ms);
  if (!r.ok) {
    if (r.noSuchFunction) return { ok: false, why: 'missing' };
    const why = SAID.find((k) => k === r.message?.trim());
    if (r.error.kind !== 'offline' && r.error.kind !== 'timeout') console.warn(`[feed] ${fn} was not accepted`, why ?? r.error.kind);
    return { ok: false, why: why ?? (r.error.kind === 'offline' && !r.error.answered ? 'offline' : 'failed') };
  }
  const data = read(r.data);
  if (data == null) console.warn(`[feed] the answer of ${fn} could not be read`);
  return data == null ? { ok: false, why: 'failed' } : { ok: true, data };
}

export type FeedQuestion = FeedAsk & { own?: OwnNumbers; mine?: true };

export const apiFeed = (key: string, q: FeedQuestion): Promise<FeedCall<FeedAnswer>> => ask('member_feed', { p_key: key, p_ask: q }, GYM_READ_MS, feedAnswerFrom);

export const apiFeedPerson = (key: string, person: number, q: FeedAsk): Promise<FeedCall<FeedPersonAnswer>> =>
  ask('member_feed_person', { p_key: key, p_person: person, p_ask: q }, GYM_READ_MS, feedPersonFrom);

export const apiFeedReport = (key: string, r: Pick<FeedReport, 'kind' | 'id' | 'reason'>): Promise<FeedCall<FeedReportAnswer>> =>
  ask('member_feed_report', { p_key: key, p_report: { [r.kind]: r.id, reason: r.reason } }, GYM_WRITE_MS, feedReportFrom);

/** 'gone': the server does not show this person to the member any more. */
export const apiFeedBlock = (key: string, person: number): Promise<FeedCall<FeedBlocked[] | 'gone'>> => ask('member_feed_block', { p_key: key, p_person: person }, GYM_WRITE_MS, feedBlockFrom);

/** The people this member blocked; with `block` that one is taken back first. */
export const apiFeedUnblock = (key: string, block: number | null): Promise<FeedCall<FeedBlocked[]>> =>
  ask('member_feed_unblock', { p_key: key, p_block: block }, block == null ? GYM_READ_MS : GYM_WRITE_MS, feedBlockedFrom);

export interface RankingQuestion {
  faces: FeedAsk['faces'];
  own?: OwnNumbers;
}
export const apiRanking = (key: string, q: RankingQuestion): Promise<FeedCall<RankingAnswer>> => ask('member_ranking', { p_key: key, p_ask: q }, GYM_READ_MS, rankingAnswerFrom);

/** What the switch sends (design D1.4, `member_feed_on`). */
export interface FeedOnSend {
  terms: string;
  photo: string | null;
  line: string | null;
  post: (FeedItem & { sum?: string }) | null;
  sum?: string;
  base?: string;
}
export const apiFeedOn = (key: string, me: FeedOnSend): Promise<FeedCall<FeedAnswer>> => ask('member_feed_on', { p_key: key, p_me: me }, GYM_WRITE_MS, feedAnswerFrom);

export const apiFeedOff = (key: string): Promise<FeedCall<true>> => ask('member_feed_off', { p_key: key }, GYM_WRITE_MS, () => true as const);

export const apiFeedMe = (key: string, change: { photo?: string | null; line?: string | null; likesPush?: boolean }): Promise<FeedCall<FeedMe>> =>
  ask('member_feed_me', { p_key: key, p_me: change }, GYM_WRITE_MS, feedMeFrom);

export type FeedSendItem = { op: 'drop' | 'keep'; id: string; day: string } | ({ op: 'put' | 'edit' | 'show'; sum?: string } & FeedItem);
export interface FeedSend {
  items: FeedSendItem[];
  sum?: string;
  base?: string;
}
export const apiFeedSend = (key: string, send: FeedSend): Promise<FeedCall<FeedSendAnswer>> => ask('member_feed_send', { p_key: key, p_send: send }, GYM_WRITE_MS, feedSendFrom);

/** Likes in one call, at most 40: true = like, false = taken back. The answer: the posts that are not there any more. */
export const apiFeedLike = (key: string, likes: [post: number, on: boolean][]): Promise<FeedCall<number[]>> => ask('member_feed_like', { p_key: key, p_likes: likes }, GYM_WRITE_MS, feedLikeFrom);

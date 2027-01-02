/**
 * F687 (openspec app-first-messages, D3 and D8): the three calls of a ready message in the MettleUp app (supabase 0242): who
 * gets it and with which words (the look), the send, and who was told in the past 3 days. Each answer is checked here, and a
 * send has exactly three ends: sent, refused, or no answer. After "no answer" the same key goes again, so nobody gets it twice.
 */
import { isStillSaving, newOnceAction } from '../../lib/onceId';
import { noticeMarksFromAnswer, NOTICE_STATES, type NoticeLook, type NoticeMark, type NoticePerson, type NoticeSent, type NoticeState } from '../logic/appNotice';
import type { MessageLang } from '../logic/messageWords';
import type { MessageKind } from '../logic/whatsapp';
import { isNoSuchFunction } from '../logic/workoutOffer';
import { call } from './api';
import { errorCode, errorWords } from './logic';

/** The most people of one look or one send (the server refuses more). */
export const NOTICE_MAX = 1_000;
/** The most letters of the desk's own words to one member. */
export const NOTICE_TEXT_MAX = 400;

type Row = Record<string, unknown>;
const isRow = (x: unknown): x is Row => typeof x === 'object' && x !== null && !Array.isArray(x);
const day = (x: unknown): string | null => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);

/** One person of an answer. A state that this panel does not know: left out, and the page then sends them nothing. */
function personOf(raw: unknown): NoticePerson[] {
  if (!isRow(raw) || typeof raw.id !== 'string') return [];
  const state = NOTICE_STATES.find((s): s is NoticeState => s === raw.state);
  if (!state) return [];
  return [
    {
      id: raw.id,
      state,
      ...(typeof raw.body === 'string' ? { body: raw.body } : {}),
      ...(day(raw.payBy) ? { payBy: day(raw.payBy) } : {}),
      ...(typeof raw.got === 'number' ? { got: raw.got } : {}),
    },
  ];
}
const peopleOf = (raw: unknown): NoticePerson[] => (Array.isArray(raw) ? raw.flatMap(personOf) : []);

/** The list in parts the server takes. Never a part of one person from a longer list: the server has other rules for one. PURE. */
export function partsOfList(ids: readonly string[]): string[][] {
  const parts = Math.ceil(ids.length / NOTICE_MAX);
  const size = Math.ceil(ids.length / Math.max(1, parts));
  return Array.from({ length: parts }, (_, i) => ids.slice(i * size, (i + 1) * size));
}

/**
 * No messages in the app for this sign-in: this gym's server does not have 0242, or the person is a trainer (the server lets
 * only the owner and the front desk). The page is then the WhatsApp page of before, with no app button and no fault line.
 */
export const noNoticesHere = (e: unknown): boolean => isNoSuchFunction(e) || /\bNOT_ALLOWED\b/.test(String((e as { message?: unknown } | null)?.message ?? e));

/** 'old' = no messages in the app here (`noNoticesHere`). 'failed' = no answer, or refused. */
export type LookEnd = { end: 'ok'; look: NoticeLook } | { end: 'old' } | { end: 'failed' };

/** Who gets this message in the app, with the words each of them reads. Never throws. */
export async function lookNotice(key: string, o: { kind: MessageKind; lang: MessageLang; people: readonly string[] }): Promise<LookEnd> {
  try {
    const answers = await Promise.all(
      partsOfList(o.people).map(async (part): Promise<NoticeLook> => {
        const r = await call<unknown>('desk_notice_look', { p_key: key, p_kind: o.kind, p_lang: o.lang, p_people: part });
        if (!isRow(r) || r.ok !== true || typeof r.title !== 'string' || !Array.isArray(r.people)) throw new Error('not an answer of desk_notice_look');
        return { ok: true, title: r.title, full: r.full === true, people: peopleOf(r.people) };
      }),
    );
    return { end: 'ok', look: { ok: true, title: answers[0]?.title ?? '', full: answers.some((a) => a.full), people: answers.flatMap((a) => a.people) } };
  } catch (e) {
    if (noNoticesHere(e)) return { end: 'old' };
    console.warn('[messages] who gets this in the app was not read', e);
    return { end: 'failed' };
  }
}

/** The key of a send: the same one for every try, also after a change of the words, until the server answered. */
export interface NoticeKey {
  id: () => string;
  answered: () => void;
}
/** One for each opening of a page (keep it in a ref). */
export function noticeKey(): NoticeKey {
  let id = newOnceAction();
  return {
    id: () => id,
    answered: () => {
      id = newOnceAction();
    },
  };
}

/** `full` = the safety stop of the gym (300 a day). 'no_answer' = it may have gone: say so, and try again with the same key. */
export type SendEnd = { end: 'sent'; sent: NoticeSent } | { end: 'refused'; words: string; full: boolean } | { end: 'old' } | { end: 'no_answer' };

/**
 * Did the server say no? A refusal comes from the database or from PostgREST and has a code, and then nothing was sent.
 * Without a code (no internet, too slow, a fault page on the way) nobody knows. "The first try still runs" is no refusal.
 */
function saidNo(e: unknown): boolean {
  if (isStillSaving(e)) return false;
  if (errorCode(e) === 'DEMO') return true;
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code !== '';
}

/** Send it in the app. `people` = only the ones the page shows under "MettleUp app". `text` = the desk's own words, to one. Never throws. */
export async function sendNotice(key: string, o: { kind: MessageKind; lang: MessageLang; people: readonly string[]; once: NoticeKey; text?: string | null }): Promise<SendEnd> {
  try {
    const r = await call<unknown>('desk_notice_send', { p_key: key, p_kind: o.kind, p_lang: o.lang, p_people: [...o.people], p_once: o.once.id(), p_text: o.text ?? null });
    if (!isRow(r) || r.ok !== true || typeof r.sent !== 'number') throw new Error('not an answer of desk_notice_send');
    o.once.answered();
    return { end: 'sent', sent: { ok: true, messageId: typeof r.messageId === 'string' ? r.messageId : null, sent: r.sent, notSent: peopleOf(r.notSent), ...(r.again === true ? { again: true } : {}) } };
  } catch (e) {
    if (noNoticesHere(e)) return { end: 'old' };
    console.warn('[messages] the message in the app did not go', e);
    if (!saidNo(e)) return { end: 'no_answer' };
    o.once.answered();
    return { end: 'refused', words: errorWords(e), full: errorCode(e) === 'TOO_MANY' };
  }
}

/** The newest ready message each member got in the app, 3 days back. Throws PGRST202 on a server without 0242. */
export async function listNotices(key: string): Promise<NoticeMark[]> {
  return noticeMarksFromAnswer(await call<unknown>('desk_notice_marks', { p_key: key }));
}

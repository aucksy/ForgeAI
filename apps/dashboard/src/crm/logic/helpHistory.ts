/**
 * "Your questions" in the gym admin panel's Help and feedback (R-319 item 10, R-320). The PURE half; a
 * twin of the member app's apps/mobile/src/lib/helpHistory.ts (same server, same rules): change both.
 *
 * Every question sent from this browser is kept in this browser (localStorage, newest first, at most
 * HELP_KEEP), with the AI's answer, the "Did this solve it?" tap and the MettleUp team's reply. Each
 * question carries its own random secret (`key`); only its hash is on the server, which hands the answer
 * and reply back only for this browser's id + that secret (deploy/panel/help.js /api/help/replies).
 *
 * R-1320 (gym panel only; the member app has no twin of it): a signed-in person's questions and all our replies also
 * come from the server (/api/help/mine), on every device. A question that this browser did not know has no secret here;
 * it gets a made-up key (SERVER_KEY) that is never sent.
 */

/** One reply from the MettleUp team. */
export interface HelpReplyLine {
  text: string;
  at: string;
}

export interface HelpQuestion {
  /** This question's secret (also its id in this browser). */
  key: string;
  /** The server's message id, once known. */
  id: number | null;
  text: string;
  /** ms since 1970, when it was sent. */
  at: number;
  /** true while the answer has not come back yet. */
  waiting: boolean;
  /** The AI's answer ('' when none). */
  answer: string;
  /** The answer was written by the AI (false: the plain thanks). */
  ai: boolean;
  /** 'yes' the AI answered from the help pages, 'no' it said the team will reply, 'none' no AI answer, '' not known. */
  covered: '' | 'yes' | 'no' | 'none';
  rated: 'yes' | 'no' | null;
  /** The newest reply alone. */
  reply: string;
  replyAt: string;
  /** Every reply, oldest first (R-1320). */
  replies: HelpReplyLine[];
  /** The newest reply was shown on the Help screen. */
  replySeen: boolean;
}

/** One question as /api/help/replies hands it back. */
export interface ServerHelpItem {
  key: string;
  id: number;
  answer: string;
  covered: string;
  reply: string;
  replyAt: string;
  replies: HelpReplyLine[];
}

/** One question as /api/help/mine hands it back (R-1320). `key`: this browser's own secret, else null. */
export interface MineItem extends Omit<ServerHelpItem, 'key'> {
  key: string | null;
  text: string;
  /** ms since 1970. */
  at: number;
  helped: HelpQuestion['rated'];
}

/** R-1320: the made-up key of a question that this browser did not know: this + its id with 10 digits. */
const SERVER_KEY = 'server-question-';
/** R-1320: a reply older than this is not "New" on a device that never showed it. */
export const REPLY_FRESH_MS = 14 * 24 * 60 * 60 * 1000;
/** R-1320: the bell shows at most this many replies. */
export const BELL_REPLIES = 3;

export const HELP_KEEP = 30;
/** After this long with no answer, a waiting question reads "the team will reply". */
export const WAIT_MS = 2 * 60 * 1000;
/** The server takes at most this many secrets per ask. */
export const ASK_MAX = 50;

export const HELP_HISTORY_WORDS = {
  title: 'Your questions',
  empty: 'Questions you send from this browser show here, with their answers.',
  /** R-1320: a signed-in person's questions follow them to every device. */
  emptySignedIn: 'Questions you send to MettleUp show here, with their answers.',
  waiting: 'Waiting for the answer. It usually takes a few seconds.',
  sending: 'Sending. The answer usually takes a few seconds.',
  teamWillReply: 'The MettleUp team will reply here.',
  replyTitle: 'Reply from the MettleUp team',
  newBadge: 'New',
  aiTitle: 'Answer',
  youSaidYes: 'You said this solved it.',
  youSaidNo: 'You said this did not solve it. The MettleUp team will reply here.',
  // R-1320: the line in the bell (drawn through t()), and what the bell's spoken label adds.
  bellTitle: 'The MettleUp team replied to your question',
  bellButton: 'Read the reply',
  bellSpoken: 'The MettleUp team replied to you',
} as const;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const coveredOf = (v: unknown): HelpQuestion['covered'] => (v === 'yes' || v === 'no' || v === 'none' ? v : '');

/** The replies of one question, oldest first; without a list (an older save or server) the one reply. PURE. */
function repliesFrom(raw: unknown, reply: string, replyAt: string): HelpReplyLine[] {
  const list = (Array.isArray(raw) ? raw : []).filter(isObj).map((v) => ({ text: str(v.text).trim(), at: str(v.at) })).filter((v) => v.text);
  return list.length || !reply.trim() ? list : [{ text: reply.trim(), at: replyAt }];
}

/** A secret as the server accepts it. PURE. */
export function isHelpKey(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9-]{20,80}$/.test(v);
}

/** The saved list, checked (anything broken is dropped). PURE. */
export function parseHistory(raw: string | null): HelpQuestion[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return []; // quiet: a broken saved list starts again empty (the caller logs reads that fail)
  }
  if (!Array.isArray(data)) return [];
  const out: HelpQuestion[] = [];
  for (const v of data) {
    if (!isObj(v) || !isHelpKey(v.key) || typeof v.text !== 'string' || typeof v.at !== 'number') continue;
    out.push({
      key: v.key,
      id: typeof v.id === 'number' && v.id > 0 ? v.id : null,
      text: v.text,
      at: v.at,
      waiting: v.waiting === true,
      answer: str(v.answer),
      ai: v.ai === true,
      covered: coveredOf(v.covered),
      rated: v.rated === 'yes' || v.rated === 'no' ? v.rated : null,
      reply: str(v.reply),
      replyAt: str(v.replyAt),
      replies: repliesFrom(v.replies, str(v.reply), str(v.replyAt)),
      replySeen: v.replySeen === true,
    });
  }
  return out.slice(0, HELP_KEEP);
}

/** A question just being sent: on top, waiting. PURE. */
export function addQuestion(list: readonly HelpQuestion[], key: string, text: string, now: number): HelpQuestion[] {
  const q: HelpQuestion = { key, id: null, text, at: now, waiting: true, answer: '', ai: false, covered: '', rated: null, reply: '', replyAt: '', replies: [], replySeen: false };
  return [q, ...list.filter((x) => x.key !== key)].slice(0, HELP_KEEP);
}

/**
 * What the help box answered. `result` null = it was not sent (the question is taken off the list; its
 * words stay in the box to send again). PURE.
 */
export function settleQuestion(
  list: readonly HelpQuestion[],
  key: string,
  result: { id: number | null; answer: string; ai: boolean; covered?: boolean } | null,
): HelpQuestion[] {
  if (!result) return list.filter((q) => q.key !== key);
  // R-1320: sent again after a lost answer: the server's list may have brought the first try already.
  const once = list.filter((q) => q.key === key || result.id === null || q.id !== result.id || !q.key.startsWith(SERVER_KEY));
  return once.map((q) =>
    q.key !== key
      ? q
      : {
          ...q,
          id: result.id ?? q.id,
          waiting: false,
          answer: result.ai ? result.answer : '',
          ai: result.ai,
          covered: result.ai ? (result.covered ? 'yes' : 'no') : 'none',
        },
  );
}

/** The "Did this solve it?" tap, kept. PURE. */
export function rateQuestion(list: readonly HelpQuestion[], id: number, helped: 'yes' | 'no'): HelpQuestion[] {
  return list.map((q) => (q.id === id ? { ...q, rated: helped } : q));
}

/** /api/help/replies' answer, checked. PURE. */
export function serverItemsFrom(raw: unknown): ServerHelpItem[] {
  const items = isObj(raw) && Array.isArray(raw.items) ? raw.items : [];
  const out: ServerHelpItem[] = [];
  for (const v of items) {
    if (!isObj(v) || !isHelpKey(v.key) || typeof v.id !== 'number') continue;
    out.push({
      key: v.key,
      id: v.id,
      answer: str(v.answer),
      covered: str(v.covered),
      reply: str(v.reply),
      replyAt: str(v.replyAt),
      replies: repliesFrom(v.replies, str(v.reply), str(v.replyAt)),
    });
  }
  return out;
}

/** The server's answers and replies merged in. A new or changed reply is "New" again. PURE. */
export function mergeServer(list: readonly HelpQuestion[], items: readonly ServerHelpItem[]): HelpQuestion[] {
  const by = new Map(items.map((i) => [i.key, i]));
  return list.map((q) => {
    const s = by.get(q.key);
    return s ? mergeOne(q, s) : q;
  });
}

function mergeOne(q: HelpQuestion, s: Omit<ServerHelpItem, 'key'>): HelpQuestion {
  const covered = coveredOf(s.covered) || q.covered;
  const next: HelpQuestion = { ...q, id: s.id, covered };
  // An answer the browser missed (it gave up waiting): taken from the server.
  if (!q.answer && s.answer.trim()) {
    next.answer = s.answer.trim();
    next.ai = covered === 'yes' || covered === 'no';
  }
  if (q.waiting && (s.answer.trim() || covered)) next.waiting = false;
  if (s.replies.length > 0) next.replies = s.replies;
  if (s.reply.trim() && (s.reply.trim() !== q.reply || s.replyAt !== q.replyAt)) {
    next.reply = s.reply.trim();
    next.replyAt = s.replyAt;
    next.replySeen = false;
  }
  return next;
}

/** /api/help/mine's answer, checked: a question without a real id, date or words is left out. PURE. */
export function mineItemsFrom(raw: unknown): MineItem[] {
  const items = isObj(raw) && Array.isArray(raw.items) ? raw.items : [];
  const out: MineItem[] = [];
  for (const v of items) {
    if (!isObj(v) || typeof v.id !== 'number' || !Number.isInteger(v.id) || v.id <= 0) continue;
    const at = Date.parse(str(v.at));
    if (Number.isNaN(at) || !str(v.text).trim()) continue;
    out.push({
      key: isHelpKey(v.key) ? v.key : null,
      id: v.id,
      text: str(v.text),
      at,
      answer: str(v.answer),
      covered: str(v.covered),
      helped: v.helped === 'yes' || v.helped === 'no' ? v.helped : null,
      reply: str(v.reply),
      replyAt: str(v.replyAt),
      replies: repliesFrom(v.replies, str(v.reply), str(v.replyAt)),
    });
  }
  return out;
}

/** The mark that says "this reply was read in this browser": no words, no person. PURE. */
export const readMark = (id: number, replyAt: string): string => `${id}:${replyAt}`;

/** Is this reply young enough to be "New" on a device that never showed it? PURE. */
export const replyFresh = (replyAt: string, now: number): boolean => now - Date.parse(replyAt) <= REPLY_FRESH_MS;

/**
 * R-1320: this browser's list and the server's list of the same person as one: each question one time (the same secret
 * or the same id), newest first, at most HELP_KEEP. A question that has no id yet always stays (it is on its
 * way). When the list is full, the oldest questions without an unread reply go first, no matter which device asked them:
 * so what the same person asks on a phone is never hidden behind older questions of this computer. `marks`: the replies that were read in this browser. PURE.
 */
export function joinServerList(local: readonly HelpQuestion[], items: readonly MineItem[], now: number, marks: readonly string[]): HelpQuestion[] {
  const read = new Set(marks);
  const used = new Set<HelpQuestion>();
  const joined = items.map((s): HelpQuestion => {
    const same = local.filter((q) => q.key === s.key || q.id === s.id);
    for (const q of same) used.add(q);
    const known = same.find((q) => !q.key.startsWith(SERVER_KEY)) ?? same[0];
    const blank: HelpQuestion = { ...addQuestion([], s.key ?? `${SERVER_KEY}${String(s.id).padStart(10, '0')}`, s.text, s.at)[0], waiting: false };
    const next = mergeOne(known ?? blank, s);
    const seen = next.replySeen || read.has(readMark(s.id, next.replyAt)) || (!known && !replyFresh(next.replyAt, now));
    return { ...next, rated: next.rated ?? s.helped, replySeen: Boolean(next.reply) && seen };
  });
  const rest = local.filter((q) => !used.has(q));
  const onTheWay = rest.filter((q) => q.id === null);
  const byNews = (a: HelpQuestion, b: HelpQuestion) => unseenReplies([b]) - unseenReplies([a]) || b.at - a.at;
  const known = [...rest.filter((q) => q.id !== null), ...joined].sort(byNews);
  return [...onTheWay, ...known.slice(0, Math.max(0, HELP_KEEP - onTheWay.length))].sort((a, b) => b.at - a.at).slice(0, HELP_KEEP);
}

/** R-1320: the replies the bell shows: not read yet, the newest reply first, at most BELL_REPLIES. PURE. */
export function replyRows(list: readonly HelpQuestion[]): HelpQuestion[] {
  return list
    .filter((q) => unseenReplies([q]) > 0)
    .sort((a, b) => (a.replyAt < b.replyAt ? 1 : a.replyAt > b.replyAt ? -1 : 0))
    .slice(0, BELL_REPLIES);
}

/** The secrets to ask the server about (newest first, at most ASK_MAX); never a made-up key. PURE. */
export function keysToAsk(list: readonly HelpQuestion[]): string[] {
  return list.map((q) => q.key).filter((k) => !k.startsWith(SERVER_KEY)).slice(0, ASK_MAX);
}

/** How many replies were not opened yet. PURE. */
export function unseenReplies(list: readonly HelpQuestion[]): number {
  return list.filter((q) => q.reply && !q.replySeen).length;
}

/** The newest reply of the question `key` was on the screen. PURE. */
export function markReplySeen(list: readonly HelpQuestion[], key: string): HelpQuestion[] {
  return list.map((q) => (q.key === key && q.reply && !q.replySeen ? { ...q, replySeen: true } : q));
}

export type QuestionShows = 'waiting' | 'answer' | 'team-will-reply' | 'thanks';

/** What a question shows under it. PURE. */
export function questionShows(q: HelpQuestion, now: number): QuestionShows {
  if (q.waiting && now - q.at < WAIT_MS) return 'waiting';
  if (q.answer) return 'answer';
  return q.reply ? 'thanks' : 'team-will-reply';
}

/** Is something still on its way (worth asking the server again soon)? PURE. */
export function anyWaiting(list: readonly HelpQuestion[], now: number): boolean {
  return list.some((q) => q.waiting && now - q.at < WAIT_MS);
}

/**
 * More → Send feedback (launch plan H7, inbox #39): the owner or the desk writes to MettleUp. The
 * message goes to the same site's /api/feedback (Cloudflare's feedback box, deploy/panel/feedback.js),
 * never to the gym's records. With it: the browser and the page. No name, no mobile number.
 *
 * F209 (owner 14 Nov 2026): the Help page also sends this device's sign-in key (header X-Forge-Key), so the gym pays
 * for the AI answer from its AI credits (20 questions = 1 credit). With no credit left the box answers from the help
 * pages instead (`credits` says why). Other senders (a delete request) send no key and are never counted.
 *
 * R-1320: with a sign-in key the question also carries the gym's code (HQ sees which gym asks), and syncHelp brings the
 * person's own questions and our replies to every device where they sign in.
 */

import { isDemoLocked } from '../../lib/demoLock';
import { newOnceAction, onceIdOf } from '../../lib/onceId';
import { readCloudGym, type CloudGym } from '../shop/cloudGym';
import {
  addQuestion,
  anyWaiting,
  joinServerList,
  keysToAsk,
  markReplySeen,
  mergeServer,
  mineItemsFrom,
  parseHistory,
  rateQuestion,
  readMark,
  replyFresh,
  serverItemsFrom,
  settleQuestion,
  type HelpQuestion,
} from './helpHistory';

export const FEEDBACK_MAX = 2000;

export const FEEDBACK_WORDS = {
  intro:
    'Ask a question and get an answer at once. Or tell us what works, what is hard, or what you want next. Hindi or English. On a phone you can tap the microphone on your keyboard to speak.',
  sent: 'Thanks! We read every message.',
  solved: 'Did this solve it?',
  thanksYes: 'Great! Glad it helped.',
  thanksNo: 'Got it. We reply as soon as we can.',
  aiNote: 'Answer written by AI from our help pages.',
  /** R-862: the same truth the member app tells (deploy/panel/help.js lines 7-8). */
  aiPrivacy:
    'When you send, Claude, an AI from Anthropic (USA), may read your message and which page you are on, to write a quick answer. We never send it your name or phone number.',
  // F209: the owner's way to more AI credits when an answer came from the help pages for want of credits.
  getCredits: 'Open AI Assistant',
  // R-1202: with no credits the assistant led back to Help. This button starts the message to us; it sends nothing.
  askCredits: 'Ask for credits',
  creditsStart: 'Please add AI credits to our gym. How many we want: ',
  /** The server's sentence (deploy/panel/helpPages.js): left out once he asked. */
  serverAsk: ' To get more, write to us here how many credits you want.',
  creditsAsked: 'We have your message about AI credits.',
  empty: 'Write something first.',
  offline: "Couldn't send. Check your internet and try again. Your message is still here.",
  /** R-946 (owner-approved 9 Dec 2026): no answer came back, so it may have been saved; sending again is safe (once id). */
  notConfirmed: 'We could not confirm this was sent. Try again.',
} as const;

/** Words with "credit" that are not about AI credits: a credit card, selling on credit, the sessions of a PT pack. */
const OTHER_CREDIT = /\bcredit\s*cards?\b|\bon\s+credit\b|\bpt[\s-]*credits?\b|क्रेडिट\s*(?:कार्ड|पर(?![\u0900-\u097F]))/gi;

/** Is this message about AI credits? PURE. */
export function asksForCredits(text: string): boolean {
  return /\bai[\s-]*credit|\bcredits\b|\d\s*credit\b|क्रेडिट/i.test(text.replace(OTHER_CREDIT, ' '));
}

/**
 * T22 (R-277): the help box's answer. `id` is the saved message, `ai` false = the plain thanks. F209: `credits` is why
 * the AI was not asked ('no_credits', 'day_limit', 'paused'): the text is then from the help pages.
 */
export type HelpReply = { id: number | null; text: string; ai: boolean; credits?: string };
export type FeedbackResult = { ok: true; reply?: HelpReply } | { ok: false; words: string };

/** What the box's answer means for the person. PURE. */
export function feedbackAnswer(status: number, body: unknown): FeedbackResult {
  if (status === 201) {
    const b = body && typeof body === 'object' ? (body as { id?: unknown; answer?: unknown; ai?: unknown; credits?: unknown }) : null;
    if (b && typeof b.answer === 'string' && b.answer.trim()) {
      const credits = typeof b.credits === 'string' && /^[a-z_]{1,20}$/.test(b.credits) ? b.credits : undefined;
      return { ok: true, reply: { id: typeof b.id === 'number' && b.id > 0 ? b.id : null, text: b.answer.trim(), ai: b.ai === true, ...(credits ? { credits } : {}) } };
    }
    return { ok: true };
  }
  const error =
    body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string' ? (body as { error: string }).error : '';
  return { ok: false, words: status >= 400 && status < 500 && error ? error : FEEDBACK_WORDS.offline };
}

/**
 * R-850 slice 1 (21 Dec 2026): on a shared desk computer the help questions, their replies and the sender id were
 * browser-wide, so the next person (or the next gym) saw them. Now they are kept per gym and person:
 * `<prefix>:<gymId>:<staffId or 'owner'>`, and 'local' for a browser-only gym (one person by design). Every sign-out
 * clears them (forgetHelpCopy, through signOutClean.ts). The old browser-wide keys are dropped unread.
 */
const SENDER_PREFIX = 'mettleup_feedback_sender';
const HISTORY_PREFIX = 'mettleup_help_questions';
/**
 * R-1320: the browser's random number from before the person's own number, until the server has moved every question of
 * this browser to the person. It starts with SENDER_PREFIX, so a sign-out clears it too.
 */
const OLD_SENDER_PREFIX = `${SENDER_PREFIX}_old`;
/**
 * R-1320: the replies that were read in this browser: a list of '<id>:<time of the reply>', no words and no person. A
 * sign-out does NOT clear it (its name starts with neither prefix), so a reply read at the desk is not "New" again.
 */
const READ_KEY = 'mettleup_help_read';
const READ_KEEP = 60;
/** R-1320: "Your questions" of this browser changed; listeners only read the saved list (readHistory). */
export const HELP_CHANGED_EVENT = 'forgeai:help-changed';
/** How often a sign-out cleared the questions on this page: a list that comes after it is not written. */
let cleared = 0;

type Store = (Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>) | null;
/** The demo gym keeps its questions for this tab only, so they never mix with a real gym's (R-119). */
const browserStore = (): Store => {
  try {
    if (isDemoLocked()) return typeof sessionStorage === 'undefined' ? null : sessionStorage;
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch (e) {
    console.warn('[help] this browser blocks its saved data; questions are not kept', e);
    return null;
  }
};

/** Whose help questions these are: '<gymId>:<staffId>' ('owner' for an owner key with no person), or 'local'. */
export function helpScope(gym: CloudGym | null = readCloudGym()): string {
  if (!gym) return 'local';
  return `${gym.gymId}:${gym.person?.staffId ?? 'owner'}`;
}

/** The old browser-wide keys: nobody can tell whose they are, so they are removed and shown to nobody. */
function dropOldKeys(store: Store): void {
  try {
    if (store?.getItem(HISTORY_PREFIX) !== null || store?.getItem(SENDER_PREFIX) !== null) {
      store?.removeItem?.(HISTORY_PREFIX);
      store?.removeItem?.(SENDER_PREFIX);
    }
  } catch (e) {
    console.warn('[help] could not remove the old questions of this browser', e);
  }
}

type ListStore = Pick<Storage, 'key' | 'length' | 'removeItem'>;
/** Both browser stores (each may be missing or blocked). */
function bothStores(): ListStore[] {
  const out: ListStore[] = [];
  try {
    if (typeof localStorage !== 'undefined') out.push(localStorage);
  } catch (e) {
    console.warn('[help] this browser blocks its saved data; nothing to clear there', e);
  }
  try {
    if (typeof sessionStorage !== 'undefined') out.push(sessionStorage);
  } catch (e) {
    console.warn('[help] this browser blocks its tab data; nothing to clear there', e);
  }
  return out;
}

/**
 * Sign-out: every help question, reply secret and sender id on this browser goes, in both stores, and the questions
 * still being sent are forgotten. The next person on this computer sees an empty "Your questions".
 */
export function forgetHelpCopy(stores: readonly ListStore[] = bothStores()): void {
  for (const st of stores) {
    try {
      const keys: string[] = [];
      for (let i = 0; i < st.length; i++) {
        const k = st.key(i);
        if (k && (k.startsWith(HISTORY_PREFIX) || k.startsWith(SENDER_PREFIX))) keys.push(k);
      }
      for (const k of keys) st.removeItem(k);
    } catch (e) {
      console.warn('[help] could not clear the questions of this browser', e);
    }
  }
  helpOpen.clear();
  cleared += 1;
}

const isSender = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(v);

/** A random id for this person on this browser, so only they can answer "Did this solve it?" for their own message. */
export function senderId(store: Store = browserStore(), scope: string = helpScope()): string {
  try {
    dropOldKeys(store);
    const key = `${SENDER_PREFIX}:${scope}`;
    const saved = store?.getItem(key);
    if (isSender(saved)) return saved;
    const id = crypto.randomUUID();
    store?.setItem(key, id);
    return id;
  } catch (e) {
    console.warn('[feedback] no browser id', e);
    return '';
  }
}

/**
 * R-1323: the random number that this browser had before the person's own one, while it is kept: a question sent under it
 * may not have moved yet, and the server looks for it under both.
 */
function oldNumber(): { old?: string } {
  try {
    const old = browserStore()?.getItem(`${OLD_SENDER_PREFIX}:${helpScope()}`);
    return isSender(old) ? { old } : {};
  } catch (e) {
    console.warn('[feedback] no older browser id', e);
    return {};
  }
}

/** "Did this solve it?" One tap, kept beside the message. False when it could not be sent (logged). */
export async function rateHelp(id: number, helped: 'yes' | 'no', fetcher: typeof fetch = fetch): Promise<boolean> {
  // R-319 item 10: the tap is kept with the question in "Your questions" too.
  saveHistory(rateQuestion(readHistory(), id, helped));
  const send = () =>
    fetcher('/api/help/rate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, sender: senderId(), helped, ...oldNumber() }),
    });
  try {
    let res = await send();
    const gym = res.status === 404 ? readCloudGym() : null;
    if (gym?.person && gym.ownerKey) {
      // R-1323: the server gave the question to the person before this browser heard the person's number: hear it, then once more.
      const before = senderId();
      await syncHelp(gym.ownerKey, fetcher);
      if (senderId() !== before) res = await send();
    }
    if (res.status !== 200) console.warn('[feedback] help rating answered', res.status);
    return res.status === 200;
  } catch (e) {
    console.warn('[feedback] could not send the help rating', e);
    return false;
  }
}

/** R-319 item 10: "Your questions" of this person, kept in this browser ([] when it cannot be read; logged). */
export function readHistory(store: Store = browserStore(), scope: string = helpScope()): HelpQuestion[] {
  try {
    dropOldKeys(store);
    return parseHistory(store?.getItem(`${HISTORY_PREFIX}:${scope}`) ?? null);
  } catch (e) {
    console.warn('[help] could not read your questions in this browser', e);
    return [];
  }
}

export function saveHistory(items: readonly HelpQuestion[], store: Store = browserStore(), scope: string = helpScope()): void {
  try {
    const key = `${HISTORY_PREFIX}:${scope}`;
    const text = JSON.stringify(items);
    if (!store || store.getItem(key) === text) return;
    store.setItem(key, text);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(HELP_CHANGED_EVENT));
  } catch (e) {
    console.warn('[help] could not keep your questions in this browser', e);
  }
}

/** R-1320: the replies read in this browser ([] when none, or when it cannot be read; logged). */
function readMarks(store: Store): string[] {
  try {
    const list: unknown = JSON.parse(store?.getItem(READ_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((v): v is string => typeof v === 'string') : [];
  } catch (e) {
    console.warn('[help] could not read which replies were read in this browser', e instanceof Error ? e.name : '');
    return [];
  }
}

/** Keep the seen replies of this list as read. Older than 14 days needs no mark: such a reply is never "New" again. */
function keepReadMarks(list: readonly HelpQuestion[], store: Store): void {
  const had = readMarks(store);
  const add = list.flatMap((q) => (q.id !== null && q.reply && q.replySeen && replyFresh(q.replyAt, Date.now()) ? [readMark(q.id, q.replyAt)] : [])).filter((m) => !had.includes(m));
  if (add.length === 0) return;
  try {
    store?.setItem(READ_KEY, JSON.stringify([...had, ...add].slice(-READ_KEEP)));
  } catch (e) {
    console.warn('[help] could not keep which replies were read in this browser', e);
  }
}

/**
 * R-946: once-only action ids and reply secrets of questions not sent yet, by whose list and what they say (cleared on
 * success). R-1320: and the number of the first try: the once-only store knows a question by that number.
 */
const helpOpen = new Map<string, { action: string; replyKey: string; sender: string }>();

/** A fresh secret for one question: only this browser can read its answer and reply. '' when none. */
function newHelpKey(): string {
  try {
    return `${crypto.randomUUID()}-${crypto.randomUUID()}`.slice(0, 73);
  } catch (e) {
    console.warn('[help] no question secret; this question is not kept in Your questions', e);
    return '';
  }
}

/**
 * Ask the help box for late answers and the MettleUp team's replies to this browser's questions, merge
 * them in and keep them. Returns the list (unchanged when the box could not be asked; logged).
 */
export async function refreshHistory(fetcher: typeof fetch = fetch, store: Store = browserStore()): Promise<HelpQuestion[]> {
  const scope = helpScope(); // one person's list from start to end, also when the branch changes while it asks
  const list = readHistory(store, scope);
  const keys = keysToAsk(list);
  const sender = senderId(store, scope);
  if (!sender || keys.length === 0) return list;
  const before = cleared;
  try {
    const res = await fetcher('/api/help/replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sender, keys }),
    });
    if (res.status === 404) return list; // an older help box without replies
    if (res.status !== 200) {
      console.warn('[help] replies answered', res.status);
      return list;
    }
    const items = serverItemsFrom((await res.json()) as unknown);
    if (items.length === 0) return list;
    if (cleared !== before) return readHistory(store); // R-1323: signed out while it asked: nothing is written
    const next = mergeServer(readHistory(store, scope), items);
    saveHistory(next, store, scope);
    return next;
  } catch (e) {
    console.warn('[help] could not ask for replies', e);
    return list;
  }
}

/**
 * R-1320: the signed-in person's own questions and our replies from the server (POST /api/help/mine), joined into this
 * browser's list. Returns the list. Without a sign-in key (a gym without sign-in, the demo gym) nothing is asked.
 * - All secrets of this browser go with it: the server then knows which questions are this browser's own.
 * - The old random number goes with it until the server returned every question of this browser: the server moves those
 *   questions to the person, so a sign-out does not lose them. Not while a question is on its way.
 * - The answer comes later: after a sign-out, or in another gym or branch, nothing is written.
 */
export async function syncHelp(forgeKey: string, fetcher: typeof fetch = fetch, store: Store = browserStore()): Promise<HelpQuestion[]> {
  const scope = helpScope();
  const list = readHistory(store, scope);
  // The key must be the key of the gym whose list this is (a branch switch changes the two one after the other).
  if (!forgeKey || !store || readCloudGym()?.ownerKey !== forgeKey) return list;
  const numberKey = `${SENDER_PREFIX}:${scope}`;
  const oldKey = `${OLD_SENDER_PREFIX}:${scope}`;
  const before = cleared;
  try {
    const own = store.getItem(numberKey);
    const old = store.getItem(oldKey) ?? own;
    const sender = isSender(old) && !old.startsWith('p-') && !anyWaiting(list, Date.now()) ? old : '';
    const res = await fetcher('/api/help/mine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forge-Key': forgeKey },
      body: JSON.stringify({ sender, keys: keysToAsk(list) }),
    });
    if (res.status !== 200) {
      console.warn('[help] your questions answered', res.status);
      // R-1323: the gym server is down or the box is not set up: at least the replies to this browser's own questions.
      // 401 = the sign-in is over: nothing more is asked with this list.
      return res.status === 401 || cleared !== before || helpScope() !== scope ? readHistory(store) : refreshHistory(fetcher, store);
    }
    const body = (await res.json()) as { sender?: unknown } | null;
    const person = body?.sender;
    if (cleared !== before || helpScope() !== scope) return readHistory(store);
    const now = Date.now();
    const mine = readHistory(store, scope);
    if (!isSender(person) || !person.startsWith('p-')) return mine;
    const items = mineItemsFrom(body);
    keepReadMarks(mine, store);
    const next = joinServerList(mine, items, now, readMarks(store));
    saveHistory(next, store, scope);
    if (!anyWaiting(mine, now)) {
      const was = store.getItem(numberKey);
      if (isSender(was) && !was.startsWith('p-')) store.setItem(oldKey, was);
      store.setItem(numberKey, person);
      const back = new Set(items.map((i) => i.key));
      if (keysToAsk(mine).every((k) => back.has(k))) store.removeItem?.(oldKey);
    }
    return next;
  } catch (e) {
    console.warn('[help] could not ask for your questions', e instanceof Error ? e.name : '');
    return readHistory(store);
  }
}

/** The newest reply of the question `key` was on the screen of the Help page: from now on it is read. */
export function markHistorySeen(key: string, store: Store = browserStore()): HelpQuestion[] {
  const next = markReplySeen(readHistory(store), key);
  keepReadMarks(next, store);
  saveHistory(next, store);
  return next;
}

export async function sendFeedback(
  text: string,
  screen: string,
  fetcher: typeof fetch = fetch,
  store: Store = browserStore(),
  /** F209: this device's sign-in key, so the gym's AI credits pay for the answer ('' = not counted). */
  forgeKey = '',
): Promise<FeedbackResult> {
  const clean = text.trim();
  if (!clean) return { ok: false, words: FEEDBACK_WORDS.empty };
  // R-946: the same question sent again before it went through (a lost answer, a second tap) keeps its once id AND
  // its reply secret, so the help box saves it once (and asks the AI once) and the answer stays readable here.
  const content = JSON.stringify([clean.slice(0, FEEDBACK_MAX), screen]);
  // R-850: the list it started in also gets its result, when the owner switches branch before the answer comes.
  const scope = helpScope();
  const place = `${scope} ${content}`;
  const open = helpOpen.get(place) ?? { action: newOnceAction(), replyKey: newHelpKey(), sender: senderId(store, scope) };
  helpOpen.set(place, open);
  const once = onceIdOf(open.action, content);
  // R-319 item 10: kept in "Your questions" at once, waiting for its answer.
  const replyKey = open.replyKey;
  if (replyKey) saveHistory(addQuestion(readHistory(store, scope), replyKey, clean.slice(0, FEEDBACK_MAX), Date.now()), store, scope);
  const result = await sendToBox(clean, screen, fetcher, replyKey, open.sender, forgeKey, once);
  if (result.ok) {
    helpOpen.delete(place);
    keepOldNumber(open.sender, store, scope);
  }
  if (replyKey) {
    saveHistory(
      settleQuestion(
        readHistory(store, scope),
        replyKey,
        result.ok ? { id: result.reply?.id ?? null, answer: result.reply?.text ?? '', ai: result.reply?.ai ?? false, covered: result.covered } : null,
      ),
      store,
      scope,
    );
  }
  if (!result.ok) return { ok: false, words: result.words };
  return result.reply ? { ok: true, reply: result.reply } : { ok: true };
}

/**
 * R-1320: a question sent again keeps the number of its first try. When the person's number took its place in between, the
 * question lies under the old number: that number is kept, so the next look moves the question to the person.
 */
function keepOldNumber(sender: string, store: Store, scope: string): void {
  try {
    const now = store?.getItem(`${SENDER_PREFIX}:${scope}`);
    if (isSender(sender) && !sender.startsWith('p-') && now?.startsWith('p-')) store?.setItem(`${OLD_SENDER_PREFIX}:${scope}`, sender);
  } catch (e) {
    console.warn('[help] could not keep the old number of this browser', e);
  }
}

async function sendToBox(
  clean: string,
  screen: string,
  fetcher: typeof fetch,
  replyKey: string,
  sender: string,
  forgeKey = '',
  once = '',
): Promise<FeedbackResult & { covered?: boolean }> {
  // R-1320: HQ sees which gym asks; only with a sign-in key, and only the gym's code.
  const gym = forgeKey ? readCloudGym()?.joinCode : '';
  const body = {
    source: 'admin',
    text: clean.slice(0, FEEDBACK_MAX),
    app: 'admin',
    device: typeof navigator === 'undefined' ? '' : navigator.userAgent.slice(0, 120),
    screen,
    sender,
    ...(gym ? { gym } : {}),
    // R-319 item 10: this question's secret (only its hash is kept); an older box ignores it.
    ...(replyKey ? { replyKey } : {}),
    // R-946: the once-only id: the help box and the plain box save this question once (older boxes ignore it).
    ...(once ? { once } : {}),
  };
  try {
    // T22: the help box saves the message and answers it; until the server has it (404), the plain box.
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (forgeKey) headers['X-Forge-Key'] = forgeKey;
    const init = { method: 'POST', headers, body: JSON.stringify(body) };
    let res = await fetcher('/api/help', init);
    if (res.status === 404) res = await fetcher('/api/feedback', init);
    const answer: unknown = await res.json().catch((e: unknown) => {
      console.warn('[feedback] answer was not JSON', e);
      return null;
    });
    if (res.status !== 201) console.warn('[feedback] box answered', res.status);
    const covered = answer && typeof answer === 'object' ? (answer as { covered?: unknown }).covered === true : false;
    return { ...feedbackAnswer(res.status, answer), covered };
  } catch (e) {
    console.warn('[feedback] could not send', e);
    // R-946: no answer came back; the question may have been saved. Sending again carries the same once id.
    return { ok: false, words: FEEDBACK_WORDS.notConfirmed };
  }
}

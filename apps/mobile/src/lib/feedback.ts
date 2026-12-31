/**
 * Settings → Send feedback (launch plan H7, inbox #39). The member types, or taps Speak (R-206: the
 * recording becomes text on our server, lib/feedbackVoice.ts), in Hindi or English.
 * The message goes to MettleUp's feedback box (the admin site's /api/feedback, Cloudflare), never to
 * the gym server. With it: the app version, the phone model, the gym code and a random id for this
 * install. No name, no mobile number.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';
import { fetchWithTimeout } from '@/lib/fetchTimeout';
import { OnceBook } from '@/lib/onceId';
import { onIphone } from '@/lib/onIphone';
import { useHelpHistory } from '@/lib/helpHistoryStore';
import { whyNoAnswer } from '@/lib/noAnswer';
import { keepOutbox } from '@/lib/outbox';
import { uuid } from '@/lib/uuid';
import { iphoneGymAlertsOn } from '@/shop/iphoneGymAlerts';
import { savedPushFrom } from '@/shop/pushPlan';

/** shop/pushToken.ts PUSH_TOKEN_KEY (not imported: that file loads the notification library). */
const PUSH_TOKEN_KEY = 'forgeai-gym-push-token';

/**
 * The feedback box's addresses, newest first (MettleUp, R-105): the old one stays for good. The next
 * is tried only when the one before gave no answer, or answered "not here" (404) or a server error.
 */
export const FEEDBACK_URLS = ['https://app.mettleup.fit/api/feedback', 'https://forgeai.aakashpahuja.in/api/feedback'] as const;
/**
 * T22 (R-277, 2 Nov 2026): "Help and feedback". The help box saves the message as the feedback box
 * does, then answers it with Claude. Until the server has it (404) the plain feedback box takes it.
 */
export const HELP_URLS = ['https://app.mettleup.fit/api/help', ...FEEDBACK_URLS] as const;
export const HELP_RATE_URL = 'https://app.mettleup.fit/api/help/rate';
export const FEEDBACK_MAX = 2000;
const SENDER_KEY = 'feedback_sender';

export const FEEDBACK_WORDS = {
  intro:
    'Ask a question. You often get an answer in a few seconds. If not, the MettleUp team replies under "Your questions". Or tell us what works, what is hard, or what you want next. Tap Speak and talk, or type.',
  placeholder: 'Type here, or tap Speak',
  sent: 'Thanks! We read every message.',
  /** R-1145: saved, and no quick answer came. */
  sentNoAnswer: 'Thanks! We read every message. When we reply, you see it under "Your questions".',
  solved: 'Did this solve it?',
  yes: 'Yes',
  no: 'No',
  thanksYes: 'Great! Glad it helped.',
  thanksNo: 'Got it. We reply as soon as we can.',
  aiNote: 'Answer written by AI from our help pages.',
  /** R-862 (App Store rule 5.1.2(i)): under the message box of both help screens, before Send. Facts: deploy/panel/help.js lines 7-8. */
  aiPrivacy:
    'When you send, Claude, an AI from Anthropic (USA), may read your message and which screen you are on, to write a quick answer. We never send it your name or phone number.',
  empty: 'Write something first.',
  /** R-1145: only when the phone has no internet (lib/noAnswer.ts). */
  offline: "Couldn't send. Check your internet and try again. Your message is still here.",
  /** R-946 (owner-approved 9 Dec 2026): no answer came back, so it may have been saved; sending again is safe (once id). */
  notConfirmed: 'We could not confirm this was sent. Try again.',
  /** R-1145: a box answered with a fault. R-1301: so the line gives the other way to reach us. */
  serverTrouble: 'MettleUp has a problem right now. Your message is still here. Try again in a few minutes, or write to contact@mettleup.fit.',
} as const;

/** The help box's answer: `id` is the saved message (for "Did this solve it?"), `ai` false = the plain thanks. */
export type HelpReply = { id: number | null; text: string; ai: boolean };
export type FeedbackResult = { ok: true; reply?: HelpReply } | { ok: false; words: string };

/** "Pixel 7 (Google), Android 14" — what the phone tells about itself. PURE given the constants. */
export function deviceLine(c: { Model?: unknown; Brand?: unknown; Release?: unknown } | undefined, os: string): string {
  const model = typeof c?.Model === 'string' ? c.Model : '';
  const brand = typeof c?.Brand === 'string' ? c.Brand : '';
  const release = typeof c?.Release === 'string' ? c.Release : '';
  const phone = [model, brand ? `(${brand})` : ''].filter(Boolean).join(' ');
  return [phone, os === 'android' && release ? `Android ${release}` : os].filter(Boolean).join(', ');
}

/** What the box shows when it answers. PURE. */
export function feedbackAnswer(status: number, body: unknown): FeedbackResult {
  if (status === 201) {
    const b = body && typeof body === 'object' ? (body as { id?: unknown; answer?: unknown; ai?: unknown }) : null;
    if (b && typeof b.answer === 'string' && b.answer.trim()) {
      return { ok: true, reply: { id: typeof b.id === 'number' && b.id > 0 ? b.id : null, text: b.answer.trim(), ai: b.ai === true } };
    }
    return { ok: true };
  }
  const error = body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string' ? (body as { error: string }).error : '';
  if (status >= 400 && status < 500 && error) return { ok: false, words: error };
  // R-1145: a box answered, so the internet works. Below 400 it is not our box (a Wi-Fi sign-in page): not confirmed.
  return { ok: false, words: status >= 400 ? FEEDBACK_WORDS.serverTrouble : FEEDBACK_WORDS.notConfirmed };
}

/**
 * R-1145: the reply that answers her question. The help box sends its plain thanks the same way when it has no answer
 * (deploy/panel/help.js NO_ANSWER): that is none, so the words after Send are `sentNoAnswer`. PURE.
 */
export function quickAnswer(reply: HelpReply | undefined): HelpReply | undefined {
  return reply && !reply.ai && reply.text.startsWith(FEEDBACK_WORDS.sent.slice(0, -1)) ? undefined : reply;
}

/**
 * R-1145: what Settings → Help and feedback says after Send; null = an AI answer, which "Your questions" shows below at once.
 * An answer from the help pages comes there only with a later read of the server, so its text shows here. PURE.
 */
export function sentNote(reply: HelpReply | undefined): string | null {
  const quick = quickAnswer(reply);
  if (!quick) return FEEDBACK_WORDS.sentNoAnswer;
  return quick.ai ? null : quick.text;
}

/** The install id being made right now (R-452 review: two first asks at once made two ids, and the replies
 * to a question sent with the one that lost could never be read). Only while it is made; never kept. */
let making: Promise<string> | null = null;

export async function senderId(): Promise<string> {
  try {
    const saved = await getMeta(SENDER_KEY);
    if (saved) return saved;
  } catch (e) {
    console.warn('[feedback] no install id', e);
    return '';
  }
  making ??= (async () => {
    try {
      const again = await getMeta(SENDER_KEY);
      if (again) return again;
      const id = uuid();
      await enqueueWrite(() => setMeta(SENDER_KEY, id));
      return id;
    } catch (e) {
      console.warn('[feedback] no install id', e);
      return '';
    } finally {
      making = null;
    }
  })();
  return making;
}

/** Is this answer worth trying the next address for? No box there (404) or a server error. PURE. */
export function tryNextBox(status: number): boolean {
  return status === 404 || status >= 500;
}

/** POST to the first address that answers; the last address's answer (or error) is the result. */
export async function postToBox(
  json: string,
  post: typeof fetchWithTimeout = fetchWithTimeout,
  urls: readonly string[] = FEEDBACK_URLS,
  timeoutMs?: number,
): Promise<Response> {
  let lastError: unknown = null;
  for (let i = 0; i < urls.length; i++) {
    const last = i === urls.length - 1;
    try {
      const res = await post(urls[i], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json }, timeoutMs);
      if (last || !tryNextBox(res.status)) return res;
      console.warn('[feedback] box address answered', res.status, urls[i], '; trying the next');
    } catch (e) {
      lastError = e;
      if (last) throw e;
      console.warn('[feedback] box address gave no answer', urls[i], '; trying the next', e);
    }
  }
  throw lastError ?? new Error('no feedback address');
}

export const HELP_TIMEOUT_MS = 25_000;

/**
 * R-281 review: the help box saves the message BEFORE it asks Claude, so a slow answer may already be saved.
 * Only a 404 (no help box on this server yet) sends it to every plain box. A timeout, a lost connection or a
 * server error tries only the backup address, with the plain 15 s limit: at most one extra copy, and the
 * member waits about 40 s, not 75 s.
 */
export async function sendToHelp(json: string, post: typeof fetchWithTimeout = fetchWithTimeout): Promise<Response> {
  try {
    const res = await post(HELP_URLS[0], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json }, HELP_TIMEOUT_MS);
    if (res.status === 404) return postToBox(json, post, FEEDBACK_URLS);
    if (res.status < 500) return res;
    console.warn('[feedback] help box answered', res.status, '; trying the backup address');
  } catch (e) {
    console.warn('[feedback] help box gave no answer; trying the backup address', e);
  }
  return postToBox(json, post, FEEDBACK_URLS.slice(-1));
}

/** R-764 (D-46): the outbox kind for a "Did this solve it?" tap that could not be sent. */
export const HELP_RATING_KIND = 'help-rating';

/**
 * What a rating's answer means (R-764). 200: sent. No answer, 408, 429 or a server error: try again later.
 * Any other refusal (400, 404, ...): the box will never take it, so it is dropped (logged). PURE.
 */
export function ratingOutcome(status: number | 'error'): 'sent' | 'retry' | 'drop' {
  if (status === 200) return 'sent';
  if (status === 'error' || status === 408 || status === 429 || status >= 500) return 'retry';
  return 'drop';
}

async function postRating(id: number, helped: 'yes' | 'no', post: typeof fetchWithTimeout): Promise<'sent' | 'retry' | 'drop'> {
  try {
    const res = await post(HELP_RATE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, sender: await senderId(), helped }),
    });
    if (res.status !== 200) console.warn('[feedback] help rating answered', res.status);
    return ratingOutcome(res.status);
  } catch (e) {
    console.warn('[feedback] could not send the help rating', e);
    return 'retry';
  }
}

/**
 * "Did this solve it?" One tap, kept beside the message. False when it could not be sent (logged); R-764: then
 * it waits in the outbox (one per question, the last tap wins) and is sent again later.
 */
export async function rateHelp(id: number, helped: 'yes' | 'no', post: typeof fetchWithTimeout = fetchWithTimeout): Promise<boolean> {
  // R-319 item 10: the tap is kept with the question in "Your questions" too.
  await useHelpHistory.getState().rate(id, helped);
  const out = await postRating(id, helped, post);
  if (out === 'retry') await keepOutbox(HELP_RATING_KIND, String(id), { id, helped });
  return out === 'sent';
}

/** R-764: the outbox's sender for a kept rating (lib/outboxSenders.ts). */
export async function sendHelpRating(data: unknown, post: typeof fetchWithTimeout = fetchWithTimeout): Promise<'sent' | 'retry' | 'drop'> {
  const d = data as { id?: unknown; helped?: unknown } | null;
  if (!d || typeof d.id !== 'number' || (d.helped !== 'yes' && d.helped !== 'no')) return 'drop';
  return postRating(d.id, d.helped, post);
}

/** R-946: once ids and reply secrets of questions not sent yet, by what they say (cleared when one goes through). */
const helpOnce = new OnceBook();
const helpKeys = new Map<string, string>();

/** A fresh secret for one question (R-319 item 10): only this phone can read its answer and reply. '' when none. */
function newHelpKey(): string {
  try {
    return `${uuid()}-${uuid()}`.slice(0, 73);
  } catch (e) {
    console.warn('[feedback] no question secret; this question is not kept in Your questions', e);
    return '';
  }
}

/**
 * This phone's push address, if it saved one with its gym (shop/pushToken.ts), for "the team replied". F444: an iPhone
 * with "Messages from my gym" off takes no pop-ups, so it sends none (the app shows the reply when it opens). With the
 * switch on, the iPhone registers with Apple again if that was missed; the question does not wait for it.
 */
async function pushAddress(): Promise<string> {
  try {
    if (onIphone() && iphoneGymAlertsOn()) {
      const { usePhonePrefs } = await import('@/tracker/phone/phonePrefs');
      if (!usePhonePrefs.getState().gymMessagesOn) return '';
      void import('@/shop/pushToken')
        .then((m) => m.syncPushToken())
        .catch((e: unknown) => console.warn('[feedback] push address not renewed', e));
    }
    const raw = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    return savedPushFrom(raw ? (JSON.parse(raw) as unknown) : null)?.token ?? '';
  } catch (e) {
    console.warn('[feedback] push address not read; a reply comes without a pop-up', e);
    return '';
  }
}

export async function sendFeedback(
  text: string,
  extra: { app?: string; gym?: string; screen?: string; input?: 'voice' | 'typed'; memberKey?: string },
): Promise<FeedbackResult> {
  const clean = text.trim();
  if (!clean) return { ok: false, words: FEEDBACK_WORDS.empty };
  // R-946: the same question sent again before it went through (a lost answer, a second tap) keeps its once id AND
  // its reply secret, so the help box saves it once and the answer stays readable on this phone.
  const content = JSON.stringify([clean.slice(0, FEEDBACK_MAX), extra.app ?? '', extra.gym ?? '', extra.screen ?? '']);
  const once = helpOnce.id(content);
  // R-319 item 10: kept on this phone in "Your questions" at once, waiting for its answer.
  const key = helpKeys.get(content) ?? newHelpKey();
  if (key) helpKeys.set(content, key);
  const history = useHelpHistory.getState();
  // R-452: kept with the question, so the phone's own pop-up never repeats the one HQ sends for the first reply.
  const pushTo = key ? await pushAddress() : '';
  if (key) await history.add(key, clean.slice(0, FEEDBACK_MAX), pushTo !== '');
  const result = await sendToBoxes(clean, extra, key, pushTo, once);
  if (result.ok) {
    helpOnce.done(content);
    helpKeys.delete(content);
  }
  if (key) {
    await history.settle(
      key,
      result.ok ? { id: result.reply?.id ?? null, answer: result.reply?.text ?? '', ai: result.reply?.ai ?? false, covered: result.covered } : null,
    );
  }
  return result;
}

/**
 * R-501: how Android set up this phone's gym message channel ("gym pop-ups: importance 4"), so a member's
 * message shows whether that phone can pop gym messages up. '' when unknown (an iPhone has no channel). Loaded only
 * here, since the notices file brings the gym's stores with it.
 */
async function popupsLine(): Promise<string> {
  try {
    return await (await import('@/shop/noticeAlertsRun')).gymPopupsLine();
  } catch {
    return '';
  }
}

async function sendToBoxes(
  clean: string,
  extra: { app?: string; gym?: string; screen?: string; input?: 'voice' | 'typed'; memberKey?: string },
  replyKey: string,
  pushTo: string,
  once: string,
): Promise<FeedbackResult & { covered?: boolean }> {
  const body = {
    source: 'member',
    text: clean.slice(0, FEEDBACK_MAX),
    app: extra.app ?? '',
    device: [deviceLine(Platform.constants as { Model?: unknown; Brand?: unknown; Release?: unknown }, Platform.OS), await popupsLine()]
      .filter(Boolean)
      .join(', '),
    screen: extra.screen ?? 'settings',
    gym: extra.gym ?? '',
    // R-149: how it was written (the floating button's "Speak", or typed). An older box ignores it.
    input: extra.input ?? 'typed',
    sender: await senderId(),
    // R-319 item 10: this question's secret and the phone's push address (older boxes ignore both).
    ...(replyKey ? { replyKey } : {}),
    ...(replyKey ? { pushTo } : {}),
    // F209 (owner 14 Nov 2026): the member's gym key, so the gym's AI credits pay for the AI answer (20 questions =
    // 1 credit). The help box sends it only to the gym server, never to the AI and never saved. No gym: not sent.
    ...(extra.memberKey ? { memberKey: extra.memberKey } : {}),
    // R-946: the once-only id: the help box and the backup box save this question once (older boxes ignore it).
    once,
  };
  try {
    // The help box waits for Claude's answer (up to 15 s on the server), so it gets longer (sendToHelp).
    const res = await sendToHelp(JSON.stringify(body));
    let answer: unknown = null;
    try {
      answer = await res.json();
    } catch {
      answer = null; // quiet: an answer without JSON is judged by its status alone
    }
    if (res.status !== 201) console.warn('[feedback] box answered', res.status);
    const covered = answer && typeof answer === 'object' ? (answer as { covered?: unknown }).covered === true : false;
    return { ...feedbackAnswer(res.status, answer), covered };
  } catch (e) {
    console.warn('[feedback] could not send', e);
    // R-946: no box answered; the question may have been saved. Sending again carries the same once id.
    return { ok: false, words: (await whyNoAnswer()) === 'offline' ? FEEDBACK_WORDS.offline : FEEDBACK_WORDS.notConfirmed };
  }
}

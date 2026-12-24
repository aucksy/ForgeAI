/**
 * "Ask MettleUp to call me" (R-1194): the words, the checks and the sending of CallMe.tsx. No sign-in. Our server
 * (deploy/panel/callMe.js) saves the request for HQ and gives the same answer for every number.
 */
import { t } from '../lang/lang';
import { normalizeMobile } from './signin';

export const CALL_ME_WORDS = {
  open: 'Ask MettleUp to call me',
  gym: 'Your gym’s name',
  phone: 'Mobile number you sign in with',
  when: 'When can we call you?',
  other: 'Another number, if you lost that one (optional)',
  send: 'Send',
  sending: 'Sending…',
  cancel: 'Cancel',
  noGym: 'Type your gym’s name.',
  badPhone: 'Type a 10-digit mobile number, like 98290 12345.',
  sent: 'We got your request. We will call you.',
  sentWhen: 'You chose: {when}. If that time is over for today, we call tomorrow.',
  sentNext: 'We first call the mobile number that is saved for your gym.',
  sentPin: 'We ask a few questions about your gym. We never ask for your PIN, an OTP or money.',
  unsure: 'We could not confirm that we got your request. Check your internet and tap Send again, or email contact@mettleup.fit.',
  tooMany: 'Your request was not sent, because too many came from here today. Email contact@mettleup.fit.',
  tooManyAll: 'Your request was not sent, because we got too many requests today. Email contact@mettleup.fit.',
} as const;

export type CallTime = 'any' | 'morning' | 'afternoon' | 'evening';
export const CALL_TIMES: { value: CallTime; label: string }[] = [
  { value: 'any', label: 'Any time, 8 am to 10 pm' },
  { value: 'morning', label: 'Morning, 8 am to 12 noon' },
  { value: 'afternoon', label: 'Afternoon, 12 noon to 5 pm' },
  { value: 'evening', label: 'Evening, 5 pm to 10 pm' },
];

export interface CallAsk {
  gym: string;
  phone: string;
  other: string;
  when: CallTime;
}

/** What is wrong, by box; {} = it can be sent. PURE. */
export function callAskErrors(a: CallAsk): { gym?: string; phone?: string; other?: string } {
  const out: { gym?: string; phone?: string; other?: string } = {};
  if (!a.gym.trim()) out.gym = CALL_ME_WORDS.noGym;
  if (!normalizeMobile(a.phone)) out.phone = CALL_ME_WORDS.badPhone;
  if (a.other.trim() && !normalizeMobile(a.other)) out.other = CALL_ME_WORDS.badPhone;
  return out;
}

/** A line that hangs: then the words, and Send and Cancel work again. */
const WAIT_MS = 20_000;

/** Sends it. Null = saved; else the words to show (what they typed stays in the boxes). */
export async function sendCallAsk(a: CallAsk, fetcher: typeof fetch = fetch): Promise<string | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  try {
    const res = await fetcher('/api/call-me', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a), signal: stop.signal });
    // A page answered by an old Worker or the app's own shell is a 200 or a 404, never a 201: that is not "saved".
    if (res.status === 201) return null;
    console.warn('[call me] answered', res.status);
    if (res.status !== 429) return t(CALL_ME_WORDS.unsure);
    const why = (await res.json().catch(() => null)) as { reason?: string } | null;
    return t(why?.reason === 'day' ? CALL_ME_WORDS.tooManyAll : CALL_ME_WORDS.tooMany);
  } catch (e) {
    console.warn('[call me] no answer', e);
    return t(CALL_ME_WORDS.unsure);
  } finally {
    clearTimeout(timer);
  }
}

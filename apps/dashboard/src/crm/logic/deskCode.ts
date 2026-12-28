/**
 * R-1403 (F647, plan desk-types-the-code): while MettleUp's WhatsApp is down, the front desk verifies a member's number with
 * the 6 digits on the member's own phone. The words and the call of the card on Today (ui/DeskCodeCard.tsx), and the line
 * "Number verified at the desk by Meera". When the card shows: `deskCode` of GET /api/switches (gympage/pagesOpen.ts).
 *
 *   POST /api/desk-code {key, phone, code, person?} -> { ok, name } or { error, people?, id?, name? }
 */
import { indianMobile } from '@forgeai/theme';

import { isDemoLocked } from '../../lib/demoLock';
import { demoServer } from '../../lib/demoServerSlot';
import { SUSPENDED_WORDS } from '../auth/signin';
import type { DateISO, MemberView } from '../types';

export const DESK_CODE_WORDS = {
  title: 'MettleUp’s WhatsApp is not working now',
  text: 'New members cannot verify their number with it. You can verify a member at your desk here.',
  start: 'Verify a member',
  close: 'Close',
  ask: 'Ask the member for their own number, and for the MettleUp code on their phone.',
  phone: 'Member’s own mobile number',
  code: 'MettleUp code',
  codeHint: '6 digits. The member sees them in the MettleUp app, after “MettleUp code”.',
  button: 'Verify member',
  busy: 'Verifying…',
  doneTitle: '{name} is verified',
  done: 'Your gym opens in their app in a few seconds. If nothing happens, ask the member to close the app and to open it again.',
  finish: 'Done',
  another: 'Verify another member',
  who: 'Two members have this number. Tap the name of the person at your desk to verify them.',
  back: 'Back',
  add: 'Add member',
  open: 'Open member',
  badPhone: 'Type the 10-digit mobile number.',
  badCode: 'Type the 6 digits of the code.',
  /** On the person's row in Joined in the app, and on their page. */
  confirmedBy: 'Number verified at the desk by {name}',
} as const;

/** What the card says for each answer that is not a yes. SIGN_IN has no line: the panel goes to its own sign-in page. */
export const DESK_CODE_ERRORS = {
  NO_MATCH: 'This number and this code do not match. Look at both again. If it still fails, ask the member to tap “Start again” in the app and to read you the new code.',
  NOT_ON_LIST: 'No member of your gym has this number. Look at the number again, or add the member first. The code works for 10 minutes.',
  OLD: 'This member’s plan ended more than 12 months ago. Add a new plan first, then verify the member.',
  IN_USE: 'This number is in use in the app already, so only WhatsApp can verify it. The member can tap “Verify later” and train now.',
  WRONG_PAGE: 'This code is from another page of the app. Ask the member to scan your gym’s QR code and to read you the new code.',
  TOO_MANY: 'Too many wrong codes. Please try again in one hour. The member can tap “Verify later” and train now.',
  LATER: 'We cannot verify more members at the desk right now. Please try again later. The member can tap “Verify later” and train now.',
  OFF: 'WhatsApp works again. The member can tap “Open WhatsApp again” and send the message.',
  PAUSED: SUSPENDED_WORDS,
  FAILED: 'We could not reach the server. Please tap “Verify member” again.',
} as const;

/** The line for the word of an answer; a word this panel does not know says "try again". PURE. */
export function deskCodeErrorWords(error: string): string {
  return Object.hasOwn(DESK_CODE_ERRORS, error) ? DESK_CODE_ERRORS[error as keyof typeof DESK_CODE_ERRORS] : DESK_CODE_ERRORS.FAILED;
}

export interface DeskPerson {
  id: string;
  name: string;
}
/** `id`: the person of OLD, for "Open member". */
export type DeskCodeAnswer = { ok: true; name: string } | { ok: false; error: string; people: DeskPerson[]; id: string | null };

/** The typed number and code, cleaned; null = not complete. PURE. */
export function deskCodeInput(phone: string, code: string): { phone: string | null; code: string | null } {
  const digits = code.replace(/\s/g, '');
  return { phone: indianMobile(phone), code: /^[0-9]{6}$/.test(digits) ? digits : null };
}

/** The server's answer, checked field by field. PURE. */
export function deskCodeAnswerFrom(raw: unknown): DeskCodeAnswer {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  if (r.ok === true) return { ok: true, name: typeof r.name === 'string' ? r.name : '' };
  const people = (Array.isArray(r.people) ? (r.people as unknown[]) : []).flatMap((p) => {
    const x = p && typeof p === 'object' ? (p as Record<string, unknown>) : {};
    return typeof x.id === 'string' && x.id && typeof x.name === 'string' ? [{ id: x.id, name: x.name }] : [];
  });
  const error = typeof r.error === 'string' ? r.error : 'FAILED';
  // "Which of the two?" with nobody to pick is no answer.
  if (error === 'WHO' && people.length === 0) return { ok: false, error: 'FAILED', people: [], id: null };
  return { ok: false, error, people: error === 'WHO' ? people : [], id: typeof r.id === 'string' && r.id ? r.id : null };
}

/**
 * The people of "Two members have this number", each with their plan and its last day only when two have the same name. PURE.
 * `plan` null: the name is enough; `plan.name` null: no plan was bought.
 */
export function deskPeopleLines(
  people: readonly DeskPerson[],
  views: readonly Pick<MemberView, 'member' | 'current' | 'coversUntil'>[],
  today: DateISO,
): (DeskPerson & { plan: { name: string | null; endsOn: DateISO | null; ended: boolean } | null })[] {
  const same = (n: string) => n.trim().toLowerCase();
  return people.map((p) => {
    if (people.filter((o) => same(o.name) === same(p.name)).length < 2) return { ...p, plan: null };
    const v = views.find((x) => x.member.id === p.id);
    const endsOn = v?.coversUntil ?? v?.current?.endsOn ?? null;
    return { ...p, plan: { name: v?.current?.planName ?? null, endsOn, ended: endsOn !== null && endsOn < today } };
  });
}

const TIMEOUT_MS = 20_000;

/** Ask the server to verify this number. Never throws: no answer is FAILED, and the desk can tap again. */
export async function confirmDeskCode(key: string, phone: string, code: string, person?: string, fetchImpl: typeof fetch = fetch): Promise<DeskCodeAnswer> {
  const asked = { key, phone, code, ...(person ? { person } : {}) };
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    const demo = isDemoLocked() ? demoServer() : null;
    if (demo) return deskCodeAnswerFrom(await demo.answer('api_desk_code', asked));
    const r = await fetchImpl('/api/desk-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(asked), signal: stop.signal });
    return deskCodeAnswerFrom(await r.json());
  } catch (e) {
    console.warn('[desk-code] no answer', e instanceof Error ? e.message : 'error');
    return { ok: false, error: 'FAILED', people: [], id: null };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * R-1403 (F647, plan desk-types-the-code): the front desk confirms a member's number with the 6-digit code from the
 * member's own phone, only while WhatsApp is down. The words and the calls of the card on Today (ui/DeskCodeCard.tsx).
 *
 *   GET  /api/desk-code                       -> { on }
 *   POST /api/desk-code {key, phone, code, person?} -> { ok, name } or { error, people? }
 */
import { indianMobile } from '@forgeai/theme';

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
  badPhone: 'Type the 10-digit mobile number.',
  badCode: 'Type the 6 digits of the code.',
} as const;

/** What the card says for each answer that is not a yes. */
export const DESK_CODE_ERRORS: Record<string, string> = {
  NO_MATCH: 'This number and this code do not match. Look at both again. If it still fails, ask the member to tap “Start again” in the app and to read you the new code.',
  NOT_ON_LIST: 'No member of your gym has this number. Look at the number again, or add the member first. The code works for 10 minutes.',
  OLD: 'This member’s plan ended more than 12 months ago. Add a new plan first, then verify the member.',
  IN_USE: 'This number is in use in the app already, so only WhatsApp can verify it. The member can tap “Verify later” and train now.',
  WRONG_PAGE: 'This code is from another page of the app. Ask the member to scan your gym’s QR code and to read you the new code.',
  TOO_MANY: 'Too many wrong codes. Please try again in one hour. The member can tap “Verify later” and train now.',
  OFF: 'WhatsApp works again. The member can tap “Open WhatsApp again” and send the message.',
  FAILED: 'We could not reach the server. Please tap “Verify member” again.',
};

export interface DeskPerson {
  id: string;
  name: string;
}
export type DeskCodeAnswer = { ok: true; name: string } | { ok: false; error: string; people: DeskPerson[] };

/** The typed number and code, cleaned. PURE. */
export function deskCodeInput(phone: string, code: string): { phone: string | null; code: string | null } {
  const digits = code.replace(/\D/g, '');
  return { phone: indianMobile(phone), code: digits.length === 6 ? digits : null };
}

export async function deskCodeOpen(): Promise<boolean> {
  try {
    const r = await fetch('/api/desk-code', { cache: 'no-store' });
    return r.ok && ((await r.json()) as { on?: unknown }).on === true;
  } catch (e) {
    console.warn('[desk-code] not known if the card may show', e);
    return false;
  }
}

export async function confirmDeskCode(key: string, phone: string, code: string, person?: string): Promise<DeskCodeAnswer> {
  try {
    const r = await fetch('/api/desk-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, phone, code, ...(person ? { person } : {}) }),
    });
    const a = (await r.json()) as { ok?: boolean; name?: string; error?: string; people?: DeskPerson[] };
    if (a.ok) return { ok: true, name: a.name ?? '' };
    return { ok: false, error: a.error ?? 'FAILED', people: a.people ?? [] };
  } catch (e) {
    console.warn('[desk-code] the number was not confirmed', e);
    return { ok: false, error: 'FAILED', people: [] };
  }
}

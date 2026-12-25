/**
 * R-950 (owner's yes, 9 Dec 2026 ~23:35 IST): the gym's phone number now also reaches people from the member app.
 * Someone the gym's list does not have (or whose plan ended) gets "Contact the front desk": a WhatsApp chat when the
 * owner ticked "This number is on WhatsApp", else a call. The gym server only hands out a number it can dial
 * (supabase/migrations/0147_r950_front_desk.sql, _desk_phone and _desk_contact). This is the same rule, word for word,
 * so the Phone box can say so before the owner saves (G2 finding, 9 Dec 2026):
 *   - only the digits 0-9 count; 12 digits starting 91, or 13 starting 091, lose that country code;
 *   - a mobile: 10 digits starting 6-9;
 *   - or 11 digits: a 0, then 1-9, then 9 more (a mobile typed with a 0, or a landline with its 0 and STD code,
 *     "022 2345 6789");
 *   - anything else is not dialable (the server sends no number at all).
 * WhatsApp: the server says WhatsApp only when the owner's switch is on AND the number starts 6-9 after the country
 * code. A number with a 0 and then 1-5 is a landline: WhatsApp never opens, members get a Call button. ("0 80..." is
 * Bengaluru's code or a mobile with a 0: the owner's switch decides, as on the server.)
 * PURE.
 */

import { mobileOrAsTyped } from '@forgeai/theme';

export type DeskPhone =
  /** Nothing typed: the Phone box is optional, so nothing to say. */
  | { kind: 'empty' }
  /** The server cannot dial it: it gives the app no number. */
  | { kind: 'notDialable' }
  /** Dialable. `e164`: what the server keeps ('+91' and 10 digits). `landline`: a 0 then 1-5, never WhatsApp. */
  | { kind: 'dialable'; e164: string; landline: boolean };

/** The server's _desk_phone, in TypeScript. PURE. */
export function deskPhone(raw: string | null | undefined): DeskPhone {
  const typed = (raw ?? '').trim();
  if (!typed) return { kind: 'empty' };
  let d = typed.replace(/[^0-9]/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 13 && d.startsWith('091')) d = d.slice(3);
  if (/^[6-9][0-9]{9}$/.test(d)) return { kind: 'dialable', e164: `+91${d}`, landline: false };
  if (/^0[1-9][0-9]{9}$/.test(d)) return { kind: 'dialable', e164: `+91${d.slice(1)}`, landline: /^0[1-5]/.test(d) };
  return { kind: 'notDialable' };
}

/** Would the app open WhatsApp for this number with this switch? The server's _desk_contact. PURE. */
export function deskWhatsApp(raw: string | null | undefined, switchOn: boolean): boolean {
  const p = deskPhone(raw);
  return switchOn && p.kind === 'dialable' && /^\+91[6-9]/.test(p.e164);
}

/** Words: member-words + Gemini (9 Dec 2026). Not dialable: said on the Phone box (it does not stop Save). */
export const DESK_PHONE_WORDS = {
  notDialable:
    'The MettleUp app cannot dial this number. Type a 10-digit mobile number, or an 11-digit landline with its 0 and STD code, like 022 2345 6789.',
  landlineWhatsApp:
    'WhatsApp only works with a mobile number. Because this is a landline, people get a Call button in the MettleUp app instead of WhatsApp.',
} as const;

/** What the Phone box says under it, or null for nothing. `whatsApp`: the switch as shown. PURE. */
export function deskPhoneNote(raw: string | null | undefined, whatsApp: boolean): { field: string | null; switchNote: string | null } {
  const p = deskPhone(raw);
  return {
    field: p.kind === 'notDialable' ? DESK_PHONE_WORDS.notDialable : null,
    switchNote: whatsApp && p.kind === 'dialable' && p.landline ? DESK_PHONE_WORDS.landlineWhatsApp : null,
  };
}

/**
 * The switch as the server reads it: the owner's own choice once set (true or false); never set = the web page's
 * WhatsApp switch (0147 _desk_contact), else off. PURE.
 */
export function phoneWhatsAppShown(own: boolean | null | undefined, pageWhatsApp: boolean | null | undefined): boolean {
  return typeof own === 'boolean' ? own : pageWhatsApp === true;
}

/** The Phone box and its switch, as typed. `touched`: the owner changed the switch, so Save writes it. */
export interface GymPhoneDraft {
  phone: string;
  whatsApp: boolean;
  touched: boolean;
  /** owner-forms-own-fields (R-1204): the number the box showed before it was changed. The same as `phone` = not changed. */
  was?: string;
  /** The numbers a tap on Save sent and that got no "Saved." yet; each of them can still arrive at the gym (R-1204). */
  tried?: readonly string[];
}

/** Nothing changed yet: the box and the switch show what is saved (gymPhoneShown). */
export const GYM_PHONE_UNTOUCHED: GymPhoneDraft = { phone: '', was: '', whatsApp: false, touched: false };

/**
 * The draft to show: a number nobody changed is the newest saved one, and so is the switch until it is touched. After a
 * save with no "Saved." yet (`tried`) the box keeps what was typed. PURE.
 */
export function gymPhoneShown(d: GymPhoneDraft, saved: { phone: string; whatsApp: boolean }): GymPhoneDraft {
  const number = d.phone === d.was && !d.tried ? { phone: saved.phone, was: saved.phone } : { phone: d.phone, was: d.was, tried: d.tried };
  return { ...number, whatsApp: d.touched ? d.whatsApp : saved.whatsApp, touched: d.touched };
}

/** A save of `sent` starts: the draft remembers the number that was sent. PURE. */
export function gymPhoneTried(d: GymPhoneDraft, sent: GymPhoneDraft): GymPhoneDraft {
  return sent.phone === sent.was ? d : { ...d, tried: [...(d.tried ?? []), sent.phone] };
}

/** After a save of `sent`: what was saved follows the gym again; what was changed during the save stays. PURE. */
export function gymPhoneSaved(d: GymPhoneDraft, sent: GymPhoneDraft): GymPhoneDraft {
  // Typed back to the first number while the save ran: a change again.
  const changed = sent.phone !== sent.was || d.phone !== d.was;
  return { ...d, was: changed ? sent.phone : d.was, tried: undefined, touched: d.touched && d.whatsApp !== sent.whatsApp };
}

/**
 * The saved number or switch is new (`own`: the saved choice, null = never set). When the number is new: a typed number
 * that is the saved one now follows the gym again, and so does the first number, also written another way (without +91).
 * When the saved number is one this page sent before (`tried`), another number in the box is a change. A typed switch
 * that is the saved one follows again. PURE.
 */
export function gymPhoneLanded(d: GymPhoneDraft, saved: { phone: string; own: boolean | null }): GymPhoneDraft {
  const same = (a: string, b: string) => mobileOrAsTyped(a).trim() === mobileOrAsTyped(b).trim();
  const touched = d.touched && d.whatsApp !== saved.own;
  // The saved number is not new, or gymPhoneShown shows it anyway: the number stays as it is.
  if (d.was === undefined || saved.phone === d.was || (d.phone === d.was && !d.tried)) return { ...d, touched };
  const follows = { phone: saved.phone, was: saved.phone, whatsApp: d.whatsApp, touched };
  if (same(d.phone, saved.phone)) return follows;
  if (d.tried?.some((number) => same(number, saved.phone))) return { ...follows, phone: d.phone };
  return same(d.phone, d.was) ? follows : { ...d, touched };
}

/**
 * What Save sends: the phone as typed (empty = none) when it was changed (no `was` = always), the switch only once
 * touched (else the key stays unset). PURE.
 */
export function gymPhonePatch(d: GymPhoneDraft): { phone?: string | null; phoneWhatsApp?: boolean } {
  const phone = d.phone.trim() || null;
  const same = d.was !== undefined && phone === (d.was.trim() || null);
  return { ...(same ? {} : { phone }), ...(d.touched ? { phoneWhatsApp: d.whatsApp } : {}) };
}

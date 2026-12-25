/**
 * R-950 (G2, 9 Dec 2026): the Phone box says when the member app cannot dial the gym's number. The rule is the gym
 * server's own (supabase/migrations/0147_r950_front_desk.sql _desk_phone and _desk_contact); this test reads the
 * migration too, so the two cannot drift apart unseen.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { DESK_PHONE_WORDS, deskPhone, deskPhoneNote, deskWhatsApp, gymPhonePatch, phoneWhatsAppShown } from '../../src/crm/logic/deskPhone';

describe('the number the member app can dial (the server\'s _desk_phone)', () => {
  it('a mobile: 10 digits starting 6-9, with +91, 91 or a 0 in front, spaces and dashes allowed', () => {
    for (const typed of ['9876543210', '98765 43210', '+91 98765 43210', '+91-98765-43210', '919876543210', '09876543210', '0919876543210']) {
      expect(deskPhone(typed), typed).toEqual({ kind: 'dialable', e164: '+919876543210', landline: false });
    }
  });

  it('a landline typed with its 0 and STD code (11 digits in all)', () => {
    expect(deskPhone('022 2345 6789')).toEqual({ kind: 'dialable', e164: '+912223456789', landline: true });
    expect(deskPhone('0141-2345678')).toEqual({ kind: 'dialable', e164: '+911412345678', landline: true });
    // Without its 0 the server cannot tell a landline: +91 and the STD code alone is not dialable (0147 keeps 10
    // digits only when they start 6-9).
    expect(deskPhone('+91 22 2345 6789').kind).toBe('notDialable');
    // "080 ..." (Bengaluru) could be a landline or a mobile with a 0: the owner's switch decides, as on the server.
    expect(deskPhone('080 2345 6789')).toEqual({ kind: 'dialable', e164: '+918023456789', landline: false });
  });

  it('anything else is not dialable: the server sends the app no number', () => {
    for (const typed of ['12345', '0141 1234', '2345 6789', '1234567890', '5876543210', '00 22 2345 6789', '0022 2345 6789', '98765 43210 / 98765 43211', 'call the desk']) {
      expect(deskPhone(typed).kind, typed).toBe('notDialable');
    }
    expect(deskPhone('')).toEqual({ kind: 'empty' });
    expect(deskPhone('   ')).toEqual({ kind: 'empty' });
    expect(deskPhone(null)).toEqual({ kind: 'empty' });
  });

  it('WhatsApp only with the switch on and a number starting 6-9 (the server\'s _desk_contact)', () => {
    expect(deskWhatsApp('9876543210', true)).toBe(true);
    expect(deskWhatsApp('9876543210', false)).toBe(false);
    expect(deskWhatsApp('022 2345 6789', true)).toBe(false);
    expect(deskWhatsApp('080 2345 6789', true)).toBe(true);
    expect(deskWhatsApp('12345', true)).toBe(false);
  });

  it('mirrors the migration: the same patterns, word for word', () => {
    const sql = readFileSync(fileURLToPath(new URL('../../../../supabase/migrations/0147_r950_front_desk.sql', import.meta.url)), 'utf8');
    expect(sql).toContain("regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g')");
    expect(sql).toContain("length(d) = 12 and left(d, 2) = '91'");
    expect(sql).toContain("length(d) = 13 and left(d, 3) = '091'");
    expect(sql).toContain("d ~ '^[6-9][0-9]{9}$'");
    expect(sql).toContain("d ~ '^0[1-9][0-9]{9}$'");
    expect(sql).toContain("d->>'phoneWhatsApp'");
    expect(sql).toContain("substr(ph, 4, 1) ~ '[6-9]'");
  });
});

describe('what the Phone box says', () => {
  it('a number the app cannot dial: said on the box; nothing for an empty box or a good number', () => {
    expect(deskPhoneNote('12345', false).field).toBe(DESK_PHONE_WORDS.notDialable);
    expect(deskPhoneNote('', true)).toEqual({ field: null, switchNote: null });
    expect(deskPhoneNote('9876543210', true)).toEqual({ field: null, switchNote: null });
  });

  it('the switch on with a landline: one gentle line that WhatsApp needs a mobile; off, nothing', () => {
    expect(deskPhoneNote('022 2345 6789', true)).toEqual({ field: null, switchNote: DESK_PHONE_WORDS.landlineWhatsApp });
    expect(deskPhoneNote('022 2345 6789', false).switchNote).toBeNull();
    // "080 ...": maybe a mobile, so no warning (the server lets the switch decide).
    expect(deskPhoneNote('080 2345 6789', true).switchNote).toBeNull();
  });

  it('the words say what to do, with the server\'s own example, and say "a Call button instead"', () => {
    expect(DESK_PHONE_WORDS.notDialable).toContain('10-digit mobile number');
    expect(DESK_PHONE_WORDS.notDialable).toContain('022 2345 6789');
    expect(DESK_PHONE_WORDS.landlineWhatsApp).toContain('Call button');
  });
});

describe('"This number is on WhatsApp": saved only once the owner touches it', () => {
  it('never set: shows the web page\'s WhatsApp switch, as the server reads it; set: the owner\'s own choice', () => {
    expect(phoneWhatsAppShown(null, true)).toBe(true);
    expect(phoneWhatsAppShown(undefined, null)).toBe(false);
    expect(phoneWhatsAppShown(false, true)).toBe(false);
    expect(phoneWhatsAppShown(true, false)).toBe(true);
  });

  it('with no first number known, the phone is sent; the switch only when touched (so an untouched gym keeps the page\'s rule)', () => {
    expect(gymPhonePatch({ phone: ' 9876543210 ', whatsApp: true, touched: false })).toEqual({ phone: '9876543210' });
    expect(gymPhonePatch({ phone: '9876543210', whatsApp: false, touched: true })).toEqual({ phone: '9876543210', phoneWhatsApp: false });
    expect(gymPhonePatch({ phone: '', whatsApp: true, touched: true })).toEqual({ phone: null, phoneWhatsApp: true });
  });
});

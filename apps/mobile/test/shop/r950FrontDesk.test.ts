/**
 * R-950 (owner approved the design on 9 Dec 2026): "Your number is not on the list" offers "Become a member" and the
 * front desk; the Gym tab says "Waiting for <gym> to confirm" and, after a plan ends, offers the desk. The words are
 * the approved prototype's, exactly.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  deskFrom,
  deskLink,
  deskMessage,
  FRONT_DESK_WORDS,
  joinPageUrl,
  joinTicketFrom,
  joinWaitingFrom,
  notOnListButtons,
  notOnListFrom,
  relinkedFrom,
  splitName,
  ticketErrorWords,
} from '@/shop/frontDesk';
import { membershipFromRow, membershipView } from '@/shop/membership';

const read = (rel: string): string => readFileSync(path.join(__dirname, '../../src', rel), 'utf8');
const TICKET = 'a'.repeat(48);

describe('R-950 not on the list: the server answer', () => {
  it('reads the desk: WhatsApp only for a mobile, a landline is called, nothing when none or limited', () => {
    expect(deskFrom({ deskPhone: '+919820012345', deskWhatsApp: true })).toEqual({ phone: '+919820012345', whatsApp: true });
    expect(deskFrom({ deskPhone: '+912223456789', deskWhatsApp: true })).toEqual({ phone: '+912223456789', whatsApp: false });
    // "080 ..." could be a landline or a mobile: the owner's WhatsApp switch decides (the server's answer, 0147).
    expect(deskFrom({ deskPhone: '+918012345678', deskWhatsApp: true })).toEqual({ phone: '+918012345678', whatsApp: true });
    expect(deskFrom({ deskPhone: '+919820012345', deskWhatsApp: false })).toEqual({ phone: '+919820012345', whatsApp: false });
    expect(deskFrom({})).toBeNull();
    expect(deskFrom({ deskPhone: '12345' })).toBeNull();
    const a = notOnListFrom({ ok: true, gymName: 'Rams Gym', onList: false, joinOpen: true, deskLimited: true });
    expect(a).toEqual({ ok: true, gymName: 'Rams Gym', onList: false, joinOpen: true, desk: null });
  });
  it('CLAIMABLE and BAD_PROOF are told apart; anything else is OTHER', () => {
    expect(notOnListFrom({ error: 'CLAIMABLE', gymName: 'X' })).toEqual({ ok: false, problem: 'CLAIMABLE' });
    expect(notOnListFrom({ error: 'BAD_PROOF' })).toEqual({ ok: false, problem: 'BAD_PROOF' });
    expect(notOnListFrom({ error: 'NO_GYM' })).toEqual({ ok: false, problem: 'OTHER' });
    expect(notOnListFrom(null)).toEqual({ ok: false, problem: 'OTHER' });
  });
  it('the buttons: Become a member for adults when the gym takes members online and no old record has the number', () => {
    const a = notOnListFrom({ ok: true, gymName: 'G', onList: false, joinOpen: true, deskPhone: '+919820012345', deskWhatsApp: true });
    // 1b (design E8): adults ask the desk in the app; the WhatsApp or call button is for under 18 only.
    expect(notOnListButtons(a, false)).toEqual({ become: true, ask: true, desk: null });
    // Under 18: never "Become a member" (joining online needs 18 or older).
    expect(notOnListButtons(a, true)).toEqual({ become: false, ask: false, desk: 'whatsApp' });
    const land = notOnListFrom({ ok: true, gymName: 'G', onList: false, joinOpen: true, deskPhone: '+912223456789', deskWhatsApp: true });
    expect(notOnListButtons(land, true).desk).toBe('call');
    const closed = notOnListFrom({ ok: true, gymName: 'G', onList: false, joinOpen: false });
    expect(notOnListButtons(closed, false)).toEqual({ become: false, ask: true, desk: null });
    const old = notOnListFrom({ ok: true, gymName: 'G', onList: true, joinOpen: true });
    expect(notOnListButtons(old, false).become).toBe(false);
    // No answer (offline, a failure): no buttons; the card says "Ask at the front desk."
    expect(notOnListButtons(null, false)).toEqual({ become: false, ask: false, desk: null });
  });
});

describe('R-950 the ready message and the links', () => {
  it('the add and renew messages are the approved words', () => {
    expect(deskMessage('add', 'Rams Gym', 'Priya Sharma', '+91 98765 43210')).toBe(
      'Hi Rams Gym, please add my number to your member list in the MettleUp app.\nName: Priya Sharma\nNumber: +91 98765 43210',
    );
    expect(deskMessage('renew', 'Rams Gym', 'Priya Sharma', '')).toBe('Hi Rams Gym, my plan has ended. I want to renew it.\nName: Priya Sharma');
  });
  it('WhatsApp opens wa.me with the message; a landline opens the dialer', () => {
    expect(deskLink({ phone: '+919820012345', whatsApp: true }, 'Hi X\nName: Y')).toBe('https://wa.me/919820012345?text=Hi%20X%0AName%3A%20Y');
    expect(deskLink({ phone: '+918012345678', whatsApp: false }, 'Hi')).toBe('tel:+918012345678');
  });
  it('the join page gets a one-use ticket after # (never in the address the server sees), or none', () => {
    expect(joinPageUrl('ab12cd', TICKET)).toBe(`https://app.mettleup.fit/m/AB12CD#t=${TICKET}`);
    expect(joinPageUrl('AB12CD', null)).toBe('https://app.mettleup.fit/m/AB12CD');
  });
  it('the ticket answer is checked; its errors have words with a next step', () => {
    expect(joinTicketFrom({ ok: true, ticket: TICKET, joinCode: 'ab12cd' })).toEqual({ ok: true, ticket: TICKET, joinCode: 'AB12CD' });
    expect(joinTicketFrom({ ok: true, ticket: 'short', joinCode: 'AB12CD' })).toEqual({ ok: false, problem: 'OTHER' });
    expect(joinTicketFrom({ error: 'TOO_MANY' })).toEqual({ ok: false, problem: 'TOO_MANY' });
    expect(ticketErrorWords('BAD_PROOF', 'G')).toBe('Your verification expired. Tap “Change” and verify your number again.');
    expect(ticketErrorWords('CLOSED', 'Rams Gym')).toBe('Rams Gym is not taking members online right now. Ask at the front desk.');
    expect(ticketErrorWords('OFFLINE', 'G')).toBe('We could not open the join page. Please try again.');
  });
  it('a name splits into first and last for the join page', () => {
    expect(splitName('  Priya   Devi Sharma ')).toEqual({ first: 'Priya', last: 'Devi Sharma' });
    expect(splitName('Priya')).toEqual({ first: 'Priya', last: '' });
    expect(relinkedFrom({ ok: true, linked: true })).toBe(true);
    expect(relinkedFrom({ ok: true, linked: false })).toBe(false);
  });
});

describe('R-950 the Gym tab', () => {
  it('her join request waits at the desk: "Waiting for <gym> to confirm"', () => {
    const a = membershipFromRow({ error: 'NOT_ON_ROSTER', gymName: 'Rams Gym', joinWaiting: { planName: 'Monthly', startsOn: '2026-12-10' } });
    expect(a).toEqual({ ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Rams Gym', joinWaiting: { planName: 'Monthly', startsOn: '2026-12-10' } });
    const v = membershipView(a!);
    expect(v.title).toBe('Waiting for Rams Gym to confirm');
    expect(v.lines).toEqual(['The front desk confirms your membership soon.', 'Your plan: Monthly, starting 10 Dec.']);
    expect(v.action).toBeUndefined();
    // NEGATIVE: without a request, the plain "not on the list" card (join-one-journey B5).
    expect(membershipView(membershipFromRow({ error: 'NOT_ON_ROSTER', gymName: 'Rams Gym' })!).title).toBe('Your number is not on the list');
    expect(joinWaitingFrom({ planName: 'Monthly', startsOn: 'soon' })).toEqual({ planName: 'Monthly', startsOn: null });
  });
  it('a plan that ended offers the desk with the gym’s number; none when the gym saved none', () => {
    const row = { ok: true, gymName: 'Rams Gym', memberName: 'Priya', day: '2026-12-10', current: null, next: null, lastEndedOn: '2026-11-30', visitsThisMonth: 0 };
    const v = membershipView(membershipFromRow({ ...row, deskPhone: '+919820012345', deskWhatsApp: true })!);
    expect(v).toMatchObject({ title: 'Your plan has ended', lines: ['Your plan ended on 30 Nov. Renew it to keep checking in.'], desk: { phone: '+919820012345', whatsApp: true }, big: true });
    expect(membershipView(membershipFromRow(row)!).desk).toBeUndefined();
    // NEGATIVE: a running plan never shows the desk, even if an answer carried one.
    const running = membershipView(
      membershipFromRow({ ...row, current: { planName: 'Monthly', startsOn: '2026-12-01', endsOn: '2026-12-31' }, deskPhone: '+919820012345' })!,
    );
    expect(running.desk).toBeUndefined();
  });
  it('the screens use these words and calls (no second WhatsApp: the Gym tab relinks by itself)', () => {
    const v = read('shop/VerifyMembership.tsx');
    for (const w of ['FRONT_DESK_WORDS.title', 'FRONT_DESK_WORDS.change', 'notOnListBody(buttons, under18)', 'FRONT_DESK_WORDS.become', 'FRONT_DESK_WORDS.call', 'FRONT_DESK_WORDS.contact', 'FRONT_DESK_WORDS.skip', 'FRONT_DESK_WORDS.askAtDesk']) {
      expect(v).toContain(w);
    }
    const c = read('shop/MembershipCard.tsx');
    expect(c).toContain('apiRelink(key)');
    expect(c).toContain('deskMessage(why'); // R-1014: the message follows the card (renew, declined, join)
    const g = read('onboarding/gymFirstApi.ts');
    expect(g).toContain('apiNotOnList(link.memberKey, proof, adult)');
    expect(g).toContain('joinPageUrl(t.joinCode, t.ticket)');
    // The proof stays in memory only: never written to the phone.
    expect(g).not.toMatch(/setItem\([^)]*proof/);
  });
  it('the approved prototype words, exactly', () => {
    expect(FRONT_DESK_WORDS.title).toBe('Your number is not on the list');
    expect(FRONT_DESK_WORDS.bodyAdult).toBe('New here? Become a member. Already a member? Ask the desk to add this number.');
    expect(FRONT_DESK_WORDS.bodyKid).toBe('Already a member? Ask the desk to add this number.');
    expect([FRONT_DESK_WORDS.become, FRONT_DESK_WORDS.contact, FRONT_DESK_WORDS.call, FRONT_DESK_WORDS.skip]).toEqual([
      'Become a member',
      'Contact the front desk',
      'Call the front desk',
      'Skip for now',
    ]);
  });
});

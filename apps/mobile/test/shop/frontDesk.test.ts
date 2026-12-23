/**
 * 1b desk-adds-missing-member (design E8-E12 and "Words"; tasks 2.2): adults ask the desk in the app ("Ask the desk to
 * add me"); under 18 keeps the WhatsApp or call button (nothing is kept for children, 0147). The words are final.
 */
import { describe, expect, it } from 'vitest';

import { askDeskFrom, deskKind, FRONT_DESK_WORDS, notOnListButtons, notOnListFrom } from '@/shop/frontDesk';

const OPEN = notOnListFrom({ ok: true, gymName: 'Crispy Curves', onList: false, joinOpen: true, deskPhone: '+919820012345', deskWhatsApp: true });
const LAND = notOnListFrom({ ok: true, gymName: 'Crispy Curves', onList: false, joinOpen: false, deskPhone: '+912223456789' });

describe('notOnListButtons: adult -> ask, no desk; under 18 -> desk, no ask', () => {
  it('adult: "Ask the desk to add me", never the WhatsApp or call button', () => {
    expect(notOnListButtons(OPEN, false)).toEqual({ become: true, ask: true, desk: null });
    expect(notOnListButtons(LAND, false)).toEqual({ become: false, ask: true, desk: null });
  });
  it('under 18: the desk button as today, no ask and no "Become a member"', () => {
    expect(notOnListButtons(OPEN, true)).toEqual({ become: false, ask: false, desk: 'whatsApp' });
    expect(notOnListButtons(LAND, true)).toEqual({ become: false, ask: false, desk: 'call' });
  });
  it('negative: no answer (offline, a failure): no ask, no desk, no "Become a member"', () => {
    expect(notOnListButtons(null, false)).toEqual({ become: false, ask: false, desk: null });
    expect(notOnListButtons({ ok: false, problem: 'OFFLINE' }, false)).toEqual({ become: false, ask: false, desk: null });
  });
  it('deskKind: WhatsApp, call, or none', () => {
    expect(deskKind({ phone: '+919820012345', whatsApp: true })).toBe('whatsApp');
    expect(deskKind({ phone: '+912223456789', whatsApp: false })).toBe('call');
    expect(deskKind(null)).toBeNull();
  });
});

describe('R-1135: the answer to "Ask the desk to add me" and the photo', () => {
  const sent = { ok: true, linked: false, sent: true };
  it('photo true or false and the time of the first ask are kept', () => {
    expect(askDeskFrom({ ...sent, photo: false, askedAt: 7 })).toEqual({ ok: true, linked: false, photo: false, askedAt: 7 });
    expect(askDeskFrom([{ ...sent, photo: true, askedAt: 7 }])).toEqual({ ok: true, linked: false, photo: true, askedAt: 7 });
  });
  it('an answer without them stays as today; NEGATIVE: null or a wrong kind is left out', () => {
    expect(askDeskFrom(sent)).toEqual({ ok: true, linked: false });
    expect(askDeskFrom({ ...sent, photo: null, askedAt: '7' })).toEqual({ ok: true, linked: false });
    expect(askDeskFrom({ ...sent, photo: 1, askedAt: Number.NaN })).toEqual({ ok: true, linked: false });
  });
  it('on the list already, or an online request waits: nothing about a photo', () => {
    expect(askDeskFrom({ ok: true, linked: true, photo: false, askedAt: 7 })).toEqual({ ok: true, linked: true });
    expect(askDeskFrom({ ...sent, joinWaiting: true, photo: false, askedAt: 7 })).toEqual({ ok: true, linked: false, joinWaiting: true });
  });
});

describe('the 1b words (design "Words", final)', () => {
  it('the ask, its busy label and the line under it', () => {
    expect(FRONT_DESK_WORDS.askDesk).toBe('Ask the desk to add me');
    expect(FRONT_DESK_WORDS.sending).toBe('Sending…');
    expect(FRONT_DESK_WORDS.askWhat('Crispy Curves')).toBe('We send your name and verified number to Crispy Curves.');
  });
  it('the answers', () => {
    expect(FRONT_DESK_WORDS.askNoProof).toBe('Your number verification has expired. Verify your number again to send your request.');
    expect(FRONT_DESK_WORDS.askFailed).toBe('We could not send your request. Please try again.');
    expect(FRONT_DESK_WORDS.askGymClosed('Crispy Curves')).toBe('Crispy Curves cannot take requests in the app right now. Please talk to the front desk.');
    expect(FRONT_DESK_WORDS.askTooMany).toBe('You have sent this request many times today. Please talk to the front desk.');
    expect(FRONT_DESK_WORDS.askedLines('Crispy Curves')).toEqual(['We sent your name and number to the Crispy Curves desk.', 'You will see it here as soon as they reply.']);
  });
  it('the Gym tab card and the declined view', () => {
    expect(FRONT_DESK_WORDS.deskAskTitle('Crispy Curves')).toBe('Your request is with the Crispy Curves desk');
    expect(FRONT_DESK_WORDS.deskAskLine).toBe('We sent your name and number to the desk. You will see it here as soon as they reply.');
    expect(FRONT_DESK_WORDS.useAnother).toBe('Use a different number');
    expect(FRONT_DESK_WORDS.askDeclinedTitle('Crispy Curves')).toBe('Crispy Curves could not find your membership');
    expect(FRONT_DESK_WORDS.askDeclinedLine('Crispy Curves', true)).toBe(
      'If you are already a member, talk to the front desk. If you are new to Crispy Curves, tap “Become a member”.',
    );
    // The gym takes no members online: only the first sentence.
    expect(FRONT_DESK_WORDS.askDeclinedLine('Crispy Curves', false)).toBe('If you are already a member, talk to the front desk.');
  });
  it('negative: a member verifies, never "check"; no "Last"; no double space; no empty gym name', () => {
    const lines = [
      FRONT_DESK_WORDS.askDesk,
      FRONT_DESK_WORDS.sending,
      FRONT_DESK_WORDS.askWhat('X'),
      FRONT_DESK_WORDS.askNoProof,
      FRONT_DESK_WORDS.askFailed,
      FRONT_DESK_WORDS.askGymClosed('X'),
      FRONT_DESK_WORDS.askTooMany,
      ...FRONT_DESK_WORDS.askedLines('X'),
      FRONT_DESK_WORDS.deskAskTitle('X'),
      FRONT_DESK_WORDS.deskAskLine,
      FRONT_DESK_WORDS.useAnother,
      FRONT_DESK_WORDS.askDeclinedTitle('X'),
      FRONT_DESK_WORDS.askDeclinedLine('X', true),
    ];
    for (const l of lines) expect(l).not.toMatch(/\bcheck|\blast\b| {2}/i);
    expect(FRONT_DESK_WORDS.askWhat(' ')).toBe('We send your name and verified number to your gym.');
    expect(FRONT_DESK_WORDS.askGymClosed('')).toBe('Your gym cannot take requests in the app right now. Please talk to the front desk.');
  });
});

/**
 * "Find my gym with my number" (R-458 + F56 R-461): the WhatsApp check's answers, the gym server's 0068 answers
 * (anything odd dropped, never trusted), the words for each problem (a Worker without the 'member' check says
 * "not open yet", never "wrong number"), and no banned word. R-1060: "Tell my gym" and the lead boxes are gone.
 */
import { describe, expect, it } from 'vitest';

import { BANNED_MEMBER_WORDS } from '@/lib/words';
import { signInProblemWords } from '@/onboarding/phoneSignIn';
import {
  checkProblemFrom,
  checkProblemWords,
  checkStartFrom,
  checkStatusFrom,
  claimAnswerFrom,
  FIND_GYM,
  findAnswerFrom,
  findProblemWords,
  firstNameOf,
  REVIEW_GYM,
  REVIEW_WORDS,
  reviewAnswerShows,
  reviewPollEnds,
  showWaNumber,
  isOtherNumber,
  stateWords,
  waitingMode,
  whatsAppLink,
} from '@/shop/findGym';

const ID = '0f8b2c4e-1a2b-4c3d-9e8f-0123456789ab';

describe('the WhatsApp check', () => {
  it('a start is used only when every part is there', () => {
    const s = { id: ID, code: '482913', waNumber: '919000099999', waText: 'MettleUp code 482913. After you send this, go back to the MettleUp app.', expiresAt: 1 };
    expect(checkStartFrom(s)).toEqual(s);
    expect(checkStartFrom({ ...s, waNumber: '+91 90000' })).toBeNull();
    expect(checkStartFrom({ ...s, id: 'x' })).toBeNull();
    expect(checkStartFrom(null)).toBeNull();
  });
  it('ios-store-review: `review: true` is kept; negative: any other value gives no key at all', () => {
    const s = { id: ID, code: '482913', waNumber: '919000099999', waText: 'MettleUp code 482913.', expiresAt: 1 };
    expect(checkStartFrom({ ...s, review: true })).toEqual({ ...s, review: true });
    for (const review of [false, 'true', 1, null, undefined]) expect(Object.keys(checkStartFrom({ ...s, review }) ?? {})).toEqual(Object.keys(s));
  });
  it('a status: odd = still waiting; the proof only when real', () => {
    expect(checkStatusFrom({ state: 'verified', proof: 'p.member.9876500461.111.nonce' })).toEqual({ state: 'verified', proof: 'p.member.9876500461.111.nonce' });
    expect(checkStatusFrom({ state: 'party' })).toEqual({ state: 'waiting' });
    expect(checkStatusFrom({ state: 'waiting', hint: 'no_code' })).toEqual({ state: 'waiting', hint: 'no_code' });
    expect(checkStatusFrom('x')).toEqual({ state: 'waiting' });
  });
  it('a Worker without the member check (400 BAD_REQUEST, 404, NOT_AVAILABLE) is "not open yet"', () => {
    expect(checkProblemFrom(400, { error: 'BAD_REQUEST' })).toBe('NOT_AVAILABLE');
    expect(checkProblemFrom(503, { error: 'NOT_AVAILABLE' })).toBe('NOT_AVAILABLE');
    expect(checkProblemFrom(404, null)).toBe('NOT_AVAILABLE');
    expect(checkProblemFrom(400, { error: 'BAD_PHONE' })).toBe('BAD_PHONE');
    expect(checkProblemFrom(429, { error: 'TOO_SOON', retryAfter: 40 })).toBe('TOO_SOON');
    expect(checkProblemFrom(500, {})).toBe('SLOW');
    expect(checkProblemWords('NOT_AVAILABLE')).toMatch(/^Finding your gym by number is not open yet\. /);
  });
  it('R-1145: a fault with no known word is "did not answer", never "not open yet"', () => {
    expect(checkProblemFrom(503, null)).toBe('SLOW');
    expect(checkProblemFrom(502, null)).toBe('SLOW');
    expect(checkProblemFrom(503, { error: 'TRY_AGAIN' })).toBe('TRY_AGAIN');
    expect(checkProblemWords('SLOW')).toBe('MettleUp did not answer. Try again in a moment.');
    expect(signInProblemWords('SLOW')).toBe('MettleUp did not answer. Try again in a moment.');
    expect(findProblemWords('SLOW')).toBe('MettleUp did not answer. Try again in a moment.');
    expect(findProblemWords('OFFLINE')).toBe('No internet. Connect and try again.');
  });
  // F465 (join-one-journey design B4): the 61st start of an hour on one network. The number is fine, so the words
  // never say "this number", never "tomorrow", and name the fastest way on.
  it('F465: a busy network (429 BUSY_HERE) has its own words, on every screen that starts a verify', () => {
    expect(checkProblemFrom(429, { error: 'BUSY_HERE' })).toBe('BUSY_HERE');
    const words = 'Too many people tried to verify on this network in the last hour. Switch to mobile data and try again, or wait a few minutes.';
    expect(checkProblemWords('BUSY_HERE')).toBe(words);
    expect(signInProblemWords('BUSY_HERE')).toBe(words);
  });
  it('F465 negative: too many tries of one number keep their own words, and an unknown refusal is "try again"', () => {
    expect(checkProblemFrom(429, { error: 'TOO_MANY' })).toBe('TOO_MANY');
    expect(checkProblemWords('TOO_MANY')).toBe('This number was tried too many times. Wait at least an hour, then try again. Your gym’s front desk can also help you.');
    // K2: the server gives one answer for 3 an hour and 5 a day: never "today" or "tomorrow".
    expect(checkProblemWords('TOO_MANY')).not.toMatch(/today|tomorrow/i);
    expect(checkProblemFrom(429, { error: 'SOMETHING_NEW' })).toBe('TRY_AGAIN');
    expect(checkProblemFrom(429, null)).toBe('TRY_AGAIN');
  });
  it('the WhatsApp link and the number', () => {
    expect(whatsAppLink({ waNumber: '919000099999', waText: 'MettleUp code 1 & 2' })).toBe('https://wa.me/919000099999?text=MettleUp%20code%201%20%26%202');
    expect(showWaNumber('919000099999')).toBe('+91 90000 99999');
  });
  it('words for each way it can end', () => {
    expect(stateWords('wrong_number')).toBe('Your message came from another number.');
    // F590: the newest message had no code and came from the right number: the number is not blamed.
    expect(stateWords('wrong_number', 'no_code')).toBe('The message arrived without its code. Send it again without changing it.');
    expect(isOtherNumber(stateWords('wrong_number'))).toBe(true);
    for (const s of ['expired', 'too_many', 'waiting'] as const) expect(isOtherNumber(stateWords(s))).toBe(false);
    expect(isOtherNumber(stateWords('waiting', 'no_code'))).toBe(false);
    expect(stateWords('expired')).toMatch(/Start again/);
    expect(stateWords('waiting')).toBeNull();
    expect(stateWords('waiting', 'no_code')).toMatch(/without its code/);
  });
});

describe('the gym server (0068)', () => {
  it('found gyms, checked; odd lines dropped; a pass has no end', () => {
    const a = findAnswerFrom({
      ok: true,
      gyms: [
        { gymId: 'g1', gymName: 'Iron Temple', joinCode: 'iron01', endsOn: '2026-12-31', pass: false },
        { gymId: 'g2', gymName: 'Pass Gym', joinCode: 'PASS02', endsOn: null, pass: true },
        { gymId: 'g3', gymName: 'Bad', joinCode: 'no' },
        'junk',
      ],
    });
    expect(a).toEqual({
      ok: true,
      gyms: [
        { gymId: 'g1', gymName: 'Iron Temple', joinCode: 'IRON01', endsOn: '2026-12-31', pass: false },
        { gymId: 'g2', gymName: 'Pass Gym', joinCode: 'PASS02', endsOn: null, pass: true },
      ],
      nameCheck: false,
    });
    expect(findAnswerFrom({ ok: true, gyms: [] })).toEqual({ ok: true, gyms: [], nameCheck: false });
  });
  it('refusals', () => {
    expect(findAnswerFrom({ error: 'BAD_PROOF' })).toEqual({ ok: false, problem: 'BAD_PROOF' });
    expect(findAnswerFrom({ error: 'TOO_MANY' })).toEqual({ ok: false, problem: 'TOO_MANY' });
    expect(findAnswerFrom({ error: 'WHAT' })).toEqual({ ok: false, problem: 'OTHER' });
    expect(findProblemWords('NAME_NEEDED')).toBe('Type your first name, as your gym has it.');
    expect(claimAnswerFrom({ ok: true, gymName: 'Iron Temple' })).toEqual({ ok: true, gymName: 'Iron Temple' });
    expect(claimAnswerFrom({ error: 'NAME_MISMATCH', gymName: 'Iron Temple' })).toEqual({ ok: false, problem: 'NAME_MISMATCH' });
    expect(claimAnswerFrom(null)).toEqual({ ok: false, problem: 'OTHER' });
    // R-1140: a refusal that this app does not know is never tried again; an answer with no word is.
    expect(claimAnswerFrom({ error: 'NEW_WORD' })).toEqual({ ok: false, problem: 'UNKNOWN' });
    for (const odd of [{}, { error: 5 }, { error: 'OTHER' }, 'text']) expect(claimAnswerFrom(odd)).toEqual({ ok: false, problem: 'OTHER' });
  });
  it('the first name the list is matched on', () => {
    expect(firstNameOf('  Asha   Rao ')).toBe('Asha');
    expect(firstNameOf(null)).toBe('');
  });
});

describe('R-1060 found, not found (approved prototype; D24 removals)', () => {
  it('one name per thing: join button, Skip, no found card words', () => {
    expect(FIND_GYM.join('Iron Temple')).toBe('Join Iron Temple');
    expect(FIND_GYM.skip).toBe('Skip');
    const w = FIND_GYM as Record<string, unknown>;
    for (const gone of ['foundTitle', 'foundBody', 'notFoundBody', 'tell', 'gymNameLabel', 'cityLabel', 'leadNote', 'cardTitle']) {
      expect(w[gone], gone).toBeUndefined();
    }
  });
  it('never a banned word', () => {
    const all = [
      ...(Object.values(FIND_GYM) as unknown[]).filter((v): v is string => typeof v === 'string'),
      FIND_GYM.noneBody('98765 43210'),
      ...(['BAD_PHONE', 'TOO_SOON', 'TOO_MANY', 'BUSY_HERE', 'NOT_AVAILABLE', 'OFFLINE', 'SLOW', 'TRY_AGAIN'] as const).map((p) => checkProblemWords(p)),
    ].join(' ');
    for (const b of BANNED_MEMBER_WORDS) expect(b.re.test(all), b.word).toBe(false);
  });
});

// ios-store-review (design B3): the app-review number takes a fixed code, only for a signed-in member at the demo gym.
describe('the review number', () => {
  it('negative: every other number keeps the WhatsApp card, whatever the page and the account', () => {
    for (const reviewGym of [null, 'find', REVIEW_GYM, 'IRONPA']) for (const signedIn of [true, false]) expect(waitingMode({ review: false, reviewGym, signedIn })).toBe('whatsapp');
  });
  it('the code box: signed in, at the demo gym (any capitals) or in Find my gym', () => {
    expect(REVIEW_GYM).toBe('3A9DE2');
    for (const reviewGym of ['3A9DE2', '3a9de2', 'find']) expect(waitingMode({ review: true, reviewGym, signedIn: true })).toBe('reviewCode');
  });
  it('negative: signed out asks for a sign-in first, never the box', () => {
    for (const reviewGym of ['3A9DE2', 'find', 'IRONPA']) expect(waitingMode({ review: true, reviewGym, signedIn: false })).toBe('reviewSignIn');
  });
  it('negative: another gym, and a phone sign-in (signed in or not), are refused', () => {
    expect(waitingMode({ review: true, reviewGym: 'IRONPA', signedIn: true })).toBe('reviewRefused');
    for (const signedIn of [true, false]) expect(waitingMode({ review: true, reviewGym: null, signedIn })).toBe('reviewRefused');
  });
  it('the words, exactly', () => {
    expect(REVIEW_WORDS).toEqual({
      intro: 'This phone number is for app review. Enter the 6-digit review code we gave you instead of verifying with WhatsApp.',
      codeLabel: '6-digit review code',
      verify: 'Verify',
      wrong: 'That review code is wrong. Enter the 6-digit code we gave you and tap "Verify" again.',
      off: 'We turned off the review code. Write to us at contact@mettleup.fit.',
      paused: 'Review codes are paused for today. Write to us at contact@mettleup.fit.',
      demoGymOnly: 'You can use the app review phone number only at the demo gym. Enter your own mobile number.',
      signInFirst: 'Sign in with Apple or Google first. Then join the demo gym.',
      ended: 'This review attempt has ended. Tap "Start again" and enter the code once more.',
    });
  });
  it('each answer of the server: the box stays with a line, the number is verified, or the box goes', () => {
    expect(reviewAnswerShows({ kind: 'ok' })).toEqual({ look: 'sent', line: null });
    expect(reviewAnswerShows({ kind: 'wrong', triesLeft: 1 })).toEqual({ look: 'box', line: REVIEW_WORDS.wrong });
    expect(reviewAnswerShows({ kind: 'offline' })).toEqual({ look: 'box', line: 'No internet. Connect and try again.' });
    expect(reviewAnswerShows({ kind: 'retry' })).toEqual({ look: 'box', line: 'That did not work. Try again.' });
    expect(reviewAnswerShows({ kind: 'wrong', triesLeft: 0 })).toEqual({ look: 'ended', line: REVIEW_WORDS.ended });
    expect(reviewAnswerShows({ kind: 'notReview' })).toEqual({ look: 'ended', line: REVIEW_WORDS.ended });
    expect(reviewAnswerShows({ kind: 'locked' })).toEqual({ look: 'ended', line: REVIEW_WORDS.paused });
    expect(reviewAnswerShows({ kind: 'off' })).toEqual({ look: 'ended', line: REVIEW_WORDS.off });
  });
  it('the 3-second question ends the box only when the check is over', () => {
    expect(reviewPollEnds(stateWords('too_many'))).toBe(REVIEW_WORDS.ended);
    expect(reviewPollEnds(stateWords('expired'))).toBe('This took too long. Tap Start again.');
    for (const other of [null, 'No internet. Connect and try again.', stateWords('wrong_number')]) expect(reviewPollEnds(other)).toBeNull();
  });
});

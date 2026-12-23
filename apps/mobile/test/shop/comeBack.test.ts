/**
 * 1b desk-adds-missing-member (design E8-E11; tasks 2.2, 2.4, 2.5): what the "not on the list" card shows, as a pure
 * view (comeBack.notOnListShow; VerifyMembership.tsx only draws it, checked by source below), and Back on the card.
 * One case per view: adult, under 18, asked, not yet, declined, offline, gym closed. The test lane has no renderer
 * (vitest under Node), so the view is tested pure, the same as the panel's (tasks "Open from build" D).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { backPressAction, COME_BACK_WORDS, notOnListShow, type NotOnListIn } from '@/shop/comeBack';
import { FRONT_DESK_WORDS, notOnListButtons, notOnListFrom } from '@/shop/frontDesk';

const NOW = Date.UTC(2026, 11, 18, 6, 0, 0);
const ANSWER = notOnListFrom({ ok: true, gymName: 'Crispy Curves', onList: false, joinOpen: true, deskPhone: '+919820012345', deskWhatsApp: true });

function input(o: Partial<NotOnListIn> & { under18?: boolean } = {}): NotOnListIn {
  const { under18 = false, ...rest } = o;
  return {
    gymName: 'Crispy Curves',
    buttons: notOnListButtons(ANSWER, under18),
    deskKnown: 'whatsApp',
    comeBack: null,
    notYet: false,
    askError: null,
    askBlocked: false,
    proofAtMs: NOW - 60_000,
    nowMs: NOW,
    ...rest,
  };
}

describe('the card for an adult (E8)', () => {
  it('"Become a member" first, "Ask the desk to add me" as the ghost under it; no WhatsApp or call button', () => {
    expect(notOnListShow(input())).toEqual({ view: 'card', lines: [], note: null, tryAgain: false, become: 'become', ask: 'ghost', desk: null, askAtDesk: false });
  });
  it('the gym takes no members online: the ask is the main button', () => {
    const closed = notOnListFrom({ ok: true, gymName: 'G', onList: false, joinOpen: false });
    const v = notOnListShow(input({ buttons: notOnListButtons(closed, false), deskKnown: null }));
    expect(v).toMatchObject({ become: null, ask: 'main', desk: null, askAtDesk: false });
  });
  it('no answer from the server: no ask; "Ask at the front desk." as before', () => {
    const v = notOnListShow(input({ buttons: notOnListButtons(null, false), deskKnown: null }));
    expect(v).toMatchObject({ ask: null, desk: null, askAtDesk: true });
  });
});

describe('under 18 keeps today (no ask, nothing kept for children)', () => {
  it('the desk button is the main button; no ask', () => {
    expect(notOnListShow(input({ under18: true, proofAtMs: null }))).toMatchObject({ view: 'card', become: null, ask: null, desk: { kind: 'whatsApp', main: true } });
  });
  it('after the desk: "Verify your number again" as today', () => {
    expect(notOnListShow(input({ under18: true, proofAtMs: null, comeBack: 'verifyAgain' }))).toMatchObject({ become: 'verifyAgain', ask: null });
  });
});

describe('asked, not yet, declined, offline, gym closed', () => {
  it('asked: "Request sent" view with the two lines and Try again; no Become a member, no second ask (P7)', () => {
    const v = notOnListShow(input({ comeBack: 'asked' }));
    expect(v).toMatchObject({ view: 'asked', tryAgain: true, become: null, ask: null, desk: null });
    expect(v.lines).toEqual(['We sent your name and number to the Crispy Curves desk.', 'You will see it here as soon as they reply.']);
  });
  it('not yet: the same view with the not-yet line; a come-back read while waiting keeps the two lines', () => {
    expect(notOnListShow(input({ comeBack: 'deskWait', notYet: true })).lines).toEqual(['The desk has not replied yet. You will see it here as soon as they do.']);
    expect(notOnListShow(input({ comeBack: 'deskWait', notYet: false })).lines).toEqual(FRONT_DESK_WORDS.askedLines('Crispy Curves'));
  });
  it('declined: the E11 line with "Become a member" when open, and the desk button', () => {
    const v = notOnListShow(input({ comeBack: 'declined' }));
    expect(v).toMatchObject({ view: 'declined', become: 'become', desk: { kind: 'whatsApp', main: false }, ask: null });
    expect(v.lines).toEqual(['If you are already a member, talk to the front desk. If you are new to Crispy Curves, tap “Become a member”.']);
  });
  it('declined at a gym that takes no members online: the first sentence only, the desk is the main button', () => {
    const closed = notOnListFrom({ ok: true, gymName: 'G', onList: false, joinOpen: false, deskPhone: '+912223456789' });
    const v = notOnListShow(input({ comeBack: 'declined', buttons: notOnListButtons(closed, false), deskKnown: 'call' }));
    expect(v).toMatchObject({ become: null, desk: { kind: 'call', main: true } });
    expect(v.lines).toEqual(['If you are already a member, talk to the front desk.']);
  });
  it('offline: the offline line and Try again; no Become a member, no ask', () => {
    expect(notOnListShow(input({ comeBack: 'offline' }))).toMatchObject({ view: 'card', note: COME_BACK_WORDS.offline, tryAgain: true, become: null, ask: null });
  });
  it('gym closed or too many: its words, no second ask, the desk button when the gym saved a number', () => {
    const words = FRONT_DESK_WORDS.askGymClosed('Crispy Curves');
    expect(notOnListShow(input({ askError: words, askBlocked: true }))).toMatchObject({ note: words, ask: null, desk: { kind: 'whatsApp', main: false } });
    expect(notOnListShow(input({ askError: words, askBlocked: true, deskKnown: null }))).toMatchObject({ ask: null, desk: null, askAtDesk: false });
  });
  it('no proof: the expired line and "Verify your number again"; no ask', () => {
    expect(notOnListShow(input({ comeBack: 'verifyAgain', askError: FRONT_DESK_WORDS.askNoProof }))).toMatchObject({
      note: FRONT_DESK_WORDS.askNoProof,
      become: 'verifyAgain',
      ask: null,
    });
  });
  it('a failed send: the line, and the ask stays', () => {
    expect(notOnListShow(input({ askError: FRONT_DESK_WORDS.askFailed }))).toMatchObject({ note: FRONT_DESK_WORDS.askFailed, ask: 'ghost' });
  });
  it('still works: the join page come-back (Request sent, the gave-up line)', () => {
    expect(notOnListShow(input({ comeBack: 'sent' })).view).toBe('sent');
    expect(notOnListShow(input({ comeBack: 'gaveUp' }))).toMatchObject({ view: 'card', note: COME_BACK_WORDS.gaveUp, become: 'become' });
  });
});

describe('join-one-journey F475: the true reason of a failed answer', () => {
  const CARD_OFFLINE = 'You are offline. Tap “Refresh” when you are back online.';
  const CARD_NO_ANSWER = 'The gym did not answer. Wait a moment, then tap “Refresh”.';
  it('a sent request never looks lost: "Request sent" stays, with the reason and its Refresh button', () => {
    expect(notOnListShow(input({ comeBack: 'offline', asked: true }))).toMatchObject({ view: 'asked', lines: [CARD_OFFLINE], tryAgain: true, ask: null, become: null });
    expect(notOnListShow(input({ comeBack: 'noAnswer', asked: true }))).toMatchObject({ view: 'asked', lines: [CARD_NO_ANSWER], tryAgain: true, ask: null, become: null });
  });
  it('no sent request: the plain card with "Try again"', () => {
    expect(notOnListShow(input({ comeBack: 'noAnswer' }))).toMatchObject({ view: 'card', note: 'The gym did not answer. Wait a moment, then tap “Try again”.', tryAgain: true, become: null, ask: null });
  });
  it("the owner's case F475: the gym removed the join, also with a sent request: its own view, never the offline words", () => {
    for (const asked of [true, false]) {
      const v = notOnListShow(input({ comeBack: 'gone', asked }));
      expect(v).toMatchObject({ view: 'gone', note: null, tryAgain: false, ask: null, become: null, desk: null });
      expect(v.lines).toEqual(["This phone's link to the gym has ended. Join again to connect to the gym."]);
    }
    expect(COME_BACK_WORDS.goneTitle('Crispy Curves')).toBe('This phone is no longer joined to Crispy Curves');
    expect(COME_BACK_WORDS.joinAgain).toBe('Join again');
  });
});

describe('Back on the card (design E10, F426)', () => {
  it("the owner's case: Back from the not-on-list card (and its asked, waiting, declined views) -> the number step", () => {
    expect(backPressAction({ where: 'joinW', step: 'notOnList' })).toBe('form');
    expect(backPressAction({ where: 'back', step: 'notOnList' })).toBe('form');
  });
  it('still works: Back on the WhatsApp waiting card starts again; after Become a member (sent) Continue', () => {
    expect(backPressAction({ where: 'joinW', step: 'waiting' })).toBe('startAgain');
    expect(backPressAction({ where: 'joinW', step: 'sent' })).toBe('continue');
    expect(backPressAction({ where: 'verifyForm', step: 'form' })).toBe('later');
  });
});

describe('the screens draw it (source checks; both phones share this code)', () => {
  const src = (rel: string): string => readFileSync(path.resolve(__dirname, '../../src', rel), 'utf8');
  it('the card: the ask button, its busy label, the small line; the sent request says Refresh ("Refreshing…" while it reads)', () => {
    const v = src('shop/VerifyMembership.tsx');
    expect(v).toContain('testID="verify-membership-ask-desk"');
    expect(v).toContain('const askLabel = asking ? FRONT_DESK_WORDS.sending : FRONT_DESK_WORDS.askDesk;');
    expect(v).toContain('FRONT_DESK_WORDS.askWhat(gymName)');
    // R-1103 #5: a SENT request is waiting, nothing failed: Refresh, never Try again (old line read as a failure).
    expect(v).toContain('label={reading ? COME_BACK_WORDS.refreshing : COME_BACK_WORDS.refresh}');
    expect(v).not.toContain('label={reading ? COME_BACK_WORDS.tryingAgain : COME_BACK_WORDS.tryAgain}');
    // Negative: the offline card (a real failure) keeps Try again.
    expect(v).toContain('label={reading || asking ? COME_BACK_WORDS.tryingAgain : COME_BACK_WORDS.tryAgain}');
    expect(v).toContain('disabled={reading}');
    expect(v).toContain('show={notOnListShow({');
  });
  it('Back: the welcome runs backToNumber for "form"; the Verify screen does on the card (arrow and Android key)', () => {
    expect(src('onboarding/components/WelcomeScreen.tsx')).toContain("else if (a === 'form') backToNumber();");
    const g = src('app/verify-gym.tsx');
    expect(g).toContain("if (g.step === 'notOnList' && g.comeBack !== 'sent') backToNumber();");
    expect(g).toContain("BackHandler.addEventListener('hardwareBackPress'");
    expect(g).toContain('<Screen onBack={onBack}>');
  });
  it('the Verify screen: iPhone swipe-back is off on the card, so it never closes the screen (review of 1b)', () => {
    const g = src('app/verify-gym.tsx');
    expect(g).toContain("const backToForm = step === 'notOnList' && comeBack !== 'sent';");
    expect(g).toContain('navigation.setOptions({ gestureEnabled: !backToForm });');
  });
  it('the Verify screen: the Android Back key is held only while the screen is in front (useFocusEffect)', () => {
    const g = src('app/verify-gym.tsx');
    expect(g).toMatch(/useFocusEffect\(\s*useCallback\(\(\) => \{\s*const sub = BackHandler\.addEventListener\('hardwareBackPress'/);
  });
  it('the words: Trying again…, Verifying…', () => {
    expect(COME_BACK_WORDS.tryingAgain).toBe('Trying again…');
    expect(COME_BACK_WORDS.verifying).toBe('Verifying…');
  });
});

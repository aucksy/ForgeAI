/**
 * R-1014 (ledger ON-C; owner: member prototype v2.6, 9 Dec 2026, and the 10 Dec 2026 decline decision): when the gym's
 * desk declined her join request, the Gym tab says the desk's approved kind line (never the reason) and offers the
 * front desk; "No plan yet" offers "Become a member" and the desk; the copy kept for offline keeps every server field;
 * "Your number is not on the list" never names a button it hides; the diet page never says "different number".
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { declinedCheckInText, problemText } from '@/shop/checkIn';
import { deskMessage, FRONT_DESK_WORDS, notOnListBody } from '@/shop/frontDesk';
import { deskAskOffered } from '@/shop/deskAskCard';
import { dietProblemWords } from '@/shop/gymBody';
import { isJoinDeclined, membershipFromRow, membershipToRow, membershipView, type MembershipAnswer } from '@/shop/membership';
import { qaMembershipAnswer, qaMembershipOn, qaPlanRequestsAnswer, qaSawAnswer, qaTakeBack, setQaMembership } from '@/shop/membershipQa';
import { planRequestButtons, renewWords } from '@/shop/planRequest';

const read = (rel: string): string => readFileSync(path.join(__dirname, '../../src', rel), 'utf8');
const DESK = { deskPhone: '+919820012345', deskWhatsApp: true };
const declinedRow = { error: 'NOT_ON_ROSTER', gymName: 'Rams Gym', joinDeclined: { at: 1765500000000 }, ...DESK };

describe('R-1014 declined: the server answer', () => {
  it('reads joinDeclined and the desk; nothing else from the decline', () => {
    expect(membershipFromRow({ ...declinedRow, reason: 'Not a real request', note: 'secret' })).toEqual({
      ok: false,
      problem: 'NOT_ON_ROSTER',
      gymName: 'Rams Gym',
      joinDeclined: { at: 1765500000000 },
      desk: { phone: '+919820012345', whatsApp: true },
    });
    // A time that is not a number is kept as unknown; the decline still counts.
    expect(membershipFromRow({ ...declinedRow, joinDeclined: { at: 'x' } })).toMatchObject({ joinDeclined: { at: null } });
  });
  it('an open request wins over a decline (the desk reopened it)', () => {
    const a = membershipFromRow({ ...declinedRow, joinWaiting: { planName: 'Monthly', startsOn: null } });
    expect(a).toMatchObject({ joinWaiting: { planName: 'Monthly', startsOn: null } });
    expect(a && !a.ok && a.joinDeclined).toBeFalsy();
    expect(membershipView(a!).title).toBe('Waiting for Rams Gym to confirm');
  });
  it('only NOT_ON_ROSTER carries it; other problems are as before', () => {
    expect(membershipFromRow({ ...declinedRow, error: 'NAME_MISMATCH' })).toEqual({ ok: false, problem: 'NAME_MISMATCH', gymName: 'Rams Gym' });
  });
});

describe('R-1014 declined: the Gym tab card', () => {
  it('the approved kind line, the workouts line and the desk (WhatsApp)', () => {
    const v = membershipView(membershipFromRow(declinedRow)!);
    expect(v.title).toBe('Rams Gym could not accept your request');
    expect(v.lines).toEqual(['Talk to the front desk if this is a mistake.', 'You can still log your workouts in the app.']);
    expect(v.desk).toEqual({ phone: '+919820012345', whatsApp: true });
    expect(v.deskWhy).toBe('declined');
    expect(v.action).toBeUndefined();
  });
  it('a landline is called; no number saved = no button, the line itself is the next step', () => {
    expect(membershipView(membershipFromRow({ ...declinedRow, deskPhone: '+912223456789' })!).desk).toEqual({ phone: '+912223456789', whatsApp: false });
    const none = membershipView(membershipFromRow({ error: 'NOT_ON_ROSTER', gymName: 'Rams Gym', joinDeclined: { at: null } })!);
    expect(none.desk).toBeUndefined();
    expect(none.lines[0]).toBe('Talk to the front desk if this is a mistake.');
  });
  it('NEGATIVE: never the reason, never "different number", never Verify or Become a member', () => {
    const all = JSON.stringify(membershipView(membershipFromRow({ ...declinedRow, reason: 'Not a real request', note: 'secret desk note', byName: 'Vikas' })!));
    for (const bad of ['Not a real', 'secret', 'Vikas', 'different number', 'Verify', 'Become a member']) expect(all).not.toContain(bad);
  });
  it('the same words as the desk\'s WhatsApp decline line (apps/dashboard declineMessage)', () => {
    const desk = readFileSync(path.join(__dirname, '../../../dashboard/src/crm/logic/decline.ts'), 'utf8');
    expect(desk).toContain('could not accept your request. Talk to the front desk if this is a mistake.');
    expect(FRONT_DESK_WORDS.declinedTitle('G')).toBe('G could not accept your request');
    expect(FRONT_DESK_WORDS.declinedLine).toBe('Talk to the front desk if this is a mistake.');
  });
  it('the ready WhatsApp messages: declined and no plan (name and number when known)', () => {
    expect(deskMessage('declined', 'Rams Gym', 'Priya Sharma', '')).toBe(
      'Hi Rams Gym, I asked to join your gym in the MettleUp app, and it shows that my membership was not confirmed. Could you help me with this?\nName: Priya Sharma',
    );
    expect(deskMessage('join', 'Rams Gym', 'Priya', '98200 12345')).toBe(
      'Hi Rams Gym, the MettleUp app shows I have no plan with you yet. I would like to buy a plan.\nName: Priya\nNumber: 98200 12345',
    );
    // Unchanged.
    expect(deskMessage('renew', 'Rams Gym', '', '')).toBe('Hi Rams Gym, my plan has ended. I want to renew it.');
  });
  it('the card sends the message that matches its state', () => {
    const c = read('shop/MembershipCard.tsx');
    expect(c).toContain('deskMessage(why');
    expect(c).toContain('v.deskWhy');
  });
});

describe('R-1014 No plan yet: Become a member and the front desk', () => {
  const row = { ok: true, gymName: 'Rams Gym', memberName: 'Priya', day: '2026-12-10', current: null, next: null, lastEndedOn: null, visitsThisMonth: 0 };
  it('the desk shows under the plan button, with the join message', () => {
    const v = membershipView(membershipFromRow({ ...row, ...DESK })!);
    expect(v).toMatchObject({ title: 'No plan yet', lines: ['Rams Gym has no plan for you on record. Ask the desk.'], desk: { phone: '+919820012345', whatsApp: true }, deskWhy: 'join' });
    expect(membershipView(membershipFromRow(row)!).desk).toBeUndefined();
  });
  it('the plan button reads "Become a member" (prototype noplan); the sheet still says "Choose a plan"', () => {
    expect(renewWords(true)).toEqual({ button: 'Become a member', title: 'Choose a plan' });
    expect(renewWords(false).button).toBe('Renew my plan');
  });
  it('the plan-ended card keeps the renew message', () => {
    expect(membershipView(membershipFromRow({ ...row, lastEndedOn: '2026-11-30', ...DESK })!).deskWhy).toBe('renew');
  });
});

describe('R-1014 offline: the kept copy keeps every server field', () => {
  const cases: MembershipAnswer[] = [
    membershipFromRow(declinedRow)!,
    membershipFromRow({ error: 'NOT_ON_ROSTER', gymName: 'Rams Gym', joinWaiting: { planName: 'Monthly', startsOn: '2026-12-10' } })!,
    membershipFromRow({ error: 'NO_PHONE', gymName: 'Rams Gym' })!,
    membershipFromRow({ ok: true, gymName: 'Rams Gym', memberName: 'Priya', day: '2026-12-10', current: null, next: null, lastEndedOn: '2026-11-30', visitsThisMonth: 2, ...DESK })!,
    membershipFromRow({ ok: true, gymName: 'Rams Gym', memberName: 'Priya', day: '2026-12-10', current: { planName: 'Monthly', startsOn: '2026-12-01', endsOn: '2026-12-31' }, next: null, lastEndedOn: null, visitsThisMonth: 2, pass: 'FITPASS' })!,
  ];
  it.each(cases.map((a, i) => [i, a] as const))('case %i reads back the same', (_i, a) => {
    expect(membershipFromRow(JSON.parse(JSON.stringify(membershipToRow(a))))).toEqual(a);
  });
  it('membershipKept writes the shared shape', () => {
    expect(read('shop/membershipKept.ts')).toContain('membershipToRow(answer)');
  });
});

describe('R-1014 Your number is not on the list (G6)', () => {
  it('names "Become a member" only when the button shows', () => {
    expect(notOnListBody({ become: true, ask: true, desk: 'whatsApp' }, false)).toBe(FRONT_DESK_WORDS.bodyAdult);
    expect(notOnListBody({ become: false, ask: true, desk: 'whatsApp' }, false)).toBe('New here? Ask the front desk how to join. Already a member? Ask the desk to add this number.');
    expect(notOnListBody({ become: false, ask: false, desk: null }, true)).toBe(FRONT_DESK_WORDS.bodyKid);
    expect(read('shop/VerifyMembership.tsx')).toContain('notOnListBody(buttons, under18)');
    // With only "Try again" on the card, no text may name a button that is not there.
    expect(read('shop/VerifyMembership.tsx')).toContain('{show.tryAgain ? null : <Text style={body}>{notOnListBody(buttons, under18)}</Text>}');
  });
});

describe('R-1014 diet page: no "different number" to a person not on the list', () => {
  it('words true for waiting, declined and an old number alike', () => {
    const w = dietProblemWords('NOT_ON_ROSTER', 'Rams Gym');
    expect(w).toEqual({
      title: "Your number is not on the gym's list yet",
      body: "Ask the front desk. Your trainer's diet plan shows here once your number is on Rams Gym's list.",
    });
  });
});

describe('R-1014 QA builds only: a made-up Gym tab answer for the phone tests', () => {
  it('declined, waiting, no plan, off; the card says it is a test answer', () => {
    setQaMembership({ mship: 'declined' }, true);
    const d = qaMembershipAnswer('QA Gym');
    expect(d && membershipView(d).title).toBe('QA Gym could not accept your request');
    expect(qaMembershipOn()).toBe(true);
    expect(read('shop/MembershipCard.tsx')).toContain('QA_MEMBERSHIP_NOTE');
    setQaMembership({ mship: 'waiting' }, true);
    expect(membershipView(qaMembershipAnswer('QA Gym')!).title).toBe('Waiting for QA Gym to confirm');
    setQaMembership({ mship: 'noplan' }, true);
    expect(membershipView(qaMembershipAnswer('QA Gym')!).title).toBe('No plan yet');
    setQaMembership({ mship: 'off' }, true);
    expect(qaMembershipAnswer('QA Gym')).toBeNull();
    // NEGATIVE: a store or GitHub build (QA off) never takes a made-up answer.
    setQaMembership({ mship: 'declined' }, false);
    expect(qaMembershipAnswer('QA Gym')).toBeNull();
  });

  it('R-1131: "notlisted" gives the plain card "Your number is not on the list" with its two buttons', () => {
    setQaMembership({ mship: 'notlisted' }, true);
    const a = qaMembershipAnswer('QA Gym');
    expect(a).toEqual({ ok: false, problem: 'NOT_ON_ROSTER', gymName: 'QA Gym' });
    expect(membershipView(a!)).toMatchObject({ title: 'Your number is not on the list', action: 'verifyAgain' });
    expect(deskAskOffered(a, true)).toBe(true);
    expect(qaMembershipOn()).toBe(true);
    setQaMembership({ mship: 'off' }, true);
    expect(qaMembershipAnswer('QA Gym')).toBeNull();
    // NEGATIVE: a store or GitHub build (QA off) ignores it.
    setQaMembership({ mship: 'notlisted' }, false);
    expect(qaMembershipAnswer('QA Gym')).toBeNull();
    expect(qaMembershipOn()).toBe(false);
  });

  it('QA "noplan" gives the plan panel one test plan, so the phone test can open "Become a member"', () => {
    setQaMembership({ mship: 'noplan' }, true);
    const a = qaPlanRequestsAnswer();
    expect(a && a.ok ? a.plans.map((p) => p.name) : null).toEqual(['Monthly (test plan)']);
    expect(planRequestButtons(a, false).renew).toBe(true);
    expect(read('shop/PlanRequestPanel.tsx')).toContain('qaPlanRequestsAnswer()');
    setQaMembership({ mship: 'declined' }, true);
    expect(qaPlanRequestsAnswer()).toBeNull();
    setQaMembership({ mship: 'off' }, true);
    expect(qaPlanRequestsAnswer()).toBeNull();
    // NEGATIVE: a store build never sets it.
    setQaMembership({ mship: 'noplan' }, false);
    expect(qaPlanRequestsAnswer()).toBeNull();
  });

  it('R-1206: QA "plan" gives a running plan with a pause request, and the member can take it back or read the answer', async () => {
    const ask = (what: string): void => setQaMembership({ mship: 'plan', ask: what }, true);
    const seen = (): string => {
      const a = qaPlanRequestsAnswer();
      return a?.ok ? `${a.requests.map((r) => r.status).join() || 'none'}, ${a.pause ? 'paused' : 'not paused'}` : 'no answer';
    };
    ask('waiting');
    expect(qaMembershipAnswer('QA Gym')?.ok).toBe(true);
    expect(seen()).toBe('pending, not paused');
    vi.useFakeTimers();
    try {
      const back = qaTakeBack();
      await vi.advanceTimersByTimeAsync(2000);
      expect(await back).toEqual({ ok: true, data: true });
      expect(seen()).toBe('none, not paused');
      ask('late');
      const late = qaTakeBack();
      await vi.advanceTimersByTimeAsync(2000);
      expect(await late).toEqual({ ok: true, data: false });
    } finally {
      vi.useRealTimers();
    }
    expect(seen()).toBe('approved, paused');
    expect(qaSawAnswer()).toBe(true);
    expect(seen()).toBe('none, paused');
    ask('declined');
    expect(seen()).toBe('declined, not paused');
    ask('later');
    expect(seen()).toBe('none, paused');
    // NEGATIVE: off, and a store build: the real server is asked.
    setQaMembership({ mship: 'off' }, true);
    expect([qaPlanRequestsAnswer(), await qaTakeBack(), qaSawAnswer()]).toEqual([null, null, false]);
    setQaMembership({ mship: 'plan', ask: 'waiting' }, false);
    expect([qaPlanRequestsAnswer(), await qaTakeBack(), qaSawAnswer()]).toEqual([null, null, false]);
  });

  it('check-in (lead, 12 Dec 2026): a declined person is told kindly, never "Ask the front desk to add it"', () => {
    const t = declinedCheckInText('Rams Gym');
    expect(t).toBe('Rams Gym could not accept your request to join. Talk to the front desk if this is a mistake.');
    expect(t).not.toMatch(/add it|tap Check in|different number/);
    expect(declinedCheckInText(null)).toBe('Your gym could not accept your request to join. Talk to the front desk if this is a mistake.');
    // Only a declined answer with no open request switches the words; waiting wins; others keep today's line.
    expect(isJoinDeclined(membershipFromRow(declinedRow))).toBe(true);
    expect(isJoinDeclined(membershipFromRow({ ...declinedRow, joinWaiting: { planName: 'Monthly', startsOn: null } }))).toBe(false);
    expect(isJoinDeclined(membershipFromRow({ error: 'NOT_ON_ROSTER', gymName: 'Rams Gym' }))).toBe(false);
    expect(isJoinDeclined(null)).toBe(false);
    expect(problemText({ problem: 'NOT_ON_ROSTER', gymName: 'G', phone: null })).toContain('Ask the front desk to add it');
    const screen = read('shop/CheckInScreen.tsx');
    expect(screen).toContain('declinedCheckInText(');
    expect(screen).toMatch(/typed === null && \(await joinDeclinedNow\(\)\)/);
    // R-763: an old kept copy (over 48 h) never turns the check-in words into the declined line.
    expect(screen).toMatch(/isFresh\(kept\.at, Date\.now\(\), FRESH\.gymFacts\) && isJoinDeclined\(kept\.answer\)/);
  });
});

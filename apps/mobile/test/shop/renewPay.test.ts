/** R-950: "Renew my plan" with "Pay now" - reading the Worker, the sheet's words, the plan card's line. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { BANNED_MEMBER_WORDS } from '@/lib/words';
import {
  joiningFeeDone,
  planRequestFromRow,
  planRequestsFromRow,
  PLAN_REQUEST_WORDS as W,
  renewPayButton,
  renewPlanValue,
  renewSheetOnline,
  renewSheetWords,
  requestLine,
  type PlanRequest,
  type RenewChoice,
} from '@/shop/planRequest';
import {
  renewInfoFromJson,
  renewPayFor,
  renewPayFromJson,
  renewPayNext,
  renewStartFromJson,
  withRenewPay,
  type RenewPay,
} from '@/shop/renewPay';

const TODAY = '2026-12-10';
const RID = '1a2b3c4d-0000-4000-8000-000000000001';

const renew = (over: Partial<PlanRequest> = {}): PlanRequest => ({
  id: RID, kind: 'renew', from: null, to: null, planName: 'Gold 3 months', planId: 'pl-gold', status: 'pending', startsOn: null, endsOn: null, ...over,
});
const pay = (over: Partial<RenewPay> = {}): RenewPay => ({
  id: 'pr_1', ref: RID, how: 'link', amountP: 450000, label: 'Gold 3 months', payee: 'Shakti Gym', upiId: null, url: 'https://rzp.io/i/x',
  providerName: 'Razorpay', testMode: false, status: 'open', failed: false, paidP: 0, said: false, ...over,
});
const gold: RenewChoice = { id: 'pl-gold', name: 'Gold 3 months', length: '3 months', priceP: 450000 };
const free: RenewChoice = { id: 'pl-free', name: 'Free week', length: '1 week', priceP: null };

describe('the server answers', () => {
  it('each plan keeps its price (0149); none from an older server', () => {
    const a = planRequestsFromRow({
      ok: true,
      day: TODAY,
      plans: [
        { id: 'pl-gold', name: 'Gold 3 months', durationUnit: 'month', durationCount: 3, priceP: 450000 },
        { id: 'pl-old', name: 'Old', durationUnit: 'month', durationCount: 1 },
        { id: 'pl-odd', name: 'Odd', durationUnit: 'month', durationCount: 1, priceP: 12.5 },
      ],
      requests: [{ id: RID, kind: 'renew', planId: 'pl-gold', planName: 'Gold 3 months', status: 'pending' }],
    });
    expect(a?.ok && a.plans.map((p) => p.priceP)).toEqual([450000, null, null]);
    expect(a?.ok && a.requests[0].planId).toBe('pl-gold');
    expect(planRequestFromRow({ id: 'x', kind: 'freeze', from: '2026-12-11', to: '2026-12-12', planId: 'p', status: 'pending' })?.planId).toBeNull();
  });

  it('renew-info: online only with a way to pay; anything else hides the online parts', () => {
    expect(renewInfoFromJson({ on: true, online: true, how: 'link', pays: [pay(), { id: 'x' }] })).toEqual({ online: true, how: 'link', pays: [pay()] });
    expect(renewInfoFromJson({ on: true, online: true, how: 'card', pays: [] })).toEqual({ online: false, how: null, pays: [] });
    expect(renewInfoFromJson({ on: false, why: 'NOT_READY' })).toBeNull();
    expect(renewInfoFromJson(null)).toBeNull();
    expect(renewPayFromJson({ ...pay(), url: 'http://not-safe' })?.url).toBeNull();
    expect(renewPayFromJson({ ...pay(), upiId: 'not an id' })?.upiId).toBeNull();
    expect(renewPayFromJson({ ...pay(), amountP: 0 })).toBeNull();
    expect(renewStartFromJson({ pay: pay() })).toEqual({ pay: pay() });
    expect(renewStartFromJson({ why: 'NO_PRICE' })).toEqual({ why: 'NO_PRICE' });
    expect(renewStartFromJson(null)).toEqual({ why: 'OFFLINE' });
  });
});

describe('the renew sheet', () => {
  const online = { online: true };
  it('R-1301: with no online way each plan shows its price too, and the member pays at the desk', () => {
    expect(renewSheetOnline(null, [gold])).toBe(false);
    expect(renewSheetOnline({ online: false }, [gold])).toBe(false);
    expect(renewSheetOnline(online, [free]), 'no plan has a price').toBe(false);
    expect(renewPlanValue(gold)).toBe('3 months · ₹4,500');
    expect(renewPlanValue(free), 'a plan with no price shows only its length').toBe('1 week');
    expect(renewPlanValue({ ...free, length: '' })).toBeUndefined();
    expect(renewSheetWords(false, null, gold, true)).toEqual({ help: W.renewHelp, payNowLabel: null, button: W.send, paying: false });
  });

  it('online: prices, "How you pay", the company or the UPI words, "Send and pay"', () => {
    expect(renewSheetOnline(online, [gold, free])).toBe(true);
    expect(renewPlanValue(gold)).toBe('3 months · ₹4,500');
    expect(renewPlanValue(free)).toBe('1 week');
    expect(renewSheetWords(true, 'link', gold, true)).toEqual({ help: 'Pick a plan and how you pay. The desk sets it up.', payNowLabel: 'Pay now (UPI or card)', button: 'Send and pay', paying: true });
    expect(renewSheetWords(true, 'upi', gold, true).payNowLabel).toBe('Pay now by UPI');
    expect(renewSheetWords(true, 'link', gold, false)).toMatchObject({ button: 'Send to the desk', paying: false });
    expect(renewSheetWords(true, 'link', null, true)).toMatchObject({ payNowLabel: 'Pay now (UPI or card)', button: 'Send to the desk', paying: false });
    expect(renewSheetWords(true, 'link', free, true), 'a plan with no price is paid at the desk').toMatchObject({ payNowLabel: null, button: 'Send to the desk', paying: false });
    expect(W.noJoiningFee).toBe('No joining fee.');
  });

  it('R-1301: a list with prices at the desk: a first plan says a joining fee can come, else the desk tells the total', () => {
    const first = 'Pick a plan and pay at the desk. The desk may add a joining fee.';
    const help = (sheetOnline: boolean, how: 'link' | null, first_: { noPlanYet: boolean; anyPrice: boolean }) =>
      renewSheetWords(sheetOnline, how, null, false, first_).help;
    expect(help(false, null, { noPlanYet: true, anyPrice: true })).toBe(first);
    expect(help(false, null, { noPlanYet: false, anyPrice: true }), 'she had a plan before').toBe('Pick a plan. The desk sets it up and tells you the total. You pay at the desk.');
    expect(help(false, null, { noPlanYet: false, anyPrice: false }), 'no price in the list').toBe(W.renewHelp);
    expect(help(false, null, { noPlanYet: true, anyPrice: false }), 'no price in the list').toBe(W.renewHelp);
    expect(help(true, 'link', { noPlanYet: true, anyPrice: true }), 'the online list is as before').toBe(W.renewHelpPay);
    const panel = readFileSync(resolve(__dirname, '../../src/shop/PlanRequestPanel.tsx'), 'utf8');
    expect(panel).toContain('{ noPlanYet, anyPrice: answer.plans.some((p) => p.priceP != null) }');
  });
});

describe('R-1303: "No joining fee." only when the app knows it', () => {
  // The desk charges the fee on a member's first gym plan of 7 days or more; a day pass or a PT pack does not count.
  const span = (startsOn: string, endsOn: string, ptSessions: number | null = null) => ({ startsOn, endsOn, ptSessions });
  it.each([
    ['a running plan of 1 month', span('2026-12-01', '2026-12-31'), null, true],
    ['a running plan of 7 days', span('2026-12-10', '2026-12-16'), null, true],
    ['a running plan of 6 days', span('2026-12-10', '2026-12-15'), null, false],
    ['a day pass', span('2026-12-10', '2026-12-10'), null, false],
    ['a PT pack, or a plan with PT sessions', span('2026-12-01', '2026-12-31', 12), null, false],
    ['no plan yet, or an ended plan', null, null, false],
    ['only a plan that starts later', null, span('2026-12-20', '2027-01-19'), false],
    ['a day pass, and a plan that starts later', span('2026-12-10', '2026-12-10'), span('2026-12-20', '2027-01-19'), false],
  ])('%s', (_name, current, next, known) => {
    expect(joiningFeeDone({ current, next })).toBe(known);
  });
  it('the list shows the line only then', () => {
    const read = (f: string): string => readFileSync(resolve(__dirname, '../../src/shop', f), 'utf8');
    expect(read('PlanRequestPanel.tsx')).toContain('{feeDone ? <Text style={small}>{W.noJoiningFee}</Text> : null}');
    expect(read('PlanRequestPanel.tsx').split('W.noJoiningFee')).toHaveLength(2);
    expect(read('MembershipCard.tsx')).toContain('feeDone={joiningFeeDone(shown.answer)}');
  });
  it('a first plan paid online: the list says that the desk may add a fee, with the words of the desk list', () => {
    // The desk's approval adds the fee to a first plan (dashboard planRequests.ts planRenewal), after the member paid.
    expect(W.feeMayCome).toBe('The desk may add a joining fee.');
    expect(W.renewHelpFirst).toContain(W.feeMayCome);
    const panel = readFileSync(resolve(__dirname, '../../src/shop/PlanRequestPanel.tsx'), 'utf8');
    expect(panel).toContain('{noPlanYet ? <Text style={small}>{W.feeMayCome}</Text> : null}');
  });
});

describe('the plan card line and what it offers next', () => {
  it('sent, paid online, or said paid by UPI', () => {
    expect(requestLine(renew(), TODAY, null)).toBe('Renew: Gold 3 months. Request sent. The desk will confirm.');
    expect(requestLine(renew(), TODAY, pay())).toBe('Renew: Gold 3 months. Request sent. The desk will confirm.');
    expect(requestLine(renew(), TODAY, pay({ status: 'paid', paidP: 450000 }))).toBe('Renew: Gold 3 months. Paid ₹4,500 online. The desk will confirm.');
    expect(requestLine(renew(), TODAY, pay({ how: 'upi', url: null, upiId: 'gym@okhdfc', said: true }))).toBe(
      'Renew: Gold 3 months. You paid ₹4,500 by UPI. The desk checks it, then confirms.',
    );
    expect(requestLine(renew(), TODAY, pay({ status: 'paid', testMode: true })), 'test mode is never money').toBe('Renew: Gold 3 months. Request sent. The desk will confirm.');
    expect(requestLine(renew(), TODAY, pay({ ref: 'other', status: 'paid' }))).toBe('Renew: Gold 3 months. Request sent. The desk will confirm.');
  });

  it('a paid renewal the desk set up no longer says "Pay at the desk"', () => {
    const done = renew({ status: 'approved', startsOn: '2026-12-11', endsOn: '2027-03-10' });
    expect(requestLine(done, TODAY, pay({ status: 'paid' }))).toBe('Renewed: Gold 3 months, 11 Dec to 10 Mar 2027.');
    expect(requestLine(done, TODAY, null)).toMatch(/Pay at the desk if you have not yet\.$/);
  });

  it('a paid attempt wins; then one said paid; then the newest open', () => {
    const open = pay({ id: 'a' });
    const paid = pay({ id: 'b', status: 'paid' });
    expect(renewPayFor(RID, [open, paid])?.id).toBe('b');
    expect(renewPayFor(RID, [open, pay({ id: 'c', how: 'upi', said: true })])?.id).toBe('c');
    expect(renewPayFor(RID, [pay({ id: 'd', status: 'cancelled' }), open])?.id).toBe('a');
    expect(renewPayFor(RID, [pay({ status: 'paid', testMode: true })])).toBeNull();
    expect(renewPayFor('other', [open])).toBeNull();
    expect(withRenewPay([open, paid], pay({ id: 'a', status: 'paid' })).map((p) => `${p.id}:${p.status}`)).toEqual(['a:paid', 'b:paid']);
  });

  it('next: pay again on the page or by UPI, "I have paid", or start; nothing once paid', () => {
    const info = { online: true, how: 'link' as const, pays: [] };
    expect(renewPayNext(pay(), info, 450000)).toEqual({ kind: 'link', url: 'https://rzp.io/i/x' });
    const upi = pay({ how: 'upi', url: null, upiId: 'gym@okhdfc' });
    expect(renewPayNext(upi, info, 450000)).toEqual({ kind: 'upi', pay: upi });
    expect(renewPayNext(pay({ status: 'paid' }), info, 450000)).toEqual({ kind: 'none' });
    expect(renewPayNext({ ...upi, said: true }, info, 450000)).toEqual({ kind: 'none' });
    expect(renewPayNext(null, info, 450000)).toEqual({ kind: 'start' });
    expect(renewPayNext(pay({ status: 'expired', url: null }), info, 450000)).toEqual({ kind: 'start' });
    expect(renewPayNext(null, info, null), 'no price: the desk').toEqual({ kind: 'none' });
    expect(renewPayNext(null, { online: false, how: null, pays: [] }, 450000)).toEqual({ kind: 'none' });
    expect(renewPayNext(null, null, 450000)).toEqual({ kind: 'none' });
    expect(renewPayButton('link', 450000)).toBe('Pay ₹4,500 online');
    expect(renewPayButton('upi', 450000)).toBe('Pay ₹4,500 by UPI');
  });

  it('the new words never use a banned member word', () => {
    const all = [
      W.renewHelpPay, W.howYouPay, W.payNowLink, W.payNowUpi, W.payAtDesk, W.noJoiningFee, W.sendAndPay, W.iPaid, W.payNotStarted,
      requestLine(renew(), TODAY, pay({ status: 'paid' })),
      requestLine(renew(), TODAY, pay({ how: 'upi', said: true })),
    ].join(' ');
    for (const banned of BANNED_MEMBER_WORDS) expect(all, banned.word).not.toMatch(banned.re);
  });
});

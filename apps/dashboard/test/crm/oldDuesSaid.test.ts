/**
 * old-dues-said (R-1203, F384): money still owed on an old plan is said in every way to renew: a request from the app,
 * the AI Assistant and the renew form. One function finds it (membership.ts oldDuesOf); no name here is a real person.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { Action } from '../../src/crm/assistant/catalogue';
import { changeRows } from '../../src/crm/assistant/ui/Cards';
import { planAction, type PlanData, type RenewDraft } from '../../src/crm/assistant/plan';
import { HINGLISH } from '../../src/crm/lang/hinglish';
import { setLang } from '../../src/crm/lang/lang';
import { dueNowForMember, oldDuesOf, oldDueTotalP, type OldDue } from '../../src/crm/logic/membership';
import { oldDueLabel, oldDueLine } from '../../src/crm/logic/oldDueWords';
import { renewOldDues } from '../../src/crm/logic/renewPay';
import type { Membership } from '../../src/crm/types';
import { fixtureGym, planData } from './assistant/gym';
import { makeMembership, makePayment } from './fixtures';

// The code under test can read the real clock, so this file stands on one day (R-1050).
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.parse('2026-12-24T12:00:00+05:30'));
});
afterAll(() => {
  vi.useRealTimers();
});

const TODAY = '2026-12-23';
const RID = '1a2b3c4d-0000-4000-8000-000000000001';

const plan = (id: string, planName: string, rupees: number, o: Partial<Membership> = {}): Membership =>
  makeMembership({ id, memberId: 'm1', planName, priceP: rupees * 100, joiningFeeP: 0, startsOn: '2026-12-01', endsOn: '2026-12-31', ...o });
const paid = (membershipId: string, rupees: number, voided = false) => makePayment({ memberId: 'm1', membershipId, amountP: rupees * 100, voided });

afterEach(() => setLang('en'));

describe('oldDuesOf: what is owed now, plan by plan', () => {
  const starter = plan('starter', 'Starter', 2000, { startsOn: '2026-11-01', endsOn: '2026-11-30' });
  const older = plan('older', 'Morning', 800, { startsOn: '2026-10-01', endsOn: '2026-10-31' });

  it('one old plan, with its first day and the rest of its price; a cancelled receipt pays nothing', () => {
    expect(oldDuesOf([starter], [paid('starter', 1000), paid('starter', 500, true)], TODAY)).toEqual([
      { planName: 'Starter', startsOn: '2026-11-01', unpaidP: 100_000 },
    ]);
  });

  it('two old plans, oldest first, and their sum', () => {
    const dues = oldDuesOf([starter, older], [paid('starter', 1000)], TODAY);
    expect(dues.map((d) => d.planName)).toEqual(['Morning', 'Starter']);
    expect(oldDueTotalP(dues)).toBe(180_000);
  });

  it('cancelled, booked, and paid in full are not old dues; a booked plan whose pay-by day has come is', () => {
    expect(oldDuesOf([{ ...starter, cancelled: true }], [], TODAY)).toEqual([]);
    expect(oldDuesOf([starter], [paid('starter', 2000)], TODAY)).toEqual([]);
    const next = plan('next', 'Monthly', 1500, { startsOn: '2027-01-01', endsOn: '2027-01-31' });
    expect(oldDuesOf([next], [], TODAY)).toEqual([]);
    expect(oldDuesOf([{ ...next, dueOn: '2026-12-22' }], [], TODAY)).toHaveLength(1);
  });

  it('leaves out the plan that is being renewed into', () => {
    expect(oldDuesOf([starter, older], [], TODAY, 'older').map((d) => d.planName)).toEqual(['Starter']);
  });

  it('its sum is the "due now" of every other page', () => {
    const all = [starter, older, plan('gone', 'Gold', 900, { cancelled: true }), plan('next', 'Monthly', 1500, { startsOn: '2027-01-01', endsOn: '2027-01-31' })];
    const payments = [paid('starter', 1000)];
    expect(oldDueTotalP(oldDuesOf(all, payments, TODAY))).toBe(180_000);
    expect(dueNowForMember(all, payments, TODAY)).toBe(180_000);
  });
});

describe('the words', () => {
  const one: OldDue[] = [{ planName: 'Starter', startsOn: '2026-11-01', unpaidP: 100_000 }];
  const two: OldDue[] = [{ planName: 'Morning', startsOn: '2026-10-01', unpaidP: 80_000 }, ...one];

  it('the line of a request: none, one plan, two plans', () => {
    expect(oldDueLine([], 'Monthly')).toBeNull();
    expect(oldDueLine(one, 'Monthly')).toBe('They still owe ₹1,000 on Starter.');
    expect(oldDueLine(two, 'Monthly')).toBe('They still owe ₹1,800 on 2 other plans.');
  });

  it('an old plan with the name of the new one is told by its first day', () => {
    expect(oldDueLine(one, 'Starter')).toBe('They still owe ₹1,000 on Starter (from 1 Nov 2026).');
    expect(oldDueLabel(one, 'Starter')).toBe('Still due on Starter (from 1 Nov 2026)');
  });

  it('the row of the renew form names one plan; for two the form keeps its own words', () => {
    expect(oldDueLabel(one, 'Monthly')).toBe('Still due on Starter');
    expect(oldDueLabel(one, null)).toBe('Still due on Starter');
    expect(oldDueLabel(two, 'Monthly')).toBeNull();
    expect(oldDueLabel([], 'Monthly')).toBeNull();
  });

  it('in Hinglish too', () => {
    setLang('hinglish');
    expect(oldDueLine(one, 'Monthly')).toBe('Starter par unke ₹1,000 abhi baaki hain.');
    expect(oldDueLine(two, 'Monthly')).toBe('2 doosre plans par unke ₹1,800 abhi baaki hain.');
    expect(oldDueLabel(one, 'Starter')).toBe('Starter (1 Nov 2026 se) par abhi baaki');
    expect(HINGLISH['(not part of this payment)']).toBeTruthy();
  });
});

describe('a renewal request from the app', () => {
  const starter = plan('starter', 'Starter', 2000, { startsOn: '2026-11-01', endsOn: '2026-11-30' });
  const others = [starter, plan('x', 'Gold', 5000, { memberId: 'm2' })];
  const request = { id: RID, kind: 'renew' as const, status: 'pending' as const, rosterId: 'm1', membershipId: null, planId: 'pl-monthly', createdAt: Date.parse('2026-12-23T06:00:00Z') };

  it('waiting: her old plan, never the plan of another member', () => {
    expect(renewOldDues(request, others, [], TODAY).map((d) => d.planName)).toEqual(['Starter']);
  });

  it('approved: the new plan is not an old one, also before the server has named it', () => {
    const sold = plan('sold', 'Monthly', 1500, { requestId: RID });
    expect(renewOldDues({ ...request, status: 'approved', membershipId: 'sold' }, [...others, sold], [], TODAY).map((d) => d.planName)).toEqual(['Starter']);
    expect(renewOldDues(request, [...others, sold], [], TODAY).map((d) => d.planName)).toEqual(['Starter']);
  });

  it('the plan that the desk sold by hand for this request is not an old one', () => {
    const byHand = plan('hand', 'Monthly', 1500, { startsOn: '2026-12-23', endsOn: '2027-01-22', createdAt: request.createdAt + 60_000 });
    expect(renewOldDues(request, [...others, byHand], [], TODAY).map((d) => d.planName)).toEqual(['Starter']);
    // Sold two days before she asked: that money is old.
    const before = { ...byHand, createdAt: request.createdAt - 2 * 86_400_000 };
    expect(renewOldDues(request, [...others, before], [], TODAY)).toHaveLength(2);
  });

  it('declined, or a pause: nothing', () => {
    expect(renewOldDues({ ...request, status: 'declined' }, others, [], TODAY)).toEqual([]);
    expect(renewOldDues({ ...request, kind: 'freeze' }, others, [], TODAY)).toEqual([]);
  });
});

describe('the assistant’s renew card', () => {
  const LABEL = 'Still due on their other plans';
  const renew = (member: string, data: PlanData): RenewDraft => {
    const r = planAction({ tool: 'renew', input: { member, plan: '', months: 0, amount_paid: 0, method: 'none' } }, data, 'req-1');
    if (r?.kind !== 'draft' || r.draft.tool !== 'renew') throw new Error('no renew card');
    return r.draft;
  };

  it('old money: one more row, last, and it says that this card does not take it', () => {
    const data = planData();
    const rows = changeRows(renew('Pooja', data), data);
    expect(rows.map((r) => r.label)).toEqual(['Member', 'Plan', 'Dates', 'Price', 'Paid now', LABEL]);
    expect(rows.at(-1)).toMatchObject({ value: '₹2,000', note: '(not part of this payment)' });
  });

  it('no old money: the five rows as before', () => {
    const data = planData();
    expect(changeRows(renew('Preeti', data), data).map((r) => r.label)).toEqual(['Member', 'Plan', 'Dates', 'Price', 'Paid now']);
  });

  it('while it saves, the plan of this same card is not an old one', () => {
    const snapshot = fixtureGym();
    const before = planData({ snapshot });
    const dr = renew('Pooja', before);
    const saved = makeMembership({ id: 'just-sold', memberId: dr.memberId, planName: 'Quarterly', priceP: 450_000, startsOn: '2026-11-12', endsOn: '2027-02-11', requestId: 'req-1' });
    const after = planData({ snapshot: { ...snapshot, memberships: [...snapshot.memberships, saved] } });
    expect(changeRows(dr, after).at(-1)).toMatchObject({ label: LABEL, value: '₹2,000' });
  });
});

describe('still works: the other assistant cards keep their rows, also for a member who owes on a plan', () => {
  const cards: [string, Action, string[]][] = [
    ['a payment', { tool: 'record_payment', input: { member: 'Pooja', amount: 500, method: 'upi', note: '' } }, ['Member', 'Amount', 'Paid by', 'For']],
    [
      'a new member',
      { tool: 'add_member', input: { name: 'Kiran Rao', phone: '98290 11111', gender: '', plan: 'Monthly', months: 0, start: '', amount_paid: 0, method: 'none', batch: '', notes: '' } },
      ['Name', 'Mobile', 'Plan', 'Dates', 'Price', 'Paid now'],
    ],
    ['extra days', { tool: 'extend', input: { member: 'Pooja', days: 7, reason: 'travel' } }, ['Member', 'Extra days', 'New end date', 'Why']],
    ['an enquiry', { tool: 'add_enquiry', input: { name: 'Kiran', phone: '9811122233', interest: '3 months', follow_up: '', notes: '' } }, ['Name', 'Mobile', 'Interested in', 'Call back on']],
    ['an expense', { tool: 'add_expense', input: { amount: 1500, category: 'repairs', date: '', method: 'none', note: 'treadmill belt' } }, ['Amount', 'For', 'Date', 'Note']],
  ];

  it.each(cards)('%s', (_name, action, labels) => {
    const data = planData();
    const r = planAction(action, data, 'req-2');
    if (r?.kind !== 'draft' || r.draft.tool === 'draft_message') throw new Error('no card');
    expect(changeRows(r.draft, data).map((row) => row.label)).toEqual(labels);
  });
});

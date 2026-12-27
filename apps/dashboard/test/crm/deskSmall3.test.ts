/**
 * R-1210 (desk-small-3): the shape of a small chart, the assistant's problems that are solved on the member's page, and
 * the names of the details that were not saved. The real screens: e2e/desk-small-3.spec.mjs. Every name is invented.
 */
import { describe, expect, it } from 'vitest';

import { EXTEND_MAX_DAYS, checkDraft, planAction, type Draft, type PlanData } from '../../src/crm/assistant/plan';
import { HINGLISH } from '../../src/crm/lang/hinglish';
import { DETAIL_LABEL, detailNames } from '../../src/crm/logic/oneForm';
import { trendShape } from '../../src/crm/logic/ownerNumbers';
import { fixtureGym, planData, TODAY } from './assistant/gym';
import { makeMember, makeMembership, makePayment } from './fixtures';

describe('trendShape', () => {
  it('all zero: a line on the floor, with no fill', () => {
    for (const fromZero of [true, false]) expect(trendShape([0, 0, 0], 120, fromZero)).toEqual({ y: [117, 117, 117], fill: false });
    expect(trendShape([0], 120, true)).toEqual({ y: [117], fill: false });
  });

  it('the same sum each day: in the middle, with its fill', () => {
    expect(trendShape([500, 500], 120, false)).toEqual({ y: [60, 60], fill: true });
  });

  it('numbers that go up and down stand where they stood', () => {
    const { y, fill } = trendShape([0, 50, 100], 40, true);
    expect(fill).toBe(true);
    [37, 20, 3].forEach((want, i) => expect(y[i]).toBeCloseTo(want, 6));
    expect(trendShape([3, 3], 40, true)).toEqual({ y: [3, 3], fill: true });
  });
});

describe('R-1210: the card gives the way to the member’s page', () => {
  type Term = { id: string; name: string; from: string; to: string; priceP: number };
  const GOLD: Term = { id: 'ms_gold', name: 'Gold', from: '2026-10-01', to: '2026-10-31', priceP: 100_000 };
  const SILVER: Term = { id: 'ms_silver', name: 'Silver', from: '2026-11-01', to: '2026-11-30', priceP: 80_000 };

  /** Dev Patel with Gold and Silver; `paid` = the ids that are paid in full. */
  const dev = (paid: string[] = []): PlanData => {
    const s = fixtureGym();
    s.members.push(makeMember({ id: 'm_dev', fullName: 'Dev Patel', phone: '+919800000022' }));
    for (const x of [GOLD, SILVER]) {
      s.memberships.push(makeMembership({ id: x.id, memberId: 'm_dev', planName: x.name, priceP: x.priceP, startsOn: x.from, endsOn: x.to }));
      if (paid.includes(x.id)) s.payments.push(makePayment({ id: `p_${x.id}`, memberId: 'm_dev', membershipId: x.id, amountP: x.priceP, paidOn: TODAY }));
    }
    return planData({ snapshot: s });
  };
  const drafted = (r: ReturnType<typeof planAction>): Draft => {
    if (r?.kind !== 'draft') throw new Error(`no draft: ${JSON.stringify(r)}`);
    return r.draft;
  };
  const pays = (data: PlanData, over: { membershipId?: string | null; memberId?: string; amountP?: number }) =>
    ({ ...drafted(planAction({ tool: 'record_payment', input: { member: 'Dev Patel', amount: 800, method: 'cash', note: '' } }, data, 'r')), ...over }) as Draft;
  const extend = (data: PlanData, over: { membershipId?: string | null; memberId?: string; days?: number }) =>
    ({ ...drafted(planAction({ tool: 'extend', input: { member: 'Dev Patel', days: 7, reason: 'travel' } }, data, 'r')), ...over }) as Draft;
  /** The problems of this card: the first words, and if the next step is on the member's page. */
  const seen = (dr: Draft, data: PlanData) => checkDraft(dr, data).problems.map((p) => [p.message.text.split('.')[0], p.memberPage]);

  it('the plan of the card is paid, nothing is owed, no plan to extend, too many days', () => {
    const goldPaid = dev(['ms_gold']);
    expect(seen(pays(goldPaid, { membershipId: 'ms_gold' }), goldPaid)).toEqual([['Nothing is owed for this plan now', true]]);
    const allPaid = dev(['ms_gold', 'ms_silver']);
    expect(seen(pays(allPaid, { membershipId: null }), allPaid)).toEqual([['This member owes nothing', true]]);
    const data = dev();
    expect(seen(extend(data, { membershipId: null }), data)).toEqual([['This member has no plan to extend', true]]);
    expect(seen(extend(data, { days: EXTEND_MAX_DAYS + 1 }), data)).toEqual([['Extend by at most {days} days here', true]]);
  });

  it('another problem, no problem, or a member who is not on the list: no such way', () => {
    const data = dev();
    expect(seen(pays(data, { membershipId: 'ms_silver', amountP: 90_000 }), data)).toEqual([['They owe {amount} for this plan', undefined]]);
    expect(seen(extend(data, { days: 7 }), data)).toEqual([]);
    const gone = [...seen(pays(data, { memberId: 'm_gone' }), data), ...seen(extend(data, { memberId: 'm_gone', membershipId: null, days: EXTEND_MAX_DAYS + 1 }), data)];
    expect(gone.map(([words]) => words)).toContain('This member is not on your list');
    expect(gone.map(([, page]) => page)).toEqual(gone.map(() => undefined));
  });
});

describe('detailNames', () => {
  it('the words of the boxes, in the order of the form', () => {
    expect(detailNames(['notes', 'address'])).toBe('Address, Notes');
    expect(detailNames(['joinedOn', 'passCompany', 'allBranches'])).toBe('Joining date, Pass company, Can train at every branch');
    expect(detailNames(['guardian', 'dateOfBirth'])).toBe('Date of birth, Parent or guardian who agreed');
    expect(detailNames([])).toBe('');
  });

  it('each name has its Hinglish, the same as its box', () => {
    for (const name of Object.values(DETAIL_LABEL)) expect(HINGLISH[name], name).toBeTruthy();
    for (const key of ['email', 'gender', 'dateOfBirth', 'address', 'emergencyName', 'emergencyPhone', 'batch', 'notes']) {
      const name = DETAIL_LABEL[key]!;
      const box = HINGLISH[`${name} (optional)`];
      expect(box, name).toBeTruthy();
      expect(HINGLISH[name], name).toBe(box!.replace(' (zaroori nahi)', ''));
    }
  });
});

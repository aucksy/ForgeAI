/**
 * R-1097 (owner, 19 Dec 2026): the add-member form showed a plan price, a joining fee and a total (always the gym's
 * first plan, e.g. 1,200 + 500 = 1,700) on steps 1 and 2, for a plan nobody picked. Now:
 *  1. the bill's money part shows from the Plan step (step 3) on, never on the Number and Name steps;
 *  2. a plan is picked for them ONLY when the member picked one ("Become a member" request); every other way in
 *     starts with no plan;
 *  3. the numbers come only from the plan really picked (no first-plan fallback in the add-member form).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { billMoneyFor, initialPlanFor } from '../../src/crm/logic/memberFormPlan';
import { sellPlanFor, selfJoinOf } from '../../src/crm/logic/selfJoin';
import type { Enquiry } from '../../src/crm/types';

const SRC = (p: string) => readFileSync(fileURLToPath(new URL(`../../src/crm/${p}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

// The gym's first plan is 1,200 with a 500 joining fee: the numbers the owner saw for a plan nobody picked.
const PLANS = [
  { id: 'plan-month', name: 'Monthly', priceP: 120000, joiningFeeP: 50000, active: true },
  { id: 'plan-quarter', name: 'Quarterly', priceP: 330000, joiningFeeP: 50000, active: true },
];

const JOIN_BLOCK = {
  v: 1,
  name: 'Ravi Kumar',
  planId: 'plan-quarter',
  planName: 'Quarterly',
  durationUnit: 'month',
  durationCount: 3,
  priceP: 330000,
  joiningFeeP: 50000,
  totalP: 380000,
  startsOn: '2026-12-22',
  pay: 'desk',
  paid: false,
  phoneChecked: true,
  lang: 'en',
  consents: { adultAt: 1, healthAt: 1, wording: 'x' },
  at: 1,
};
const request = (block: Record<string, unknown>) => ({ selfJoin: block }) as unknown as Pick<Enquiry, 'selfJoin'>;

describe('R-1097 rule 1: the bill money shows only from the Plan step', () => {
  it('steps 1 and 2 (Number, Name) never show the money box, even with a plan picked', () => {
    expect(billMoneyFor('number', { withSale: true, planPicked: true })).toBe('none');
    expect(billMoneyFor('name', { withSale: true, planPicked: true })).toBe('none');
  });

  it('step 3 (Plan) shows the numbers once a plan is picked', () => {
    expect(billMoneyFor('plan', { withSale: true, planPicked: true })).toBe('numbers');
    expect(billMoneyFor('payment', { withSale: true, planPicked: true })).toBe('numbers');
  });

  it('negative: on step 3 with no plan picked, no numbers (only the "Pick a plan" note)', () => {
    expect(billMoneyFor('plan', { withSale: true, planPicked: false })).toBe('pick');
    expect(billMoneyFor('check', { withSale: false, planPicked: false })).toBe('pick');
  });

  it('the form passes the step to the bill, and the bill hides its money box for "none"', () => {
    const form = SRC('ui/forms/MemberFormSheet.tsx');
    expect(form).toContain('money={billMoneyFor(step, { withSale, planPicked: Boolean(sale.plan) })}');
    const steps = SRC('ui/forms/MemberSteps.tsx');
    expect(steps).toContain("{money === 'none' ? null : (");
  });
});

describe('R-1097 rule 2: a plan is picked only when the member picked one', () => {
  it('a "Become a member" request opens on the plan the member picked', () => {
    const join = selfJoinOf(request(JOIN_BLOCK));
    expect(initialPlanFor(sellPlanFor(join, PLANS as never), PLANS, false)).toBe('plan-quarter');
  });

  it('a request whose plan the gym no longer sells opens with NO plan (never the first plan)', () => {
    const join = selfJoinOf(request({ ...JOIN_BLOCK, planId: 'plan-gone' }));
    expect(initialPlanFor(sellPlanFor(join, PLANS as never), PLANS, false)).toBe('');
  });

  it('a free-trial request (no plan) opens with no plan', () => {
    const join = selfJoinOf(request({ ...JOIN_BLOCK, planId: '', planName: '', priceP: 0, totalP: 0, trial: { days: 3, endsOn: '2026-12-24' } }));
    expect(initialPlanFor(sellPlanFor(join, PLANS as never), PLANS, false)).toBe('');
  });

  it('Members > Add member, an enquiry and a desk request (no plan passed) open with no plan', () => {
    expect(initialPlanFor(undefined, PLANS, false)).toBe('');
  });

  it('his case: added from the "joined the app" alert: no money on steps 1-2, no plan picked on step 3', () => {
    // openAppOnly -> /members/new -> MemberFormSheet with `initial` only (no oneForm, so no planId).
    const members = SRC('ui/screens/Members.tsx');
    expect(members).toContain("prefillNextAdd({ fullName: m.name, fromAppMember: m.memberId });");
    const planId = initialPlanFor(undefined, PLANS, false);
    expect(planId).toBe('');
    const planPicked = PLANS.some((p) => p.id === planId);
    expect(billMoneyFor('number', { withSale: true, planPicked })).toBe('none');
    expect(billMoneyFor('name', { withSale: true, planPicked })).toBe('none');
    expect(billMoneyFor('plan', { withSale: true, planPicked })).toBe('pick');
  });

  it('the add-member form asks useSale for no first-plan fallback; Sell membership keeps its own start', () => {
    expect(SRC('ui/forms/MemberFormSheet.tsx')).toContain('initialStartsOn: oneForm?.startsOn, pickFirst: false });');
    expect(initialPlanFor(undefined, PLANS, true)).toBe('plan-month');
  });
});

describe('R-1097 rule 3: the numbers come from the plan really picked', () => {
  it('the old first-plan fallback is gone from useSale', () => {
    const sell = SRC('ui/forms/SellMembershipSheet.tsx');
    expect(sell).not.toContain('? o.initialPlanId : plans[0]?.id) ??');
    expect(sell).toContain("initialPlanFor(o.initialPlanId, plans, o.pickFirst !== false)");
  });

  it('Next on the Plan step with no plan picked asks for one instead of going on', () => {
    const form = SRC('ui/forms/MemberFormSheet.tsx');
    expect(form).toContain("if (k === 'plan' && withSale && !sale.plan) {");
    expect(form).toContain("sale.setProblem({ field: 'plan', message: t('Tap a plan above, or tap “No plan now” to add them without a plan.') });");
  });
});

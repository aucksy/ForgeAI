import { describe, expect, it } from 'vitest';

import {
  discountTooHigh,
  hasPaidJoiningFee,
  joiningFeeProblem,
  saleDefaults,
  STAFF_BACKDATE_DAYS,
  validateSale,
  saleWarning,
} from '../../src/crm/logic/selling';
import { makeMembership, makePayment, makePlan } from './fixtures';

const TODAY = '2026-07-26';

const monthly = makePlan({ name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 120_000, joiningFeeP: 50_000 });
const annual = makePlan({ name: 'Annual', durationUnit: 'month', durationCount: 12, priceP: 1_000_000, joiningFeeP: 0 });

describe('saleDefaults — start date', () => {
  it('starts today for someone with no history', () => {
    const d = saleDefaults([], monthly, TODAY);
    expect(d.startsOn).toBe(TODAY);
    expect(d.endsOn).toBe('2026-08-25');
    expect(d.isRenewal).toBe(false);
  });

  it('continues the day after a running term', () => {
    const running = makeMembership({ startsOn: '2026-07-01', endsOn: '2026-08-25' });
    const d = saleDefaults([running], monthly, TODAY);
    expect(d.startsOn).toBe('2026-08-26');
    expect(d.isRenewal).toBe(true);
  });

  it('starts AFTER an early renewal, not inside it', () => {
    // The bug: reading only the term running today defaulted the start date to
    // the first day of a renewal the member had already bought, so confirming
    // sold them the same year twice and moved their real expiry nowhere.
    const running = makeMembership({ startsOn: '2026-07-01', endsOn: '2026-07-30' });
    const alreadyRenewed = makeMembership({ startsOn: '2026-07-31', endsOn: '2027-07-30' });

    const d = saleDefaults([running, alreadyRenewed], annual, TODAY);
    expect(d.startsOn).toBe('2027-07-31');
    expect(d.endsOn).toBe('2028-07-30');
  });

  it('starts today for a member who lapsed, rather than backdating', () => {
    const lapsed = makeMembership({ startsOn: '2026-01-01', endsOn: '2026-04-30' });
    expect(saleDefaults([lapsed], monthly, TODAY).startsOn).toBe(TODAY);
  });

  it('ignores a cancelled term when deciding where to start', () => {
    const cancelled = makeMembership({ startsOn: '2026-07-01', endsOn: '2026-12-31', cancelled: true });
    expect(saleDefaults([cancelled], monthly, TODAY).startsOn).toBe(TODAY);
  });
});

describe('saleDefaults — joining fee', () => {
  it('charges the fee to someone who has never paid one', () => {
    expect(saleDefaults([], monthly, TODAY).joiningFeeP).toBe(50_000);
  });

  it('does not charge it twice', () => {
    const first = makeMembership({ joiningFeeP: 50_000, startsOn: '2026-01-01', endsOn: '2026-01-31' });
    expect(saleDefaults([first], monthly, TODAY).joiningFeeP).toBe(0);
  });

  it('still counts a fee charged on a CANCELLED term', () => {
    // "Do they have a live membership?" is the wrong question — a cancelled term
    // still took the member's ₹500, and asking the wrong one charged it again.
    const cancelledButPaidFee = makeMembership({
      joiningFeeP: 50_000,
      cancelled: true,
      startsOn: '2026-01-01',
      endsOn: '2026-01-31',
    });
    // C7-27 (16 Oct 2026): it counts when money was taken against that term.
    const feePaid = makePayment({ membershipId: cancelledButPaidFee.id, amountP: 50_000 });
    expect(hasPaidJoiningFee([cancelledButPaidFee], [feePaid])).toBe(true);
    expect(saleDefaults([cancelledButPaidFee], monthly, TODAY, [feePaid]).joiningFeeP).toBe(0);
  });

});

// R-894 (owner, 2 Dec 2026, R-827 Q5 b): "joining fee only on a member's first plan, as the published words
// say". Seen 4 Dec 2026: the Renew sheet for a member who already had a plan added Rs 500. Before this, a first
// plan that carried no fee (a fee-free Annual, a fee typed as 0) made every later plan charge it.
describe('saleDefaults — the joining fee is for the first plan only (R-894)', () => {
  it('a member whose first plan carried no fee is not charged it at renewal', () => {
    const feeFreeFirstPlan = makeMembership({ joiningFeeP: 0, startsOn: '2026-07-01', endsOn: '2026-07-31' });
    expect(hasPaidJoiningFee([feeFreeFirstPlan])).toBe(false);
    expect(saleDefaults([feeFreeFirstPlan], monthly, TODAY).joiningFeeP).toBe(0);
  });

  it('a member who joined on a fee-free Annual is not charged it on a later Monthly', () => {
    const annualTerm = makeMembership({ planName: 'Annual', joiningFeeP: 0, startsOn: '2025-07-01', endsOn: '2026-06-30' });
    expect(saleDefaults([annualTerm], monthly, TODAY).joiningFeeP).toBe(0);
  });

  it('a plan cancelled AFTER money was taken against it still counts as their first plan', () => {
    const cancelledPaid = makeMembership({ joiningFeeP: 0, cancelled: true, startsOn: '2026-06-01', endsOn: '2026-06-30' });
    const paid = makePayment({ membershipId: cancelledPaid.id, amountP: 60_000 });
    expect(saleDefaults([cancelledPaid], monthly, TODAY, [paid]).joiningFeeP).toBe(0);
  });

  it('a brand-new member pays it', () => {
    expect(saleDefaults([], monthly, TODAY).joiningFeeP).toBe(50_000);
  });

  it('a day pass or a 3-day trial is a visit, not a first membership: the fee is still charged (as before)', () => {
    const dayPass = makeMembership({ planName: 'Day pass', priceP: 20_000, joiningFeeP: 0, startsOn: '2026-07-20', endsOn: '2026-07-20' });
    const trial = makeMembership({ planName: 'Trial', priceP: 0, joiningFeeP: 0, startsOn: '2026-07-20', endsOn: '2026-07-22' });
    expect(saleDefaults([dayPass], monthly, TODAY).joiningFeeP).toBe(50_000);
    expect(saleDefaults([trial], monthly, TODAY).joiningFeeP).toBe(50_000);
    expect(saleDefaults([dayPass, trial], monthly, TODAY).joiningFeeP).toBe(50_000);
  });

  it('a PT pack alone is not a gym membership: the fee is still charged (as before)', () => {
    const ptOnly = makeMembership({ planName: 'PT 12', joiningFeeP: 0, ptSessions: 12, startsOn: '2026-06-01', endsOn: '2026-08-30' });
    expect(saleDefaults([ptOnly], monthly, TODAY).joiningFeeP).toBe(50_000);
  });

  it('a wrong plan cancelled with nothing paid is not a first plan: the right plan carries the fee (C7-27)', () => {
    const wrong = makeMembership({ joiningFeeP: 0, cancelled: true, startsOn: TODAY, endsOn: '2026-08-25' });
    expect(saleDefaults([wrong], monthly, TODAY, []).joiningFeeP).toBe(50_000);
  });
});

describe('validateSale', () => {
  const ok = {
    planId: 'plan_1',
    startsOn: TODAY,
    priceP: 120_000,
    joiningFeeP: 0,
    collectNowP: 0,
  };

  it('accepts a clean sale', () => {
    expect(validateSale(ok, [], TODAY)).toBeNull();
  });

  it('lets the front desk start a plan at most 31 days back (the server refuses older; 0018)', () => {
    // 31 days before 26 Jul is 25 Jun: fine for Staff.
    expect(validateSale({ ...ok, startsOn: '2026-06-25' }, [], TODAY, 'staff')).toBeNull();
    const old = validateSale({ ...ok, startsOn: '2026-06-24' }, [], TODAY, 'staff');
    expect(old).toMatchObject({ field: 'startsOn' });
    expect(old?.message).toContain('owner');
    // The owner may back-date as far as they like; future starts are fine for everyone.
    expect(validateSale({ ...ok, startsOn: '2026-01-01' }, [], TODAY, 'owner')).toBeNull();
    expect(validateSale({ ...ok, startsOn: '2026-01-01' }, [], TODAY)).toBeNull();
    expect(validateSale({ ...ok, startsOn: '2026-09-01' }, [], TODAY, 'staff')).toBeNull();
    expect(STAFF_BACKDATE_DAYS).toBe(31);
  });

  it('rejects an unparseable amount by naming the field', () => {
    expect(validateSale({ ...ok, priceP: null }, [], TODAY)).toMatchObject({ field: 'priceP' });
    expect(validateSale({ ...ok, joiningFeeP: null }, [], TODAY)).toMatchObject({ field: 'joiningFeeP' });
    expect(validateSale({ ...ok, collectNowP: null }, [], TODAY)).toMatchObject({ field: 'collectNowP' });
    expect(validateSale({ ...ok, planId: null }, [], TODAY)).toMatchObject({ field: 'plan' });
    expect(validateSale({ ...ok, startsOn: 'soon' }, [], TODAY)).toMatchObject({ field: 'startsOn' });
  });

  it('refuses to collect more than the total', () => {
    expect(validateSale({ ...ok, collectNowP: 120_001 }, [], TODAY)).toMatchObject({
      field: 'collectNowP',
    });
    // Exactly the total is fine, and so is the total including a joining fee.
    expect(validateSale({ ...ok, collectNowP: 120_000 }, [], TODAY)).toBeNull();
    expect(
      validateSale({ ...ok, joiningFeeP: 50_000, collectNowP: 170_000 }, [], TODAY),
    ).toBeNull();
  });

  it('refuses a term that starts on top of time the member already owns', () => {
    const running = makeMembership({ startsOn: '2026-07-01', endsOn: '2026-08-25' });
    const clash = validateSale({ ...ok, startsOn: '2026-08-25' }, [running], TODAY);
    expect(clash).toMatchObject({ field: 'startsOn' });
    // Reads like the rest of the app, not like a database row.
    expect(clash?.message).toContain('25 Aug 2026');
    expect(validateSale({ ...ok, startsOn: '2026-08-01' }, [running], TODAY)).toMatchObject({
      field: 'startsOn',
    });
    // The day after cover ends is exactly right.
    expect(validateSale({ ...ok, startsOn: '2026-08-26' }, [running], TODAY)).toBeNull();
  });

  it('allows any start date for a lapsed member', () => {
    const lapsed = makeMembership({ startsOn: '2026-01-01', endsOn: '2026-04-30' });
    expect(validateSale({ ...ok, startsOn: TODAY }, [lapsed], TODAY)).toBeNull();
  });
});

describe('R-1207: numbers that cannot be saved', () => {
  const FEE_WORDS = 'The joining fee for a new member is ₹500. Only the owner can remove it.';

  it('discountTooHigh: more than the price, or over 100%', () => {
    // `typed` as the sheet gives it: paise, or percent x 100.
    expect(discountTooHigh(10_000, 50_000, false)).toBe(true);
    expect(discountTooHigh(10_000, 10_001, false)).toBe(true);
    expect(discountTooHigh(10_000, 10_000, false)).toBe(false);
    expect(discountTooHigh(10_000, 0, false)).toBe(false);
    expect(discountTooHigh(10_000, 10_000, true)).toBe(false);
    expect(discountTooHigh(10_000, 10_050, true)).toBe(true);
    expect(discountTooHigh(10_000, 15_000, true)).toBe(true);
    expect(discountTooHigh(0, 100, true)).toBe(false);
  });

  it('joiningFeeProblem: only the front desk, only for someone with no plan yet', () => {
    expect(joiningFeeProblem('staff', false, 20_000, 50_000)).toBe(FEE_WORDS);
    expect(joiningFeeProblem('staff', false, 50_000, 50_000)).toBeNull();
    expect(joiningFeeProblem('staff', false, 60_000, 50_000)).toBeNull();
    expect(joiningFeeProblem('staff', true, 20_000, 50_000)).toBeNull();
    expect(joiningFeeProblem('owner', false, 20_000, 50_000)).toBeNull();
    expect(joiningFeeProblem('staff', false, 0, null)).toBeNull();
    expect(joiningFeeProblem('staff', false, 0, undefined)).toBeNull();
  });

  it('validateSale says the same three texts as before', () => {
    const sale = { planId: 'plan_1', startsOn: TODAY, priceP: 10_000, joiningFeeP: 50_000, collectNowP: 0, listPriceP: 10_000, listJoiningFeeP: 50_000 };
    expect(validateSale(sale, [], TODAY, 'staff')).toBeNull();
    expect(validateSale({ ...sale, priceP: -40_000 }, [], TODAY)).toEqual({ field: 'priceP', message: 'The discount cannot be more than the plan price of ₹100.' });
    expect(validateSale({ ...sale, joiningFeeP: 20_000 }, [], TODAY, 'staff')).toEqual({ field: 'joiningFeeP', message: FEE_WORDS });
    expect(validateSale({ ...sale, collectNowP: 60_001 }, [], TODAY)).toEqual({ field: 'collectNowP', message: 'Amount received is more than the total.' });
    // Still right: a free plan, and the owner without the fee.
    expect(validateSale({ ...sale, priceP: 0 }, [], TODAY)).toBeNull();
    expect(validateSale({ ...sale, joiningFeeP: 0 }, [], TODAY)).toBeNull();
  });
});

describe('UAT B-18: a plan that starts far ahead is asked about once', () => {
  const base = { priceP: null, joiningFeeP: null, listPriceP: null, listJoiningFeeP: null };
  it('warns past 30 days, stays quiet up to 30', () => {
    expect(saleWarning({ ...base, startsOn: '2027-08-05', today: '2026-10-30' })).toMatch(/279 days from today/);
    expect(saleWarning({ ...base, startsOn: '2026-11-29', today: '2026-10-30' })).toBeNull();
  });
  it('two reasons show together, so a second tap never skips one', () => {
    const w = saleWarning({ priceP: 200_000, joiningFeeP: null, listPriceP: 150_000, listJoiningFeeP: null, startsOn: '2027-02-01', today: '2026-10-30' });
    expect(w).toBe('The price ₹2,000 is more than the plan price, ₹1,500. This plan starts on 1 Feb 2027, 94 days from today. Tap again to save it anyway.');
  });
  it('a renewal starting the day after the current plan ends stays quiet, even 31+ days out', () => {
    expect(saleWarning({ ...base, startsOn: '2026-12-01', today: '2026-10-30', usualStart: '2026-12-01' })).toBeNull();
    expect(saleWarning({ ...base, startsOn: '2027-02-01', today: '2026-10-30', usualStart: '2026-12-01' })).toMatch(/94 days from today/);
  });
});

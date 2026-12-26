/** F314: the family discount: the setting, the sum, who can be picked, and when it is offered again. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  checkFamilyDiscount,
  familyAgain,
  familyBox,
  familyCandidates,
  familyDiscountOf,
  familyFit,
  familyNamedCount,
  familyRateWords,
  familySlots,
  familyStatus,
  familyExample,
  plansBelow,
} from '../../src/crm/logic/familyDiscount';
import { buildMemberView } from '../../src/crm/logic/membership';
import { DISCOUNT_REASONS, FAMILY_REASON } from '../../src/crm/logic/selling';
import type { Member, Membership, MemberView } from '../../src/crm/types';
import { makeMember, makeMembership, makePlan } from './fixtures';

const TODAY = '2026-07-26';

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-07-26T12:00:00+05:30'));
});
afterAll(() => {
  vi.useRealTimers();
});

const PCT = { percent: 10 };
const RS = { amountP: 20_000 };

/** A person as the store gives him to the screens. */
const view = (member: Member, plans: readonly Membership[] = []): MemberView =>
  buildMemberView(member, plans.filter((p) => p.memberId === member.id), [], [], TODAY);

const person = (id: string, fullName: string, over: Partial<Member> = {}) => makeMember({ id, fullName, phone: '+919800000000', ...over });
/** A plan that runs today (1 to 31 July). */
const runs = (memberId: string, over: Partial<Membership> = {}) => makeMembership({ memberId, startsOn: '2026-07-01', endsOn: '2026-07-31', ...over });
const ended = (memberId: string, over: Partial<Membership> = {}) => runs(memberId, { startsOn: '2026-05-01', endsOn: '2026-05-31', ...over });
const booked = (memberId: string, over: Partial<Membership> = {}) => runs(memberId, { startsOn: '2026-08-10', endsOn: '2026-09-09', ...over });

describe('the setting', () => {
  it('reads a whole percent from 1 to 100, or whole rupees from ₹1 to ₹10,00,000', () => {
    for (const percent of [1, 10, 100]) expect(familyDiscountOf({ familyDiscount: { percent } })).toEqual({ percent });
    for (const amountP of [100, 20_000, 100_000_000]) expect(familyDiscountOf({ familyDiscount: { amountP } })).toEqual({ amountP });
  });

  it('anything else is off', () => {
    for (const gym of [null, undefined, {}, { familyDiscount: null }, { familyDiscount: undefined }]) expect(familyDiscountOf(gym)).toBeNull();
    for (const percent of [0, 101, 7.5, -10, '10', null, NaN]) expect(familyDiscountOf({ familyDiscount: { percent } }), String(percent)).toBeNull();
    for (const amountP of [0, 99, 100_000_100, 20_050, -100, '200', null]) expect(familyDiscountOf({ familyDiscount: { amountP } }), String(amountP)).toBeNull();
    for (const odd of [10, '10%', true, [], {}]) expect(familyDiscountOf({ familyDiscount: odd })).toBeNull();
  });

  it('checks what the owner typed, with the exact words', () => {
    expect(checkFamilyDiscount('off', 'abc')).toEqual({ ok: true, value: null });
    for (const [text, percent] of [['1', 1], [' 10 ', 10], ['100', 100]] as const) expect(checkFamilyDiscount('%', text)).toEqual({ ok: true, value: { percent } });
    for (const bad of ['', '0', '101', '7.5', '-5', 'ten']) {
      expect(checkFamilyDiscount('%', bad), bad).toEqual({ ok: false, message: 'Type a whole number from 1 to 100.' });
    }
    for (const [text, amountP] of [['1', 100], ['200', 20_000], ['₹200', 20_000], ['10,00,000', 100_000_000]] as const) {
      expect(checkFamilyDiscount('₹', text), text).toEqual({ ok: true, value: { amountP } });
    }
    for (const bad of ['', '0', '1000001', '199.50', '0.50', 'abc']) {
      expect(checkFamilyDiscount('₹', bad), bad).toEqual({ ok: false, message: 'Type whole rupees, from ₹1 to ₹10,00,000.' });
    }
  });

  it('says the number, and fills the discount box and the ready message', () => {
    expect(familyRateWords(PCT)).toBe('10%');
    expect(familyRateWords({ amountP: 150_000 })).toBe('₹1,500');
    expect(familyBox(PCT)).toEqual({ percent: true, text: '10' });
    expect(familyBox(RS)).toEqual({ percent: false, text: '200' });
    expect(familySlots(PCT)).toEqual({ discount: '10', 'discount.unit': '%' });
    expect(familySlots(RS)).toEqual({ discount: '200', 'discount.unit': '₹' });
  });

  it('its reason is not one of the chips', () => {
    expect(FAMILY_REASON).toBe('Family discount');
    expect(DISCOUNT_REASONS).not.toContain(FAMILY_REASON);
  });
});

describe('does it fit the plan price', () => {
  it('ok, rounds down to nothing, or more than the price', () => {
    expect(familyFit(PCT, 150_000)).toBe('ok');
    expect(familyFit({ percent: 100 }, 150_000)).toBe('ok');
    expect(familyFit({ percent: 1 }, 9_900)).toBe('zero');
    expect(familyFit({ percent: 1 }, 10_000)).toBe('ok');
    for (const percent of [1, 50, 100]) expect(familyFit({ percent }, 0)).toBe('zero');
    expect(familyFit({ amountP: 50_000 }, 10_000)).toBe('above');
    expect(familyFit({ amountP: 10_000 }, 10_000)).toBe('ok');
  });

  it('names the gym plans for sale that cost less', () => {
    const cheap = makePlan({ name: 'Day', priceP: 10_000 });
    const plans = [
      cheap,
      makePlan({ name: 'Same price', priceP: 50_000 }),
      makePlan({ name: 'Dear', priceP: 150_000 }),
      makePlan({ name: 'PT', priceP: 10_000, ptSessions: 4 }),
      makePlan({ name: 'Not for sale', priceP: 10_000, active: false }),
      makePlan({ name: 'Free', priceP: 0 }),
    ];
    expect(plansBelow({ amountP: 50_000 }, plans)).toEqual([cheap]);
    expect(plansBelow({ percent: 50 }, plans)).toEqual([]);
    expect(plansBelow(null, plans)).toEqual([]);
  });

  it('the owner’s example: the first gym plan the number fits, before and after', () => {
    const plans = [
      makePlan({ id: 'gone', name: 'Old', priceP: 90_000, active: false }),
      makePlan({ id: 'week', name: 'Weekly', priceP: 40_000 }),
      makePlan({ id: 'month', name: 'Monthly', priceP: 150_000 }),
    ];
    expect(familyExample({ percent: 10 }, plans)).toEqual({ plan: 'Weekly', fromP: 40_000, toP: 36_000 });
    expect(familyExample({ percent: 100 }, plans)).toEqual({ plan: 'Weekly', fromP: 40_000, toP: 0 });
    expect(familyExample({ amountP: 50_000 }, plans)).toEqual({ plan: 'Monthly', fromP: 150_000, toP: 100_000 });
    expect(familyExample({ amountP: 500_000 }, plans)).toBeNull();
    expect(familyExample(null, plans)).toBeNull();
    expect(familyExample({ percent: 10 }, [])).toBeNull();
  });
});

describe('who can be picked', () => {
  const ids = (list: MemberView[]) => list.map((v) => v.member.id);

  it('never the buyer, an archived member or a pass member', () => {
    const views = [
      view(person('buyer', 'Ravi Buyer')),
      view(person('old', 'Ravi Old', { archived: true })),
      view(person('pass', 'Ravi Pass', { passCompany: 'FITPASS' })),
      view(person('ok', 'Ravi Kumar')),
    ];
    expect(views[2]?.state).toBe('pass');
    expect(ids(familyCandidates(views, 'buyer', 'ravi'))).toEqual(['ok']);
    // A new person in Add member has no id yet.
    expect(ids(familyCandidates(views, null, 'ravi'))).toEqual(['buyer', 'ok']);
  });

  it('by name or by the last digits of the phone, from 2 letters on', () => {
    const views = [view(person('a', 'Ravi Kumar', { phone: '+919811112222' })), view(person('b', 'Ravi Kumar', { phone: '+919811113333' }))];
    for (const q of ['', 'r', ' r ']) expect(familyCandidates(views, null, q), q).toEqual([]);
    expect(ids(familyCandidates(views, null, 'ra'))).toEqual(['a', 'b']);
    expect(ids(familyCandidates(views, null, '3333'))).toEqual(['b']);
    expect(familyCandidates(views, null, 'sita')).toEqual([]);
  });

  it('people with a plan first, then by name, at most 5', () => {
    const plans = [runs('f'), runs('d'), ended('a'), booked('b')];
    const views = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => view(person(id, `Ravi ${id.toUpperCase()}`), plans));
    expect(ids(familyCandidates(views, null, 'ravi'))).toEqual(['d', 'f', 'a', 'b', 'c']);
  });

  it('the line under a person', () => {
    const status = (plans: Membership[]) => familyStatus(view(person('a', 'Ravi'), plans));
    expect(status([runs('a')])).toEqual({ kind: 'till', day: '2026-07-31' });
    expect(status([booked('a')])).toEqual({ kind: 'starts', day: '2026-08-10' });
    expect(status([ended('a')])).toEqual({ kind: 'none' });
    expect(status([])).toEqual({ kind: 'none' });
  });
});

describe('offer it again', () => {
  const ravi = person('ravi', 'Ravi Kumar');
  const meena = person('meena', 'Meena Kumar');
  const sita = person('sita', 'Sita Rao');
  const again = (id: string | null, plans: Membership[], people: Member[] = [ravi, meena, sita]) =>
    familyAgain(id, plans, people.map((m) => view(m, plans)))?.member.id ?? null;
  const withRavi = (over: Partial<Membership> = {}) => runs('meena', { familyWith: 'ravi', createdAt: 10, ...over });

  it('both ways: the person named, and the person who named him', () => {
    const plans = [runs('ravi', { createdAt: 5 }), withRavi()];
    expect(again('meena', plans)).toBe('ravi');
    expect(again('ravi', plans)).toBe('meena');
    expect(again('sita', plans)).toBeNull();
  });

  it('a new person, or nobody with a family discount: no offer', () => {
    expect(again(null, [runs('ravi'), withRavi()])).toBeNull();
    expect(again('meena', [runs('ravi'), runs('meena')])).toBeNull();
    expect(again('meena', [])).toBeNull();
  });

  it('only the newest gym plan counts: a renewal without the family discount ends it, for both', () => {
    const plans = [runs('ravi'), withRavi(), booked('meena', { createdAt: 20 })];
    expect(again('meena', plans)).toBeNull();
    expect(again('ravi', plans)).toBeNull();
  });

  it('a newer PT pack does not count, and a cancelled plan does not count', () => {
    expect(again('meena', [runs('ravi'), withRavi(), runs('meena', { createdAt: 20, ptSessions: 8 })])).toBe('ravi');
    expect(again('meena', [runs('ravi'), withRavi(), booked('meena', { createdAt: 20, cancelled: true })])).toBe('ravi');
    expect(again('meena', [runs('ravi'), withRavi({ cancelled: true })])).toBeNull();
    expect(again('ravi', [runs('ravi'), withRavi({ cancelled: true })])).toBeNull();
  });

  it('only while the other person has a plan that runs or is booked, and is on the list', () => {
    expect(again('meena', [ended('ravi'), withRavi()])).toBeNull();
    expect(again('meena', [withRavi()])).toBeNull();
    expect(again('meena', [booked('ravi'), withRavi()])).toBe('ravi');
    const plans = [runs('ravi'), withRavi()];
    expect(again('meena', plans, [{ ...ravi, archived: true }, meena])).toBeNull();
    expect(again('meena', plans, [{ ...ravi, passCompany: 'FITPASS' }, meena])).toBeNull();
    expect(again('meena', plans, [meena])).toBeNull();
  });

  it('two people named him: the latest sale; when she has no plan now, the other', () => {
    const later = runs('sita', { familyWith: 'ravi', createdAt: 30 });
    expect(again('ravi', [runs('ravi'), later, withRavi()])).toBe('sita');
    expect(again('ravi', [runs('ravi'), ended('sita', { familyWith: 'ravi', createdAt: 30 }), withRavi()])).toBe('meena');
  });
});

describe('how often somebody was named', () => {
  it('counts sold plans that are not cancelled', () => {
    const named = (over: Partial<Membership> = {}) => runs('meena', { familyWith: 'ravi', ...over });
    expect(familyNamedCount('ravi', [])).toBe(0);
    expect(familyNamedCount('ravi', [runs('ravi'), runs('meena', { familyWith: 'sita' })])).toBe(0);
    expect(familyNamedCount('ravi', [named()])).toBe(1);
    expect(familyNamedCount('ravi', [named(), ended('meena', { familyWith: 'ravi' }), runs('sita', { familyWith: 'ravi' })])).toBe(3);
    expect(familyNamedCount('ravi', [named(), named({ cancelled: true })])).toBe(1);
  });
});

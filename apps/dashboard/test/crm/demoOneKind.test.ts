/**
 * R-1395 (F646): the demo's made-up numbers are all of one kind (+91 98765 and five digits), and giving them changes
 * no other fact of the demo: its names, plans, dates, amounts and receipt numbers stay the same (the pinned value).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { afterAll, describe, expect, it, vi } from 'vitest';

import { DEMO_STAFF, buildShowcase } from '../../src/crm/demo/showcase';
import type { DateISO } from '../../src/crm/logic/dates';
import { memberCardFacts } from '../../src/crm/logic/memberCard';

// The demo is made from the day it is given. The clock stands still, so the real day can never change a result here.
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date(2026, 10, 14, 10, 0));
afterAll(() => {
  vi.useRealTimers();
});

const DAYS = ['2026-11-14', '2026-12-28', '2027-01-01'] as DateISO[];
const ONE_KIND = /^\+9198765\d{5}$/;

describe("the demo's made-up numbers are all of one kind", () => {
  for (const day of DAYS) {
    const snap = buildShowcase(day).snapshot;
    const staff = Object.values(DEMO_STAFF).map((s) => s.phone);

    it(`${day}: the gym, its staff, each member and each enquiry`, () => {
      expect(snap.gym.phone).toMatch(ONE_KIND);
      for (const p of staff) expect(p).toMatch(/^98765\d{5}$/);
      expect(snap.members.filter((m) => !ONE_KIND.test(m.phone)).map((m) => m.id)).toEqual([]);
      expect(snap.enquiries.filter((e) => !ONE_KIND.test(e.phone)).map((e) => e.id)).toEqual([]);
    });

    it(`${day}: each member has their own number, and nobody has one of the gym or its staff`, () => {
      expect(new Set(snap.members.map((m) => m.phone)).size).toBe(snap.members.length);
      const own = new Set<string | null>([snap.gym.phone, ...staff.map((p) => `+91${p}`)]);
      expect(snap.members.filter((m) => own.has(m.phone)).map((m) => m.id)).toEqual([]);
      expect(snap.enquiries.filter((e) => own.has(e.phone)).map((e) => e.id)).toEqual([]);
    });

    it(`${day}: an enquiry that became a member has that member's number`, () => {
      const phoneOf = new Map(snap.members.map((m) => [m.id, m.phone]));
      const joined = snap.enquiries.filter((e) => e.memberId);
      expect(joined.length).toBeGreaterThan(0);
      for (const e of joined) expect(e.phone, e.id).toBe(phoneOf.get(e.memberId!));
    });

    it(`${day}: two calls give the same numbers`, () => {
      const again = buildShowcase(day).snapshot;
      expect(again.members.map((m) => m.phone)).toEqual(snap.members.map((m) => m.phone));
      expect(again.enquiries.map((e) => e.phone)).toEqual(snap.enquiries.map((e) => e.phone));
    });

    it(`${day}: a member card's code is the member's id, and its mobile has hidden digits`, () => {
      for (const m of snap.members) {
        const card = memberCardFacts(snap.gym.name, m, { current: null, coversUntil: null });
        expect(card.qr).toBe(m.id);
        expect((card.mobile.match(/X/g) ?? []).length, m.id).toBeGreaterThanOrEqual(4);
      }
    });
  }
});

describe('the facts of the demo stay the same', () => {
  it('names, plans, dates, amounts and receipt numbers', () => {
    const s = buildShowcase('2026-11-14' as DateISO).snapshot;
    const facts = {
      members: s.members.map((m) => [m.id, m.fullName, m.joinedOn, m.batch, m.archived]),
      plans: s.plans.map((p) => [p.id, p.name, p.durationUnit, p.durationCount, p.priceP, p.joiningFeeP]),
      memberships: s.memberships.map((x) => [x.id, x.memberId, x.planId, x.startsOn, x.endsOn, x.priceP, x.joiningFeeP]),
      payments: s.payments.map((p) => [p.id, p.memberId, p.membershipId, p.amountP, p.paidOn, p.method, p.receiptNo]),
    };
    // Made on main before the numbers changed. It changes only when somebody means to change the demo's records.
    expect(createHash('sha256').update(JSON.stringify(facts)).digest('hex')).toBe('ca5767cae7096c2a526e47f7f0274f04f169eb3ffb83904ca27a48c16d9a5247');
  });
});

describe('the link step is for the demo page only', () => {
  it('main.tsx switches it on one time, inside the demo branch', () => {
    const main = readFileSync(new URL('../../src/main.tsx', import.meta.url), 'utf8');
    expect(main.split('installDemoLinks();').length - 1).toBe(1);
    const branch = main.slice(main.indexOf('if (demo) {'), main.indexOf('} else {'));
    expect(branch).toContain('installDemoLinks();');
  });
});

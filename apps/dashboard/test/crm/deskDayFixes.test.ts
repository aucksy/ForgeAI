/**
 * desk-day-fixes (R-1198, 24 Dec 2026): small faults of a normal day at the desk. Each title is a scenario of the change's
 * specs, so the check of the finished change can find it by name. Made-up people and numbers only.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { searchAcross } from '../../src/crm/branches/logic';
import { emptySnapshot } from '../../src/crm/data/local';
import { ledgerMatchesQuery } from '../../src/crm/logic/collections';
import { matchesEnquiry } from '../../src/crm/logic/enquiries';
import { lengthFromPlanName, termFromRow } from '../../src/crm/logic/importTerms';
import { matchesQuery, numberHit } from '../../src/crm/logic/members';
import { boughtAfterArchive, bringBackAfterSale } from '../../src/crm/logic/selling';
import { signOutWords } from '../../src/crm/logic/signOutWords';
import { buildMessage } from '../../src/crm/logic/whatsapp';
import { NewPlans, type PreviewPlan } from '../../src/crm/ui/screens/ImportMembers';
import type { MemberView } from '../../src/crm/types';
import { makeMember, makeMembership, makePayment } from './fixtures';

// The code under test can read the real clock, so this file stands on one day (R-1050).
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.parse('2026-12-24T12:00:00+05:30'));
});
afterAll(() => {
  vi.useRealTimers();
});

afterEach(() => vi.restoreAllMocks());

/** "3" = 3 months, "45d" = 45 days, null = no length. */
function read(name: string): string | null {
  const l = lengthFromPlanName(name);
  return l === null ? null : l.unit === 'day' ? `${l.count}d` : String(l.count);
}
const table = (rows: readonly (readonly [string, string | null])[]) =>
  expect(rows.map(([name]) => [name, read(name)])).toEqual(rows.map(([name, want]) => [name, want]));

const term = (planName: string, startsOn: string | null, endsOn: string | null) =>
  termFromRow({ planName, startsOn, endsOn, joinedOn: null, totalP: null, paidP: null, dueP: null });

describe('plan names', () => {
  it('still works: names that were read right stay right', () => {
    table([
      ['3 Months', '3'], ['3-Months', '3'], ['6 Monthly', '6'], ['3 monthly', '3'], ['Quarterly Gym', '3'], ['Half Yearly', '6'],
      ['Annual + PT', '12'], ['1 yr', '12'], ['12M Gold', '12'], ['45 days', '45d'], ['7 days', '7d'], ['1 week', '7d'], ['2 weeks', '14d'],
      ['365 days', '365d'], ['Monthly', '1'], ['Gold', null], ['Package 12-Month', '12'], ['Offer 3-Months', '3'], ['3 - 6 Monthly', '6'],
      ['3- 6 Monthly', '6'], ['Morning 6 - 7 Monthly', '7'], ['Gold 1500,3 Months', '3'], ['Gold 1500 3 Months', '3'],
      ['3 Days Trial - Monthly Batch', '3d'], ['24x7 3 months', '3'], ['12 Months + 3 Months', '12'], ['1 Year + 1 Month', '12'],
    ]);
  });

  it('a price before the word (the reported case)', () => {
    expect(term('Gold 1500 Monthly', '2026-12-01', null)).toMatchObject({ endsOn: '2026-12-31', length: { unit: 'month', count: 1 } });
  });

  it('other ways to write a price', () => {
    table([
      ['Gold 1500 Monthly', '1'], ['999 Monthly', '1'], ['₹500 Monthly', '1'], ['1,500 Monthly', '1'], ['Rs 1500 monthly', '1'],
      ['1200 Yearly', '12'], ['1,00,000 Yearly', '12'],
    ]);
  });

  it('days a week', () => {
    table([
      ['3 Days a Week Monthly', '1'], ['Monthly 3 Days', '1'], ['5 days/week 3 months', '3'], ['3x week quarterly', '3'],
    ]);
  });

  it('time of day', () => {
    table([
      ['Morning 6-7 Monthly', '1'], ['Morning Plan 6-7 Monthly', '1'], ['Evening 6pm-7pm 3 months', '3'], ['24x7 Monthly', '1'],
      ['24/7 Monthly', '1'], ['24×7 Monthly', '1'],
    ]);
  });

  it('a comma, a plan number and a plus', () => {
    table([['Gold,3 Months', '3'], ['Plan 2 - 6 Monthly', '6'], ['12+3 Months', '15'], ['12+1M', '13']]);
  });

  it('a length beside a number of days', () => {
    table([['5 Days 3 Months', '3'], ['5 Days, 3 Months', '3'], ['15 Days/Month', '1'], ['15 Days a Month', '1']]);
  });

  it('two people in one plan, a habit with "weekly", no space, and a range with no time word (review, 24 Dec 2026)', () => {
    table([
      ['Couple 1+1 Monthly', '1'], ['1+1 Yearly', '12'], ['1500Monthly', '1'], ['Gold1500Monthly', '1'], ['6Monthly', '6'],
      ['Gym 3-6 Monthly', '6'], ['Batch 5-6 Quarterly', '3'], ['1/2 Yearly', '6'], ['Rs 1500.50 Monthly', '1'],
    ]);
    for (const name of ['5 Days Weekly', 'Zumba 3 days weekly', '1.5 Month', '1.5 Years']) expect(lengthFromPlanName(name), name).toBeNull();
  });

  it('a length in Hindi words', () => {
    table([['3 Mahine', '3'], ['6 Mahina', '6'], ['2 Saal', '24']]);
  });

  it('only days a week, with both dates in the sheet', () => {
    expect(read('3 days a week')).toBeNull();
    expect(term('3 days a week', '2026-12-01', '2026-12-31')?.length).toEqual({ unit: 'month', count: 1 });
  });

  it('still works: a plan without a length and without an end date', () => {
    expect(term('Gold', '2026-12-01', null)).toBeNull();
  });
});

describe('messages', () => {
  const view = {
    member: makeMember({ fullName: 'Rahul Sharma' }), current: null, coversUntil: null, state: 'active', daysRemaining: null, outstandingP: 150_000,
    dueNowP: 150_000, renewsOn: null, lastVisitOn: null, daysSinceVisit: null,
  } as unknown as MemberView;
  const TODAY = '2026-12-24';
  const EN = 'Hi Rahul, ₹1,500 of your fees is due. Please pay at the front desk.';
  const HI = 'नमस्ते Rahul जी, आपकी ₹1,500 फ़ीस बाक़ी है। कृपया डेस्क पर जमा करें।';
  const noUpi = (gym: { name: string; upiId?: string | null }) => {
    expect(buildMessage('fees', view, gym, TODAY, 'en').split('\n')).toEqual([EN, '– Iron Temple']);
    expect(buildMessage('fees', view, gym, TODAY, 'hi').split('\n')).toEqual([HI, '– Iron Temple']);
    expect(buildMessage('fees', view, gym, TODAY, 'both').split('\n')).toEqual([EN, '', HI, '– Iron Temple']);
  };

  it('no UPI ID (the reported case)', () => {
    noUpi({ name: 'Iron Temple' });
    noUpi({ name: 'Iron Temple', upiId: null });
  });

  it('a UPI ID that cannot be read', () => {
    noUpi({ name: 'Iron Temple', upiId: 'bad' });
  });

  it('still works: a gym with a UPI ID', () => {
    const gym = { name: 'Iron Temple', upiId: 'irontemple@okhdfc' };
    const en = buildMessage('fees', view, gym, TODAY, 'en');
    expect(en).toContain('Please pay at the front desk or on UPI.');
    expect(en).toContain('Pay ₹1,500 on UPI to irontemple@okhdfc.');
    const both = buildMessage('fees', view, gym, TODAY, 'both');
    expect(both).toContain('Please pay at the front desk or on UPI.');
    expect(both).toContain('कृपया डेस्क पर या UPI से जमा करें।');
    expect(both.match(/upi:\/\//g)).toHaveLength(1);
  });
});

describe('back on the list', () => {
  const TODAY = '2026-12-24';
  const asha = makeMember({ id: 'asha', fullName: 'Asha Verma', archived: true, updatedAt: 1_000 });
  const sold = makeMembership({ memberId: 'asha', startsOn: '2026-12-24', endsOn: '2027-01-23', createdAt: 2_000 });

  it('still works: a normal renewal', async () => {
    const restore = vi.fn(async () => undefined);
    expect(await bringBackAfterSale({ ...asha, archived: false }, restore)).toBe('not-needed');
    expect(restore).not.toHaveBeenCalled();
    expect(boughtAfterArchive({ ...asha, archived: false }, [sold], TODAY)).toBe(false);
  });

  it('an archived member renews (the reported case)', async () => {
    const restore = vi.fn(async () => undefined);
    expect(await bringBackAfterSale(asha, restore)).toBe('back');
    expect(restore.mock.calls).toEqual([['asha', false]]);
  });

  it('a request is approved but he cannot be restored', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const result = await bringBackAfterSale(asha, () => Promise.reject(new Error('no internet')));
    expect(result).toBe('still-archived');
    expect(warn).toHaveBeenCalledWith('[ForgeErr] sale: member stays archived', expect.any(Error));
  });

  it('archived on purpose with a running plan', () => {
    expect(boughtAfterArchive(asha, [{ ...sold, createdAt: 500 }], TODAY)).toBe(false);
  });

  it('only a plan that came after the archive, is not cancelled and has not ended counts', () => {
    expect(boughtAfterArchive(asha, [sold], TODAY)).toBe(true);
    expect(boughtAfterArchive(asha, [{ ...sold, startsOn: '2027-02-01', endsOn: '2027-02-28' }], TODAY)).toBe(true);
    expect(boughtAfterArchive(asha, [{ ...sold, cancelled: true }], TODAY)).toBe(false);
    expect(boughtAfterArchive(asha, [{ ...sold, endsOn: '2026-12-23' }], TODAY)).toBe(false);
    expect(boughtAfterArchive(asha, [{ ...sold, memberId: 'somebody-else' }], TODAY)).toBe(false);
  });
});

describe('sign out', () => {
  const NOW = 1_000_000;
  const HAS = { hasPin: true, lockedUntil: null };
  const NONE = { hasPin: false, lockedUntil: null };
  const LOCKED = { hasPin: true, lockedUntil: NOW + 1 };
  const W12 = 'Your gym stays online. To come back, sign in with your mobile number and your PIN.';
  const NO_PIN = 'You have no PIN yet. Tap Cancel and set your PIN first';
  const OTHER = 'from another owner, or from another device where you are signed in. Stuck? Email MettleUp at contact@mettleup.fit.';

  it('with a PIN (the reported case)', () => {
    for (const way of [true, false]) for (const owner of [true, false]) {
      expect(signOutWords(HAS, way, owner, NOW)).toBe(W12);
      // A lock that is over is no lock.
      expect(signOutWords({ hasPin: true, lockedUntil: NOW }, way, owner, NOW)).toBe(W12);
    }
  });

  it('with no PIN', () => {
    for (const owner of [true, false]) {
      expect(signOutWords(NONE, true, owner, NOW)).toBe(`${NO_PIN}. Without a PIN, tap “Forgot your PIN?” on the sign-in page and verify with WhatsApp to come back.`);
    }
    expect(signOutWords(NONE, false, false, NOW)).toBe(`${NO_PIN}, so that you can come back by yourself. Without a PIN, ask an owner for a new sign-in code.`);
  });

  it('an owner with no PIN, and WhatsApp is off', () => {
    expect(signOutWords(NONE, false, true, NOW)).toBe(`${NO_PIN}, so that you can come back by yourself. Without a PIN, you need a sign-in code ${OTHER}`);
  });

  it('the PIN state is not read, or the PIN is locked', () => {
    const start = `${W12} If your PIN does not work, or you have no PIN,`;
    for (const pin of [null, LOCKED]) {
      for (const owner of [true, false]) expect(signOutWords(pin, true, owner, NOW)).toBe(`${start} tap “Forgot your PIN?” on the sign-in page and verify with WhatsApp.`);
      expect(signOutWords(pin, false, false, NOW)).toBe(`${start} ask an owner for a new sign-in code.`);
      expect(signOutWords(pin, false, true, NOW)).toBe(`${start} you need a sign-in code ${OTHER}`);
    }
  });
});

describe('numbers', () => {
  const PASTED = ['9876543210', '098765 43210', '+91 98765 43210', '0091 98765 43210', '९८७६५ ४३२१०'];
  const asha = makeMember({ id: 'asha', fullName: 'Asha Verma', phone: '+919876543210', email: 'asha@example.com' });

  it('a pasted number (the reported case)', () => {
    const snap = { ...emptySnapshot(1, 'Gym'), members: [asha] };
    const row = { payment: makePayment({ receiptNo: '2026-27/0007' }), member: asha, membership: null };
    for (const q of PASTED) {
      for (const stored of ['+919876543210', '9876543210']) expect(numberHit(stored, q), `${stored} ${q}`).toBe(true);
      expect(numberHit('+919812345678', q), q).toBe(false);
      expect(matchesQuery(asha, q), q).toBe(true);
      expect(matchesEnquiry({ name: 'Asha', phone: '9876543210' }, q), q).toBe(true);
      expect(ledgerMatchesQuery(row, q), q).toBe(true);
      expect(searchAcross([{ gymId: 'g', name: 'Gym', snap }], q, '2026-12-24').map((r) => r.view.member.id), q).toEqual(['asha']);
    }
    // The All branches search met a number that is stored with no 91.
    const plain = { ...snap, members: [{ ...asha, phone: '9876543210' }] };
    expect(searchAcross([{ gymId: 'g', name: 'Gym', snap: plain }], '+91 98765 43210', '2026-12-24')).toHaveLength(1);
  });

  it('the last digits start with 0', () => {
    expect(numberHit('+919871234560', '0123')).toBe(false);
    expect(numberHit('+919870123456', '0123')).toBe(true);
    expect(numberHit('+919876505012', '050')).toBe(true);
    expect(numberHit('+919876543210', '050')).toBe(false);
    expect(numberHit('+919876543210', '0987')).toBe(false); // the last four digits of another number
    expect(numberHit('+919000100987', '0987')).toBe(true);
    expect(numberHit('+919876543210', '098765')).toBe(true);
  });

  it('still works: name, email and the last digits', () => {
    expect(matchesQuery(asha, 'verma')).toBe(true);
    expect(matchesQuery(asha, 'asha@example')).toBe(true);
    expect(matchesQuery(asha, '3210')).toBe(true);
    expect(matchesQuery(asha, '32')).toBe(false);
    expect(numberHit(asha.phone, '')).toBe(false);
  });

  it('one rule: no page keeps its own copy of the number search', () => {
    const root = fileURLToPath(new URL('../../src/crm', import.meta.url));
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
      });
    const own = files(root).filter((f) => !f.endsWith(join('logic', 'members.ts')) && readFileSync(f, 'utf8').includes('.includes(digits)'));
    expect(own).toEqual([]);
  });
});

describe('new plans in the import preview, as drawn', () => {
  const draw = (plans: PreviewPlan[] | null, failed = false) =>
    renderToStaticMarkup(createElement(NewPlans, { plans, failed, branchOf: (id: string) => `Branch ${id}` }));

  it('the list cannot be worked out', () => {
    const html = draw(null, true);
    expect(html).toContain('data-testid="import-new-plans-failed"');
    expect(html).toContain('We could not read the length of the new plans. After the import, open the Plans page and correct any length that is wrong.');
    expect(html).not.toContain('data-testid="import-new-plan"');
  });

  it('no new plan, or not worked out yet: nothing is drawn', () => {
    expect(draw([])).toBe('');
    expect(draw(null)).toBe('');
  });

  it('many new plans: eight lines, then how many more', () => {
    const html = draw(Array.from({ length: 10 }, (_, i) => ({ gymId: null, name: `Plan ${i + 1}`, unit: 'month' as const, count: 1 })));
    expect(html.match(/data-testid="import-new-plan"/g)).toHaveLength(8);
    expect(html).toContain('and 2 more');
  });
});

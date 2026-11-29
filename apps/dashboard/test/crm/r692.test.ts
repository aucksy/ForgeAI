// R-692 (F267, O-22, owner 27 Nov 2026): the Dues tab on Money shows how many members are late to pay,
// always (also 0), and it is the SAME number as the Money badge on the menu and bottom bar. One shared
// pure function counts it, so the two can never drift apart (audit family D-05).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { lateMemberCount } from '../../src/crm/logic/collections';
import { makeMember, makeMembership, makePayment } from './fixtures';

const TODAY = '2026-07-26';

describe('R-692 lateMemberCount: members late to pay, counted in people', () => {
  it('an empty gym counts 0', () => {
    expect(lateMemberCount([], [], [], TODAY)).toBe(0);
  });

  it('one member with nothing paid on a started plan counts 1', () => {
    const m = makeMember({ id: 'm1' });
    const ms = makeMembership({ id: 'ms1', memberId: 'm1', priceP: 200_000, joiningFeeP: 0, startsOn: '2026-07-01' });
    expect(lateMemberCount([m], [ms], [], TODAY)).toBe(1);
  });

  it('one member with two unpaid plans counts 1, not 2', () => {
    const m = makeMember({ id: 'm1' });
    const a = makeMembership({ id: 'msa', memberId: 'm1', priceP: 200_000, joiningFeeP: 0, startsOn: '2026-05-01', endsOn: '2026-05-31' });
    const b = makeMembership({ id: 'msb', memberId: 'm1', priceP: 200_000, joiningFeeP: 0, startsOn: '2026-07-01' });
    expect(lateMemberCount([m], [a, b], [], TODAY)).toBe(1);
  });

  it('a plan that has not started yet is a sale, not a debt: not counted', () => {
    const late = makeMember({ id: 'm1' });
    const early = makeMember({ id: 'm2' });
    const ms1 = makeMembership({ id: 'ms1', memberId: 'm1', priceP: 200_000, joiningFeeP: 0, startsOn: '2026-07-01' });
    const ms2 = makeMembership({ id: 'ms2', memberId: 'm2', priceP: 200_000, joiningFeeP: 0, startsOn: '2026-08-02', endsOn: '2026-09-01' });
    expect(lateMemberCount([late, early], [ms1, ms2], [], TODAY)).toBe(1);
  });

  it('a plan that starts today counts (it is due today)', () => {
    const m = makeMember({ id: 'm1' });
    const ms = makeMembership({ id: 'ms1', memberId: 'm1', priceP: 200_000, joiningFeeP: 0, startsOn: TODAY, endsOn: '2026-08-25' });
    expect(lateMemberCount([m], [ms], [], TODAY)).toBe(1);
  });

  it('an archived member who still owes is counted (archiving does not cancel a debt)', () => {
    const m = makeMember({ id: 'm1', archived: true });
    const ms = makeMembership({ id: 'ms1', memberId: 'm1', priceP: 200_000, joiningFeeP: 0, startsOn: '2026-07-01' });
    expect(lateMemberCount([m], [ms], [], TODAY)).toBe(1);
  });

  it('a member who paid in full counts 0', () => {
    const m = makeMember({ id: 'm1' });
    const ms = makeMembership({ id: 'ms1', memberId: 'm1', priceP: 200_000, joiningFeeP: 0, startsOn: '2026-07-01' });
    const p = makePayment({ id: 'p1', memberId: 'm1', membershipId: 'ms1', amountP: 200_000, paidOn: '2026-07-01' });
    expect(lateMemberCount([m], [ms], [p], TODAY)).toBe(0);
  });
});

describe('R-692 family check: the Money badge and the Dues tab use the one shared count', () => {
  const src = (p: string) => readFileSync(resolve(__dirname, '../../src/crm', p), 'utf8');

  it('the Money badge calls lateMemberCount and no longer counts inline', () => {
    const app = src('CrmApp.tsx');
    expect(app).toMatch(/const overdue = lateMemberCount\(snapshot\.members, snapshot\.memberships, snapshot\.payments, today\);/);
    expect(app).not.toMatch(/d\.bucket !== 'upcoming'/);
  });

  it('the Dues tab shows the count, and Collections shows none', () => {
    const money = src('ui/screens/Money.tsx');
    expect(money).toMatch(/\{ value: 'dues', label: 'Dues', count: lateCount \}/);
    expect(money).toMatch(/\{ value: 'collections', label: 'Collections' \}/);
    expect(money).toMatch(/const lateCount = useMemo\(\s*\(\) => lateMemberCount\(snapshot\.members, snapshot\.memberships, snapshot\.payments, today\),/);
  });
});

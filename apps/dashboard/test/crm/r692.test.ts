// R-692 (F267, O-22, owner 27 Nov 2026): the Dues tab on Money shows how many members are late to pay,
// always (also 0), and it is the SAME number as the Money badge on the menu and bottom bar. One shared
// pure function counts it, so the two can never drift apart (audit family D-05).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { acrossBranches, branchSummary } from '../../src/crm/branches/logic';
import type { CrmSnapshot } from '../../src/crm/data/adapter';
import { emptySnapshot } from '../../src/crm/data/local';
import { lateMemberCount, lateMembers } from '../../src/crm/logic/collections';
import { makeGym, makeMember, makeMembership, makePayment } from './fixtures';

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

  // R-692 G5 code review (30 Nov): branches/logic.ts had its own copy of the late rule in two places (the branch
  // card's 'owing' and the 'owing' list across branches). Now every place asks the one shared lateMembers list.
  it('lateMembers is the shared list, and lateMemberCount is its length', () => {
    const late = makeMember({ id: 'late' });
    const early = makeMember({ id: 'early' });
    const ms1 = makeMembership({ id: 'ms1', memberId: 'late', priceP: 200_000, joiningFeeP: 0, startsOn: '2026-07-01' });
    const ms2 = makeMembership({ id: 'ms2', memberId: 'early', priceP: 200_000, joiningFeeP: 0, startsOn: '2026-08-02', endsOn: '2026-09-01' });
    const rows = lateMembers([late, early], [ms1, ms2], [], TODAY);
    expect(rows.map((r) => r.member.id)).toEqual(['late']);
    expect(rows.length).toBe(lateMemberCount([late, early], [ms1, ms2], [], TODAY));
  });

  it('no file under src/crm writes the late rule itself, except logic/collections.ts', () => {
    const crm = resolve(__dirname, '../../src/crm');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(name)) files.push(p);
      }
    };
    walk(crm);
    const inline = files
      .filter((p) => relative(crm, p).split('\\').join('/') !== 'logic/collections.ts')
      .filter((p) => /bucket !== 'upcoming'/.test(readFileSync(p, 'utf8')))
      .map((p) => relative(crm, p).split('\\').join('/'));
    expect(inline).toEqual([]);
    expect(src('branches/logic.ts')).toMatch(/lateMembers\(snap\.members, snap\.memberships, snap\.payments, today\)/);
    expect(src('branches/logic.ts')).toMatch(/lateMembers\(b\.snap\.members, b\.snap\.memberships, b\.snap\.payments, today\)/);
  });

  // R-692 G5 code review, second round (30 Nov): the 'Fees due' list across branches left out archived members,
  // while the branch card above it counts them (archiving does not cancel a debt). The card said Rs 3,000 due and
  // the list under it added up to Rs 1,000. Now the list follows the same rule as the card.
  it("the 'Fees due' list across branches adds up to the branch card, archived members who owe included", () => {
    const on = makeMember({ id: 'on', gymId: 'gA', fullName: 'Asha Verma' });
    const gone = makeMember({ id: 'gone', gymId: 'gA', fullName: 'Bilal Khan', archived: true });
    const snap: CrmSnapshot = {
      ...emptySnapshot(0, 'Iron Temple'),
      gym: makeGym({ gymId: 'gA', name: 'Iron Temple' }),
      members: [on, gone],
      memberships: [
        makeMembership({ id: 'mon', memberId: 'on', priceP: 100_000, joiningFeeP: 0, startsOn: '2026-07-01' }),
        makeMembership({ id: 'mgone', memberId: 'gone', priceP: 200_000, joiningFeeP: 0, startsOn: '2026-06-01', endsOn: '2026-06-30' }),
      ],
    };
    const card = branchSummary('gA', 'Iron Temple', snap, TODAY, [{ gymId: 'gA', snap }]);
    const list = acrossBranches([{ gymId: 'gA', name: 'Iron Temple', snap }], 'owing', TODAY);
    expect(card.owing).toBe(2);
    expect(card.dueP).toBe(300_000);
    expect(list.map((r) => [r.view.member.id, r.dueP])).toEqual([['gone', 200_000], ['on', 100_000]]);
    expect(list.length).toBe(card.owing);
    expect(list.reduce((s, r) => s + r.dueP, 0)).toBe(card.dueP);
  });
});

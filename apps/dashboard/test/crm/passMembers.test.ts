/**
 * F123 (4 Nov 2026): pass members (FITPASS, cultpass...). No plan, no dues, never on the renewal list;
 * each check-in is a pass visit, counted per company per month (logic/passMembers.ts).
 */
import { describe, expect, it } from 'vitest';

import { emptySnapshot, LocalCrmData, memoryStore } from '../../src/crm/data/local';
import { cameInWithProblem } from '../../src/crm/logic/cameInToday';
import { atRiskList } from '../../src/crm/logic/attendance';
import { buildMemberView, needsAttentionToday, STATE_LABEL } from '../../src/crm/logic/membership';
import { fillBlanksPatch, guessColumns, planImport } from '../../src/crm/logic/importMembers';
import { lengthBetween } from '../../src/crm/logic/importTerms';
import { aheadWindow, renewalsDue } from '../../src/crm/logic/ownerNumbers';
import { dateISOFromEpoch } from '../../src/crm/logic/dates';
import {
  earlierPassVisits,
  isPassMember,
  moveBackFrom,
  normalizePassCompany,
  passCompanyChoices,
  passCompanyOfVisit,
  passExportRows,
  passFields,
  passMonthLabel,
  passMonthRows,
  passMonths,
  passPeopleInMonth,
  passVisitLines,
  passVisitsForTile,
  settlePassVisits,
} from '../../src/crm/logic/passMembers';
import type { Member, MemberDraft, Visit } from '../../src/crm/types';
import { makeMember, makeMembership, makeVisit } from './fixtures';

const TODAY = '2026-11-04';

describe('the pass company name', () => {
  it('known companies keep their own spelling however they are typed', () => {
    expect(normalizePassCompany('fitpass')).toBe('FITPASS');
    expect(normalizePassCompany(' Fit  Pass ')).toBe('FITPASS');
    expect(normalizePassCompany('Cult Pass')).toBe('cultpass');
    expect(normalizePassCompany('CULTPASS')).toBe('cultpass');
  });

  it('another company stays as typed, tidied; blank is no pass', () => {
    expect(normalizePassCompany('  Fitternity   Plus ')).toBe('Fitternity Plus');
    expect(normalizePassCompany('   ')).toBeNull();
    expect(normalizePassCompany(null)).toBeNull();
    expect(normalizePassCompany(undefined)).toBeNull();
    expect(normalizePassCompany('x'.repeat(60))).toHaveLength(40);
  });

  it('the form offers FITPASS and cultpass first, then the gym’s own, most used first', () => {
    const members = [
      makeMember({ passCompany: 'Fitternity' }),
      makeMember({ passCompany: 'GymPik' }),
      makeMember({ passCompany: 'gympik' }),
      makeMember({ passCompany: 'fitpass' }),
      makeMember({ passCompany: null }),
    ];
    expect(passCompanyChoices(members)).toEqual(['FITPASS', 'cultpass', 'GymPik', 'Fitternity']);
  });

  it('the same company keeps the first day, a new one starts today, unticking clears both', () => {
    expect(passFields(true, 'fitpass', undefined, TODAY)).toEqual({ passCompany: 'FITPASS', passSince: TODAY });
    const before = { passCompany: 'FITPASS', passSince: '2026-10-01' };
    expect(passFields(true, 'fit pass', before, TODAY)).toEqual({ passCompany: 'FITPASS', passSince: '2026-10-01' });
    expect(passFields(true, 'FITPASS', { ...before, passSince: null }, TODAY)).toEqual({ passCompany: 'FITPASS', passSince: null });
    expect(passFields(true, 'cultpass', before, TODAY)).toEqual({ passCompany: 'cultpass', passSince: TODAY });
    // The owner said that FITPASS was picked by mistake: the first day stays.
    expect(passFields(true, 'cultpass', before, TODAY, 'FITPASS')).toEqual({ passCompany: 'cultpass', passSince: '2026-10-01' });
    expect(passFields(false, 'cultpass', before, TODAY)).toEqual({ passCompany: null, passSince: null });
    expect(passFields(true, '  ', before, TODAY)).toEqual({ passCompany: null, passSince: null });
  });
});

describe('a pass member is never chased', () => {
  const pass = makeMember({ id: 'p1', passCompany: 'FITPASS', passSince: '2026-10-01' });

  it('shows as "Pass member", not "No membership", and is off the renewal list', () => {
    const v = buildMemberView(pass, [], [], [], TODAY);
    expect(v.state).toBe('pass');
    expect(STATE_LABEL[v.state]).toBe('Pass member');
    expect(v.outstandingP).toBe(0);
    expect(needsAttentionToday(v)).toBe(false);
    expect(isPassMember(pass)).toBe(true);
  });

  it('even with an old plan that just ended (a paying member who moved to a pass)', () => {
    const old = makeMembership({ memberId: 'p1', startsOn: '2026-09-01', endsOn: '2026-11-01' });
    const v = buildMemberView(pass, [old], [], [], TODAY);
    expect(v.state).toBe('pass');
    expect(v.daysRemaining).toBeNull();
    expect(needsAttentionToday(v)).toBe(false);
    // The same member without the pass would be on the renewal list.
    expect(needsAttentionToday(buildMemberView({ ...pass, passCompany: null }, [old], [], [], TODAY))).toBe(true);
  });

  it('is not counted in Today -> Your numbers -> Renewals due (found in the UAT picture, 5 Nov 2026)', () => {
    const old = makeMembership({ memberId: 'p1', startsOn: '2026-10-08', endsOn: '2026-11-07' });
    const w = aheadWindow({ kind: '30' }, TODAY);
    expect(renewalsDue([pass], [old], w, TODAY)).toEqual([]);
    expect(renewalsDue([{ ...pass, passCompany: null }], [old], w, TODAY)).toHaveLength(1);
  });

  it('coming in today is not "no plan bought"', () => {
    const v = buildMemberView(pass, [], [], [], TODAY);
    expect(cameInWithProblem([makeVisit({ memberId: 'p1', visitedOn: TODAY })], [v], TODAY)).toEqual([]);
  });

  it('is never on the "losing the habit" list', () => {
    const running = makeMembership({ memberId: 'p1', startsOn: '2026-08-01', endsOn: '2027-07-31' });
    const visits = [];
    for (let d = 1; d <= 30; d += 1) visits.push(makeVisit({ memberId: 'other', visitedOn: `2026-10-${String(d).padStart(2, '0')}` }));
    const rows = atRiskList([pass], [running], visits, TODAY);
    expect(rows.map((r) => r.member.id)).not.toContain('p1');
  });
});

describe('pass visits', () => {
  const asha = makeMember({ id: 'a', fullName: 'Asha Rao', phone: '+919876500001', passCompany: 'FITPASS', passSince: '2026-10-10' });
  const ben = makeMember({ id: 'b', fullName: 'Ben Das', phone: '+919876500002', passCompany: 'cultpass', passSince: '2026-09-01' });
  const paid = makeMember({ id: 'c', fullName: 'Chitra', passCompany: null });
  const visits = [
    // Asha paid the gym before 10 Oct: those visits are not pass visits.
    makeVisit({ memberId: 'a', visitedOn: '2026-10-05', source: 'desk' }),
    makeVisit({ memberId: 'a', visitedOn: '2026-10-12', source: 'app' }),
    makeVisit({ memberId: 'a', visitedOn: '2026-10-20', source: 'desk', passCompany: 'FITPASS' }),
    makeVisit({ memberId: 'a', visitedOn: '2026-11-02', source: 'app' }),
    makeVisit({ memberId: 'b', visitedOn: '2026-10-21', source: 'desk', passCompany: 'cultpass' }),
    // A visit the desk stamped FITPASS stays FITPASS even after Ben moved to cultpass.
    makeVisit({ memberId: 'b', visitedOn: '2026-08-30', source: 'desk', passCompany: 'FITPASS' }),
    makeVisit({ memberId: 'c', visitedOn: '2026-10-21', source: 'desk' }),
  ];

  it('a QR visit counts for the member’s company from the day they became a pass member', () => {
    expect(passCompanyOfVisit(visits[0]!, asha)).toBeNull();
    expect(passCompanyOfVisit(visits[1]!, asha)).toBe('FITPASS');
    expect(passCompanyOfVisit(visits[6]!, paid)).toBeNull();
    expect(passCompanyOfVisit(visits[5]!, ben)).toBe('FITPASS');
  });

  it('the monthly count per company: visits and people', () => {
    const lines = passVisitLines([asha, ben, paid], visits);
    expect(lines).toHaveLength(5);
    const rows = passMonthRows(lines);
    expect(rows).toEqual([
      { month: '2026-11', company: 'FITPASS', visits: 1, people: 1 },
      { month: '2026-10', company: 'FITPASS', visits: 2, people: 1 },
      { month: '2026-10', company: 'cultpass', visits: 1, people: 1 },
      { month: '2026-08', company: 'FITPASS', visits: 1, people: 1 },
    ]);
    expect(passMonths(rows, TODAY)).toEqual(['2026-11', '2026-10', '2026-08']);
    expect(passMonthLabel('2026-10')).toBe('Oct 2026');
  });

  it('this month is offered even with no pass visit yet', () => {
    expect(passMonths([], TODAY)).toEqual(['2026-11']);
  });

  it('who came in a month, most visits first', () => {
    const people = passPeopleInMonth(passVisitLines([asha, ben, paid], visits), '2026-10');
    expect(people).toEqual([
      { memberId: 'a', name: 'Asha Rao', company: 'FITPASS', visits: 2, lastOn: '2026-10-20' },
      { memberId: 'b', name: 'Ben Das', company: 'cultpass', visits: 1, lastOn: '2026-10-21' },
    ]);
  });

  it('the Excel file: one line per pass visit of the month, oldest first', () => {
    const rows = passExportRows(passVisitLines([asha, ben, paid], visits), '2026-10', (p) => p.replace('+91', ''));
    expect(rows).toEqual([
      ['2026-10-12', 'FITPASS', 'Asha Rao', '9876500001', 'MettleUp app QR'],
      ['2026-10-20', 'FITPASS', 'Asha Rao', '9876500001', 'Front desk'],
      ['2026-10-21', 'cultpass', 'Ben Das', '9876500002', 'Front desk'],
    ]);
  });
});

describe('the desk check-in of a pass member', () => {
  const draft = (over: Partial<MemberDraft>): MemberDraft => ({
    fullName: 'Asha Rao',
    phone: '+919876500001',
    email: null,
    gender: null,
    dateOfBirth: null,
    address: null,
    emergencyName: null,
    emergencyPhone: null,
    joinedOn: TODAY,
    photoUri: null,
    notes: null,
    archived: false,
    ...over,
  });

  it('writes the company on the visit; an ordinary member’s visit has none', async () => {
    let clock = 1_000;
    const db = new LocalCrmData({ store: memoryStore(), now: () => (clock += 1), seed: () => emptySnapshot(0, 'Test Gym') });
    await db.load();
    const a = await db.createMember(draft({ passCompany: 'FITPASS', passSince: TODAY }));
    const b = await db.createMember(draft({ fullName: 'Ben', phone: '+919876500002' }));
    const va = await db.checkIn(a.id, TODAY, 'desk', TODAY);
    const vb = await db.checkIn(b.id, TODAY, 'desk', TODAY);
    expect(va.passCompany).toBe('FITPASS');
    expect(vb.passCompany).toBeUndefined();
    // Checked in twice the same day: still one visit.
    expect((await db.checkIn(a.id, TODAY, 'desk', TODAY)).id).toBe(va.id);
  });
});

// ---------------------------------------------------------------- R-829: old pass visits keep their company

const DAYS = Array.from({ length: 12 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
const at = (s: string) => Date.parse(`${s}:00+05:30`);
/** A visit as the gym server writes it for the QR: no company on it. */
const qrVisit = (day: string, over: Partial<Visit> = {}) => makeVisit({ id: `qr-${day}`, memberId: 'r', visitedOn: day, checkedInAt: at(`${day}T07:00`), source: 'app', ...over });
const riya = (over: Partial<Member> = {}) => makeMember({ id: 'r', fullName: 'Riya Shah', phone: '+919829044444', passCompany: 'FITPASS', passSince: '2026-11-01', ...over });

/**
 * Riya, on FITPASS since 1 Nov 2026 with 12 QR visits of 1 to 12 Nov, and Meena with one FITPASS visit, in a gym kept on this
 * device. It is 28 Nov, 10:00; `go` moves the clock. `counts` are Riya's pass visits as the page counts them.
 */
async function gymWithRiya(over: Partial<Member> = {}, more: Visit[] = []) {
  const clock = { now: at('2026-11-28T10:00') };
  const meena = makeMember({ id: 'm', fullName: 'Meena Shah', phone: '+919829055555', passCompany: 'FITPASS', passSince: '2026-11-01' });
  const visits = [...DAYS.map((d) => qrVisit(d)), makeVisit({ id: 'meena-3', memberId: 'm', visitedOn: '2026-11-03', source: 'app' }), ...more];
  const seed = () => ({ ...emptySnapshot(0, 'Test Gym'), members: [riya(over), meena], visits });
  const db = new LocalCrmData({ store: memoryStore(), now: () => clock.now, today: () => dateISOFromEpoch(clock.now), seed });
  await db.load();
  const visitsOf = async (id: string) => (await db.load()).visits.filter((v) => v.memberId === id);
  return {
    db,
    go: (s: string) => {
      clock.now = at(s);
    },
    set: (passCompany: string | null, moveFrom?: string | null) => db.updateMember('r', { passCompany }, moveFrom),
    since: async () => (await db.load()).members.find((m) => m.id === 'r')!.passSince ?? null,
    visitsOf,
    counts: async () => {
      const snap = await db.load();
      const out: Record<string, number> = {};
      for (const l of passVisitLines(snap.members, await visitsOf('r'))) out[l.company] = (out[l.company] ?? 0) + 1;
      return out;
    },
  };
}
const NOV28 = qrVisit('2026-11-28');

describe('old pass visits keep their company (R-829)', () => {
  it('the company changes: 12 earlier QR visits stay with FITPASS, and the first cultpass day is that day', async () => {
    const g = await gymWithRiya();
    const meena = await g.visitsOf('m');
    await g.set('cultpass');
    expect(await g.counts()).toEqual({ FITPASS: 12 });
    expect(await g.since()).toBe('2026-11-28');
    expect(await g.visitsOf('m')).toEqual(meena);
  });

  it('the pass is unticked, then ticked again: earlier visits stay both times', async () => {
    const g = await gymWithRiya();
    await g.set(null);
    expect(await g.counts()).toEqual({ FITPASS: 12 });
    expect(await g.since()).toBeNull();
    await g.set('FITPASS');
    expect(await g.counts()).toEqual({ FITPASS: 12 });
    expect(await g.since()).toBe('2026-11-28');
  });

  it('a pass member with no saved first day: an edit of the note changes nothing', async () => {
    const g = await gymWithRiya({ passSince: null });
    await g.db.updateMember('r', { notes: 'Knee' });
    expect(await g.counts()).toEqual({ FITPASS: 12 });
    expect(await g.since()).toBeNull();
  });

  it('archived and restored: every pass visit counts as before', async () => {
    const g = await gymWithRiya();
    await g.db.setMemberArchived('r', true);
    await g.db.setMemberArchived('r', false);
    expect(await g.counts()).toEqual({ FITPASS: 12 });
    expect(await g.since()).toBe('2026-11-01');
  });

  for (const [how, visit] of [
    ['by the QR', NOV28],
    ['at the desk', { ...NOV28, source: 'desk', passCompany: 'FITPASS' } as Visit],
  ] as const) {
    it(`the visit of the same day, made ${how}, counts for the new company`, async () => {
      const g = await gymWithRiya({}, [visit]);
      await g.set('cultpass');
      expect(await g.counts()).toEqual({ FITPASS: 12, cultpass: 1 });
    });

    it(`unticked on the day of a visit made ${how}: that visit stays with FITPASS too`, async () => {
      const g = await gymWithRiya({}, [visit]);
      await g.set(null);
      expect(await g.counts()).toEqual({ FITPASS: 13 });
    });
  }

  it('ticked and unticked on one day: that visit is a normal visit again', async () => {
    const g = await gymWithRiya({ passCompany: null, passSince: null }, [NOV28]);
    await g.set('FITPASS');
    expect(await g.counts()).toEqual({ FITPASS: 1 });
    await g.set(null);
    expect(await g.counts()).toEqual({});
  });

  it('a wrong tap put right the same day: all 13 visits are FITPASS again', async () => {
    const g = await gymWithRiya({}, [NOV28]);
    await g.set('cultpass');
    expect(await g.counts()).toEqual({ FITPASS: 12, cultpass: 1 });
    await g.set('FITPASS');
    expect(await g.counts()).toEqual({ FITPASS: 13 });
    expect(await g.since()).toBe('2026-11-28');
  });

  it('a wrong tap put right the next day: the visit of that day needs the owner’s tick', async () => {
    const without = await gymWithRiya({}, [NOV28]);
    await without.set('cultpass');
    without.go('2026-11-29T10:00');
    await without.set('FITPASS');
    expect(await without.counts()).toEqual({ FITPASS: 12, cultpass: 1 });
    const ticked = await gymWithRiya({}, [NOV28]);
    await ticked.set('cultpass');
    ticked.go('2026-11-29T10:00');
    await ticked.set('FITPASS', 'cultpass');
    expect(await ticked.counts()).toEqual({ FITPASS: 13 });
  });

  it('a normal member becomes a pass member after the visit: only that day counts', async () => {
    const g = await gymWithRiya({ passCompany: null, passSince: null }, [NOV28]);
    await g.set('FITPASS');
    expect(await g.counts()).toEqual({ FITPASS: 1 });
  });

  it('the day is the India day: changed at 23:59, and at 00:05 on the 1st of a month', async () => {
    const late = await gymWithRiya({}, [NOV28]);
    late.go('2026-11-28T23:59');
    await late.set('cultpass');
    expect(await late.counts()).toEqual({ FITPASS: 12, cultpass: 1 });
    const early = await gymWithRiya({}, [qrVisit('2026-11-30')]);
    early.go('2026-12-01T00:05');
    await early.set('cultpass');
    expect(await early.counts()).toEqual({ FITPASS: 13 });
    expect(await early.since()).toBe('2026-12-01');
  });

  it('the owner moves the earlier visits, and undoes it', async () => {
    const g = await gymWithRiya();
    await g.set('cultpass', 'FITPASS');
    expect(await g.counts()).toEqual({ cultpass: 12 });
    expect(await g.since()).toBe('2026-11-01');
    await g.set('FITPASS', 'cultpass');
    expect(await g.counts()).toEqual({ FITPASS: 12 });
    expect(await g.since()).toBe('2026-11-01');
  });

  it('the move got no answer, and the same open form puts the old company back: the visits come back too', async () => {
    const g = await gymWithRiya();
    const sent = { from: 'FITPASS', to: 'cultpass' };
    await g.set('cultpass', 'FITPASS');
    expect(await g.counts()).toEqual({ cultpass: 12 });
    await g.set('FITPASS', moveBackFrom(sent, 'FITPASS'));
    expect(await g.counts()).toEqual({ FITPASS: 12 });
    expect(await g.since()).toBe('2026-11-01');
    expect(moveBackFrom(sent, 'Fitternity')).toBeNull();
    expect(moveBackFrom(sent, null)).toBeNull();
    expect(moveBackFrom(null, 'FITPASS')).toBeNull();
  });

  it('the limit that the line under the box names: after 5 real cultpass visits a move back takes all 17', async () => {
    const g = await gymWithRiya({}, ['21', '22', '23', '24', '25'].map((d) => qrVisit(`2026-11-${d}`)));
    g.go('2026-11-20T10:00');
    await g.set('cultpass');
    g.go('2026-11-28T10:00');
    expect(await g.counts()).toEqual({ FITPASS: 12, cultpass: 5 });
    await g.set('FITPASS', 'cultpass');
    expect(await g.counts()).toEqual({ FITPASS: 17 });
    await g.set('cultpass');
    expect(await g.counts()).toEqual({ FITPASS: 17 });
  });

  it('still works: visits count and busy hours: the same visits, days, times and sources', async () => {
    const g = await gymWithRiya({}, [NOV28]);
    const plain = async () => (await g.visitsOf('r')).map(({ id, visitedOn, checkedInAt, source }) => ({ id, visitedOn, checkedInAt, source }));
    const before = await plain();
    await g.set('cultpass');
    await g.set(null);
    expect(before).toHaveLength(13);
    expect(await plain()).toEqual(before);
  });

  it('a visit added for a day before the pass began is a normal visit', async () => {
    const g = await gymWithRiya({ passSince: '2026-11-20' });
    expect((await g.db.checkIn('r', '2026-11-15', 'desk', '2026-11-28')).passCompany).toBeUndefined();
    expect((await g.db.checkIn('r', '2026-11-21', 'desk', '2026-11-28')).passCompany).toBe('FITPASS');
  });

  it('still works: check in and undo: one visit, for the company the member has now', async () => {
    const g = await gymWithRiya();
    await g.db.checkIn('r', '2026-11-28', 'desk', '2026-11-28');
    await g.set('cultpass');
    await g.db.undoCheckIn('r', '2026-11-28');
    await g.db.checkIn('r', '2026-11-28', 'desk', '2026-11-28');
    expect(await g.counts()).toEqual({ FITPASS: 12, cultpass: 1 });
  });
});

// 25 Dec 2026: the neighbours of the change, each on a member who comes with a pass.
describe('still works for a pass member (R-829)', () => {
  const plan = { name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150_000, joiningFeeP: 0, ptSessions: null, gstRatePct: null, description: null, active: true };

  it('an import fills blank details and changes neither the pass nor a visit', async () => {
    const g = await gymWithRiya({ gender: null, address: null });
    const head = ['Name', 'Mobile', 'Joining date', 'Gender', 'Address'];
    const p = planImport([head, ['Riya S', '9829044444', '01/01/2026', 'F', 'Vaishali']], 0, guessColumns(head), [riya({ gender: null, address: null })], '2026-11-28');
    const patch = fillBlanksPatch(riya({ gender: null, address: null }), p.rows[0]!.draft!);
    expect(patch).toMatchObject({ gender: 'female' });
    expect(Object.keys(patch).filter((k) => /^pass/.test(k))).toEqual([]);
    await g.db.updateMember('r', patch);
    expect(await g.counts()).toEqual({ FITPASS: 12 });
    expect(await g.since()).toBe('2026-11-01');
  });

  it('a plan from an import, and its undo: the plan and the receipt go, the member, the pass and every visit stay', async () => {
    const g = await gymWithRiya();
    const before = await g.visitsOf('r');
    const term = { planName: 'Quarterly', startsOn: '2026-11-01', endsOn: '2027-01-31', priceP: 450_000, paidP: 300_000, paidOn: '2026-11-01', length: lengthBetween('2026-11-01', '2027-01-31') };
    await g.db.importTerms([{ phone: '+919829044444', term }], 'import-pass');
    const held = await g.db.load();
    expect([held.memberships.length, held.payments.length]).toEqual([1, 1]);
    await g.db.undoImport('import-pass');
    const after = await g.db.load();
    expect([after.memberships.length, after.payments.length]).toEqual([0, 0]);
    expect(after.members.find((m) => m.id === 'r')).toMatchObject({ passCompany: 'FITPASS', passSince: '2026-11-01', archived: false });
    expect(await g.visitsOf('r')).toEqual(before);
  });

  it('a plan sold to a pass member: one plan, one receipt with the full sum, and the visits stay with FITPASS', async () => {
    const g = await gymWithRiya();
    const before = await g.visitsOf('r');
    const sold = await g.db.createPlan(plan as never);
    const { membership, payment } = await g.db.sellMembership({
      memberId: 'r', planId: sold.id, startsOn: '2026-11-28', priceP: 150_000, joiningFeeP: 0, notes: null, collectNowP: 150_000, method: 'cash', reference: null, paidOn: '2026-11-28', soldBy: null,
    });
    expect([membership.priceP, payment?.amountP]).toEqual([150_000, 150_000]);
    // The pass is taken off afterwards: the plan, the receipt and the visits of FITPASS stay as they are.
    await g.set(null);
    const snap = await g.db.load();
    expect(snap.memberships.map((m) => [m.memberId, m.priceP])).toEqual([['r', 150_000]]);
    expect(snap.payments.map((p) => p.amountP)).toEqual([150_000]);
    expect((await g.visitsOf('r')).map((v) => [v.id, v.visitedOn, v.checkedInAt])).toEqual(before.map((v) => [v.id, v.visitedOn, v.checkedInAt]));
    expect(await g.counts()).toEqual({ FITPASS: 12 });
  });

  it('"Checked" (not a copy of another member) changes neither the pass nor a visit', async () => {
    const g = await gymWithRiya({ duplicateOf: 'm' });
    await g.db.updateMember('r', { duplicateOf: null } as never);
    expect((await g.db.load()).members.find((m) => m.id === 'r')).toMatchObject({ duplicateOf: null, passCompany: 'FITPASS', passSince: '2026-11-01' });
    expect(await g.counts()).toEqual({ FITPASS: 12 });
  });

  it('after the pass is taken off, "Losing the habit" counts the old pass visits as visits', async () => {
    const g = await gymWithRiya();
    const before = await g.visitsOf('r');
    await g.set(null);
    const after = await g.visitsOf('r');
    expect(after.every((v) => v.passCompany === 'FITPASS')).toBe(true);
    const others = Array.from({ length: 28 }, (_, i) => makeVisit({ id: `o${i}`, memberId: 'other', visitedOn: `2026-11-${String(i + 1).padStart(2, '0')}` }));
    const running = makeMembership({ memberId: 'r', startsOn: '2026-11-01', endsOn: '2027-10-31' });
    const normal = riya({ passCompany: null, passSince: null });
    const rows = atRiskList([normal], [running], [...others, ...after], '2026-11-28');
    expect(rows.map((r) => r.member.id)).toEqual(['r']);
    expect(rows).toEqual(atRiskList([normal], [running], [...others, ...before], '2026-11-28'));
  });

  it('the same company typed another way: the new spelling is saved, and the first day stays', () => {
    expect(passFields(true, 'fitternity', { passCompany: 'Fitternity', passSince: '2026-10-01' }, TODAY)).toEqual({ passCompany: 'fitternity', passSince: '2026-10-01' });
  });
});

describe('settlePassVisits, the box and the tile (R-829)', () => {
  const now = riya({ passCompany: 'cultpass', passSince: '2026-11-28' });

  it('visits of another branch and of a door machine get the old company too', () => {
    const visits = [qrVisit('2026-11-01'), qrVisit('2026-11-02', { source: 'desk', atGymId: 'g2' }), qrVisit('2026-11-03', { source: 'machine' })];
    const saved = settlePassVisits(riya(), now, visits, '2026-11-28');
    expect(saved).toEqual(visits.map((v) => ({ ...v, passCompany: 'FITPASS' })));
  });

  it('two companies in the past: each keeps its own visits', () => {
    const visits = [
      qrVisit('2026-10-01', { passCompany: 'FITPASS' }),
      qrVisit('2026-10-02', { passCompany: 'FITPASS' }),
      ...['21', '22', '23'].map((d) => qrVisit(`2026-11-${d}`)),
    ];
    const onCult = riya({ passCompany: 'cultpass', passSince: '2026-11-20' });
    const saved = settlePassVisits(onCult, riya({ passCompany: 'Fitternity', passSince: '2026-11-28' }), visits, '2026-11-28');
    expect(saved.map((v) => [v.visitedOn, v.passCompany])).toEqual([
      ['2026-11-21', 'cultpass'],
      ['2026-11-22', 'cultpass'],
      ['2026-11-23', 'cultpass'],
    ]);
  });

  it('the same company typed another way: no visit changes', () => {
    const own = riya({ passCompany: 'Fitternity' });
    expect(settlePassVisits(own, { ...own, passCompany: 'fitternity' }, DAYS.map((d) => qrVisit(d)), '2026-11-28')).toEqual([]);
  });

  it('the box names how many earlier visits there are and the first day; with none there is no box', () => {
    const visits = [...DAYS.map((d) => qrVisit(d)), NOV28, makeVisit({ memberId: 'm', visitedOn: '2026-10-01', passCompany: 'FITPASS' })];
    expect(earlierPassVisits(riya(), visits, '2026-11-28')).toEqual({ n: 12, since: '2026-11-01' });
    expect(earlierPassVisits(riya(), [qrVisit('2026-11-01')], '2026-11-28')).toEqual({ n: 1, since: '2026-11-01' });
    expect(earlierPassVisits(riya(), [NOV28], '2026-11-28')).toBeNull();
  });

  it('the tile counts only the company it names', () => {
    const visits = [
      ...DAYS.slice(0, 9).map((d) => qrVisit(d, { passCompany: 'FITPASS' })),
      ...['21', '22', '23'].map((d) => qrVisit(`2026-11-${d}`)),
      qrVisit('2026-10-31', { passCompany: 'cultpass' }),
    ];
    expect(passVisitsForTile(riya({ passCompany: 'cultpass', passSince: '2026-11-20' }), visits, '2026-11-28')).toBe(3);
    expect(passVisitsForTile(riya({ passCompany: null }), visits, '2026-11-28')).toBe(0);
  });
});

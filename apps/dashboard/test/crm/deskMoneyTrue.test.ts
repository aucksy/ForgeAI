/**
 * R-1186 (desk-money-true): the desk reads the true money. "Due now" and "Booked, not started", "renewed" and
 * "ends in the next 7 days" are one rule each (logic/membership.ts, logic/collections.ts, logic/audience.ts), and no
 * screen works them out by itself. Made-up people only.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { acrossBranches, branchSummary } from '../../src/crm/branches/logic';
import type { CrmSnapshot } from '../../src/crm/data/adapter';
import { emptySnapshot } from '../../src/crm/data/local';
import { appReach } from '../../src/crm/logic/appReach';
import { atRiskList } from '../../src/crm/logic/attendance';
import { endingSoon } from '../../src/crm/logic/audience';
import { cameInWithProblem } from '../../src/crm/logic/cameInToday';
import { AGING_LABEL, agingTotals, duesByMember, duesLedger, duesLines, lateMembers } from '../../src/crm/logic/collections';
import { addDays } from '../../src/crm/logic/dates';
import { inTile } from '../../src/crm/logic/homeTiles';
import {
  bookedForMember,
  bookedP,
  buildMemberView,
  dueNowForMember,
  isBooked,
  needsAttentionToday,
  nextBookedStart,
  outstandingForMember,
  owedSince,
  receiptDueP,
} from '../../src/crm/logic/membership';
import { owedListOn, owedOn, renewalsDue } from '../../src/crm/logic/ownerNumbers';
import { savedPaymentWords } from '../../src/crm/logic/payments';
import { weekNumbers, weekSummaryText } from '../../src/crm/logic/weekSummary';
import { buildMessage, messageKindsFor, receiptMessage } from '../../src/crm/logic/whatsapp';
import type { Member, Membership, MemberView, Payment, Visit } from '../../src/crm/types';
import { makeGym, makeMember, makeMembership, makePayment, makeVisit } from './fixtures';

const TODAY = '2026-12-23';

// The panel's own clock stands on the same day as the dates below (R-1050).
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.parse('2026-12-23T12:00:00+05:30'));
});
afterAll(() => {
  vi.useRealTimers();
});

const RS = 100;

/** A plan of `rupees` with nothing paid. Started 1 Dec 2026 unless told otherwise. */
const plan = (rupees: number, o: Partial<Membership> = {}): Membership =>
  makeMembership({ memberId: 'm1', priceP: rupees * RS, joiningFeeP: 0, startsOn: '2026-12-01', endsOn: '2027-02-28', ...o });
const started = (rupees: number, o: Partial<Membership> = {}) => plan(rupees, o);
const booked = (rupees: number, o: Partial<Membership> = {}) => plan(rupees, { startsOn: '2027-01-01', endsOn: '2027-01-31', ...o });
const pay = (m: Membership, rupees: number, o: Partial<Payment> = {}) =>
  makePayment({ memberId: m.memberId, membershipId: m.id, amountP: rupees * RS, paidOn: '2026-12-05', ...o });
const viewOf = (ms: Membership[], payments: Payment[] = [], over: Partial<Member> = {}, visits: Visit[] = []): MemberView =>
  buildMemberView(makeMember({ id: 'm1', fullName: 'Dev Rao', ...over }), ms, payments, visits, TODAY);

const snap = (members: Member[], memberships: Membership[], payments: Payment[] = [], visits: Visit[] = []): CrmSnapshot => ({
  ...emptySnapshot(makeGym()),
  members,
  memberships,
  payments,
  visits,
});
const viewsOf = (s: CrmSnapshot) =>
  s.members.map((m) =>
    buildMemberView(
      m,
      s.memberships.filter((x) => x.memberId === m.id),
      s.payments.filter((x) => x.memberId === m.id),
      s.visits.filter((x) => x.memberId === m.id),
      TODAY,
    ),
  );

describe('due now and booked: one rule', () => {
  it.each<[string, Partial<Membership>, string, boolean]>([
    ['started', { startsOn: '2026-12-01' }, '2026-12-01', false],
    ['starts today', { startsOn: TODAY }, TODAY, false],
    ['booked, no pay-by day', { startsOn: '2027-01-01' }, '2027-01-01', true],
    ['booked, pay-by day yesterday', { startsOn: '2027-01-01', dueOn: '2026-12-22' }, '2026-12-22', false],
    ['booked, pay-by day today', { startsOn: '2027-01-01', dueOn: TODAY }, TODAY, false],
    ['booked, pay-by day tomorrow', { startsOn: '2027-01-01', dueOn: '2026-12-24' }, '2027-01-01', true],
    ['booked, a bad pay-by day', { startsOn: '2027-01-01', dueOn: '2026-02-31' }, '2027-01-01', true],
    ['started, pay-by day in the future', { startsOn: '2026-12-01', dueOn: '2027-01-10' }, '2026-12-01', false],
  ])('%s', (_name, over, since, isLater) => {
    const m = plan(1500, over);
    expect(owedSince(m, TODAY)).toBe(since);
    expect(isBooked(m, TODAY)).toBe(isLater);
    expect(dueNowForMember([m], [], TODAY)).toBe(isLater ? 0 : 1500 * RS);
    expect(bookedForMember([m], [], TODAY)).toBe(isLater ? 1500 * RS : 0);
  });

  it('part paid: only the rest is booked', () => {
    const m = booked(1500);
    expect(bookedForMember([m], [pay(m, 500)], TODAY)).toBe(1000 * RS);
    expect(dueNowForMember([m], [pay(m, 500)], TODAY)).toBe(0);
  });

  it('a cancelled plan is in no number', () => {
    const ms = [started(1000, { cancelled: true }), booked(1500, { cancelled: true })];
    expect([dueNowForMember(ms, [], TODAY), bookedForMember(ms, [], TODAY), outstandingForMember(ms, [])]).toEqual([0, 0, 0]);
  });

  it('a PT pack is due from its start, like a plan', () => {
    expect(dueNowForMember([started(3000, { ptSessions: 12 })], [], TODAY)).toBe(3000 * RS);
    expect(bookedForMember([booked(3000, { ptSessions: 12 })], [], TODAY)).toBe(3000 * RS);
  });

  it('one started and one booked: the view holds both parts', () => {
    const v = viewOf([started(1000), booked(1500)]);
    expect([v.outstandingP, v.dueNowP, bookedP(v)]).toEqual([2500 * RS, 1000 * RS, 1500 * RS]);
    expect(bookedP({ outstandingP: 100, dueNowP: 200 })).toBe(0);
  });
});

describe('the WhatsApp receipt asks only for money that is due', () => {
  const upiGym = { name: 'Iron Temple', upiId: 'sita.gym@okhdfc' };
  const text = (own: Membership, all: Membership[], payments: Payment[]) =>
    receiptMessage(payments[0]!, 'Dev Rao', upiGym, receiptDueP(own.id, all, payments, TODAY), { membership: own, memberPayments: payments });

  it('receiptDueP: this plan, started or not, and what is due now on the others', () => {
    const own = started(1000);
    const next = booked(1500);
    const due = started(800);
    const gone = started(900, { cancelled: true });
    expect(receiptDueP(own.id, [own], [], TODAY)).toBe(1000 * RS);
    expect(receiptDueP(next.id, [next], [], TODAY)).toBe(1500 * RS);
    expect(receiptDueP(next.id, [next], [pay(next, 500)], TODAY)).toBe(1000 * RS);
    expect(receiptDueP(gone.id, [gone], [], TODAY)).toBe(0);
    expect(receiptDueP(gone.id, [gone, due], [], TODAY)).toBe(800 * RS);
    expect(receiptDueP(null, [due, next], [], TODAY)).toBe(800 * RS);
    expect(receiptDueP('not-there', [due, next], [], TODAY)).toBe(800 * RS);
    expect(receiptDueP(own.id, [own, due], [], TODAY)).toBe(1800 * RS);
    expect(receiptDueP(own.id, [own, next], [], TODAY)).toBe(1000 * RS);
    expect(receiptDueP(own.id, [own, due, next], [], TODAY)).toBe(1800 * RS);
  });

  it('another plan is booked: no "Other dues" and no UPI line', () => {
    const own = started(1000);
    const t = text(own, [own, booked(1500)], [pay(own, 1000)]);
    expect(t).not.toContain('Other dues');
    expect(t).not.toContain('1,500');
    expect(t).not.toContain('upi://');
  });

  it('another plan is due and a third is booked', () => {
    const own = started(1000);
    const t = text(own, [own, started(800), booked(1500)], [pay(own, 300)]);
    expect(t).toContain('₹700 is still due on this plan.');
    expect(t).toContain('Other dues: ₹800.');
    expect(t).toContain('Pay ₹1,500 on UPI to sita.gym@okhdfc.');
    expect(t).not.toContain('₹3,000');
  });

  it('part payment of a booked plan: the rest of this plan is said', () => {
    const own = booked(1500);
    const t = text(own, [own], [pay(own, 500)]);
    expect(t).toContain('₹1,000 is still due on this plan.');
    expect(t).toContain('Pay ₹1,000 on UPI');
  });
});

describe('the Dues page', () => {
  const meena = makeMember({ id: 'meena', fullName: 'Meena Joshi' });
  const arjun = makeMember({ id: 'arjun', fullName: 'Arjun Mehta' });
  const dev = makeMember({ id: 'dev', fullName: 'Dev Rao' });
  const late = makeMember({ id: 'late', fullName: 'Lata Iyer', archived: true });
  const ms = [
    started(1000, { memberId: 'meena', startsOn: '2026-12-13' }),
    booked(1500, { memberId: 'arjun' }),
    started(1000, { memberId: 'dev' }),
    booked(1500, { memberId: 'dev' }),
    started(2000, { memberId: 'late', startsOn: '2026-10-01' }),
  ];
  const members = [meena, arjun, dev, late];
  const rows = duesLedger(members, ms, [], TODAY);
  const people = duesByMember(rows);
  const line = (pick: Parameters<typeof duesLines>[1], id: string) => duesLines(people, pick).find((l) => l.member.id === id);

  it('ages follow the day the money is due', () => {
    const one = (o: Partial<Membership>) => duesLedger([arjun], [booked(1500, { memberId: 'arjun', ...o })], [], TODAY)[0]!;
    expect(one({ dueOn: '2026-12-20' })).toMatchObject({ ageDays: 3, bucket: 'd0_30' });
    expect(one({ dueOn: TODAY })).toMatchObject({ ageDays: 0, bucket: 'd0_30' });
    expect(one({ dueOn: '2026-12-28' })).toMatchObject({ ageDays: -9, bucket: 'upcoming' });
    expect(one({ startsOn: TODAY })).toMatchObject({ ageDays: 0, bucket: 'd0_30' });
    expect(AGING_LABEL.upcoming).toBe('Booked, not started');
  });

  it('a member row holds what is due and what is booked', () => {
    expect(people.find((p) => p.member.id === 'dev')).toMatchObject({ totalP: 2500 * RS, dueNowP: 1000 * RS, bookedP: 1500 * RS });
    expect(people.find((p) => p.member.id === 'arjun')).toMatchObject({ totalP: 1500 * RS, dueNowP: 0, bookedP: 1500 * RS });
  });

  it('pick "All": everyone, with the due part and the booked part under it', () => {
    expect(duesLines(people, 'all').map((l) => l.member.id)).toEqual(people.map((p) => p.member.id));
    const d = line('all', 'dev')!;
    expect(d).toMatchObject({ amountP: 1000 * RS, alsoBookedP: 1500 * RS, booked: false, ageDays: 22, bucket: 'd0_30' });
    expect(d.terms).toHaveLength(2);
    expect(d.payTerms.map((t) => t.unpaidP)).toEqual([1000 * RS]);
    expect(line('all', 'meena')).toMatchObject({ amountP: 1000 * RS, alsoBookedP: 0, booked: false });
    expect(line('all', 'arjun')).toMatchObject({ amountP: 1500 * RS, alsoBookedP: 0, booked: true, bucket: 'upcoming' });
  });

  it('pick an age group: only its people', () => {
    expect(duesLines(people, 'd0_30').map((l) => l.member.id).sort()).toEqual(['dev', 'meena']);
    expect(duesLines(people, 'd60plus').map((l) => l.member.id)).toEqual(['late']);
    expect(duesLines(people, 'd31_60')).toEqual([]);
  });

  it('pick "Booked, not started": every booked amount, and the sum is the tile', () => {
    const lines = duesLines(people, 'upcoming');
    expect(lines.map((l) => l.member.id).sort()).toEqual(['arjun', 'dev']);
    const d = line('upcoming', 'dev')!;
    expect(d).toMatchObject({ amountP: 1500 * RS, alsoBookedP: 0, booked: true, ageDays: -9, bucket: 'upcoming' });
    expect(d.terms.map((t) => t.bucket)).toEqual(['upcoming']);
    expect(d.payTerms).toEqual(d.terms);
    expect(lines.reduce((n, l) => n + l.amountP, 0)).toBe(agingTotals(rows).find((t) => t.bucket === 'upcoming')!.amountP);
  });

  it('Today, "Your numbers", the late list and the Dues page say the same number and the same people', () => {
    const views = viewsOf(snap(members, ms));
    const today = views.filter((v) => v.dueNowP > 0);
    const list = owedListOn(members, ms, [], TODAY);
    const due = duesLines(people, 'all').filter((l) => !l.booked);
    expect(owedOn(members, ms, [], TODAY)).toBe(4000 * RS);
    expect(today.reduce((n, v) => n + v.dueNowP, 0)).toBe(4000 * RS);
    expect(due.reduce((n, l) => n + l.amountP, 0)).toBe(4000 * RS);
    expect(list.map((r) => r.member.id).sort()).toEqual(today.map((v) => v.member.id).sort());
    expect(due.map((l) => l.member.id).sort()).toEqual(['dev', 'late', 'meena']);
    expect(lateMembers(members, ms, [], TODAY).map((r) => r.member.id)).toEqual(list.map((r) => r.member.id));
  });
});

describe('a member who booked their next plan is renewed', () => {
  const running = (o: Partial<Membership> = {}) => started(1000, { endsOn: '2026-12-25', ...o });
  const next = (startsOn: string, o: Partial<Membership> = {}) => started(1000, { startsOn, endsOn: addDays(startsOn, 29), ...o });

  it.each([
    ['1 day', '2026-12-27'],
    ['8 days', '2027-01-03'],
    ['200 days', '2027-07-14'],
  ])('a gap of %s', (_n, startsOn) => {
    const v = viewOf([running(), next(startsOn)]);
    expect(nextBookedStart([running(), next(startsOn)], '2026-12-25')).toBe(startsOn);
    expect(v).toMatchObject({ renewsOn: startsOn, state: 'active', coversUntil: '2026-12-25', daysRemaining: 2 });
  });

  it('Riya: in no "ending" list, tile or message, paid or not', () => {
    const v = viewOf([running(), next('2027-01-02')]);
    expect(needsAttentionToday(v)).toBe(false);
    expect(endingSoon(v)).toBe(false);
    for (const t of ['exp-today', 'exp-1-3', 'exp-4-7', 'exp-8-15'] as const) expect(inTile(v, t, TODAY)).toBe(false);
    expect(inTile(v, 'active', TODAY)).toBe(true);
    expect(messageKindsFor(v, false)).not.toContain('ending');
  });

  it('the earliest later start counts; a cancelled plan, a PT pack and no cover do not', () => {
    expect(nextBookedStart([running(), next('2027-02-01'), next('2027-01-02')], '2026-12-25')).toBe('2027-01-02');
    expect(nextBookedStart([running(), next('2027-01-02')], null)).toBeNull();
    expect(viewOf([running(), next('2027-01-02', { cancelled: true })])).toMatchObject({ renewsOn: null, state: 'expiring' });
    expect(viewOf([running(), next('2027-01-02', { ptSessions: 12 })])).toMatchObject({ renewsOn: null, state: 'expiring' });
  });

  it('a pass member is never renewed and never ending', () => {
    expect(viewOf([running(), next('2027-01-02')], [], { passCompany: 'FITPASS' } as Partial<Member>)).toMatchObject({
      renewsOn: null,
      state: 'pass',
      daysRemaining: null,
    });
  });

  it('in the gap they are "Upcoming", as before', () => {
    expect(viewOf([running({ endsOn: '2026-12-20' }), next('2027-01-02')])).toMatchObject({ renewsOn: null, state: 'upcoming', coversUntil: null });
  });

  it('Renewals due: Riya is out; the October case stays', () => {
    const riya = makeMember({ id: 'riya' });
    const week = { from: TODAY, to: addDays(TODAY, 7) };
    const run = running({ memberId: 'riya' });
    expect(renewalsDue([riya], [run], week, TODAY)).toHaveLength(1);
    expect(renewalsDue([riya], [run, next('2027-01-02', { memberId: 'riya' })], week, TODAY)).toEqual([]);
    expect(renewalsDue([riya], [run, next('2027-01-02', { memberId: 'riya', cancelled: true })], week, TODAY)).toHaveLength(1);
    const oct = started(1000, { memberId: 'riya', startsOn: '2026-09-11', endsOn: '2026-10-10' });
    const back = started(1000, { memberId: 'riya', startsOn: '2026-12-10', endsOn: '2027-01-09' });
    expect(renewalsDue([riya], [oct, back], { from: '2026-10-01', to: '2026-10-31' }, TODAY)).toHaveLength(1);
  });

  it('Losing the habit: a renewed member who stopped coming is judged like everybody else', () => {
    const riya = makeMember({ id: 'riya', joinedOn: '2026-06-01' });
    const regular = makeMember({ id: 'regular', joinedOn: '2026-06-01' });
    const visits: Visit[] = [];
    for (let d = 0; d < 60; d += 2) {
      visits.push(makeVisit({ memberId: 'regular', visitedOn: addDays(TODAY, -d) }));
      if (d >= 40) visits.push(makeVisit({ memberId: 'riya', visitedOn: addDays(TODAY, -d) }));
    }
    const run = started(1000, { memberId: 'riya', startsOn: '2026-06-01', endsOn: '2026-12-26' });
    const reg = started(1000, { memberId: 'regular', startsOn: '2026-06-01', endsOn: '2027-06-30' });
    const ids = (ms: Membership[]) => atRiskList([riya, regular], ms, visits, TODAY).map((r) => r.member.id);
    expect(ids([run, reg])).toEqual([]);
    expect(ids([run, reg, next('2027-01-02', { memberId: 'riya' })])).toEqual(['riya']);
  });
});

describe('"in the next 7 days" is one count', () => {
  it.each([
    [0, true],
    [7, true],
    [8, false],
  ])('a plan that ends in %i days', (days, counted) => {
    const m = makeMember({ id: 'm1' });
    const s = snap([m], [started(1000, { endsOn: addDays(TODAY, days) })]);
    const views = viewsOf(s);
    const n = counted ? 1 : 0;
    expect(views.filter((v) => endingSoon(v))).toHaveLength(n);
    expect(weekNumbers(s, views, TODAY).endingThisWeek).toBe(n);
    expect(branchSummary('gym_1', 'Main', s, TODAY).endingSoon).toBe(n);
    expect(acrossBranches([{ gymId: 'gym_1', name: 'Main', snap: s }], 'ending', TODAY)).toHaveLength(n);
  });

  it('a renewed member and an archived member are in none of them', () => {
    const s = snap(
      [makeMember({ id: 'm1' }), makeMember({ id: 'm2', archived: true })],
      [started(1000, { endsOn: '2026-12-25' }), booked(1000), started(1000, { memberId: 'm2', endsOn: '2026-12-25' })],
    );
    expect(weekNumbers(s, viewsOf(s), TODAY).endingThisWeek).toBe(0);
    expect(branchSummary('gym_1', 'Main', s, TODAY).endingSoon).toBe(0);
    expect(acrossBranches([{ gymId: 'gym_1', name: 'Main', snap: s }], 'ending', TODAY)).toEqual([]);
  });

  it('the Monday message says it, and its dues hold no booked money', () => {
    const s = snap([makeMember({ id: 'm1' })], [started(1000, { endsOn: addDays(TODAY, 7) }), booked(1500)]);
    const n = weekNumbers(s, viewsOf(snap(s.members, [s.memberships[0]!])), TODAY);
    expect(weekSummaryText('Iron Temple', n)).toContain('Plans ending in the next 7 days: 1');
    expect(weekNumbers(s, viewsOf(s), TODAY)).toMatchObject({ duesP: 1000 * RS, duesPeople: 1 });
    const only = snap(s.members, [booked(1500)]);
    expect(weekNumbers(only, viewsOf(only), TODAY)).toMatchObject({ duesP: 0, duesPeople: 0 });
  });
});

describe('the fees reminder and "Came in today"', () => {
  const gym = { name: 'Iron Temple', upiId: 'sita.gym@okhdfc' };

  it('only a booked plan: no fees reminder', () => {
    expect(messageKindsFor(viewOf([booked(1500)]), false)).not.toContain('fees');
    expect(messageKindsFor(viewOf([booked(1500, { dueOn: '2026-12-20' })]), false)).toContain('fees');
  });

  it.each(['en', 'hi'] as const)('due and booked, %s: the text and the UPI link say the due part', (lang) => {
    const v = viewOf([started(1000), booked(1500)]);
    expect(messageKindsFor(v, false)).toContain('fees');
    const t = buildMessage('fees', v, gym, TODAY, lang);
    expect(t).toContain('₹1,000');
    expect(t).not.toMatch(/2,500|1,500/);
    expect(t).toMatch(/am=1000(\.00)?(&|$)/m);
  });

  it('Came in today: a booked plan alone is not a problem; with a due plan, the due part', () => {
    const visit = makeVisit({ memberId: 'm1', visitedOn: TODAY });
    const run = started(1000);
    expect(cameInWithProblem([visit], [viewOf([run, booked(1500)], [pay(run, 1000)])], TODAY)).toEqual([]);
    expect(cameInWithProblem([visit], [viewOf([run, booked(1500)])], TODAY)).toMatchObject([{ dueP: 1000 * RS, noPlan: false }]);
  });
});

describe('one line for a saved payment', () => {
  it('names the receipt, and says when it is only on this device', () => {
    const p = makePayment({ receiptNo: '2026-27/0042' });
    expect(savedPaymentWords(p)).toBe('Payment saved. Receipt 2026-27/0042.');
    expect(savedPaymentWords({ ...p, offline: true })).toBe(
      'Payment saved on this device. Receipt 2026-27/0042. It goes online when the internet is back.',
    );
  });
});

describe('"Send to their app": can the app reach this member', () => {
  const PHONE = '+919811100001';
  const on = (id: string, phone: string | null = PHONE, name = 'Meena Joshi') => ({ member: makeMember({ id, fullName: name, phone: phone as string }) });
  const app = (phone: string | null = PHONE, o: { name?: string; rosterId?: string | null } = {}) => ({ name: 'Meena Joshi', phone, ...o });

  it('the list is not read, or the member is not known: maybe', () => {
    expect(appReach('a', [on('a')], null)).toBe('maybe');
    expect(appReach(undefined, [on('a')], [app()])).toBe('maybe');
  });

  it('no', () => {
    expect(appReach('a', [on('a', null)], [app()])).toBe('no'); // no number
    expect(appReach('a', [on('a')], [])).toBe('no'); // nobody has the app
    expect(appReach('a', [on('a')], [app('+919811100002')])).toBe('no'); // no match
    expect(appReach('a', [on('a')], [app(null)])).toBe('no'); // number not proven
    expect(appReach('a', [on('a'), on('b')], [app()])).toBe('no'); // shared, nobody remembered
    expect(appReach('a', [on('a'), on('b')], [app(PHONE, { rosterId: 'b' })])).toBe('no'); // the other one is remembered
    expect(appReach('old', [on('a')], [app()])).toBe('no'); // archived: not in the views
  });

  it('yes', () => {
    expect(appReach('a', [on('a')], [app()])).toBe('yes');
    expect(appReach('a', [on('a')], [app(PHONE, { name: 'Someone Else' })])).toBe('yes'); // another first name
    expect(appReach('a', [on('a'), on('b')], [app(PHONE, { rosterId: 'a' })])).toBe('yes'); // shared, this one remembered
    expect(appReach('a', [on('a')], [app(PHONE, { rosterId: null })])).toBe('yes'); // an archived twin is not in the views
  });
});

describe('one rule for each fact: no second copy', () => {
  const CRM = resolve(__dirname, '../../src/crm');
  const files = (readdirSync(CRM, { recursive: true }) as string[])
    .map((f) => relative(CRM, join(CRM, f)).split('\\').join('/'))
    .filter((f) => /\.tsx?$/.test(f));
  const text = new Map(files.map((f) => [f, readFileSync(join(CRM, f), 'utf8')]));
  const having = (re: RegExp) => files.filter((f) => re.test(text.get(f)!)).sort();

  it('only these files read outstandingP', () => {
    expect(files.length).toBeGreaterThan(100);
    expect(having(/\boutstandingP\b/)).toEqual([
      'assistant/answer.ts',
      'logic/collections.ts',
      'logic/membership.ts',
      'types.ts',
      'ui/forms/CollectPaymentSheet.tsx',
      'ui/screens/MemberDetail.tsx',
    ]);
    expect(having(/\boutstandingP -/)).toEqual(['logic/membership.ts']);
    // The early payment: a member may pay before the plan starts.
    expect(text.get('ui/screens/MemberDetail.tsx')!.split('outstandingP').length - 1).toBe(1);
    expect(text.get('logic/collections.ts')!.split('outstandingP').length - 1).toBe(1);
    expect(text.get('ui/screens/Today.tsx')).toMatch(/\bbookedP\(v\)/);
  });

  it('only audience.ts, homeTiles.ts and membership.ts say how many days "soon" is', () => {
    // MemberDetail.tsx: the colour of the "Days left" tile. demo/showcase.ts: makes the sample gym.
    const copies = having(/daysRemaining\s*<=?\s*[67]\b|coversUntil\)\s*<=?\s*[67]\b/);
    expect(copies.filter((f) => !['logic/audience.ts', 'logic/homeTiles.ts', 'logic/membership.ts'].includes(f))).toEqual([
      'demo/showcase.ts',
      'ui/screens/MemberDetail.tsx',
    ]);
  });
}, 30_000); // reads every panel file: slow on a busy disk


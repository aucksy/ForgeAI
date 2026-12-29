/**
 * R-1390 (small-true-numbers): "ended recently" is 45 days on every page, a short plan that has not started can end soon,
 * a cancelled plan with money owed says "written off", the owner puts a collected order back, and the assistant says what
 * it knows. Made-up people only.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { answerAsk, DEFAULT_DAYS, type AnswerCard, type AnswerResult } from '../../src/crm/assistant/answer';
import { WINBACK_DAYS } from '../../src/crm/assistant/suggestions';
import { authErrorWords } from '../../src/crm/auth/signin';
import { acrossBranches, branchSummary } from '../../src/crm/branches/logic';
import type { CrmSnapshot } from '../../src/crm/data/adapter';
import { emptySnapshot, LocalCrmData, memoryStore } from '../../src/crm/data/local';
import { audienceMembers, compareCalls, ENDED_WITHIN_DAYS, endedRecently, endingSoon, onCallList } from '../../src/crm/logic/audience';
import { addDays } from '../../src/crm/logic/dates';
import { shopTakingsP } from '../../src/crm/logic/expenses';
import { inTile } from '../../src/crm/logic/homeTiles';
import { buildMemberView, endsInDays, needsAttentionToday } from '../../src/crm/logic/membership';
import { owedOn, tileFigures, writtenOffIn, writtenOffPlans, writtenOffWords } from '../../src/crm/logic/ownerNumbers';
import { weekNumbers } from '../../src/crm/logic/weekSummary';
import { buildMessage, messageKindsFor } from '../../src/crm/logic/whatsapp';
import { canGoBackToReady, collectedTodayP, NOT_COLLECTED_DAYS, type Order } from '../../src/crm/shop/logic';
import type { Member, MemberDraft, Membership, MemberView, Payment } from '../../src/crm/types';
import { answerData, fixtureGym, TODAY as GYM_DAY } from './assistant/gym';
import { makeMember, makeMembership, makePayment, makeVisit, openTerm } from './fixtures';

const TODAY = '2026-12-23';
const RS = 100;
const at = (day: string, time = '12:00') => Date.parse(`${day}T${time}:00+05:30`);

// The panel's own clock stands on the same day as the dates below (R-1050).
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at(TODAY));
});
afterAll(() => {
  vi.useRealTimers();
});

const plan = (o: Partial<Membership> = {}): Membership =>
  makeMembership({ memberId: 'm1', priceP: 2000 * RS, joiningFeeP: 0, startsOn: '2026-12-01', endsOn: '2026-12-31', createdAt: at('2026-12-01'), ...o });
const viewOf = (ms: Membership[], over: Partial<Member> = {}): MemberView => buildMemberView(makeMember({ id: 'm1', fullName: 'Dev Rao', ...over }), ms, [], [], TODAY);
const snapOf = (ms: Membership[], payments: Payment[] = []): CrmSnapshot => ({ ...emptySnapshot(0), members: [makeMember({ id: 'm1', fullName: 'Dev Rao' })], memberships: ms, payments });
const listed = (v: MemberView, type: 'ending7' | 'ended30') => audienceMembers({ type }, { views: [v], members: [v.member], memberships: [], visits: [], today: TODAY }).length;

describe('ended recently is one number', () => {
  it.each([
    [40, 1],
    [45, 1],
    [46, 0],
  ])('a plan that ended %i days ago', (days, n) => {
    const ms = [plan({ startsOn: addDays(TODAY, -100), endsOn: addDays(TODAY, -days) })];
    const v = viewOf(ms);
    expect(endedRecently(v)).toBe(n === 1);
    expect(listed(v, 'ended30')).toBe(n);
    expect(needsAttentionToday(v)).toBe(n === 1);
    expect(acrossBranches([{ gymId: 'gym_1', name: 'Main', snap: snapOf(ms) }], 'expired', TODAY)).toHaveLength(n);
  });

  it('the assistant uses the same number', () => {
    expect([ENDED_WITHIN_DAYS, DEFAULT_DAYS.ended, WINBACK_DAYS]).toEqual([45, 45, 45]);
  });

  it('the list of the assistant: 45 days, and the days that the owner says win', () => {
    const g = fixtureGym();
    const ended = (days: number, asked: number): string[] => {
      const memberships = g.memberships.map((m) => (m.memberId === 'm_vikas' ? { ...m, startsOn: addDays(GYM_DAY, -100), endsOn: addDays(GYM_DAY, -days) } : m));
      const r = answerAsk('list_members', { group: 'ended', days: asked, plan: '', batch: '', trainer: '', gender: '' }, answerData({ snapshot: { ...g, memberships } }));
      if (r.kind !== 'card') throw new Error('expected a card');
      return r.card.rows.map((x) => x.memberId ?? '');
    };
    expect(ended(40, 0)).toEqual(['m_vikas']);
    expect(ended(46, 0)).toEqual([]);
    expect(ended(46, 60)).toEqual(['m_vikas']);
    expect(ended(40, 10)).toEqual([]);
  });
});

describe('a short plan that has not started', () => {
  const week = plan({ startsOn: '2026-12-24', endsOn: '2026-12-30' });

  it('ends in 7 days: on Today, in Messages, on All branches, in the Monday summary', () => {
    const v = viewOf([week]);
    expect(v).toMatchObject({ state: 'upcoming', coversUntil: null, bookedUntil: '2026-12-30' });
    expect(endsInDays(v, TODAY)).toBe(7);
    expect(endingSoon(v, TODAY)).toBe(true);
    expect(inTile(v, 'exp-4-7', TODAY)).toBe(true);
    expect(listed(v, 'ending7')).toBe(1);
    const s = snapOf([week]);
    expect(branchSummary('gym_1', 'Main', s, TODAY).endingSoon).toBe(1);
    expect(acrossBranches([{ gymId: 'gym_1', name: 'Main', snap: s }], 'ending', TODAY)).toHaveLength(1);
    expect(weekNumbers(s, [v], TODAY).endingThisWeek).toBe(1);
  });

  it('is on the list of the assistant: "Whose plan ends this week?"', () => {
    const g = fixtureGym();
    const booked = makeMembership({ id: 'ms_week', memberId: 'm_sanjay', startsOn: addDays(GYM_DAY, 1), endsOn: addDays(GYM_DAY, 7), createdAt: at(GYM_DAY) });
    const r = answerAsk('list_members', { group: 'ending', days: 0, plan: '', batch: '', trainer: '', gender: '' }, answerData({ snapshot: { ...g, memberships: [...g.memberships, booked] } }));
    if (r.kind !== 'card') throw new Error('expected a card');
    expect(r.card.rows.map((x) => x.memberId)).toContain('m_sanjay');
  });

  it('the message names the last day of the plan, never "today"', () => {
    const v = viewOf([week]);
    expect(messageKindsFor(v, false, { today: TODAY })).toContain('ending');
    const text = buildMessage('ending', v, { name: 'Iron Temple' }, TODAY);
    expect(text).toContain('30 Dec');
    expect(text).not.toContain('ends today');
    expect(text).not.toContain('23 Dec');
    expect(buildMessage('ending', v, { name: 'Iron Temple' }, TODAY, 'hi')).not.toContain('आज');
  });

  it('stands on the call list of Today with the plans that end soon, above the ended ones (the menu number uses the same rule)', () => {
    const named = (name: string, ms: Membership[]) => viewOf(ms, { fullName: name });
    const booked = named('Booked week', [week]);
    const soon = named('Ends in 3 days', [plan({ endsOn: '2026-12-26' })]);
    const ended = Array.from({ length: 6 }, (_x, i) => named(`Ended ${i + 1}`, [plan({ startsOn: '2026-11-01', endsOn: addDays(TODAY, -(i + 1)) })]));
    const long = named('Starts later', [plan({ startsOn: '2026-12-24', endsOn: '2027-12-23' })]);
    const list = [...ended, long, booked, soon].filter((v) => onCallList(v, TODAY)).sort(compareCalls(TODAY));
    expect(list.map((v) => v.member.fullName)).toEqual(['Ends in 3 days', 'Booked week', 'Ended 1', 'Ended 2', 'Ended 3', 'Ended 4', 'Ended 5', 'Ended 6']);
  });

  it('not when a long plan is booked after it, when it is long, or for a pass member', () => {
    const year = plan({ startsOn: '2026-12-31', endsOn: '2027-12-30' });
    for (const v of [viewOf([week, year]), viewOf([plan({ startsOn: '2026-12-24', endsOn: '2027-01-23' })]), viewOf([week], { passCompany: 'FITPASS' } as Partial<Member>)]) {
      expect(endingSoon(v, TODAY)).toBe(false);
      expect(inTile(v, 'exp-4-7', TODAY)).toBe(false);
    }
  });

  it('still works: a running plan with a booked renewal is not ending', () => {
    const v = viewOf([plan({ endsOn: '2026-12-26' }), plan({ startsOn: '2027-01-02', endsOn: '2027-01-31' })]);
    expect(v.bookedUntil).toBeNull();
    expect(endingSoon(v, TODAY)).toBe(false);
  });
});

describe('money that is written off', () => {
  const people = [makeMember({ id: 'm1', fullName: 'Dev Rao' })];
  const week = { from: '2026-12-17', to: TODAY };
  const cancelled = (o: Partial<Membership> = {}) => plan({ cancelled: true, cancelledAt: at(TODAY), ...o });

  it('a plan with ₹2,000 owed: the words, and the days before stay as they were', () => {
    const m = cancelled();
    expect(writtenOffIn([m], [], week)).toEqual({ totalP: 2000 * RS, plans: 1 });
    expect(writtenOffWords(writtenOffIn([m], [], week))).toBe('₹2,000 written off (plan cancelled)');
    expect(writtenOffPlans([m], [], week)).toEqual([{ membershipId: m.id, memberId: m.memberId, planName: m.planName, day: TODAY, unpaidP: 2000 * RS }]);
    expect(owedOn(people, [m], [], '2026-12-22')).toBe(2000 * RS);
    expect(owedOn(people, [m], [], TODAY)).toBe(0);
    const f = tileFigures(snapOf([m]), { kind: '7' }, TODAY, true).owed;
    expect(f).toMatchObject({ totalP: 0, beforeP: 2000 * RS, writtenOff: { totalP: 2000 * RS, plans: 1 } });
  });

  it('a part was paid: only the rest; two plans: "2 plans cancelled"', () => {
    const m = cancelled();
    const paid = [makePayment({ memberId: 'm1', membershipId: m.id, amountP: 500 * RS, paidOn: '2026-12-02' })];
    expect(writtenOffIn([m], paid, week).totalP).toBe(1500 * RS);
    expect(writtenOffWords(writtenOffIn([m, cancelled({ startsOn: '2026-11-01', endsOn: '2026-11-30', createdAt: at('2026-11-01') })], paid, week))).toBe('₹3,500 written off (2 plans cancelled)');
  });

  it('a receipt that was cancelled and written again is not money that went back', () => {
    const m = cancelled();
    const r = (o: Partial<Payment>) => makePayment({ memberId: 'm1', membershipId: m.id, amountP: 500 * RS, paidOn: '2026-12-01', ...o });
    const again = [r({ voided: true, createdAt: at('2026-12-01', '10:00') }), r({ createdAt: at('2026-12-01', '10:05') })];
    expect(writtenOffIn([m], again, week)).toEqual({ totalP: 1500 * RS, plans: 1 });
    expect(owedOn(people, [m], again, '2026-12-22')).toBe(1500 * RS);
    // The money of the second receipt went back too: no words.
    expect(writtenOffIn([m], [again[0]!, { ...again[1]!, voided: true }], week).plans).toBe(0);
  });

  it('a plan sold weeks later is a new sale, not the right plan for a wrong one', () => {
    const year = cancelled({ endsOn: '2027-11-30' });
    expect(writtenOffIn([year, plan({ createdAt: at('2027-01-15'), startsOn: '2027-01-15', endsOn: '2027-02-14' })], [], week)).toEqual({ totalP: 2000 * RS, plans: 1 });
  });

  it.each<[string, Membership[], (m: Membership) => Payment[]]>([
    ['the right plan sold the day before the wrong one is cancelled', [cancelled(), plan({ createdAt: at('2026-12-22') })], () => []],
    ['sold and cancelled on one day', [cancelled({ createdAt: at(TODAY, '10:00'), startsOn: TODAY })], () => []],
    ['a back-dated sale corrected on the same day', [cancelled({ createdAt: at(TODAY, '10:00') })], () => []],
    ['a full refund: the receipt is cancelled too', [cancelled()], (m) => [makePayment({ memberId: 'm1', membershipId: m.id, amountP: 2000 * RS, paidOn: '2026-12-01', voided: true })]],
    ['a wrong plan that was replaced', [cancelled(), plan({ createdAt: at(TODAY, '12:05'), endsOn: '2027-02-28' })], () => []],
    ['a plan cancelled before this panel', [plan({ cancelled: true })], () => []],
    ['a plan that had not started', [cancelled({ startsOn: '2027-01-05', endsOn: '2027-02-04' })], () => []],
    ['the cancel was undone', [plan({ cancelledAt: at(TODAY) })], () => []],
  ])('no words for %s', (_n, ms, payments) => {
    const w = writtenOffIn(ms, payments(ms[0]!), week);
    expect(w).toEqual({ totalP: 0, plans: 0 });
    expect(writtenOffWords(w)).toBe('');
  });

  it('a full refund does not change the line of the days before', () => {
    const m = cancelled();
    const back = [makePayment({ memberId: 'm1', membershipId: m.id, amountP: 2000 * RS, paidOn: '2026-12-01', voided: true })];
    expect(owedOn(people, [m], back, '2026-12-22')).toBe(0);
  });

  it('the panel keeps the day of the cancel, and the undo takes it away', async () => {
    let now = at('2026-12-20');
    const db = new LocalCrmData({ store: memoryStore(), now: () => now, seed: () => emptySnapshot(0), today: () => TODAY });
    const { id: _id, gymId: _gym, createdAt: _at, updatedAt: _up, ...draft } = makeMember({ fullName: 'Dev Rao', phone: '+919829011001' });
    const m = await db.createMember(draft as MemberDraft);
    const termId = await openTerm(db, m.id, '2026-12-20');
    now = at(TODAY);
    expect((await db.cancelMembership(termId, 'moved away')).cancelledAt).toBe(at(TODAY));
    expect((await db.uncancelMembership(termId)).cancelledAt).toBeUndefined();
  });
});

describe('a collected order goes back to Ready', () => {
  const now = at(TODAY);
  const order = (status: 'ordered' | 'ready' | 'collected' | 'cancelled', days = 0) => ({ status, updatedAt: now - days * 86_400_000 });

  it('the owner, for 7 days, and not while online money must go back', () => {
    expect(NOT_COLLECTED_DAYS).toBe(7);
    expect(canGoBackToReady(order('collected', 6), true, false, now)).toBe(true);
    expect(canGoBackToReady(order('collected', 7), true, false, now)).toBe(false);
    expect(canGoBackToReady(order('collected'), false, false, now)).toBe(false);
    expect(canGoBackToReady(order('collected'), true, true, now)).toBe(false);
    for (const s of ['ordered', 'ready', 'cancelled'] as const) expect(canGoBackToReady(order(s), true, false, now)).toBe(false);
  });

  it('back on "Ready", its money is not in the takings of the day or of the month', () => {
    const made = (status: 'ready' | 'collected'): Order => ({ orderId: 'o1', orderNo: 1, memberName: 'Dev Rao', lines: [], totalP: 900 * RS, cancelledBy: null, createdAt: now, ...order(status) });
    expect([collectedTodayP([made('collected')], now), shopTakingsP([made('collected')], '2026-12-01', TODAY)]).toEqual([900 * RS, 900 * RS]);
    expect([collectedTodayP([made('ready')], now), shopTakingsP([made('ready')], '2026-12-01', TODAY)]).toEqual([0, 0]);
  });
});

describe('the assistant says what it knows', () => {
  const cardOf = (r: AnswerResult): AnswerCard => {
    if (r.kind !== 'card') throw new Error(`expected a card, got ${r.kind}`);
    return r.card;
  };

  it('who came on one day, and who is inside: one row for each person', () => {
    const g = fixtureGym();
    const who = g.members.find((m) => m.id === 'm_preeti')!;
    const d = answerData({ snapshot: g });
    const morning = makeVisit({ memberId: who.id, visitedOn: GYM_DAY, checkedInAt: d.now - 30 * 60_000 });
    const again = makeVisit({ memberId: who.id, visitedOn: GYM_DAY, checkedInAt: d.now - 5 * 60_000 });
    const two = { ...d, snapshot: { ...g, visits: [morning, again] } };
    for (const focus of ['who_came', 'inside_now'] as const) {
      const c = cardOf(answerAsk('attendance_summary', { period: 'today', from: '', to: '', focus }, two));
      expect(c.number).toBe('1');
      expect(c.total).toBe(1);
      expect(c.rows.map((r) => r.memberId)).toEqual([who.id]);
    }
  });

  it('days that have not come: no number', () => {
    const d = answerData();
    const [from, to] = [addDays(GYM_DAY, 20), addDays(GYM_DAY, 40)];
    const cards = [
      cardOf(answerAsk('money_summary', { period: 'custom', from, to, breakdown: 'total' }, d)),
      cardOf(answerAsk('attendance_summary', { period: 'custom', from, to, focus: 'count' }, d)),
      cardOf(answerAsk('growth_summary', { period: 'custom', from, to }, d)),
    ];
    for (const c of cards) expect(c).toMatchObject({ headline: { text: 'These days have not come yet.' }, number: null, rows: [] });
    // Still works: days that began already stop at today.
    expect(cardOf(answerAsk('money_summary', { period: 'custom', from: addDays(GYM_DAY, -3), to, breakdown: 'total' }, d)).number).not.toBeNull();
  });
});

describe('words that are true for the front desk', () => {
  it('a gym whose plan has run out: the owner downloads, not the desk', () => {
    expect(authErrorWords(new Error('PLAN_READ_ONLY'))).toContain('the owner can download the data from Settings');
    expect(authErrorWords(new Error('PLAN_READ_ONLY'))).not.toContain('download your data');
  });
});

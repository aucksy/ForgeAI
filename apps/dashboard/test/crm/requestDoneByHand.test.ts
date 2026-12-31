/**
 * R-1182: a member asks in the app to renew (or to pause), and the desk does it by hand on her page. Approve must
 * then ask before it sells a second plan or adds the days a second time. The reported case first (red before the
 * fix), then the rule itself (which plan answers a request), the pause, the money and the joined-online question.
 * Plan: openspec/changes/request-done-by-hand/design.md (D0, D4 to D8, D10). The server half is 0182 (its own SQL test).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AlreadyRenewedError, type CrmSnapshot, type SellMembershipInput } from '../../src/crm/data/adapter';
import { CloudCrmData, OFFLINE_SAVE_WORDS, type CrmCloudApi, type CrmRecord, type PullResult } from '../../src/crm/data/cloud';
import { emptySnapshot, LocalCrmData, memoryStore } from '../../src/crm/data/local';
import { memoryOutbox, replayRecords, type OutboxItem } from '../../src/crm/data/outbox';
import { addDays } from '../../src/crm/logic/dates';
import { joinSince, SOLD_SINCE_JOIN_ASK, soldSinceJoin } from '../../src/crm/logic/joinPay';
import { unpaidForMembership } from '../../src/crm/logic/membership';
import {
  addDaysAgainButton,
  answersRequest,
  approveErrorWords,
  closeErrorWords,
  doneByHand,
  freezeReason,
  handPauseFor,
  newerPlanFor,
  pauseAskWords,
  planClosing,
  planFreeze,
  planRenewal,
  PLAN_REQUEST_ASK_WORDS,
  PLAN_REQUEST_DESK_WORDS,
  renewAskWords,
  requestMark,
  staffPause,
  twoPlansNote,
  type PlanRequestRow,
} from '../../src/crm/logic/planRequests';
import { renewDoneNote, soldPlanOf, takenBackPays } from '../../src/crm/logic/renewPay';
import { renewAsFee, sweepPaid, type SweepApi } from '../../src/crm/pay/PaidOnline';
import type { PayRequest, RenewPay } from '../../src/crm/pay/payApi';
import type { MemberDraft, Membership, PlanDraft } from '../../src/crm/types';
import { makeMembership, makePayment } from './fixtures';

const TODAY = '2026-12-23';
const HOUR = 3_600_000;
const MIN = 60_000;
/** The request: 23 Dec 2026, 10:00 India time. */
const ASKED = Date.parse('2026-12-23T10:00:00+05:30');

// The panel's own clock stands on the same day as the dates below (R-1050).
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(ASKED + 2 * HOUR);
});
afterAll(() => {
  vi.useRealTimers();
});

const RID = '9f8e7d6c-0000-4000-8000-000000000002';
const PID = '1a2b3c4d-0000-4000-8000-000000000001';
const NOBODY = { id: null, name: null };

const renewRow = (over: Partial<PlanRequestRow> = {}): PlanRequestRow => ({
  id: RID, kind: 'renew', from: null, to: null, planId: 'pl-gold', planName: 'Gold 3 months', status: 'pending',
  createdAt: ASKED, decidedAt: null, rosterId: 'mem_1', memberName: 'Asha Verma', decidedBy: null, membershipId: null,
  startsOn: null, endsOn: null, ...over,
});
const pauseRow = (over: Partial<PlanRequestRow> = {}): PlanRequestRow =>
  renewRow({ id: PID, kind: 'freeze', from: '2026-12-26', to: '2027-01-01', planId: null, planName: null, ...over });

const draft = (over: Partial<MemberDraft> = {}): MemberDraft => ({
  fullName: 'Asha Verma', phone: '+919829012345', email: null, gender: 'female', dateOfBirth: null, address: null,
  emergencyName: null, emergencyPhone: null, joinedOn: TODAY, photoUri: null, notes: null, archived: false, ...over,
});
const goldDraft: PlanDraft = {
  name: 'Gold 3 months', durationUnit: 'month', durationCount: 3, priceP: 300_000, joiningFeeP: 0, description: null, active: true, sortOrder: 1,
};
const byHand = (memberId: string, planId: string, over: Partial<SellMembershipInput> = {}): SellMembershipInput => ({
  memberId, planId, startsOn: TODAY, priceP: 300_000, joiningFeeP: 0, notes: null, collectNowP: 0, method: 'cash', reference: null,
  paidOn: TODAY, soldBy: null, requestId: 'press-1', ...over,
});

/** A gym in this browser whose clock the test moves. */
async function gym() {
  const clock = { at: ASKED - 30 * 24 * HOUR };
  const db = new LocalCrmData({ store: memoryStore(), now: () => (clock.at += 1), seed: () => emptySnapshot(0, 'Test Gym'), today: () => TODAY });
  await db.load();
  const asha = await db.createMember(draft());
  const gold = await db.createPlan(goldDraft);
  return { db, clock, asha, gold };
}
const dueOf = (s: CrmSnapshot): number => s.memberships.reduce((n, m) => n + (m.cancelled ? 0 : unpaidForMembership(m, s.payments)), 0);

describe('the reported case: renewed on her page, then Approve', () => {
  it('Approve on an old list sells nothing: one plan, no second due, and the plan that was sold comes back', async () => {
    const { db, clock, asha, gold } = await gym();
    const row = renewRow({ rosterId: asha.id, planId: gold.id });
    clock.at = ASKED + HOUR;
    const sold = await db.sellMembership(byHand(asha.id, gold.id, { collectNowP: 300_000 }));
    const plan = planRenewal(row, await db.load(), TODAY, 'owner', NOBODY);
    if (!plan.ok || plan.alreadyDone) throw new Error('a sale was expected');
    const e = await db.sellMembership(plan.input).then(() => null, (x: unknown) => x);
    const after = await db.load();
    expect(after.memberships).toHaveLength(1);
    expect(dueOf(after)).toBe(0);
    expect(e).toBeInstanceOf(AlreadyRenewedError);
    expect((e as AlreadyRenewedError).membership.id).toBe(sold.membership.id);
    // Even a screen that only shows words never says "check the internet" for it.
    expect(approveErrorWords(e)).not.toBe(PLAN_REQUEST_DESK_WORDS.failed);
  });

  it('"No, sell one more plan" sells one, after the newer plan, once however often it is tapped', async () => {
    const { db, clock, asha, gold } = await gym();
    clock.at = ASKED + HOUR;
    const first = await db.sellMembership(byHand(asha.id, gold.id));
    const plan = planRenewal(renewRow({ rosterId: asha.id, planId: gold.id }), await db.load(), TODAY, 'owner', NOBODY);
    if (!plan.ok || plan.alreadyDone) throw new Error('a sale was expected');
    const more = await db.sellMembership({ ...plan.input, sellAnyway: true });
    expect(more.membership.startsOn).toBe(addDays(first.membership.endsOn, 1));
    // A second tap, with or without the answer, finds the same sale.
    expect((await db.sellMembership({ ...plan.input, sellAnyway: true })).membership.id).toBe(more.membership.id);
    expect((await db.sellMembership(plan.input)).membership.id).toBe(more.membership.id);
    expect((await db.load()).memberships).toHaveLength(2);
  });

  it('what the question is asked with is never written into the plan', async () => {
    const { db, clock, asha, gold } = await gym();
    clock.at = ASKED + HOUR;
    const plan = planRenewal(renewRow({ rosterId: asha.id, planId: gold.id }), await db.load(), TODAY, 'owner', NOBODY);
    if (!plan.ok || plan.alreadyDone) throw new Error('a sale was expected');
    expect(plan.input.forRequest).toEqual({ id: RID, createdAt: ASKED });
    const { membership } = await db.sellMembership({ ...plan.input, sellAnyway: true });
    const saved = JSON.stringify([membership, await db.load()]);
    expect(saved).not.toMatch(/forRequest|sellAnyway/);
    expect(membership.requestId).toBe(RID);
  });

  it('still works: no hand sale, so Approve sells; and a sale that is not an Approve is never asked', async () => {
    const { db, clock, asha, gold } = await gym();
    // She joined 3 days before she asked.
    clock.at = ASKED - 72 * HOUR;
    await db.sellMembership(byHand(asha.id, gold.id, { startsOn: addDays(TODAY, -3) }));
    clock.at = ASKED + HOUR;
    const plan = planRenewal(renewRow({ rosterId: asha.id, planId: gold.id }), await db.load(), TODAY, 'owner', NOBODY);
    if (!plan.ok || plan.alreadyDone) throw new Error('a sale was expected');
    await db.sellMembership(plan.input);
    await db.sellMembership(byHand(asha.id, gold.id, { requestId: 'press-2' }));
    await db.sellMembership(byHand(asha.id, gold.id, { requestId: 'press-3' }));
    expect((await db.load()).memberships).toHaveLength(4);
  });
});

describe('which plan answers a renewal request (D0)', () => {
  const r = renewRow();
  const good = (over: Partial<Membership> = {}): Membership =>
    makeMembership({ id: 'hand', memberId: 'mem_1', planName: 'Silver', startsOn: TODAY, endsOn: '2027-03-22', createdAt: ASKED + HOUR, updatedAt: ASKED + HOUR, ...over });

  it('a gym plan sold after the request that still runs', () => {
    expect(answersRequest(good(), r, TODAY)).toBe(true);
    expect(answersRequest(good({ ptSessions: 0, importId: '' }), r, TODAY)).toBe(true);
    expect(answersRequest(good({ startsOn: '2026-12-16' }), r, TODAY), '7 days before the request').toBe(true);
    expect(answersRequest(good({ endsOn: TODAY }), r, TODAY), 'ends today').toBe(true);
  });

  it('never a pack, a cancelled one, an import, another member, an old or an ended one', () => {
    expect(answersRequest(good({ ptSessions: 12 }), r, TODAY)).toBe(false);
    expect(answersRequest(good({ cancelled: true }), r, TODAY)).toBe(false);
    expect(answersRequest(good({ importId: 'imp-1' }), r, TODAY)).toBe(false);
    expect(answersRequest(good({ memberId: 'mem_2' }), r, TODAY)).toBe(false);
    expect(answersRequest(good({ startsOn: '2026-12-15' }), r, TODAY), 'started 8 days before').toBe(false);
    expect(answersRequest(good({ endsOn: '2026-12-22' }), r, TODAY), 'ended yesterday').toBe(false);
  });

  it('sold before the request: no; a desk clock up to 1 hour slow: yes', () => {
    expect(answersRequest(good({ createdAt: ASKED - 72 * HOUR, startsOn: '2026-12-20' }), r, TODAY), 'she joined 3 days before').toBe(false);
    expect(answersRequest(good({ createdAt: ASKED - 10 * MIN }), r, TODAY)).toBe(true);
    expect(answersRequest(good({ createdAt: ASKED - HOUR }), r, TODAY)).toBe(true);
    expect(answersRequest(good({ createdAt: ASKED - HOUR - 1 }), r, TODAY)).toBe(false);
  });

  it('the day of the request is the day in India', () => {
    // 00:30 on 23 Dec in India is still 22 Dec in London: 7 days before is 16 Dec, not 15 Dec.
    const night = renewRow({ createdAt: Date.parse('2026-12-23T00:30:00+05:30') });
    expect(answersRequest(good({ startsOn: '2026-12-16' }), night, TODAY)).toBe(true);
    expect(answersRequest(good({ startsOn: '2026-12-15' }), night, TODAY)).toBe(false);
  });

  it('a value that is missing or cannot be read: no', () => {
    const bad = (over: Record<string, unknown>) => answersRequest({ ...good(), ...over } as unknown as Membership, r, TODAY);
    expect(bad({ createdAt: undefined })).toBe(false);
    expect(bad({ createdAt: null })).toBe(false);
    expect(bad({ createdAt: NaN })).toBe(false);
    expect(bad({ startsOn: undefined })).toBe(false);
    expect(bad({ startsOn: 'soon' })).toBe(false);
    expect(bad({ endsOn: undefined })).toBe(false);
    expect(bad({ endsOn: 'later' })).toBe(false);
    expect(answersRequest(good(), { rosterId: 'mem_1', createdAt: 0 }, TODAY), 'the request has no time').toBe(false);
    expect(answersRequest(good(), { rosterId: 'mem_1', createdAt: NaN }, TODAY)).toBe(false);
  });

  it('newerPlanFor: of several the one that ends last; never the plan of the request itself; never for a pause', () => {
    const long = good({ id: 'long', endsOn: '2027-06-22' });
    expect(newerPlanFor(r, [good(), long, good({ id: 'short', endsOn: '2027-01-22' })], TODAY)?.id).toBe('long');
    expect(newerPlanFor(r, [good({ requestId: RID })], TODAY)).toBeNull();
    expect(newerPlanFor(r, [good({ requestId: RID, endsOn: '2027-09-01' }), long], TODAY)?.id).toBe('long');
    expect(newerPlanFor(r, [good({ requestId: 'press-1' })], TODAY)?.id).toBe('hand');
    expect(newerPlanFor(r, [], TODAY)).toBeNull();
    expect(newerPlanFor(pauseRow(), [good()], TODAY)).toBeNull();
  });

  it('closing by itself is narrow, the question stays wide: a day pass is asked about and closes nothing', () => {
    // `days` = the first and the last day both count, as in 0182.
    const lasting = (days: number, over: Partial<Membership> = {}) => good({ id: `d${days}`, planId: 'pl-other', endsOn: addDays(TODAY, days - 1), ...over });
    const dayPass = lasting(1);
    expect(planClosing(r, [dayPass], TODAY), 'a day pass for a 3 month request').toBeNull();
    expect(newerPlanFor(r, [dayPass], TODAY)?.id, 'Approve still asks').toBe('d1');
    expect(planClosing(r, [lasting(14)], TODAY)).toBeNull();
    expect(planClosing(r, [lasting(15)], TODAY)?.id).toBe('d15');
    // A 7 day plan that was asked for and sold.
    expect(planClosing(renewRow({ planId: 'pl-week' }), [lasting(7, { planId: 'pl-week' })], TODAY)?.id).toBe('d7');
    // A day pass that ends later never hides the plan that does close it.
    const pass = lasting(1, { startsOn: '2027-06-01', endsOn: '2027-06-01' });
    expect(planClosing(r, [pass, lasting(30)], TODAY)?.id).toBe('d30');
    // The wide rule still holds: a pack, a cancelled one and the plan of the request itself close nothing.
    expect(planClosing(r, [lasting(30, { ptSessions: 12 }), lasting(30, { cancelled: true }), lasting(30, { requestId: RID })], TODAY)).toBeNull();
    expect(planClosing(pauseRow(), [lasting(30)], TODAY)).toBeNull();
  });
});

describe('two desks and no internet (online records)', () => {
  /** crm_pull / crm_push: one version per push, STALE on a race, a network that can drop. */
  class Server implements CrmCloudApi {
    version = 0;
    rows = new Map<string, { r: CrmRecord; v: number }>();
    down = false;
    pushes = 0;
    async pull(_key: string, since: number): Promise<PullResult> {
      if (this.down) throw new TypeError('Failed to fetch');
      const records = [...this.rows.values()].filter((x) => x.v > since).map((x) => JSON.parse(JSON.stringify(x.r)) as CrmRecord);
      return { version: this.version, gym: { gymId: 'g1', name: 'Test Gym', joinCode: 'ABC123', createdAt: 1 }, records };
    }
    async push(_key: string, base: number, records: CrmRecord[]): Promise<number> {
      if (this.down) throw new TypeError('Failed to fetch');
      if (base !== this.version) throw new Error('STALE');
      this.version += 1;
      this.pushes += 1;
      for (const r of records) this.rows.set(`${r.k}:${r.id}`, { r: JSON.parse(JSON.stringify(r)) as CrmRecord, v: this.version });
      return this.version;
    }
  }
  const desk = (server: Server, at: number) => new CloudCrmData('k1', server, { now: () => at, wait: async () => undefined, today: () => TODAY });

  it('the other desk sells first: the save is refused as old, read again, and Approve sells nothing', async () => {
    const server = new Server();
    const a = desk(server, ASKED + HOUR);
    const asha = await a.createMember(draft());
    const gold = await a.createPlan(goldDraft);
    const b = desk(server, ASKED + HOUR);
    const plan = planRenewal(renewRow({ rosterId: asha.id, planId: gold.id }), await b.load(), TODAY, 'owner', NOBODY);
    if (!plan.ok || plan.alreadyDone) throw new Error('a sale was expected');
    const sold = await a.sellMembership(byHand(asha.id, gold.id, { collectNowP: 300_000 }));
    const pushes = server.pushes;
    const e = await b.sellMembership(plan.input).then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(AlreadyRenewedError);
    expect((e as AlreadyRenewedError).membership.id).toBe(sold.membership.id);
    expect(server.pushes).toBe(pushes);
    expect((await b.load()).memberships).toHaveLength(1);
  });

  it('two desks approve one pause in the same second: the days are added once', async () => {
    const server = new Server();
    const a = desk(server, ASKED + HOUR);
    const asha = await a.createMember(draft());
    const gold = await a.createPlan(goldDraft);
    const { membership } = await a.sellMembership(byHand(asha.id, gold.id));
    const b = desk(server, ASKED + HOUR);
    const row = pauseRow({ rosterId: asha.id });
    // Both desks looked before either saved: each one plans to add 7 days.
    const [one, two] = [planFreeze(row, (await a.load()).memberships), planFreeze(row, (await b.load()).memberships)];
    if (!one.ok || !two.ok) throw new Error('days were expected');
    expect([one.alreadyDone, two.alreadyDone]).toEqual([false, false]);
    await a.extendMembership(one.membershipId, one.days, one.reason);
    const pushes = server.pushes;
    // The save of the second desk is refused as old, and it runs again on the new records.
    const second = await b.extendMembership(two.membershipId, two.days, two.reason);
    expect(second.endsOn).toBe(addDays(membership.endsOn, 7));
    expect(server.pushes, 'nothing more was saved').toBe(pushes);
    const saved = (await desk(server, ASKED + 2 * HOUR).load()).memberships[0]!;
    expect(saved.endsOn).toBe(addDays(membership.endsOn, 7));
    expect(saved.notes?.split(requestMark(PID))).toHaveLength(2);
    // Another pause, or days given by hand twice, are added as before.
    await b.extendMembership(membership.id, 7, freezeReason(RID));
    await b.extendMembership(membership.id, 2, 'Travel');
    await b.extendMembership(membership.id, 2, 'Travel');
    expect((await b.load()).memberships[0]?.endsOn).toBe(addDays(membership.endsOn, 18));
  });

  it('one desk said "Yes, close the request", the other "add the days": the mark is there, so no day is added', async () => {
    const server = new Server();
    const a = desk(server, ASKED + HOUR);
    const asha = await a.createMember(draft());
    const gold = await a.createPlan(goldDraft);
    const { membership } = await a.sellMembership(byHand(asha.id, gold.id));
    const b = desk(server, ASKED + HOUR);
    await b.load();
    await a.markPauseByHand(membership.id, PID);
    // Then a renewal: the first plan is not the last one any more, and this is still no error.
    await a.sellMembership(byHand(asha.id, gold.id, { startsOn: addDays(membership.endsOn, 1), requestId: 'press-2' }));
    expect((await b.extendMembership(membership.id, 7, freezeReason(PID))).endsOn).toBe(membership.endsOn);
  });

  it('no internet: Approve sells nothing and keeps nothing to send later; a hand sale is kept, as today', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const server = new Server();
    const box = memoryOutbox();
    const a = new CloudCrmData('k1', server, { now: () => ASKED + HOUR, wait: async () => undefined, today: () => TODAY, outbox: box });
    const asha = await a.createMember(draft());
    const gold = await a.createPlan(goldDraft);
    const plan = planRenewal(renewRow({ rosterId: asha.id, planId: gold.id }), await a.load(), TODAY, 'owner', NOBODY);
    if (!plan.ok || plan.alreadyDone) throw new Error('a sale was expected');
    server.down = true;
    await a.refresh().catch(() => undefined);
    await expect(a.sellMembership(plan.input)).rejects.toThrow(OFFLINE_SAVE_WORDS);
    await expect(a.sellMembership({ ...plan.input, sellAnyway: true })).rejects.toThrow(OFFLINE_SAVE_WORDS);
    expect((await a.load()).memberships).toHaveLength(0);
    await a.sellMembership(byHand(asha.id, gold.id));
    expect((await a.load()).memberships).toHaveLength(1);
    warn.mockRestore();
  });

  it('the mark of a pause given by hand is saved online', async () => {
    const server = new Server();
    const a = desk(server, ASKED + HOUR);
    const asha = await a.createMember(draft());
    const gold = await a.createPlan(goldDraft);
    const { membership } = await a.sellMembership(byHand(asha.id, gold.id));
    await a.markPauseByHand(membership.id, PID);
    const other = (await desk(server, ASKED + 2 * HOUR).load()).memberships[0];
    expect(other?.notes).toContain(requestMark(PID));
    expect(other?.endsOn).toBe(membership.endsOn);
  });
});

describe('a pause that was given by hand (D5)', () => {
  const running = (over: Partial<Membership> = {}): Membership =>
    makeMembership({ id: 'run', memberId: 'mem_1', startsOn: '2026-12-01', endsOn: '2027-01-07', createdAt: ASKED - 500 * HOUR, updatedAt: ASKED - 500 * HOUR, ...over });
  const line = (n: number, why = 'Travel') => `+${n} days (${why}): 2026-12-31 -> 2027-01-07`;

  it('extra days stamp the plan with the time and the number', async () => {
    const { db, clock, asha, gold } = await gym();
    const { membership } = await db.sellMembership(byHand(asha.id, gold.id));
    expect(membership).not.toHaveProperty('extraDaysAt');
    clock.at = ASKED + HOUR;
    const after = await db.extendMembership(membership.id, 7, 'Travel');
    expect(after).toMatchObject({ extraDays: 7, extraDaysAt: after.updatedAt });
    const found = handPauseFor(pauseRow({ rosterId: asha.id }), (await db.load()).memberships);
    expect(found).toMatchObject({ days: 7, plan: { id: membership.id } });
  });

  it('with the stamp: only days given after the request, also after a renewal or a changed reminder', () => {
    const given = running({ notes: line(7), extraDays: 7, extraDaysAt: ASKED + HOUR, updatedAt: ASKED + HOUR });
    expect(handPauseFor(pauseRow(), [given])).toMatchObject({ days: 7, plan: { id: 'run' } });
    const renewed = running({ id: 'next', startsOn: '2027-01-08', endsOn: '2027-04-07', createdAt: ASKED + 2 * HOUR, updatedAt: ASKED + 2 * HOUR });
    expect(handPauseFor(pauseRow(), [given, renewed])?.plan.id).toBe('run');
    // Given before the request; the pay-by day or a reminder was changed after it.
    const before = running({ notes: line(7), extraDays: 7, extraDaysAt: ASKED - HOUR, updatedAt: ASKED + HOUR });
    expect(handPauseFor(pauseRow(), [before])).toBeNull();
  });

  it('a desk clock up to an hour slow still finds the days (review, 23 Dec 2026)', () => {
    const slow = running({ notes: line(7), extraDays: 7, extraDaysAt: ASKED - 5 * 60_000, updatedAt: ASKED - 5 * 60_000 });
    expect(handPauseFor(pauseRow(), [slow])).toMatchObject({ days: 7 });
  });

  it('a reward is never a pause: the workout offer (the server, no stamp) and "Bring a friend" (review, 23 Dec 2026)', () => {
    const offer = running({ notes: line(3, 'Reward - Workout offer'), updatedAt: ASKED + HOUR });
    expect(handPauseFor(pauseRow(), [offer])).toBeNull();
    expect(staffPause(pauseRow(), [offer]), 'the front desk keeps Decline').toBe('owner');
    const friend = running({ notes: line(7, 'Reward - Bring a friend: Ravi Kumar'), extraDays: 7, extraDaysAt: ASKED + HOUR });
    expect(handPauseFor(pauseRow(), [friend])).toBeNull();
    // F673: the days of a gym challenge are a present too, and do not hide a pause that was given by hand.
    const prize = line(7, 'Reward - Gym challenge');
    expect(handPauseFor(pauseRow(), [running({ notes: prize, updatedAt: ASKED + HOUR })])).toBeNull();
    expect(handPauseFor(pauseRow(), [running({ notes: `${line(5)}\n${prize}`, extraDays: 5, extraDaysAt: ASKED + HOUR })])).toMatchObject({ days: 5 });
    // Days by hand, then the server's reward on the same plan: the days by hand still count.
    const both = running({ notes: `${line(7)}\n${line(3, 'Reward - Workout offer')}`, extraDays: 7, extraDaysAt: ASKED + HOUR });
    expect(handPauseFor(pauseRow(), [both])).toMatchObject({ days: 7 });
  });

  it('of two plans with days, the one that got them last', () => {
    const one = running({ id: 'one', notes: line(5), extraDays: 5, extraDaysAt: ASKED + HOUR });
    const two = running({ id: 'two', notes: line(7), extraDays: 7, extraDaysAt: ASKED + 2 * HOUR });
    expect(handPauseFor(pauseRow(), [two, one])?.plan.id).toBe('two');
  });

  it('never days that an Approve added, a pack, a cancelled plan, another member, or a plan that ended before the pause', () => {
    const given = { notes: line(7), extraDays: 7, extraDaysAt: ASKED + HOUR };
    expect(handPauseFor(pauseRow(), [running({ ...given, notes: line(7, 'Freeze - asked in the app (app #aaaaaaaa)') })])).toBeNull();
    expect(handPauseFor(pauseRow(), [running({ ...given, ptSessions: 12 })])).toBeNull();
    expect(handPauseFor(pauseRow(), [running({ ...given, cancelled: true })])).toBeNull();
    expect(handPauseFor(pauseRow(), [running({ ...given, memberId: 'mem_2' })])).toBeNull();
    expect(handPauseFor(pauseRow(), [running({ ...given, endsOn: '2026-12-25' })])).toBeNull();
    expect(handPauseFor(renewRow(), [running(given)]), 'not a pause').toBeNull();
    // An older Approve, then days by hand: the last "+N days" line decides.
    expect(handPauseFor(pauseRow(), [running({ ...given, notes: `${line(3, 'Freeze - asked in the app (app #aaaaaaaa)')}\n${line(7)}` })])?.days).toBe(7);
  });

  it('no stamp (days given before this change): the last line of the notes and the time of the last change', () => {
    const old = (notes: string | null, updatedAt = ASKED + HOUR) => handPauseFor(pauseRow(), [running({ notes, updatedAt })]);
    expect(old(`Sold at the desk\n${line(10)}`)).toMatchObject({ days: 10 });
    expect(old(line(10), ASKED - HOUR), 'before the request').toBeNull();
    expect(old(`${line(10)}\nStart moved: 2026-12-01 -> 2026-12-02`), 'another line came after').toBeNull();
    expect(old(line(10, 'Freeze - asked in the app (app #aaaaaaaa)'))).toBeNull();
    expect(old(null)).toBeNull();
  });

  it('"Yes, close the request": one mark, no change of days, no stamp; a second tap adds nothing', async () => {
    const { db, clock, asha, gold } = await gym();
    const { membership } = await db.sellMembership(byHand(asha.id, gold.id));
    clock.at = ASKED + HOUR;
    const given = await db.extendMembership(membership.id, 7, 'Travel');
    clock.at = ASKED + 2 * HOUR;
    const marked = await db.markPauseByHand(membership.id, PID);
    expect(marked.endsOn).toBe(given.endsOn);
    expect(marked.extraDaysAt).toBe(given.extraDaysAt);
    expect(marked.notes).toBe(`${given.notes}\nPause given by hand (app #1a2b3c4d)`);
    // The server (0044) and this panel both find the request's mark now: nothing would be added again.
    expect(planFreeze(pauseRow({ rosterId: asha.id }), (await db.load()).memberships)).toMatchObject({ ok: true, alreadyDone: true });
    expect((await db.markPauseByHand(membership.id, PID)).notes).toBe(marked.notes);
  });

  it('a cancelled or missing plan is refused, as extra days are', async () => {
    const { db, asha, gold } = await gym();
    const { membership } = await db.sellMembership(byHand(asha.id, gold.id));
    await db.cancelMembership(membership.id, null);
    await expect(db.markPauseByHand(membership.id, PID)).rejects.toThrow(/cancelled/);
    await expect(db.markPauseByHand('nobody', PID)).rejects.toThrow(/no longer exists/);
  });
});

describe('what the card asks about (D4, D5)', () => {
  const plan = (over: Partial<Membership> = {}): Membership =>
    makeMembership({ memberId: 'mem_1', startsOn: TODAY, endsOn: '2027-03-22', createdAt: ASKED + HOUR, updatedAt: ASKED + HOUR, ...over });
  const given = { extraDaysAt: ASKED + HOUR, extraDays: 7, notes: '+7 days (Travel): 2027-03-15 -> 2027-03-22' };
  const own = { notes: `+7 days (Freeze - asked in the app (${requestMark(PID)})): 2027-03-15 -> 2027-03-22`, extraDaysAt: ASKED + HOUR, extraDays: 7 };

  it('a renewal by hand, or a pause by hand; nothing for a request that nobody did', () => {
    const p = plan({ id: 'by-hand' });
    expect(doneByHand(renewRow(), [p], TODAY)).toEqual({ plan: p, days: null });
    const q = plan({ id: 'days', ...given });
    expect(doneByHand(pauseRow(), [q], TODAY)).toEqual({ plan: q, days: 7 });
    expect(doneByHand(renewRow(), [plan({ createdAt: ASKED - 3 * HOUR })], TODAY)).toBeNull();
    expect(doneByHand(pauseRow(), [p], TODAY)).toBeNull();
  });

  it('never when an earlier Approve of this request is saved already, but a cancelled sale of it does not count', () => {
    const byHandPlan = plan({ id: 'by-hand' });
    expect(doneByHand(renewRow(), [plan({ id: 'own', requestId: RID }), byHandPlan], TODAY)).toBeNull();
    expect(doneByHand(renewRow(), [plan({ id: 'own', requestId: RID, cancelled: true }), byHandPlan], TODAY)?.plan.id).toBe('by-hand');
    expect(doneByHand(pauseRow(), [plan(own)], TODAY)).toBeNull();
  });

  it('"Yes, close the request" is refused (NOT_DONE), also with 0182 live: true words, and the request can still be answered', () => {
    // A plan the server saved 10 minutes before the request: this panel allows a slow clock of 1 hour, the server does not.
    const early = plan({ id: 'early', createdAt: ASKED - 10 * MIN, updatedAt: ASKED - 10 * MIN });
    expect(doneByHand(renewRow(), [early], TODAY)?.plan.id).toBe('early');
    // The gym server's refusal is an object with a message, or an Error.
    for (const e of [new Error('NOT_DONE'), { message: 'NOT_DONE', code: 'P0001' }]) {
      expect(closeErrorWords('renew', e)).toBe(PLAN_REQUEST_ASK_WORDS.notClosed);
      expect(closeErrorWords('freeze', e), 'a pause: its mark was saved, so a second tap closes it').toBe(approveErrorWords(e));
    }
    for (const e of [new Error('GONE'), new Error('ALREADY_DECIDED'), new TypeError('Failed to fetch')]) {
      expect(closeErrorWords('renew', e)).toBe(approveErrorWords(e));
    }
  });

  it('front desk staff: 3 states of a pause', () => {
    expect(staffPause(pauseRow(), [plan()])).toBe('owner');
    expect(staffPause(pauseRow(), [plan(given)])).toBe('given');
    expect(staffPause(pauseRow(), [plan(own)])).toBe('open');
  });
});

describe('the money of a request that a hand sale closed (D7)', () => {
  it('a part is paid: what is still due; all or nothing paid: as today', () => {
    const m = makeMembership({ id: 'hand', priceP: 280_000, joiningFeeP: 20_000 });
    const sold = (paidP: number) => soldPlanOf(null, 'hand', [m], paidP ? [makePayment({ membershipId: 'hand', amountP: paidP })] : []);
    expect(sold(200_000)).toEqual({ unpaidP: 100_000, totalP: 300_000, receiptSaved: false });
    expect(renewDoneNote({ kind: 'none' }, sold(200_000))).toBe('₹1,000 is still due: collect it at the desk.');
    expect(renewDoneNote({ kind: 'none' }, sold(300_000))).toBe('This plan is fully paid, so there is nothing to collect.');
    expect(renewDoneNote({ kind: 'none' }, sold(0))).toBeNull();
  });

  const paid = {
    id: 'pr_1', kind: 'renew', memberId: 'mem_1', ref: RID, amountP: 450_000, paidP: 450_000, status: 'paid', testMode: false, provider: 'razorpay',
    providerName: 'Razorpay', paymentId: 'pay_1', method: null, paidAt: null, upiId: null, label: 'Gold 3 months', recorded: false,
  } as unknown as PayRequest;
  const hand = makeMembership({ id: 'hand', memberId: 'mem_1', priceP: 450_000, requestId: 'press-1' });
  const approved = [{ id: RID, membershipId: 'hand' }];

  it('the payment goes to the plan of the approved request, only for the same member', () => {
    expect(renewAsFee(paid, [hand])).toBeNull();
    expect(renewAsFee(paid, [hand], approved)?.ref).toBe('hand');
    expect(renewAsFee(paid, [{ ...hand, memberId: 'mem_2' }], approved)).toBeNull();
    expect(renewAsFee(paid, [hand], [{ id: RID, membershipId: null }])).toBeNull();
    expect(renewAsFee(paid, [hand], [{ id: 'another', membershipId: 'hand' }])).toBeNull();
    // The plan that Approve itself sold comes first, as today.
    const own = { ...hand, id: 'own', requestId: RID };
    expect(renewAsFee(paid, [hand, own], approved)?.ref).toBe('own');
    // It was cancelled, and the desk sold again by hand: the money goes to the plan that is on.
    const off = { ...own, cancelled: true };
    expect(renewAsFee(paid, [off, hand], approved)?.ref).toBe('hand');
    // Cancelled and nothing sold after it: still found by the request row, so the money is listed and never lost.
    expect(renewAsFee(paid, [off], [{ id: RID, membershipId: 'own' }])?.ref).toBe('own');
    expect(renewAsFee(paid, [off])).toBeNull();
  });

  it('the clean-up closed an old request with money waiting: the row is in the list, so nobody is told to give it back', () => {
    // 0182 gives the row decidedAt = now, so owner_plan_requests still lists it (its SQL test: "13old-in-list").
    const money = [paid as unknown as RenewPay];
    const row = renewRow({ createdAt: ASKED - 90 * 24 * HOUR, status: 'approved', decidedAt: ASKED, membershipId: 'hand' });
    expect(takenBackPays(money, [row])).toEqual([]);
    expect(renewAsFee(paid, [hand], [row])?.ref).toBe('hand');
    // Without the row the desk would read "taken back or declined. Give the money back" for a plan that was sold.
    expect(takenBackPays(money, [])).toHaveLength(1);
  });

  it('nothing collected: one receipt; the desk took cash too: listed, never saved', async () => {
    const saved: string[] = [];
    const api: SweepApi = {
      claim: (async (_k: string, id: string) => ({ token: `t-${id}`, request: paid })) as SweepApi['claim'],
      recorded: (async () => paid) as SweepApi['recorded'],
      recheck: (async () => ({ request: null, refunded: false })) as SweepApi['recheck'],
    };
    const sweep = (unpaidP: number) =>
      sweepPaid('k1', [paid], {
        snap: { memberships: [hand], payments: [], enquiries: [] },
        unpaid: () => unpaidP,
        day: TODAY,
        taker: NOBODY,
        save: async (input) => {
          saved.push(`${input.membershipId} ${input.amountP} ${input.requestId}`);
          return { receiptNo: 'R-1' };
        },
        approved,
      }, api);
    expect(await sweep(0)).toMatchObject([{ why: 'MORE_THAN_DUE', r: { ref: 'hand' } }]);
    expect(saved).toEqual([]);
    expect(await sweep(450_000)).toEqual([]);
    expect(saved).toEqual(['hand 450000 pay-pr_1']);
  });
});

describe('joined online, then sold a plan by hand (D8)', () => {
  const sold = makeMembership({ id: 'hand', memberId: 'mem_1', startsOn: TODAY, endsOn: '2027-03-22', createdAt: ASKED + HOUR, requestId: 'press-1' });
  it('finds a plan sold after the join, by the text date of the payment or else the time of the request', () => {
    expect(soldSinceJoin('mem_1', joinSince(new Date(ASKED).toISOString(), 0), [sold], TODAY)?.id).toBe('hand');
    expect(soldSinceJoin('mem_1', joinSince('not a date', ASKED), [sold], TODAY)?.id, 'a bad date: the enquiry').toBe('hand');
    expect(soldSinceJoin('mem_1', joinSince(null, ASKED), [sold], TODAY)?.id).toBe('hand');
    expect(soldSinceJoin('mem_1', joinSince(undefined, NaN), [sold], TODAY), 'no time at all: no question').toBeNull();
    expect(soldSinceJoin('mem_1', ASKED + 3 * HOUR, [sold], TODAY), 'sold before the join').toBeNull();
    expect(soldSinceJoin('mem_2', ASKED, [sold], TODAY)).toBeNull();
  });
  it('never the plan that this very Approve sold', () => {
    const own = { ...sold, requestId: 'pay-pr_9' };
    expect(soldSinceJoin('mem_1', ASKED, [own], TODAY, 'pay-pr_9')).toBeNull();
    expect(soldSinceJoin('mem_1', ASKED, [own], TODAY, 'pay-pr_1')?.id).toBe('hand');
  });
  it('the words', () => {
    expect(SOLD_SINCE_JOIN_ASK).toBe(
      '{name} already has a plan that was sold at the desk: {plan}, until {day}. If you approve, they get one more plan. Do you want one more plan?',
    );
  });
});

describe('a sale made offline that meets another plan (D10)', () => {
  const ours = makeMembership({ id: 'ours', memberId: 'mem_1', planName: 'Gold', startsOn: TODAY, endsOn: '2027-03-22' });
  const theirs = makeMembership({ id: 'theirs', memberId: 'mem_1', planName: 'Silver', startsOn: '2026-12-24', endsOn: '2027-01-23' });
  const item = (over: Partial<OutboxItem> = {}): OutboxItem => ({ id: 'i1', kind: 'sale', at: 1, memberId: 'mem_1', records: [{ k: 'membership', id: 'ours', d: ours }], ...over });
  const server = (memberships: Membership[]): CrmSnapshot => ({ ...emptySnapshot(1, 'Gym'), members: [{ id: 'mem_1', fullName: 'Asha Verma' } as never], memberships });
  const NOTE = 'Asha Verma got two plans for the same days: one from this device without internet, and Silver, until 23 Jan 2027. Open their page and cancel one if it is a mistake.';

  it('is sent as made, and the desk is told', () => {
    const r = replayRecords(item(), server([theirs]));
    expect(r.records.map((x) => x.id)).toEqual(['ours']);
    expect(r.note).toBe(NOTE);
    // It reached the server but the answer was lost: nothing is sent twice, and the desk still hears it.
    expect(replayRecords(item(), server([theirs, ours]))).toEqual({ records: [], note: NOTE });
  });

  it('with its receipt too', () => {
    const pay = makePayment({ id: 'p1', memberId: 'mem_1', membershipId: 'ours', amountP: 1000, receiptNo: '2026-27/D1-0001', offline: true });
    const r = replayRecords(item({ records: [{ k: 'membership', id: 'ours', d: ours }, { k: 'payment', id: 'p1', d: pay }] }), server([theirs]));
    expect(r.records.map((x) => x.id)).toEqual(['ours', 'p1']);
    expect(r.note).toBe(NOTE);
  });

  it('no note for other days, a pack, a cancelled plan, another member, or a payment alone', () => {
    const none = (m: Partial<Membership>) => replayRecords(item(), server([{ ...theirs, ...m }])).note;
    expect(none({ startsOn: '2027-03-23', endsOn: '2027-06-22' })).toBeUndefined();
    expect(none({ startsOn: '2026-11-01', endsOn: '2026-12-22' })).toBeUndefined();
    expect(none({ ptSessions: 12 })).toBeUndefined();
    expect(none({ cancelled: true })).toBeUndefined();
    expect(none({ memberId: 'mem_2' })).toBeUndefined();
    const pack = { ...ours, ptSessions: 12 };
    expect(replayRecords(item({ records: [{ k: 'membership', id: 'ours', d: pack }] }), server([theirs])).note).toBeUndefined();
    expect(replayRecords(item({ kind: 'payment', records: [] }), server([theirs])).note).toBeUndefined();
  });
});

describe('the words (design, table "Words")', () => {
  it('are the agreed ones', () => {
    const plan = { planName: 'Gold 3 months', endsOn: '2027-03-22' };
    expect(renewAskWords('Asha', plan)).toBe('Asha already has a newer plan: Gold 3 months, until 22 Mar 2027. Did this answer the request?');
    expect(pauseAskWords('Asha', 7)).toBe("Asha's plan already got 7 extra days after this request. Was that this pause?");
    expect(pauseAskWords('Asha', 1)).toBe("Asha's plan already got 1 extra day after this request. Was that this pause?");
    expect(addDaysAgainButton(7)).toBe('No, add 7 more days');
    expect(addDaysAgainButton(1)).toBe('No, add 1 more day');
    expect(twoPlansNote('Asha', plan)).toBe(
      'Asha got two plans for the same days: one from this device without internet, and Gold 3 months, until 22 Mar 2027. Open their page and cancel one if it is a mistake.',
    );
    expect(PLAN_REQUEST_ASK_WORDS).toEqual({
      yes: 'Yes, close the request',
      sellAgain: 'No, sell one more plan',
      declineAnyway: 'No, decline it',
      pauseStaff: 'Only the owner can approve a pause.',
      pauseStaffGiven: 'The owner gave extra days for this. Only the owner can close it.',
      answered: 'Someone already answered this request. The list is up to date now.',
      notClosed: 'The request is still open. If the newer plan is the answer, do not press "Approve": it sells one more plan.',
    });
  });
});

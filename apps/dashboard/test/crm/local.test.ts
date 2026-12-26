import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DamagedDataError,
  DuplicatePhoneError,
  FutureSchemaError,
  FutureVisitError,
  InvalidDateError,
  NotFoundError,
  StorageFullError,
  type CrmSnapshot,
  type SellMembershipInput,
} from '../../src/crm/data/adapter';
import {
  emptySnapshot,
  LocalCrmData,
  memoryStore,
  STORAGE_KEY,
  UNREADABLE_KEY,
  unreadableCopy,
  type KeyValueStore,
} from '../../src/crm/data/local';
import { freezesOf, unpaidForMembership } from '../../src/crm/logic/membership';
import { addDays } from '../../src/crm/logic/dates';
import { friendRewardReason } from '../../src/crm/logic/referrals';
import { FAMILY_REASON } from '../../src/crm/logic/selling';
import type { Enquiry, MemberDraft, Membership, PlanDraft } from '../../src/crm/types';
import { makeMembership, openTerm } from './fixtures';

const TODAY = '2026-07-26';

const memberDraft = (over: Partial<MemberDraft> = {}): MemberDraft => ({
  fullName: 'Riya Sharma',
  phone: '+919876543210',
  email: null,
  gender: 'female',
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

const planDraft = (over: Partial<PlanDraft> = {}): PlanDraft => ({
  name: 'Quarterly',
  durationUnit: 'month',
  durationCount: 3,
  priceP: 300_000,
  joiningFeeP: 50_000,
  description: null,
  active: true,
  sortOrder: 1,
  ...over,
});

let store: KeyValueStore;
let db: LocalCrmData;
let clock: number;

beforeEach(() => {
  store = memoryStore();
  clock = 1_000;
  db = new LocalCrmData({ store, now: () => (clock += 1), seed: () => emptySnapshot(0, 'Test Gym') });
});

describe('bootstrapping', () => {
  it('creates an empty gym on first load and persists it', () => {
    return db.load().then((snap) => {
      expect(snap.gym.name).toBe('Test Gym');
      expect(snap.members).toEqual([]);
      expect(snap.plans).toEqual([]);
      expect(store.getItem(STORAGE_KEY)).toBeTruthy();
    });
  });

  it('reloads what a previous session wrote', async () => {
    await db.createMember(memberDraft());
    const second = new LocalCrmData({ store, now: () => clock });
    const snap = await second.load();
    expect(snap.members).toHaveLength(1);
    expect(snap.members[0].fullName).toBe('Riya Sharma');
  });


  it('REFUSES a blob from a newer version instead of destroying it', async () => {
    // The dangerous one. A version mismatch threw nothing, so the corrupt-backup
    // path never ran and a fresh gym was written straight over the real data.
    // Trigger: a stale cached bundle or a rolled-back deploy — every member,
    // payment and receipt gone, unrecoverably.
    const realData = JSON.stringify({
      version: 99,
      snapshot: { gym: { gymId: 'g', name: 'Real Gym' }, members: [{ id: 'm1' }] },
    });
    store.setItem(STORAGE_KEY, realData);

    const db2 = new LocalCrmData({ store, seed: () => emptySnapshot(0, 'Fresh') });
    await expect(db2.load()).rejects.toBeInstanceOf(FutureSchemaError);

    // The original is still exactly where it was.
    expect(store.getItem(STORAGE_KEY)).toBe(realData);
  });

  it('U-A13: an unreadable blob is kept and REFUSED, never quietly replaced by an empty gym', async () => {
    store.setItem(STORAGE_KEY, '{not json');
    let t = 555;
    const db2 = new LocalCrmData({ store, now: () => (t += 1), seed: () => emptySnapshot(0, 'Fresh') });
    const err = await db2.load().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DamagedDataError);
    expect((err as Error).message).toBe('We couldn’t read the gym saved in this browser. Your data is kept.');
    const keptAs = (err as DamagedDataError).keptAs;
    expect(keptAs).toBe(`${STORAGE_KEY}-backup-556`);
    expect(store.getItem(keptAs!)).toBe('{not json');
    expect((err as DamagedDataError).raw).toBe('{not json');
    // The original is untouched, and Settings can find the copy.
    expect(store.getItem(STORAGE_KEY)).toBe('{not json');
    expect(store.getItem(UNREADABLE_KEY)).toBe(keptAs);
    expect(unreadableCopy(store)).toEqual({ key: keptAs, raw: '{not json' });
  });

  it('U-A13: "Try again" reuses the one copy; "Start a new gym" keeps it', async () => {
    const keys = new Map<string, string>();
    const counting: KeyValueStore = {
      getItem: (k) => keys.get(k) ?? null,
      setItem: (k, v) => void keys.set(k, v),
      removeItem: (k) => void keys.delete(k),
    };
    counting.setItem(STORAGE_KEY, '{"version":1,"snapshot":{"gym":');
    let t = 0;
    const db2 = new LocalCrmData({ store: counting, now: () => (t += 1) });
    await expect(db2.load()).rejects.toBeInstanceOf(DamagedDataError);
    await expect(db2.load()).rejects.toBeInstanceOf(DamagedDataError);
    const copies = [...keys.keys()].filter((k) => k.startsWith(`${STORAGE_KEY}-backup-`));
    expect(copies).toHaveLength(1);
    // Start a new gym: the main key gets an empty gym; the copy stays, still offered.
    db2.replaceAll(emptySnapshot(1));
    expect((await db2.load()).members).toEqual([]);
    expect(unreadableCopy(counting)?.raw).toBe('{"version":1,"snapshot":{"gym":');
  });

  it('U-A13: when even the copy cannot be written, the original stays where it is', async () => {
    const full: KeyValueStore = {
      ...store,
      getItem: (k) => store.getItem(k),
      setItem: (k, v) => {
        if (k !== STORAGE_KEY) throw new Error('QuotaExceededError');
        store.setItem(k, v);
      },
      removeItem: (k) => store.removeItem(k),
    };
    store.setItem(STORAGE_KEY, 'garbage');
    const err = await new LocalCrmData({ store: full }).load().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DamagedDataError);
    expect((err as DamagedDataError).keptAs).toBeNull();
    expect(store.getItem(STORAGE_KEY)).toBe('garbage');
  });

  it('tolerates a snapshot missing whole collections', async () => {
    const partial = { gym: emptySnapshot(0).gym } as unknown as CrmSnapshot;
    store.setItem(STORAGE_KEY, JSON.stringify({ version: 1, snapshot: partial }));
    const snap = await new LocalCrmData({ store }).load();
    expect(snap.members).toEqual([]);
    expect(snap.payments).toEqual([]);
    expect(snap.visits).toEqual([]);
  });

  it('hands out a copy, so a caller mutating the result cannot corrupt the store', async () => {
    await db.createMember(memberDraft());
    const snap = await db.load();
    snap.members[0].fullName = 'Tampered';
    snap.members.push(snap.members[0]);

    const fresh = await db.load();
    expect(fresh.members).toHaveLength(1);
    expect(fresh.members[0].fullName).toBe('Riya Sharma');
  });
});

describe('a write that fails', () => {
  /** A store whose `setItem` starts throwing, like a full quota. */
  function brittleStore(): { store: KeyValueStore; fail: () => void; allow: () => void } {
    const inner = memoryStore();
    let failing = false;
    return {
      store: {
        getItem: (k) => inner.getItem(k),
        setItem: (k, v) => {
          if (failing) throw new DOMException('quota', 'QuotaExceededError');
          inner.setItem(k, v);
        },
        removeItem: (k) => inner.removeItem(k),
      },
      fail: () => {
        failing = true;
      },
      allow: () => {
        failing = false;
      },
    };
  }

  it('reports a storage failure rather than pretending it saved', async () => {
    const brittle = brittleStore();
    const adapter = new LocalCrmData({ store: brittle.store, seed: () => emptySnapshot(0) });
    await adapter.load();

    brittle.fail();
    await expect(adapter.createMember(memberDraft())).rejects.toBeInstanceOf(StorageFullError);
  });

  it('does not keep records in memory that were never persisted', async () => {
    const brittle = brittleStore();
    const adapter = new LocalCrmData({ store: brittle.store, seed: () => emptySnapshot(0) });
    await adapter.load();

    brittle.fail();
    await expect(adapter.createMember(memberDraft())).rejects.toThrow();

    brittle.allow();
    const snap = await adapter.load();
    expect(snap.members).toHaveLength(0);
  });

  it('does not duplicate the record when the owner retries', async () => {
    // The failure mode: pushing to the cache BEFORE writing left a phantom row
    // in memory, so the retry added a second one and the next successful write
    // persisted both — one sale, two memberships and two receipts.
    const brittle = brittleStore();
    const adapter = new LocalCrmData({ store: brittle.store, seed: () => emptySnapshot(0) });
    await adapter.load();

    brittle.fail();
    await expect(adapter.createMember(memberDraft())).rejects.toThrow();

    brittle.allow();
    await adapter.createMember(memberDraft());

    const snap = await adapter.load();
    expect(snap.members).toHaveLength(1);
  });

  it('leaves no half-written sale behind', async () => {
    const brittle = brittleStore();
    const adapter = new LocalCrmData({ store: brittle.store, seed: () => emptySnapshot(0) });
    const m = await adapter.createMember(memberDraft());
    const plan = await adapter.createPlan(planDraft());

    brittle.fail();
    await expect(
      adapter.sellMembership({
        memberId: m.id,
        planId: plan.id,
        startsOn: TODAY,
        priceP: 300_000,
        joiningFeeP: 0,
        notes: null,
        collectNowP: 300_000,
        method: 'cash',
        reference: null,
        paidOn: TODAY,
        soldBy: null,
      }),
    ).rejects.toThrow();

    brittle.allow();
    const snap = await adapter.load();
    expect(snap.memberships).toHaveLength(0);
    expect(snap.payments).toHaveLength(0);
  });
});

describe('two tabs on the same computer', () => {
  it('does not erase what the other tab wrote', async () => {
    // A shared front-desk PC with the CRM open twice. Each adapter cached the
    // whole gym and wrote its own cache wholesale, so the second save silently
    // replaced everything the first one had done.
    const tabA = new LocalCrmData({ store, now: () => (clock += 1), seed: () => emptySnapshot(0, 'Shared') });
    const tabB = new LocalCrmData({ store, now: () => (clock += 1) });
    await tabA.load();
    await tabB.load();

    await tabA.createMember(memberDraft({ fullName: 'Added in tab A' }));
    await tabB.createMember(memberDraft({ phone: '+919999999999', fullName: 'Added in tab B' }));

    const names = (await tabA.load()).members.map((m) => m.fullName).sort();
    expect(names).toEqual(['Added in tab A', 'Added in tab B']);
  });

  it('does not mint the same receipt number twice', async () => {
    const tabA = new LocalCrmData({ store, now: () => (clock += 1), seed: () => emptySnapshot(0, 'Shared') });
    const tabB = new LocalCrmData({ store, now: () => (clock += 1) });
    const member = await tabA.createMember(memberDraft());
    const term = await openTerm(tabA, member.id, TODAY);
    await tabB.load();

    const pay = (adapter: LocalCrmData) =>
      adapter.recordPayment({
        memberId: member.id,
        membershipId: term,
        amountP: 100_000,
        method: 'cash',
        paidOn: TODAY,
        reference: null,
        note: null,
        collectedBy: null,
      });

    const first = await pay(tabA);
    const second = await pay(tabB);

    expect(first.receiptNo).toBe('2026-27/0001');
    expect(second.receiptNo).toBe('2026-27/0002');
    expect((await tabA.load()).payments).toHaveLength(2);
  });

  it('sees a duplicate phone number added by the other tab', async () => {
    const tabA = new LocalCrmData({ store, now: () => (clock += 1), seed: () => emptySnapshot(0, 'Shared') });
    const tabB = new LocalCrmData({ store, now: () => (clock += 1) });
    await tabB.load();

    await tabA.createMember(memberDraft());
    await expect(tabB.createMember(memberDraft({ fullName: 'Same number' }))).rejects.toBeInstanceOf(
      DuplicatePhoneError,
    );
  });
});

describe('members', () => {
  it('creates with generated identity fields', async () => {
    const m = await db.createMember(memberDraft());
    expect(m.id).toBeTruthy();
    expect(m.gymId).toBeTruthy();
    expect(m.appUserId).toBeNull();
    expect(m.createdAt).toBeGreaterThan(0);
  });

  it('blocks a second member on the same number', async () => {
    await db.createMember(memberDraft());
    await expect(db.createMember(memberDraft({ fullName: 'Someone Else' }))).rejects.toBeInstanceOf(
      DuplicatePhoneError,
    );
    expect((await db.load()).members).toHaveLength(1);
  });

  it('blocks an edit that would collide with another member', async () => {
    await db.createMember(memberDraft());
    const b = await db.createMember(memberDraft({ phone: '+919999999999', fullName: 'Kabir' }));
    await expect(db.updateMember(b.id, { phone: '+919876543210' })).rejects.toBeInstanceOf(
      DuplicatePhoneError,
    );
  });

  it('lets a member keep their own number while editing other fields', async () => {
    const m = await db.createMember(memberDraft());
    const updated = await db.updateMember(m.id, { phone: m.phone, fullName: 'Riya S' });
    expect(updated.fullName).toBe('Riya S');
    expect(updated.updatedAt).toBeGreaterThan(m.updatedAt);
  });

  it('archives without destroying the record', async () => {
    const m = await db.createMember(memberDraft());
    await db.setMemberArchived(m.id, true);
    const snap = await db.load();
    expect(snap.members).toHaveLength(1);
    expect(snap.members[0].archived).toBe(true);
  });

  it('reports a missing member by name', async () => {
    await expect(db.updateMember('nope', { fullName: 'X' })).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('selling a membership', () => {
  it('computes the end date from the plan and snapshots name and list price', async () => {
    const m = await db.createMember(memberDraft());
    const plan = await db.createPlan(planDraft());

    const { membership } = await db.sellMembership({
      memberId: m.id,
      planId: plan.id,
      startsOn: TODAY,
      priceP: 280_000, // negotiated below list
      joiningFeeP: 50_000,
      discountReason: 'Regular member', // R-893: a discount needs a reason
      notes: null,
      collectNowP: 0,
      method: 'cash',
      reference: null,
      paidOn: TODAY,
      soldBy: null,
    });

    expect(membership.endsOn).toBe('2026-10-25'); // 3 months, inclusive end
    expect(membership.planName).toBe('Quarterly');
    expect(membership.listPriceP).toBe(300_000);
    expect(membership.priceP).toBe(280_000);
  });

  describe('F314: the family discount', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-07-26T12:00:00+05:30'));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    /** Meena buys; Ravi and Sita are on the list. */
    async function family() {
      const meena = await db.createMember(memberDraft({ fullName: 'Meena Kumar', phone: '+919800000001' }));
      const ravi = await db.createMember(memberDraft({ fullName: 'Ravi Kumar', phone: '+919800000002' }));
      const sita = await db.createMember(memberDraft({ fullName: 'Sita Rao', phone: '+919800000003' }));
      const plan = await db.createPlan(planDraft());
      const sell = (over: Partial<SellMembershipInput> = {}) =>
        db.sellMembership({
          memberId: meena.id,
          planId: plan.id,
          startsOn: TODAY,
          priceP: 270_000,
          joiningFeeP: 50_000,
          discountReason: FAMILY_REASON,
          familyWith: ravi.id,
          notes: null,
          collectNowP: 0,
          method: 'cash',
          reference: null,
          paidOn: TODAY,
          soldBy: null,
          ...over,
        });
      return { meena, ravi, sita, sell };
    }

    it('a sale with a discount keeps who it was for, by id; nothing is written on that person', async () => {
      const { ravi, sell } = await family();
      const before = (await db.load()).members;
      const { membership } = await sell();
      expect(membership).toMatchObject({ familyWith: ravi.id, discountReason: 'Family discount', priceP: 270_000, joiningFeeP: 50_000 });
      const snap = await db.load();
      expect(snap.memberships).toEqual([membership]);
      expect(snap.members).toEqual(before);
    });

    it('without a discount, with the buyer herself, or with nobody, no family member is saved', async () => {
      const { meena, sell } = await family();
      expect((await sell({ priceP: 300_000, discountReason: null })).membership).not.toHaveProperty('familyWith');
      expect((await sell({ familyWith: meena.id })).membership).not.toHaveProperty('familyWith');
      expect((await sell({ familyWith: null })).membership).not.toHaveProperty('familyWith');
    });

    it('the same press twice gives the saved plan back; with another person it says it is already saved', async () => {
      const { ravi, sita, sell } = await family();
      const first = await sell({ requestId: 'press-1' });
      expect((await sell({ requestId: 'press-1' })).membership.id).toBe(first.membership.id);
      await expect(sell({ requestId: 'press-1', familyWith: sita.id })).rejects.toThrow(/Your earlier entry was saved just now/);
      await expect(sell({ requestId: 'press-1', familyWith: null })).rejects.toThrow(/Your earlier entry was saved just now/);
      expect((await db.load()).memberships.map((m) => m.familyWith)).toEqual([ravi.id]);
    });

    it('the setting is still there after a reload', async () => {
      await db.updateGym({ familyDiscount: { percent: 10 } });
      const again = new LocalCrmData({ store, now: () => clock });
      expect((await again.load()).gym.familyDiscount).toEqual({ percent: 10 });
    });
  });

  it('keeps the snapshot when the plan is later renamed or repriced', async () => {
    const m = await db.createMember(memberDraft());
    const plan = await db.createPlan(planDraft());
    const { membership } = await db.sellMembership({
      memberId: m.id,
      planId: plan.id,
      startsOn: TODAY,
      priceP: 300_000,
      joiningFeeP: 0,
      notes: null,
      collectNowP: 300_000,
      method: 'upi',
      reference: null,
      paidOn: TODAY,
      soldBy: null,
    });

    await db.updatePlan(plan.id, { name: 'Quarterly (2027)', priceP: 400_000 });

    const stored = (await db.load()).memberships.find((x) => x.id === membership.id);
    // A receipt printed today must not change because prices went up tomorrow.
    expect(stored?.planName).toBe('Quarterly');
    expect(stored?.priceP).toBe(300_000);
    expect(stored?.listPriceP).toBe(300_000);
  });

  it('writes the sale and its receipt together', async () => {
    const m = await db.createMember(memberDraft());
    const plan = await db.createPlan(planDraft());
    const { membership, payment } = await db.sellMembership({
      memberId: m.id,
      planId: plan.id,
      startsOn: TODAY,
      priceP: 300_000,
      joiningFeeP: 50_000,
      notes: null,
      collectNowP: 200_000,
      method: 'cash',
      reference: null,
      paidOn: TODAY,
      soldBy: null,
    });

    expect(payment).not.toBeNull();
    expect(payment?.membershipId).toBe(membership.id);
    expect(payment?.receiptNo).toBe('2026-27/0001');
    const snap = await db.load();
    expect(unpaidForMembership(membership, snap.payments)).toBe(150_000);
  });

  it('creates no receipt when nothing was collected, leaving the full amount due', async () => {
    const m = await db.createMember(memberDraft());
    const plan = await db.createPlan(planDraft());
    const { membership, payment } = await db.sellMembership({
      memberId: m.id,
      planId: plan.id,
      startsOn: TODAY,
      priceP: 300_000,
      joiningFeeP: 0,
      notes: null,
      collectNowP: 0,
      method: 'cash',
      reference: null,
      paidOn: TODAY,
      soldBy: null,
    });

    expect(payment).toBeNull();
    const snap = await db.load();
    expect(snap.payments).toHaveLength(0);
    expect(unpaidForMembership(membership, snap.payments)).toBe(300_000);
  });

  it('refuses to sell to a member or plan that does not exist', async () => {
    const plan = await db.createPlan(planDraft());
    const base = {
      planId: plan.id,
      startsOn: TODAY,
      priceP: 1,
      joiningFeeP: 0,
      notes: null,
      collectNowP: 0,
      method: 'cash' as const,
      reference: null,
      paidOn: TODAY,
      soldBy: null,
    };
    await expect(db.sellMembership({ ...base, memberId: 'ghost' })).rejects.toBeInstanceOf(NotFoundError);

    const m = await db.createMember(memberDraft());
    await expect(
      db.sellMembership({ ...base, memberId: m.id, planId: 'ghost' }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect((await db.load()).memberships).toHaveLength(0);
  });

  it('cancels without deleting, recording the reason', async () => {
    const m = await db.createMember(memberDraft());
    const plan = await db.createPlan(planDraft());
    const { membership } = await db.sellMembership({
      memberId: m.id,
      planId: plan.id,
      startsOn: TODAY,
      priceP: 300_000,
      joiningFeeP: 0,
      notes: null,
      collectNowP: 0,
      method: 'cash',
      reference: null,
      paidOn: TODAY,
      soldBy: null,
    });

    const cancelled = await db.cancelMembership(membership.id, 'moved city');
    expect(cancelled.cancelled).toBe(true);
    expect(cancelled.notes).toContain('moved city');
    expect((await db.load()).memberships).toHaveLength(1);
  });

  it('can undo a cancellation', async () => {
    // Cancelling drops a term out of cover, out of dues and out of the
    // joining-fee guard. A misclick on that must not be permanent.
    const m = await db.createMember(memberDraft());
    const plan = await db.createPlan(planDraft());
    const { membership } = await db.sellMembership({
      memberId: m.id,
      planId: plan.id,
      startsOn: TODAY,
      priceP: 300_000,
      joiningFeeP: 0,
      notes: null,
      collectNowP: 0,
      method: 'cash',
      reference: null,
      paidOn: TODAY,
      soldBy: null,
    });

    await db.cancelMembership(membership.id, 'misclick');
    const restored = await db.uncancelMembership(membership.id);
    expect(restored.cancelled).toBe(false);
    expect(restored.notes).toContain('Cancellation reversed');
  });
});

describe('payments', () => {
  it('issues sequential receipt numbers across separate payments', async () => {
    const m = await db.createMember(memberDraft());
    const term = await openTerm(db, m.id, TODAY);
    const first = await db.recordPayment({
      memberId: m.id,
      membershipId: term,
      amountP: 50_000,
      method: 'cash',
      paidOn: TODAY,
      reference: null,
      note: null,
      collectedBy: null,
    });
    const second = await db.recordPayment({
      memberId: m.id,
      membershipId: term,
      amountP: 50_000,
      method: 'upi',
      paidOn: TODAY,
      reference: 'UPI123',
      note: null,
      collectedBy: null,
    });
    expect(first.receiptNo).toBe('2026-27/0001');
    expect(second.receiptNo).toBe('2026-27/0002');
  });

  it('voids rather than deletes, and the number is not reissued', async () => {
    const m = await db.createMember(memberDraft());
    const term = await openTerm(db, m.id, TODAY);
    const p = await db.recordPayment({
      memberId: m.id,
      membershipId: term,
      amountP: 50_000,
      method: 'cash',
      paidOn: TODAY,
      reference: null,
      note: null,
      collectedBy: null,
    });
    await db.voidPayment(p.id, 'entered twice');

    const snap = await db.load();
    expect(snap.payments).toHaveLength(1);
    expect(snap.payments[0].voided).toBe(true);
    expect(snap.payments[0].voidReason).toBe('entered twice');

    const next = await db.recordPayment({
      memberId: m.id,
      membershipId: term,
      amountP: 10_000,
      method: 'cash',
      paidOn: TODAY,
      reference: null,
      note: null,
      collectedBy: null,
    });
    expect(next.receiptNo).toBe('2026-27/0002');
  });

  it('refuses a payment against a member or membership that does not exist', async () => {
    const base = {
      membershipId: null,
      amountP: 1,
      method: 'cash' as const,
      paidOn: TODAY,
      reference: null,
      note: null,
      collectedBy: null,
    };
    await expect(db.recordPayment({ ...base, memberId: 'ghost' })).rejects.toBeInstanceOf(NotFoundError);

    const m = await db.createMember(memberDraft());
    await expect(
      db.recordPayment({ ...base, memberId: m.id, membershipId: 'ghost' }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('check-in', () => {
  it('records one visit per member per day, however many times they scan', async () => {
    const m = await db.createMember(memberDraft());
    const first = await db.checkIn(m.id, TODAY, 'desk', TODAY);
    const again = await db.checkIn(m.id, TODAY, 'app', TODAY);

    expect(again.id).toBe(first.id);
    expect((await db.load()).visits).toHaveLength(1);
  });

  // F221 (D4): the same person and day, but the visit was saved by the member's app at the gym's spot.
  const byLocation = async () => {
    const m = await db.createMember(memberDraft());
    const v = await db.checkIn(m.id, TODAY, 'app', TODAY);
    const id = `${m.id}:near:${TODAY}`;
    const doc = JSON.parse(store.getItem(STORAGE_KEY)!) as { snapshot: CrmSnapshot };
    doc.snapshot.visits = [{ ...v, id, checkedInAt: 7_000, how: 'near' }];
    store.setItem(STORAGE_KEY, JSON.stringify(doc));
    db = new LocalCrmData({ store, now: () => 9_000 });
    return { m, id };
  };

  it("F221: the desk takes a visit by location over: one visit, the desk's, with its first time", async () => {
    const { m, id } = await byLocation();
    expect((await db.load()).visits[0].how).toBe('near');
    const taken = await db.checkIn(m.id, TODAY, 'desk', TODAY);
    expect(taken).toMatchObject({ id, source: 'desk', checkedInAt: 7_000 });
    expect('how' in taken).toBe(false);
    expect((await db.load()).visits).toEqual([taken]);
    // The desk taps twice: the same visit again.
    expect(await db.checkIn(m.id, TODAY, 'desk', TODAY)).toEqual(taken);
    expect((await db.load()).visits).toEqual([taken]);
  });

  it("F221: a visit that did not come by location stays as it was, with its own way in", async () => {
    const m = await db.createMember(memberDraft());
    const scanned = await db.checkIn(m.id, TODAY, 'app', TODAY);
    expect(await db.checkIn(m.id, TODAY, 'desk', TODAY)).toEqual(scanned);
    expect((await db.load()).visits).toEqual([scanned]);
  });

  it('records separate days separately', async () => {
    const m = await db.createMember(memberDraft());
    await db.checkIn(m.id, '2026-07-25', 'desk', TODAY);
    await db.checkIn(m.id, '2026-07-26', 'desk', TODAY);
    expect((await db.load()).visits).toHaveLength(2);
  });

  it('refuses a check-in for someone who is not on the roster', async () => {
    await expect(db.checkIn('ghost', TODAY, 'desk', TODAY)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('accepts a back-dated visit — a desk PC that was down still has to be caught up', async () => {
    const m = await db.createMember(memberDraft());
    const visit = await db.checkIn(m.id, '2026-07-20', 'desk', TODAY);
    expect(visit.visitedOn).toBe('2026-07-20');
    expect((await db.load()).visits).toHaveLength(1);
  });

  it('refuses a visit dated in the future, and writes nothing', async () => {
    const m = await db.createMember(memberDraft());
    await expect(db.checkIn(m.id, '2026-07-27', 'desk', TODAY)).rejects.toBeInstanceOf(
      FutureVisitError,
    );
    expect((await db.load()).visits).toHaveLength(0);
  });

  it('refuses a visit date that is not a real day', async () => {
    const m = await db.createMember(memberDraft());
    // A `type="date"` field hands over '' while it is being typed, and year 0002
    // without complaint. Both used to reach storage.
    await expect(db.checkIn(m.id, '', 'desk', TODAY)).rejects.toBeInstanceOf(InvalidDateError);
    await expect(db.checkIn(m.id, '2026-02-30', 'desk', TODAY)).rejects.toBeInstanceOf(
      InvalidDateError,
    );
    await expect(db.checkIn(m.id, '0002-01-01', 'desk', TODAY)).rejects.toBeInstanceOf(
      InvalidDateError,
    );
    expect((await db.load()).visits).toHaveLength(0);
  });
});

describe('undo a check-in', () => {
  it('removes only that member on only that day', async () => {
    const a = await db.createMember(memberDraft());
    const b = await db.createMember(memberDraft({ phone: '+919876500011' }));
    await db.checkIn(a.id, '2026-07-25', 'desk', TODAY);
    await db.checkIn(a.id, TODAY, 'desk', TODAY);
    await db.checkIn(b.id, TODAY, 'desk', TODAY);

    await db.undoCheckIn(a.id, TODAY);

    const visits = (await db.load()).visits;
    // Filtering on one key instead of two would take out either A's whole history
    // or everybody's attendance for the day, from what the desk thinks is one undo.
    expect(visits).toHaveLength(2);
    expect(visits.some((v) => v.memberId === a.id && v.visitedOn === '2026-07-25')).toBe(true);
    expect(visits.some((v) => v.memberId === b.id && v.visitedOn === TODAY)).toBe(true);
    expect(visits.some((v) => v.memberId === a.id && v.visitedOn === TODAY)).toBe(false);
  });

  it('is a silent no-op when there was no such visit, so a double-tap cannot fail', async () => {
    const m = await db.createMember(memberDraft());
    await db.checkIn(m.id, TODAY, 'desk', TODAY);
    await db.undoCheckIn(m.id, TODAY);
    await expect(db.undoCheckIn(m.id, TODAY)).resolves.toBeUndefined();
    expect((await db.load()).visits).toHaveLength(0);
  });

  it('refuses a date that is not a real day', async () => {
    const m = await db.createMember(memberDraft());
    await expect(db.undoCheckIn(m.id, '2026-13-01')).rejects.toBeInstanceOf(InvalidDateError);
  });

  it('survives a reload — the removal is persisted, not just dropped from memory', async () => {
    const m = await db.createMember(memberDraft());
    await db.checkIn(m.id, TODAY, 'desk', TODAY);
    await db.undoCheckIn(m.id, TODAY);

    const reopened = new LocalCrmData({ store, now: () => 1 });
    expect((await reopened.load()).visits).toHaveLength(0);
  });
});

describe('a date the browser hands over half-finished never reaches storage', () => {
  const sell = async (over: { startsOn?: string; paidOn?: string; collectNowP?: number } = {}) => {
    const member = await db.createMember(memberDraft());
    const plan = await db.createPlan(planDraft());
    return db.sellMembership({
      memberId: member.id,
      planId: plan.id,
      startsOn: over.startsOn ?? TODAY,
      priceP: 300_000,
      joiningFeeP: 0,
      notes: null,
      collectNowP: over.collectNowP ?? 300_000,
      method: 'cash',
      reference: null,
      paidOn: over.paidOn ?? TODAY,
      soldBy: null,
    });
  };

  it('refuses an empty payment date instead of throwing inside the receipt maths', async () => {
    await expect(sell({ paidOn: '' })).rejects.toThrow(InvalidDateError);
  });

  it('refuses a mistyped year that would mint an unreadable receipt number', async () => {
    // `0002-01-01` is a real calendar day and passes "not in the future", so
    // nothing else stopped it. Its receipt number could not be parsed back, and
    // the next receipt reused it.
    await expect(sell({ paidOn: '0002-01-01' })).rejects.toThrow(InvalidDateError);
  });

  it('refuses a nonsense start date', async () => {
    await expect(sell({ startsOn: '2026-02-30' })).rejects.toThrow(InvalidDateError);
  });

  it('writes nothing at all when it refuses', async () => {
    await expect(sell({ paidOn: '' })).rejects.toThrow(InvalidDateError);
    const snap = await db.load();
    expect(snap.memberships).toEqual([]);
    expect(snap.payments).toEqual([]);
  });

  it('refuses a bad date on a later collection too', async () => {
    const { membership } = await sell({ collectNowP: 0 });
    await expect(
      db.recordPayment({
        memberId: membership.memberId,
        membershipId: membership.id,
        amountP: 100_000,
        method: 'cash',
        paidOn: 'not-a-date',
        reference: null,
        note: null,
        collectedBy: null,
      }),
    ).rejects.toThrow(InvalidDateError);
  });

  it('still accepts an ordinary back-dated payment', async () => {
    const { payment } = await sell({ paidOn: '2026-07-01' });
    expect(payment?.paidOn).toBe('2026-07-01');
  });
});

describe('the gym’s GST registration is snapshotted onto every receipt', () => {
  const sellTo = async () => {
    const member = await db.createMember(memberDraft());
    const plan = await db.createPlan(planDraft());
    return db.sellMembership({
      memberId: member.id,
      planId: plan.id,
      startsOn: TODAY,
      priceP: 300_000,
      joiningFeeP: 0,
      notes: null,
      collectNowP: 150_000,
      method: 'cash',
      reference: null,
      paidOn: TODAY,
      soldBy: null,
    });
  };

  it('records null while the gym is not registered', async () => {
    const { payment } = await sellTo();
    expect(payment?.gstinAtSale).toBeNull();
  });

  it('records the GSTIN the gym held at the moment of sale', async () => {
    await db.updateGym({ gstin: '27AAPFU0939F1ZV' });
    const { payment } = await sellTo();
    expect(payment?.gstinAtSale).toBe('27AAPFU0939F1ZV');
  });

  it('does not rewrite an existing receipt when the gym registers later', async () => {
    const { payment } = await sellTo();
    await db.updateGym({ gstin: '27AAPFU0939F1ZV' });

    const snap = await db.load();
    const stored = snap.payments.find((p) => p.id === payment?.id);
    expect(stored?.gstinAtSale).toBeNull();
  });

  it('snapshots on a later collection as well as at the point of sale', async () => {
    const { membership } = await sellTo();
    await db.updateGym({ gstin: '27AAPFU0939F1ZV' });

    const second = await db.recordPayment({
      memberId: membership.memberId,
      membershipId: membership.id,
      amountP: 150_000,
      method: 'upi',
      paidOn: TODAY,
      reference: null,
      note: null,
      collectedBy: null,
    });
    expect(second.gstinAtSale).toBe('27AAPFU0939F1ZV');
  });
});

describe('Freeze / extra days', () => {
  const sellFrom = async (memberId: string, planId: string, startsOn: string) =>
    (
      await db.sellMembership({
        memberId,
        planId,
        startsOn,
        priceP: 300_000,
        joiningFeeP: 0,
        notes: null,
        collectNowP: 0,
        method: 'cash',
        reference: null,
        paidOn: TODAY,
        soldBy: null,
      })
    ).membership;

  it('moves the end date and records why in the plan notes', async () => {
    const m = await db.createMember(memberDraft());
    const plan = await db.createPlan(planDraft());
    const term = await sellFrom(m.id, plan.id, TODAY);
    const extended = await db.extendMembership(term.id, 15, 'Freeze - medical');
    expect(extended.endsOn).toBe('2026-11-09');
    expect(extended.notes).toBe('+15 days (Freeze - medical): 2026-10-25 -> 2026-11-09');
  });

  it('refuses a cancelled plan', async () => {
    const m = await db.createMember(memberDraft());
    const plan = await db.createPlan(planDraft());
    const term = await sellFrom(m.id, plan.id, TODAY);
    await db.cancelMembership(term.id, null);
    await expect(db.extendMembership(term.id, 10, 'Freeze')).rejects.toThrow(/cancelled/);
    expect((await db.load()).memberships[0].endsOn).toBe('2026-10-25');
  });

  it('refuses an earlier plan when a later one is queued, but not when the later one is cancelled', async () => {
    const m = await db.createMember(memberDraft());
    const plan = await db.createPlan(planDraft());
    const first = await sellFrom(m.id, plan.id, TODAY);
    const renewal = await sellFrom(m.id, plan.id, '2026-10-26');
    await expect(db.extendMembership(first.id, 10, 'Freeze')).rejects.toThrow(/later plan/);
    // The plan that ends last takes the days.
    expect((await db.extendMembership(renewal.id, 10, 'Freeze')).endsOn).toBe('2027-02-04');
    // With the renewal cancelled, the first plan is the one that ends last again.
    await db.cancelMembership(renewal.id, null);
    expect((await db.extendMembership(first.id, 5, 'Freeze')).endsOn).toBe('2026-10-30');
  });

  it('another member\'s later plan does not block this one', async () => {
    const a = await db.createMember(memberDraft());
    const b = await db.createMember(memberDraft({ fullName: 'Aman Gupta', phone: '+919811112222' }));
    const plan = await db.createPlan(planDraft());
    const mine = await sellFrom(a.id, plan.id, TODAY);
    await sellFrom(b.id, plan.id, '2026-12-01');
    expect((await db.extendMembership(mine.id, 3, 'Extra')).endsOn).toBe('2026-10-28');
  });

  // R-1207 (D18): the thank-you for one friend is given one time, also when two desks tap.
  describe('the thank-you for a friend', () => {
    const friend = (id: string, over: Partial<Enquiry> = {}): Enquiry =>
      ({
        id,
        gymId: 'g',
        name: 'Ravi Kumar',
        phone: '+919876505611',
        interest: null,
        followUpOn: TODAY,
        status: 'joined',
        memberId: null,
        source: 'friend',
        referral: { by: 'Asha Rao', memberId: 'm-asha' },
        createdAt: 1,
        updatedAt: 1,
        ...over,
      }) as Enquiry;
    const gymWith = (enquiries: Enquiry[]) =>
      new LocalCrmData({
        store: memoryStore(),
        now: () => 1_000,
        today: () => TODAY,
        seed: () => ({ ...emptySnapshot(0, 'Test Gym'), enquiries, memberships: [makeMembership({ id: 'ms', memberId: 'm-asha', endsOn: '2026-12-01', notes: null })] }),
      });
    const ONE = friendRewardReason('Ravi Kumar', 'friend-a1b2c3');
    const TWO = friendRewardReason('Ravi Kumar', 'friend-d4e5f6');
    const answer = (days: number) => ({ by: 'Asha Rao', memberId: 'm-asha', rewardGiven: { days, membershipId: 'ms', on: TODAY } });

    it('one friend two times: the days are added once', async () => {
      const gym = gymWith([friend('friend-a1b2c3')]);
      expect((await gym.extendMembership('ms', 7, ONE)).endsOn).toBe('2026-12-08');
      const again = await gym.extendMembership('ms', 7, ONE);
      expect(again.endsOn).toBe('2026-12-08');
      expect(again.notes?.split('\n')).toHaveLength(1);
    });

    it('two friends with one name: each counts', async () => {
      const gym = gymWith([friend('friend-a1b2c3'), friend('friend-d4e5f6')]);
      await gym.extendMembership('ms', 7, ONE);
      expect((await gym.extendMembership('ms', 7, TWO)).endsOn).toBe('2026-12-15');
    });

    it('another desk said "Yes, it is done": no day is added', async () => {
      const gym = gymWith([friend('friend-a1b2c3', { referral: answer(3) })]);
      expect((await gym.extendMembership('ms', 7, ONE)).endsOn).toBe('2026-12-01');
    });

    it('two gifts of 7 days are two gifts', async () => {
      const gym = gymWith([friend('friend-a1b2c3')]);
      await gym.extendMembership('ms', 7, 'Gift - extra days');
      expect((await gym.extendMembership('ms', 7, 'Gift - extra days')).endsOn).toBe('2026-12-15');
    });

    it('the first answer on the enquiry stays', async () => {
      const gym = gymWith([friend('friend-a1b2c3')]);
      await gym.updateEnquiry('friend-a1b2c3', { referral: answer(3) });
      expect((await gym.updateEnquiry('friend-a1b2c3', { referral: answer(7) })).referral?.rewardGiven?.days).toBe(3);
    });
  });

  // R-1201 (D1): each freeze keeps its own days, so "who stopped coming" knows when it runs.
  describe('the list of freezes', () => {
    const GIVEN = Date.parse('2026-07-26T12:00:00+05:30');
    const PAUSE = { from: '2026-08-07', to: '2026-08-16' };
    const REQUEST = '1a2b3c4d-0000-4000-8000-000000000001';
    let at = GIVEN;
    const gymWith = (over: Partial<Membership> = {}) => {
      at = GIVEN;
      return new LocalCrmData({
        store: memoryStore(),
        now: () => at,
        today: () => TODAY,
        seed: () => ({ ...emptySnapshot(0, 'Test Gym'), memberships: [makeMembership({ id: 'ms', endsOn: '2026-12-31', ...over })] }),
      });
    };
    const hand = (given: number, days: number) => ({ at: given, from: TODAY, to: addDays(TODAY, days), app: false });

    it('a freeze and free words are kept; a gift and a reward are not', async () => {
      expect((await gymWith().extendMembership('ms', 15, 'Freeze - medical')).freezes).toEqual([hand(GIVEN, 15)]);
      expect((await gymWith().extendMembership('ms', 5, 'was ill')).freezes).toEqual([hand(GIVEN, 5)]);
      expect(await gymWith().extendMembership('ms', 5, 'Gift - extra days')).not.toHaveProperty('freezes');
      expect(await gymWith().extendMembership('ms', 5, 'Reward - Bring a friend: Kabir Shah')).not.toHaveProperty('freezes');
    });

    it('a training pack gets them too', async () => {
      expect((await gymWith({ ptSessions: 12 }).extendMembership('ms', 7, 'Freeze - travel')).freezes).toEqual([hand(GIVEN, 7)]);
    });

    it('two freezes and then a gift: each freeze keeps its days', async () => {
      const gym = gymWith();
      await gym.extendMembership('ms', 7, 'Freeze - travel');
      at = GIVEN + 1;
      await gym.extendMembership('ms', 9, 'Freeze - medical');
      at = GIVEN + 2;
      const after = await gym.extendMembership('ms', 3, 'Gift - extra days');
      expect(after.freezes).toEqual([hand(GIVEN, 7), hand(GIVEN + 1, 9)]);
      expect((await gym.load()).memberships[0]?.freezes).toEqual(after.freezes);
    });

    it('11 freezes: the newest 10 are kept', async () => {
      const gym = gymWith();
      for (let i = 0; i < 11; i += 1) {
        at = GIVEN + i;
        await gym.extendMembership('ms', 1, 'Freeze - travel');
      }
      const kept = (await gym.load()).memberships[0]?.freezes ?? [];
      expect(kept.map((f) => f.at)).toEqual(Array.from({ length: 10 }, (_, i) => GIVEN + 1 + i));
    });

    it('a pause from the app has its own days; the same mark twice adds nothing', async () => {
      const gym = gymWith();
      const reason = 'Freeze - asked in the app (app #1a2b3c4d)';
      const first = await gym.extendMembership('ms', 10, reason, PAUSE);
      expect(first.freezes).toEqual([{ at: GIVEN, ...PAUSE, app: true }]);
      at = GIVEN + 1;
      const second = await gym.extendMembership('ms', 10, reason, PAUSE);
      expect(second.freezes).toEqual(first.freezes);
      expect(second.endsOn).toBe(first.endsOn);
    });

    it('a freeze that stands only in extraDaysAt moves into the list at the next freeze or gift', async () => {
      const old = { extraDaysAt: GIVEN - 1, extraDays: 15, notes: '+15 days (Freeze - medical): 2026-12-16 -> 2026-12-31' };
      expect((await gymWith(old).extendMembership('ms', 7, 'Freeze - travel')).freezes).toEqual([hand(GIVEN - 1, 15), hand(GIVEN, 7)]);
      expect((await gymWith(old).extendMembership('ms', 7, 'Gift - extra days')).freezes).toEqual([hand(GIVEN - 1, 15)]);
      // An old open tab gave days after the list was there.
      const earlier = { at: GIVEN - 9, from: '2026-07-01', to: '2026-07-08', app: false };
      expect((await gymWith({ ...old, freezes: [earlier] }).extendMembership('ms', 7, 'Gift - extra days')).freezes).toEqual([earlier, hand(GIVEN - 1, 15)]);
    });

    it('"Yes, close the request": the days of the request take the place of the days given by hand', async () => {
      const gym = gymWith();
      await gym.extendMembership('ms', 5, 'Freeze - travel');
      at = GIVEN + 1;
      await gym.extendMembership('ms', 10, 'Freeze - medical');
      at = GIVEN + 2;
      const own = { at: GIVEN + 2, ...PAUSE, app: true };
      expect((await gym.markPauseByHand('ms', REQUEST, PAUSE)).freezes).toEqual([hand(GIVEN, 5), own]);
      at = GIVEN + 3;
      expect((await gym.markPauseByHand('ms', REQUEST, PAUSE)).freezes, 'a second tap').toEqual([hand(GIVEN, 5), own]);
    });

    it('"Yes, close the request" on a desk whose clock is 1 minute slow: the replaced freeze does not come back', async () => {
      const gym = gymWith();
      await gym.extendMembership('ms', 10, 'Freeze - medical');
      at = GIVEN - 60_000;
      const closed = await gym.markPauseByHand('ms', REQUEST, PAUSE);
      expect(closed.freezes).toEqual([{ at: GIVEN, ...PAUSE, app: true }]);
      expect(freezesOf(closed)).toEqual(closed.freezes);
    });

    it('"Yes, close the request" with no freeze by hand to replace adds it; without days nothing changes', async () => {
      expect((await gymWith().markPauseByHand('ms', REQUEST, PAUSE)).freezes).toEqual([{ at: GIVEN, ...PAUSE, app: true }]);
      expect(await gymWith().markPauseByHand('ms', REQUEST)).not.toHaveProperty('freezes');
    });
  });
});
describe('createMembers (import: one write)', () => {
  it('saves every member in ONE write, in order', async () => {
    await db.load();
    let writes = 0;
    const counted: KeyValueStore = {
      getItem: (k) => store.getItem(k),
      setItem: (k, v) => {
        writes += 1;
        store.setItem(k, v);
      },
      removeItem: (k) => store.removeItem(k),
    };
    const bulk = new LocalCrmData({ store: counted, now: () => (clock += 1) });
    const made = await bulk.createMembers([
      memberDraft(),
      memberDraft({ fullName: 'Aman Gupta', phone: '+919811112222', batch: '  Morning   6-8 ' }),
    ]);
    expect(writes).toBe(1);
    expect(made.map((m) => m.fullName)).toEqual(['Riya Sharma', 'Aman Gupta']);
    expect(made[1]!.batch).toBe('Morning 6-8');
    expect(made[1]!.createdAt).toBeGreaterThan(made[0]!.createdAt);
    expect((await db.load()).members).toHaveLength(2);
    expect(await bulk.createMembers([])).toEqual([]);
  });

  it('a mobile already in the gym refuses the whole list and saves none of it', async () => {
    const riya = await db.createMember(memberDraft());
    const err = await db
      .createMembers([memberDraft({ fullName: 'New', phone: '+919811112222' }), memberDraft({ fullName: 'Riya again' })])
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DuplicatePhoneError);
    expect((err as DuplicatePhoneError).existing.id).toBe(riya.id);
    expect((await db.load()).members).toHaveLength(1);
  });

  it('the same mobile twice in one list is caught too', async () => {
    await expect(
      db.createMembers([memberDraft(), memberDraft({ fullName: 'Twin' })]),
    ).rejects.toBeInstanceOf(DuplicatePhoneError);
    expect((await db.load()).members).toHaveLength(0);
  });
});

describe('PT sessions (markPtSession / undoPtSession)', () => {
  const DAY = '2026-10-15';
  const sale = (memberId: string, planId: string, startsOn: string, priceP = 600_000) =>
    db.sellMembership({
      memberId,
      planId,
      startsOn,
      priceP,
      joiningFeeP: 0,
      // R-893: a price below the plan's is a discount and needs a reason (these tests are about dates only).
      discountReason: 'Other',
      notes: null,
      collectNowP: 0,
      method: 'cash',
      reference: null,
      paidOn: DAY,
      soldBy: null,
    });
  const sellPt = async (sessions = 3) => {
    const m = await db.createMember(memberDraft());
    const pt = await db.createPlan(planDraft({ name: 'PT', durationCount: 1, ptSessions: sessions, trainer: '  Rohit  ' }));
    const { membership } = await sale(m.id, pt.id, '2026-10-01');
    return { m, pt, membership };
  };

  it('snapshots the PT plan onto the sale, and a gym plan gets no PT fields at all', async () => {
    const { pt, membership } = await sellPt(12);
    expect(pt.trainer).toBe('Rohit');
    expect(membership.ptSessions).toBe(12);
    expect(membership.trainer).toBe('Rohit');
    expect(membership.ptLog).toEqual([]);
    // Editing the plan later does not touch the pack already sold.
    await db.updatePlan(pt.id, { ptSessions: 20, trainer: 'Amit' });
    const again = (await db.load()).memberships.find((x) => x.id === membership.id)!;
    expect(again.ptSessions).toBe(12);
    expect(again.trainer).toBe('Rohit');

    const other = await db.createMember(memberDraft({ fullName: 'Aman Gupta', phone: '+919811112222' }));
    const gym = await db.createPlan(planDraft());
    const sold = await sale(other.id, gym.id, DAY, 300_000);
    expect('ptSessions' in sold.membership).toBe(false);
    expect('ptLog' in sold.membership).toBe(false);
  });

  it('refuses PT sessions that are not a whole number from 1 to 200', async () => {
    await expect(db.createPlan(planDraft({ ptSessions: 2.5 }))).rejects.toThrow(/whole number/);
    await expect(db.createPlan(planDraft({ ptSessions: 201 }))).rejects.toThrow(/whole number/);
    expect((await db.createPlan(planDraft({ ptSessions: 0 }))).ptSessions).toBeNull();
  });

  it('marks a session, once per day, and counts it', async () => {
    const { membership } = await sellPt();
    await db.markPtSession(membership.id, DAY, DAY);
    const twice = await db.markPtSession(membership.id, DAY, DAY);
    expect(twice.ptLog).toEqual([DAY]);
    const back = await db.markPtSession(membership.id, '2026-10-10', DAY);
    expect(back.ptLog).toEqual(['2026-10-10', DAY]);
  });

  it('refuses past the sessions bought, and says to renew', async () => {
    const { membership } = await sellPt(2);
    await db.markPtSession(membership.id, '2026-10-13', DAY);
    await db.markPtSession(membership.id, '2026-10-14', DAY);
    await expect(db.markPtSession(membership.id, DAY, DAY)).rejects.toThrow(/All 2 PT sessions are used/);
    expect((await db.load()).memberships[0].ptLog).toHaveLength(2);
  });

  it('refuses a future day, a broken date, a day before the pack started, and a missing pack', async () => {
    const { membership } = await sellPt();
    await expect(db.markPtSession(membership.id, '2026-10-16', DAY)).rejects.toThrow(/happened yet/);
    await expect(db.markPtSession(membership.id, '2026-02-30', DAY)).rejects.toBeInstanceOf(InvalidDateError);
    await expect(db.markPtSession(membership.id, '', DAY)).rejects.toBeInstanceOf(InvalidDateError);
    await expect(db.markPtSession(membership.id, '2026-09-30', DAY)).rejects.toThrow(/not started/);
    await expect(db.markPtSession('nope', DAY, DAY)).rejects.toBeInstanceOf(NotFoundError);
    expect((await db.load()).memberships[0].ptLog).toEqual([]);
  });

  it('refuses a gym plan and a cancelled PT pack', async () => {
    const { m, membership } = await sellPt();
    const gym = await db.createPlan(planDraft());
    const sold = await sale(m.id, gym.id, '2026-10-01', 300_000);
    await expect(db.markPtSession(sold.membership.id, DAY, DAY)).rejects.toThrow(/no PT sessions/);
    await db.cancelMembership(membership.id, null);
    await expect(db.markPtSession(membership.id, DAY, DAY)).rejects.toThrow(/cancelled/);
  });

  it('undo takes back only that day, and a second undo changes nothing', async () => {
    const { membership } = await sellPt();
    await db.markPtSession(membership.id, '2026-10-14', DAY);
    await db.markPtSession(membership.id, DAY, DAY);
    expect((await db.undoPtSession(membership.id, DAY)).ptLog).toEqual(['2026-10-14']);
    expect((await db.undoPtSession(membership.id, DAY)).ptLog).toEqual(['2026-10-14']);
    await expect(db.undoPtSession(membership.id, 'x')).rejects.toBeInstanceOf(InvalidDateError);
  });

  it('never moves the end date or the cancelled flag (so Staff may do it online)', async () => {
    const { membership } = await sellPt();
    const after = await db.markPtSession(membership.id, DAY, DAY);
    expect(after.endsOn).toBe(membership.endsOn);
    expect(after.cancelled).toBe(false);
  });

  it('refuses a day after the pack’s last day (the owner extends it instead)', async () => {
    const m = await db.createMember(memberDraft());
    const pt = await db.createPlan(planDraft({ name: 'PT', durationCount: 1, ptSessions: 12 }));
    const { membership } = await sale(m.id, pt.id, '2026-08-01'); // ends 31 Aug
    await expect(db.markPtSession(membership.id, '2026-09-05', DAY)).rejects.toThrow(/ended on 31 Aug 2026/);
    expect((await db.markPtSession(membership.id, '2026-08-31', DAY)).ptLog).toEqual(['2026-08-31']);
    // Extended by the owner: the same day is now inside the pack.
    await db.extendMembership(membership.id, 10, 'Freeze');
    expect((await db.markPtSession(membership.id, '2026-09-05', DAY)).ptLog).toEqual(['2026-08-31', '2026-09-05']);
  });

  it('extend: a PT pack is never blocked by a later PT pack or gym plan, and never blocks a gym plan', async () => {
    const m = await db.createMember(memberDraft());
    const pt = await db.createPlan(planDraft({ name: 'PT', durationCount: 1, ptSessions: 12 }));
    const gym = await db.createPlan(planDraft({ durationCount: 1 }));
    const old = (await sale(m.id, pt.id, '2026-08-01')).membership; // PT, ends 31 Aug
    await sale(m.id, pt.id, '2026-10-01'); // PT renewal, ends 31 Oct
    const g = (await sale(m.id, gym.id, '2026-10-01', 120_000)).membership; // gym, ends 31 Oct
    await sale(m.id, pt.id, '2026-11-01'); // a PT pack ending after the gym plan
    expect((await db.extendMembership(old.id, 20, 'Freeze')).endsOn).toBe('2026-09-20');
    expect((await db.extendMembership(g.id, 5, 'Freeze')).endsOn).toBe('2026-11-05');
    // A later GYM plan still blocks an earlier gym plan.
    await sale(m.id, gym.id, '2026-11-06', 120_000);
    await expect(db.extendMembership(g.id, 5, 'Freeze')).rejects.toThrow(/later plan/);
  });

  it('freeze: a running PT pack does not count as a later gym plan', async () => {
    const { m } = await sellPt();
    const gym = await db.createPlan(planDraft({ durationCount: 1 }));
    const g = await sale(m.id, gym.id, '2026-09-20', 120_000);
    // The gym plan ends 19 Oct, the PT pack 31 Oct: the gym plan can still be frozen.
    expect((await db.extendMembership(g.membership.id, 5, 'Freeze')).endsOn).toBe('2026-10-24');
  });
});

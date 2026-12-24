// R-915 "Remove test member" (test gyms only). Pure rules of the button and pop-up, and G2 A2/A3: a removed person
// can never come back from a change still waiting on a desk. The server side is supabase/tests/0132_remove_test_member.sql.
import { describe, expect, it } from 'vitest';

import { type RecordPaymentInput } from '../../src/crm/data/adapter';
import { CloudCrmData, type CrmCloudApi, type CrmRecord, type PullResult } from '../../src/crm/data/cloud';
import { newRequestId } from '../../src/crm/data/local';
import { isRemovedRefusal, memoryOutbox, replayRecords, type OutboxItem } from '../../src/crm/data/outbox';
import { setLang } from '../../src/crm/lang/lang';
import {
  canShowRemove,
  removeBlockedByWaiting,
  removeErrorWords,
  removeRefusal,
  removeWhoLine,
  REMOVE_TEST_WORDS as W,
  START_FRESH_WORDS as F,
  startFreshDoneWords,
  sureTyped,
} from '../../src/crm/logic/removeTestMember';
import { readStartFreshAnswer } from '../../src/crm/shop/api';
import type { MemberDraft, Payment, PlanDraft } from '../../src/crm/types';

const TODAY = '2026-12-05';

describe('R-915 words (approved board, 5 Dec 2026)', () => {
  it('says exactly what the board says, with the member name', () => {
    expect(W.button).toBe('Remove test member');
    expect(W.caption).toBe('These buttons only show on your test gym.'); // F395: one caption under both buttons
    expect(W.title('Ravi Kumar')).toBe('Remove Ravi Kumar completely?');
    expect(W.keep).toBe('Keep member');
    expect(W.remove).toBe('Remove member');
    expect(W.removing).toBe('Removing…');
    expect(W.done('Ravi Kumar')).toBe('You removed Ravi Kumar and everything your gym had about them. Their MettleUp app account and workouts stay, and they can join your gym again as a new member with your gym code.');
    expect(W.errOther('Ravi Kumar')).toBe('We could not remove Ravi Kumar. Check your internet connection and try again.');
    expect(W.body2a).toBe('You cannot undo this.');
  });
});

describe('R-915 who sees the button', () => {
  it('only the owner, on a gym the server calls a test gym, never in the demo', () => {
    expect(canShowRemove({ status: true, role: 'owner', demo: false })).toBe(true);
    expect(canShowRemove({ status: false, role: 'owner', demo: false })).toBe(false); // a real gym
    expect(canShowRemove({ status: null, role: 'owner', demo: false })).toBe(false); // older server, or not read yet
    expect(canShowRemove({ status: true, role: 'staff', demo: false })).toBe(false); // front desk or trainer
    expect(canShowRemove({ status: true, role: 'owner', demo: true })).toBe(false); // "Start demo"
  });
});

describe('R-915 refusals in words', () => {
  it('each server refusal gets its own line; anything else says check the internet', () => {
    expect(removeRefusal(new Error('NOT_TEST_GYM'))).toBe('NOT_TEST_GYM');
    expect(removeRefusal({ message: 'OWNER_ONLY' })).toBe('OWNER_ONLY');
    expect(removeRefusal(new Error('SAVING'))).toBe('SAVING');
    expect(removeRefusal(new Error('timed out'))).toBe('OTHER');
    expect(removeErrorWords(new Error('NOT_TEST_GYM'), 'Ravi Kumar')).toBe(W.errRealGym);
    expect(removeErrorWords(new Error('OWNER_ONLY'), 'Ravi Kumar')).toBe(W.errOwnerOnly);
    expect(removeErrorWords(new Error('SAVING'), 'Ravi Kumar')).toBe(W.errSaving('Ravi Kumar'));
    expect(removeErrorWords(new Error('PLAN_READ_ONLY'), 'Ravi Kumar')).toBe(W.errOther('Ravi Kumar'));
  });
});

describe('R-915 G2 A3: the lock covers every waiting row of the person', () => {
  const rows = {
    memberships: [{ id: 'ms-1', memberId: 'm-ravi' }, { id: 'ms-2', memberId: 'm-anita' }],
    payments: [{ id: 'pay-1', memberId: 'm-ravi' }, { id: 'pay-2', memberId: 'm-anita' }],
    visits: [{ id: 'v-1', memberId: 'm-ravi' }],
  };
  it('member, membership, payment or visit waiting: locked; another member waiting: not', () => {
    expect(removeBlockedByWaiting('m-ravi', new Set(['m-ravi']), rows)).toBe(true);
    expect(removeBlockedByWaiting('m-ravi', new Set(['ms-1']), rows)).toBe(true);
    expect(removeBlockedByWaiting('m-ravi', new Set(['pay-1']), rows)).toBe(true);
    expect(removeBlockedByWaiting('m-ravi', new Set(['v-1']), rows)).toBe(true);
    expect(removeBlockedByWaiting('m-ravi', new Set(['pay-2', 'ms-2']), rows)).toBe(false);
    expect(removeBlockedByWaiting('m-ravi', new Set(), rows)).toBe(false);
  });
});

// ------------------------------------------------------------------ G2 A2: no way back from a waiting change

describe('R-915 G2 A2: a removed person never comes back from another desk', () => {
  it('MEMBER_REMOVED is the removed refusal (and nothing else is)', () => {
    expect(isRemovedRefusal('MEMBER_REMOVED')).toBe(true);
    expect(isRemovedRefusal('P0001: MEMBER_REMOVED')).toBe(true);
    expect(isRemovedRefusal('INVALID')).toBe(false);
    expect(isRemovedRefusal('NOT_MEMBER_REMOVED_X')).toBe(false);
  });

  it('a payment whose member and plan are both gone is sent for the server to judge, not held for ever', () => {
    const pay: Payment = {
      id: 'pay-x', memberId: 'm-gone', membershipId: 'ms-gone', amountP: 50_000, method: 'cash', paidOn: TODAY,
      reference: null, note: null, receiptNo: '2026-27/D1-0001', voided: false, offline: true,
    } as unknown as Payment;
    const item: OutboxItem = { id: 'it-1', kind: 'payment', at: 1, memberId: 'm-gone', records: [{ k: 'payment', id: pay.id, d: pay }] };
    const server = { members: [], memberships: [], payments: [], visits: [] } as unknown as Parameters<typeof replayRecords>[1];
    const r = replayRecords(item, server);
    expect(r.hold).toBeUndefined();
    expect(r.records.map((x) => x.id)).toEqual(['pay-x']);
  });

  it('an offline payment for a person removed meanwhile is taken off the list, nothing saved, no endless error', async () => {
    const { server, desk, outbox, ravi, membership } = await gymWithDue();
    await goOffline(server, desk);
    await desk.recordPayment(pay(ravi.id, membership.id, 50_000));
    expect(desk.deskState().waiting).toBe(1);
    // The owner removes Ravi on another computer (0132): tombstones, and the server refuses anything of his.
    server.remove(ravi.id);
    server.down = false;
    await desk.refresh();
    await desk.refresh();
    expect(server.list<Payment>('payment')).toEqual([]);
    expect(desk.deskState().waiting).toBe(0);
    expect(desk.deskState().list).toEqual([]);
    expect(outbox.docs.get('g1')?.items ?? []).toEqual([]);
  });

  it('a live save for a removed person is refused once, never kept to send again', async () => {
    const { server, desk, ravi, membership } = await gymWithDue();
    server.remove(ravi.id);
    await expect(desk.recordPayment(pay(ravi.id, membership.id, 10_000))).rejects.toThrow();
    const tries = server.tries;
    // The next save (another member) goes at once: nothing of Ravi's is sent again before it.
    await desk.createMember(draft('Anita Mehra', '+919829022222'));
    expect(server.tries).toBe(tries + 1);
  });
});

// ------------------------------------------------------------------ a small gym server (as offlinePayments.test.ts)

const draft = (fullName: string, phone: string): MemberDraft =>
  ({
    fullName, phone, email: null, gender: 'male', dateOfBirth: null, address: null, emergencyName: null,
    emergencyPhone: null, joinedOn: TODAY, photoUri: null, notes: null, archived: false,
  }) as MemberDraft;

const MONTHLY: PlanDraft = {
  name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150_000, joiningFeeP: 0, description: null, active: true, sortOrder: 1,
};

class Server implements CrmCloudApi {
  version = 0;
  rows = new Map<string, { r: CrmRecord; ver: number }>();
  log = new Map<string, number>();
  removed = new Set<string>();
  down = false;
  tries = 0;
  gym = { gymId: 'g1', name: 'Crispy Test', joinCode: 'ABC123', createdAt: 1 };
  async pull(_key: string, since: number): Promise<PullResult> {
    if (this.down) throw new TypeError('Failed to fetch');
    const records = [...this.rows.values()].filter((x) => x.ver > since).map((x) => JSON.parse(JSON.stringify(x.r)) as CrmRecord);
    return { version: this.version, gym: { ...this.gym }, records };
  }
  async push(_key: string, base: number, records: CrmRecord[], pushId: string): Promise<number> {
    if (this.down) throw new TypeError('Failed to fetch');
    this.tries += 1;
    const done = this.log.get(pushId);
    if (done !== undefined) return done;
    if (base !== this.version) throw new Error('STALE');
    // 0132's trigger: nothing but a delete for a removed record or for a record of a removed member.
    for (const r of records) {
      const of = (r.d as { memberId?: string } | null)?.memberId;
      if (!r.x && (this.removed.has(r.id) || (of && this.removed.has(of)))) throw new Error('MEMBER_REMOVED');
    }
    this.version += 1;
    for (const r of records) this.rows.set(`${r.k}:${r.id}`, { r: JSON.parse(JSON.stringify(r)), ver: this.version });
    this.log.set(pushId, this.version);
    return this.version;
  }
  /** owner_remove_test_member: every record of the person becomes a tombstone at one new version. */
  remove(memberId: string) {
    this.version += 1;
    for (const [k, x] of this.rows) {
      const of = (x.r.d as { memberId?: string } | null)?.memberId;
      if (x.r.id === memberId || of === memberId) {
        this.removed.add(x.r.id);
        this.rows.set(k, { r: { k: x.r.k, id: x.r.id, d: null, x: true } as CrmRecord, ver: this.version });
      }
    }
  }
  list<T>(k: string): T[] {
    return [...this.rows.values()].filter((x) => x.r.k === k && !x.r.x).map((x) => x.r.d as T);
  }
}

const pay = (memberId: string, membershipId: string, amountP: number): RecordPaymentInput => ({
  memberId, membershipId, amountP, method: 'cash', paidOn: TODAY, reference: null, note: null, collectedBy: null, requestId: newRequestId(),
});

async function gymWithDue() {
  const server = new Server();
  const outbox = memoryOutbox();
  const t = { now: 10_000 };
  const desk = new CloudCrmData('key-desk', server, { outbox, now: () => t.now, today: () => TODAY, wait: async () => undefined });
  await desk.load();
  await desk.prepareOfflinePayments();
  await desk.createPlan(MONTHLY);
  const plan = (await desk.load()).plans[0];
  const ravi = await desk.createMember(draft('Ravi Kumar', '+919829011111'));
  const { membership } = await desk.sellMembership({
    memberId: ravi.id, planId: plan.id, startsOn: TODAY, priceP: 150_000, joiningFeeP: 0, notes: null, collectNowP: 0,
    method: 'cash', reference: null, paidOn: TODAY, soldBy: null,
  });
  return { server, desk, outbox, ravi, membership };
}

async function goOffline(server: Server, desk: CloudCrmData) {
  server.down = true;
  await desk.refresh().catch(() => undefined);
  expect(desk.offlineState()).not.toBeNull();
}

describe('R-915 fix 6 Dec 2026: the pop-up tells people apart when names or numbers collide', () => {
  it('a shared number: says only this person goes, with the last 4 digits', () => {
    expect(removeWhoLine('Pooja', '+919811113301', [{ name: 'Pooja sister', phone: '9811113301' }])).toBe(
      'Only Pooja is removed, not the other person with the number ending 3301.',
    );
  });
  it('the same name, another number: names the number ending', () => {
    expect(removeWhoLine('Ravi Kumar', '+919811113201', [{ name: 'ravi  kumar', phone: '+919899999999' }])).toBe(
      'This is the Ravi Kumar with the number ending 3201.',
    );
  });
  it('the same name, number not known: says only this one goes', () => {
    expect(removeWhoLine('Ravi Kumar', null, [{ name: 'Ravi Kumar', phone: null }])).toBe(
      'Only this Ravi Kumar is removed, not the other Ravi Kumar.',
    );
  });
  it('nobody collides: no extra line', () => {
    expect(removeWhoLine('Ravi Kumar', '+919811113201', [{ name: 'Anita Mehra', phone: '+919811113299' }])).toBeNull();
  });
});

// ------------------------------------------------------------------ F395 "Start as a new member" (design E7, E8, E12)

const PHONE_STEP_END = 'On an iPhone, delete the app and install it again.';

describe('F395 the line after "Start as a new member"', () => {
  it('an account reset and none kept: the done line, ending with the phone step', () => {
    const line = startFreshDoneWords('Ravi Kumar', { reset: 1, kept: [] });
    expect(line).toBe(F.done('Ravi Kumar'));
    expect(line.startsWith('Ravi Kumar can start again as a new member. We deleted their MettleUp app account.')).toBe(true);
    expect(line.endsWith(PHONE_STEP_END)).toBe(true);
    expect(line).toContain('"Clear storage"');
  });

  it('kept and none reset: the kept line names the first reason in the fixed order (staff before Plus)', () => {
    const line = startFreshDoneWords('Ravi Kumar', { reset: 0, kept: ['PLUS', 'STAFF'] });
    expect(line).toContain('We kept their MettleUp app account, because it is also used by gym staff.');
    expect(line).not.toContain('MettleUp Plus');
    expect(line.endsWith(PHONE_STEP_END)).toBe(true);
  });

  it('one reset and one kept: the mixed line with the count and the one reason', () => {
    const line = startFreshDoneWords('Ravi Kumar', { reset: 1, kept: ['OLDER'] });
    expect(line).toContain('You removed Ravi Kumar from this gym and deleted 1 of their MettleUp app accounts.');
    expect(line).toContain('because it was made before they joined this gym');
    expect(line.endsWith(PHONE_STEP_END)).toBe(true);
  });

  it('nothing reset and nothing kept: the no-account line with the app\'s own path', () => {
    const line = startFreshDoneWords('Ravi Kumar', { reset: 0, kept: [] });
    expect(line).toBe(F.noAccount('Ravi Kumar'));
    for (const label of ['"Profile"', '"Settings"', '"Erase or start over"', '"Your data"', '"Erase all data"', '"Delete my account"']) {
      expect(line, label).toContain(label);
    }
  });

  it('an unknown kept code alone is ignored: the no-account line', () => {
    expect(startFreshDoneWords('Ravi Kumar', { reset: 0, kept: ['SOMETHING_NEW'] })).toBe(F.noAccount('Ravi Kumar'));
  });

  it('every line holds the name and no { left', () => {
    const lines = [
      startFreshDoneWords('Ravi Kumar', { reset: 1, kept: [] }),
      ...(['STAFF', 'PLUS', 'REAL_GYM', 'OTHER_MEMBER', 'OLDER'] as const).flatMap((k) => [
        startFreshDoneWords('Ravi Kumar', { reset: 0, kept: [k] }),
        startFreshDoneWords('Ravi Kumar', { reset: 2, kept: [k] }),
      ]),
      startFreshDoneWords('Ravi Kumar', { reset: 0, kept: [] }),
      F.title('Ravi Kumar'),
      F.body1('Ravi Kumar'),
    ];
    for (const l of lines) {
      expect(l, l).toContain('Ravi Kumar');
      expect(l, l).not.toContain('{');
    }
  });

  it('the pop-up words are exactly design E7', () => {
    expect(F.button).toBe('Start as a new member');
    expect(F.title('Ravi Kumar')).toBe('Start Ravi Kumar again as a new member?');
    expect(F.confirm).toBe('Start as new');
    expect(F.busy).toBe('Starting again…');
    expect(F.body1('Ravi Kumar')).toContain('the same as "Remove test member". It also deletes their MettleUp app account');
  });
});

describe('F395 Hinglish twins', () => {
  it('every new line has its Hinglish (and the shared caption too)', () => {
    const all = () => [
      W.caption,
      F.button, F.title('Ravi'), F.body1('Ravi'), F.body2b, F.confirm, F.busy, F.phoneStep,
      F.done('Ravi'), F.kept('Ravi', F.reasonStaff), F.mixed('Ravi', 2, F.reasonOlder), F.noAccount('Ravi'),
      F.reasonStaff, F.reasonPlus, F.reasonRealGym, F.reasonOtherMember, F.reasonOlder,
    ];
    const en = all();
    setLang('hinglish');
    try {
      const hi = all();
      en.forEach((line, i) => expect(hi[i], line).not.toBe(line));
      expect(F.button).toBe('Naye member ki tarah shuru karein');
      expect(W.caption).toBe('Ye buttons sirf aapke test gym par dikhte hain.');
    } finally {
      setLang('en');
    }
  });
});

describe('F395 the answer, also after a second tap (E12)', () => {
  it('reads a stored answer with again = true', () => {
    const a = readStartFreshAnswer({
      ok: true, version: 7, removed: { appLinks: 1, records: 3, alerts: 0, orders: 0 },
      accounts: { reset: 1, kept: ['OLDER', 5] }, again: true,
    });
    expect(a).toEqual({
      version: 7, removed: { appLinks: 1, records: 3, alerts: 0, orders: 0 }, accounts: { reset: 1, kept: ['OLDER'] }, again: true,
    });
  });
  it('a first answer has again = false; a broken answer reads as nothing reset', () => {
    expect(readStartFreshAnswer({ ok: true, accounts: { reset: 0, kept: [] } }).again).toBe(false);
    expect(readStartFreshAnswer(null).accounts).toEqual({ reset: 0, kept: [] });
  });
});

// ------------------------------------------------------------------ F476: a real member is protected (join-answer-fixes D4)

describe('F476 the lock of the two test buttons', () => {
  const NOT_TEST =
    'Ravi Kumar does not use one of your test numbers, so they may be a real member. We did not delete anything. To test as a new member, join with one of your own test numbers.';
  const SURE_FRESH =
    'Ravi Kumar has no phone number, so we cannot tell if they are a test person or a real member. Nothing is deleted yet. If you go on, their MettleUp account and their records at this gym are deleted for good. To go on, type REMOVE.';
  const SURE_REMOVE =
    'Ravi Kumar does not use one of your test numbers, so they may be a real member. If you remove them, their payments, receipts and visits at this gym are deleted for good. To keep their records, use "Archive member" instead. To remove them, type REMOVE.';

  it('knows both refusals, as the server sends them', () => {
    expect(removeRefusal(new Error('NOT_TEST_PERSON'))).toBe('NOT_TEST_PERSON');
    expect(removeRefusal({ message: 'P0001: NEEDS_SURE' })).toBe('NEEDS_SURE');
    expect(removeRefusal(new Error('NOT_TEST_GYM'))).toBe('NOT_TEST_GYM');
    expect(removeRefusal(new Error('NEEDS_SURE_X'))).toBe('OTHER');
  });

  it('says why, and what to do; "Start as a new member" and "Remove test member" have their own warning', () => {
    expect(removeErrorWords(new Error('NOT_TEST_PERSON'), 'Ravi Kumar', true)).toBe(NOT_TEST);
    expect(removeErrorWords(new Error('NEEDS_SURE'), 'Ravi Kumar', true)).toBe(SURE_FRESH);
    expect(removeErrorWords(new Error('NEEDS_SURE'), 'Ravi Kumar')).toBe(SURE_REMOVE);
    expect(W.typeRemove).toBe('Type REMOVE');
    expect(W.resultTitle('Ravi Kumar')).toBe('You removed Ravi Kumar');
    expect(W.resultDone).toBe('Done');
  });

  it('REMOVE in any letter case, with spaces around it; nothing else', () => {
    for (const ok of ['REMOVE', 'remove', ' Remove ', 'reMOVE\n']) expect(sureTyped(ok), ok).toBe(true);
    for (const no of ['', ' ', 'REMOV', 'REMOVED', 'RE MOVE', 'DELETE']) expect(sureTyped(no), no).toBe(false);
  });

  it('each line has its Hinglish, and the word to type stays REMOVE', () => {
    setLang('hinglish');
    try {
      expect(removeErrorWords(new Error('NOT_TEST_PERSON'), 'Ravi', true)).toBe(
        'Ravi aapke test numbers mein se koi number use nahi karte, isliye woh asli member ho sakte hain. Humne kuch delete nahi kiya. Naye member ki tarah test karne ke liye apne test number se join karein.',
      );
      expect(removeErrorWords(new Error('NEEDS_SURE'), 'Ravi', true)).toMatch(/^Ravi ka phone number nahi hai.* REMOVE type karein\.$/);
      expect(removeErrorWords(new Error('NEEDS_SURE'), 'Ravi')).toMatch(/^Ravi aapke test numbers .*"Archive member" use karein\. Remove karne ke liye REMOVE type karein\.$/);
      expect(W.typeRemove).toBe('REMOVE type karein');
      expect(W.resultTitle('Ravi')).toBe('Aapne Ravi ko remove kar diya');
      // Not "Theek hai" of design D4: the panel has one Hinglish word for "Done" on every button (tasks.md, Question 5).
      expect(W.resultDone).toBe('Ho gaya');
    } finally {
      setLang('en');
    }
  });
});

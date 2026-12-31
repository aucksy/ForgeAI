/**
 * unsent-money-has-a-way-out (R-1363, 27 Dec 2026): money that waits on one device always has words and a next step:
 * on the sign-in page of a signed-out device, for the owner's other branch, and in a gym where nothing can be sent.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const who = vi.hoisted(() => ({ role: 'owner' as 'owner' | 'staff' }));
vi.mock('../../src/crm/auth/AuthProvider', async (original) => ({ ...(await original<Record<string, unknown>>()), useRole: () => who.role }));

import type { RecordPaymentInput, SellMembershipInput } from '../../src/crm/data/adapter';
import { CloudCrmData, type CrmCloudApi, type CrmRecord, type PullResult } from '../../src/crm/data/cloud';
import { newRequestId } from '../../src/crm/data/local';
import { browserLeftHere, leftHereOf, memoryOutbox, type OutboxItem } from '../../src/crm/data/outbox';
import type { MemberDraft } from '../../src/crm/types';
import { leftHereLine, moneyOnTheirPhoneWords, otherBranchWords } from '../../src/crm/ui/leftHere';
import { blockedSignOutWords, blockedWords, DeskBar, opensPage } from '../../src/crm/ui/offline';
import { cannotLeaveBranch, offlineInfoOf } from '../../src/crm/ui/offlineContext';

const TODAY = '2026-12-23';
const NOW = Date.parse('2026-12-23T12:00:00+05:30');

// Only the date is set, so timers and promises run as always (TF-097).
beforeEach(() => {
  who.role = 'owner';
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const item = (id: string, kind: OutboxItem['kind'], records: unknown[], more: Partial<OutboxItem> = {}): OutboxItem => ({ id, kind, at: NOW, memberId: 'm1', records: records as CrmRecord[], ...more });
const pay = (id: string, more: object = {}) => ({ k: 'payment', id, d: { id, memberId: 'm1', amountP: 200_000, ...more } });
const doc = (gymId: string, items: OutboxItem[]) => ({ v: 1, gymId, items, desk: null, notes: [], seq: {} });

describe('what a signed-out device still holds (D2)', () => {
  it('nothing, an empty list, and documents that cannot be read: no line', () => {
    expect(leftHereOf([])).toEqual([]);
    expect(leftHereOf([doc('g1', []), null, 'x', { v: 1 }, { v: 9, gymId: 'g1', items: [item('1', 'payment', [pay('p1')])] }])).toEqual([]);
    expect(leftHereLine([])).toBeNull();
  });

  it('payments are counted, also a refused one and one inside a sale; a cancel, a plan with no money and a new member are things', () => {
    const items = [
      item('1', 'payment', [pay('p1')]),
      item('2', 'payment', [pay('p2')], { held: 'no' }),
      item('3', 'sale', [{ k: 'membership', id: 's1', d: { id: 's1' } }, pay('p3')]),
      item('4', 'sale', [{ k: 'membership', id: 's2', d: { id: 's2' } }]),
      item('5', 'push', [pay('p4', { voided: true })]),
      item('6', 'member', [{ k: 'member', id: 'm1', d: { id: 'm1', fullName: 'Asha' } }]),
    ];
    expect(leftHereOf([doc('g1', items)])).toEqual([{ gymId: 'g1', things: 6, payments: 3 }]);
  });

  it('two gyms: two rows, and one line with both added up', () => {
    const rows = leftHereOf([doc('g1', [item('1', 'payment', [pay('p1')])]), doc('g2', [item('2', 'payment', [pay('p2')]), item('3', 'checkIn', [])])]);
    expect(rows).toEqual([
      { gymId: 'g1', things: 1, payments: 1 },
      { gymId: 'g2', things: 2, payments: 1 },
    ]);
    expect(leftHereLine(rows)).toMatchObject({ n: 2, text: expect.stringMatching(/^\{n\} payments taken on this device are not in/) });
  });

  it('each line says who must sign in, and that they sign out again', () => {
    const row = (payments: number, things: number) => leftHereLine([{ gymId: 'g1', payments, things }]);
    for (const line of [row(1, 1), row(3, 4), row(0, 1), row(0, 5)]) {
      expect(line?.text).toContain('Ask the gym owner to sign in here once, with internet, and to sign out again after ');
    }
    expect(row(1, 1)?.text).toMatch(/^1 payment taken/);
    expect(row(0, 1)?.text).toMatch(/^1 thing saved/);
    expect(row(0, 5)).toMatchObject({ n: 5, text: expect.stringMatching(/^\{n\} things saved/) });
  });
});

describe('the other branch of the owner (D5)', () => {
  it('names the branch and what to do', () => {
    expect(otherBranchWords({ gymId: 'g2', payments: 1, things: 1 }, 'Vaishali')).toBe(
      '1 payment taken on this device for Vaishali is not in its records yet. Open that branch here with internet to send it.',
    );
    expect(otherBranchWords({ gymId: 'g2', payments: 2, things: 3 }, 'Vaishali')).toMatch(/^2 payments taken on this device for Vaishali are not in its records yet\./);
    expect(otherBranchWords({ gymId: 'g2', payments: 0, things: 3 }, 'Vaishali')).toBe('3 things saved on this device for Vaishali are not in its records yet. Open that branch here with internet to send them.');
  });

  it('a branch can be left when nothing waits, or when nothing can be sent', () => {
    expect(cannotLeaveBranch({ offline: false, waiting: 0, blocked: null })).toBe(false);
    expect(cannotLeaveBranch({ offline: false, waiting: 2, blocked: null })).toBe(true);
    expect(cannotLeaveBranch({ offline: false, waiting: 2, blocked: 'paused' })).toBe(false);
    expect(cannotLeaveBranch({ offline: false, waiting: 2, blocked: 'plan' })).toBe(false);
    expect(cannotLeaveBranch({ offline: true, waiting: 0, blocked: null })).toBe(true);
    expect(cannotLeaveBranch({ offline: true, waiting: 2, blocked: 'paused' })).toBe(true);
  });
});

// ---------------------------------------------------------------- why things wait (D3)

class Server implements CrmCloudApi {
  version = 0;
  rows = new Map<string, { r: CrmRecord; ver: number }>();
  log = new Map<string, number>();
  down = false;
  /** The answer to every save, or null: it is taken. */
  refuse: ((records: CrmRecord[]) => string | null) | null = null;
  gym = { gymId: 'g1', name: 'Iron Temple', joinCode: 'ABC123', createdAt: 1 };
  async pull(_key: string, since: number): Promise<PullResult> {
    if (this.down) throw new TypeError('Failed to fetch');
    const records = [...this.rows.values()].filter((x) => x.ver > since).map((x) => JSON.parse(JSON.stringify(x.r)) as CrmRecord);
    return { version: this.version, gym: { ...this.gym }, records };
  }
  async push(_key: string, base: number, records: CrmRecord[], pushId: string): Promise<number> {
    if (this.down) throw new TypeError('Failed to fetch');
    const done = this.log.get(pushId);
    if (done !== undefined) return done;
    if (base !== this.version) throw new Error('STALE');
    const why = this.refuse?.(records);
    if (why) throw new Error(why);
    this.version += 1;
    for (const r of records) this.rows.set(`${r.k}:${r.id}`, { r: JSON.parse(JSON.stringify(r)) as CrmRecord, ver: this.version });
    this.log.set(pushId, this.version);
    return this.version;
  }
}

const draft = (fullName: string, phone: string) =>
  ({ fullName, phone, email: null, gender: 'female', dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null, joinedOn: TODAY, photoUri: null, notes: null, archived: false }) as MemberDraft;

/** Asha's ₹2,000, taken with no internet; the internet is back and nothing was sent yet. */
async function waiting(archived = false, opts: Partial<ConstructorParameters<typeof CloudCrmData>[2]> = {}) {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const server = new Server();
  const desk = new CloudCrmData('k', server, { outbox: memoryOutbox(), now: () => NOW, today: () => TODAY, wait: async () => undefined, person: { staffId: 's1', name: 'Ramesh', role: 'owner' }, ...opts });
  await desk.load();
  await desk.prepareOfflinePayments();
  await desk.createPlan({ name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 500_000, joiningFeeP: 0, description: null, active: true, sortOrder: 1 });
  const plan = (await desk.load()).plans[0];
  const asha = await desk.createMember(draft('Asha Verma', '+919829011111'));
  const sale: SellMembershipInput = { memberId: asha.id, planId: plan.id, startsOn: TODAY, priceP: 500_000, joiningFeeP: 0, notes: null, collectNowP: 0, method: 'cash', reference: null, paidOn: TODAY, soldBy: null, requestId: newRequestId() };
  const { membership } = await desk.sellMembership(sale);
  if (archived) await desk.setMemberArchived(asha.id, true);
  await desk.load();
  server.down = true;
  await desk.refresh().catch(() => undefined);
  const cash: RecordPaymentInput = { memberId: asha.id, membershipId: membership.id, amountP: 200_000, method: 'cash', paidOn: TODAY, reference: null, note: null, collectedBy: null, requestId: newRequestId() };
  await desk.recordPayment(cash);
  server.down = false;
  return { server, desk, asha };
}

const bar = (desk: CloudCrmData) =>
  renderToStaticMarkup(createElement(DeskBar, { state: desk.deskState(), allSent: false, names: () => 'Asha Verma', onSendAgain: () => undefined, onDismiss: () => undefined, onAction: async () => undefined }));

describe('why things wait (D3)', () => {
  for (const [code, why] of [['SUSPENDED', 'paused'], ['PLAN_READ_ONLY', 'plan'], ['PLAN_NO_NEW_MEMBERS', 'plan'], ['PLAN_BASIC', 'plan']] as const) {
    it(`${code}: the bar says it, one redraw, and it goes when the server takes things again`, async () => {
      const { server, desk } = await waiting();
      server.refuse = () => code;
      expect(await desk.refresh()).toBe(true);
      expect(desk.deskState()).toMatchObject({ waiting: 1, stuck: 0, blocked: why });
      expect(offlineInfoOf(desk.deskState()).blocked).toBe(why);
      expect(bar(desk)).toContain('data-testid="blocked-line"');
      expect(bar(desk)).not.toContain('Internet is back');
      expect(await desk.refresh()).toBe(false);
      server.refuse = null;
      expect(await desk.refresh()).toBe(true);
      expect(desk.deskState()).toMatchObject({ waiting: 0, blocked: null });
      expect([...server.rows.values()].filter((x) => x.r.k === 'payment')).toHaveLength(1);
    });
  }

  it('a broken or busy server is "Sending", as before', async () => {
    const { server, desk } = await waiting();
    server.refuse = () => '503 Service Unavailable';
    await desk.refresh();
    expect(desk.deskState()).toMatchObject({ waiting: 1, blocked: null });
    expect(bar(desk)).toContain('Internet is back. Sending 1 saved on this device');
    expect(bar(desk)).not.toContain('blocked-line');
  });

  it('paused first and then no internet: the bar is the offline one', async () => {
    const { server, desk } = await waiting();
    server.refuse = () => 'SUSPENDED';
    await desk.refresh();
    server.down = true;
    await desk.refresh().catch(() => undefined);
    expect(bar(desk)).toContain('Offline: 1 waiting to send.');
    expect(bar(desk)).not.toContain('blocked-line');
  });

  it('the words, for the owner and the others, and on "Sign out of this device?"', () => {
    expect(blockedWords('paused', 2, true)).toBe('2 things saved on this device wait: MettleUp has paused this gym. Everything is sent by itself when the gym is switched on again.');
    expect(blockedWords('paused', 2, false)).toBe(blockedWords('paused', 2, true));
    expect(blockedWords('plan', 1, true)).toBe('1 thing saved on this device waits: your MettleUp plan has run out. Everything is sent by itself after you pay.');
    expect(blockedWords('plan', 1, false)).toBe('1 thing saved on this device waits: the gym’s MettleUp plan has run out. Everything is sent by itself after the owner pays.');
    expect(blockedSignOutWords('paused', 2)).toBe(
      '2 things saved on this device cannot be sent now, because MettleUp has paused this gym. If you sign out, everything stays on this device. After the gym is switched on, sign in here again, or ask the owner to sign in here.',
    );
    expect(blockedSignOutWords('plan', 2)).toMatch(/After the plan is paid, sign in here again, or ask the owner to sign in here\.$/);
    expect(moneyOnTheirPhoneWords('Ravi')).toMatch(/^Did Ravi take payments or add members without internet\? Then first ask Ravi to open this panel with internet\. When the top of the page on their device says “All sent”, or says nothing, you can go on\./);
  });
});

describe('"Open their page" (D4)', () => {
  it('a refused payment of a member on the list, also an archived one', async () => {
    for (const archived of [false, true]) {
      const { server, desk, asha } = await waiting(archived);
      server.refuse = () => 'TOO_OLD';
      await desk.refresh();
      const [h] = desk.deskState().held;
      expect(h).toMatchObject({ memberId: asha.id, onList: true });
      expect(opensPage(h)).toBe(true);
      expect(bar(desk)).toContain('Open their page');
    }
  });

  it('the owner is told what to do, and never to ask the owner', async () => {
    for (const [code, forOwner] of [['TOO_OLD', 'only the owner can send those. It is kept on this device. Tap “Try sending again” to send it.'], ['OVER_DUE', 'Open their page and check what they still owe.']]) {
      const owner = await waiting();
      owner.server.refuse = () => code;
      await owner.desk.refresh();
      expect(owner.desk.deskState().held[0].words).toContain(forOwner);
      expect(owner.desk.deskState().held[0].words).not.toContain('Ask the owner');
      const staff = await waiting(false, { person: { staffId: 's2', name: 'Sunita', role: 'staff' } });
      staff.server.refuse = () => code;
      await staff.desk.refresh();
      expect(staff.desk.deskState().held[0].words).toContain('Ask the owner to');
    }
  });

  it('not for a refused new member, and not for a person who is on no list', () => {
    expect(opensPage({ kind: 'member', onList: true, memberMissing: false })).toBe(false);
    expect(opensPage({ kind: 'payment', onList: false, memberMissing: false })).toBe(false);
    expect(opensPage({ kind: 'sale', onList: true, memberMissing: true })).toBe(false);
  });
});

describe('each answer of the server leaves a way out', () => {
  /** What stands in the bar: a line with the reason, or "Sending" for a short fault. */
  const answers: Record<string, 'line' | 'sending'> = {
    SUSPENDED: 'line',
    PLAN_READ_ONLY: 'line',
    PLAN_BASIC: 'line',
    GYM_FULL: 'line',
    BAD_DATE: 'line',
    TOO_OLD: 'line',
    OVER_DUE: 'line',
    INVALID: 'line',
    '503 Service Unavailable': 'sending',
  };
  for (const [code, says] of Object.entries(answers)) {
    it(`${code}: ${says}`, async () => {
      const { server, desk } = await waiting();
      server.refuse = () => code;
      await desk.refresh();
      const s = desk.deskState();
      expect(bar(desk).includes('Internet is back. Sending'), bar(desk)).toBe(says === 'sending');
      // "Sign out" and the branch switch wait only while the things are on their way.
      expect(cannotLeaveBranch(offlineInfoOf(s))).toBe(says === 'sending');
      expect(s.waiting).toBe(1);
    });
  }
});

describe('money that waits for another person', () => {
  it('the next person at the desk may sign out: it stays here, and an owner sends it one time, in the name of the taker', async () => {
    const outbox = memoryOutbox();
    const { server, desk } = await waiting(false, { outbox, person: { staffId: 's1', name: 'Ravi', role: 'owner' } });
    expect(desk.deskState().waiting).toBe(1);
    const as = (person: { staffId: string; name: string; role: 'owner' | 'staff' }) =>
      new CloudCrmData('k', server, { outbox, now: () => NOW, today: () => TODAY, wait: async () => undefined, person });
    who.role = 'staff';
    const sunita = as({ staffId: 's2', name: 'Sunita', role: 'staff' });
    await sunita.load();
    await sunita.refresh();
    expect(sunita.deskState()).toMatchObject({ waiting: 1, stuck: 0, blocked: 'waits' });
    expect(bar(sunita)).toContain('Ravi');
    expect(bar(sunita)).not.toContain('Sending');
    expect(blockedSignOutWords('waits', 1)).toBe(
      '1 thing saved on this device cannot be sent now. The top of the page says why. If you sign out, everything stays on this device. The owner must sign in here again.',
    );
    expect([...server.rows.values()].filter((x) => x.r.k === 'payment')).toHaveLength(0);
    who.role = 'owner';
    const owner = as({ staffId: 's3', name: 'Meena', role: 'owner' });
    await owner.load();
    await owner.refresh();
    expect(owner.deskState()).toMatchObject({ waiting: 0, blocked: null });
    const paid = [...server.rows.values()].filter((x) => x.r.k === 'payment');
    expect(paid).toHaveLength(1);
    expect(paid[0].r.d).toMatchObject({ collectedByName: 'Ravi', amountP: 200_000 });
  });

  it('no internet: the sign-out waits, as before', async () => {
    const outbox = memoryOutbox();
    const { server } = await waiting(false, { outbox, person: { staffId: 's1', name: 'Ravi', role: 'owner' } });
    const sunita = new CloudCrmData('k', server, { outbox, now: () => NOW, today: () => TODAY, wait: async () => undefined, person: { staffId: 's2', name: 'Sunita', role: 'staff' } });
    await sunita.load();
    await sunita.refresh();
    server.down = true;
    await sunita.refresh().catch(() => undefined);
    expect(sunita.deskState()).toMatchObject({ offline: true, blocked: null });
    expect(cannotLeaveBranch(offlineInfoOf(sunita.deskState()))).toBe(true);
  });

  it('a list of another gym is not read into this one', async () => {
    const outbox = memoryOutbox();
    const { server } = await waiting(false, { outbox, person: { staffId: 's1', name: 'Ravi', role: 'owner' } });
    const next = new Server();
    next.gym = { ...next.gym, gymId: 'g2', name: 'Shakti Gym' };
    const other = new CloudCrmData('k2', next, { outbox, now: () => NOW, today: () => TODAY, wait: async () => undefined, person: { staffId: 'x', name: 'Anil', role: 'owner' } });
    await other.load();
    await other.refresh();
    expect(other.deskState()).toMatchObject({ waiting: 0, held: [], waits: [] });
    expect([...next.rows.values()].filter((x) => x.r.k === 'payment')).toHaveLength(0);
    expect([...server.rows.values()].filter((x) => x.r.k === 'payment')).toHaveLength(0);
  });
});

describe('a browser that cannot tell what it holds (D2)', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('no store, or a store that does not open: no line, and nothing breaks', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('indexedDB', undefined);
    expect(await browserLeftHere()).toEqual([]);
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new Error('SecurityError');
      },
    });
    expect(await browserLeftHere()).toEqual([]);
  });
});

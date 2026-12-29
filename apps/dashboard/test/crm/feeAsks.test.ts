// R-1199: a "please pay" request that must still be closed: what this device remembers (logic/feeAsks.ts) and the later
// try (pay/useDeskPay.ts closeWaitingFeeAsks). The server half is deploy/panel/payAngles.test.mjs W-56b and W-56c.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FEE_ASK_KEEP_MS, FEE_ASKS_MAX, dropFeeAsk, feeAskStep, finishFeeAsk, noteFeeAsk, readFeeAsks, type FeeAskRecords } from '../../src/crm/logic/feeAsks';
import type { KeyValueStore } from '../../src/crm/logic/sendQueue';
import { settleForDesk, type DeskPay } from '../../src/crm/pay/payApi';
import { beforeDeskMoney, closeFeeAsk, closeWaitingFeeAsks, forgetFeeAsk, load, payStateKnown, rereadDeskPay, setDeskPay } from '../../src/crm/pay/useDeskPay';
import { makeGym, makeMembership, makePayment } from './fixtures';

const NOW = Date.parse('2026-12-24T10:00:00+05:30');
const MIN = 60_000;

const memoryStore = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
};
const blockedStore = (): KeyValueStore => {
  const no = () => {
    throw new Error('blocked');
  };
  return { getItem: no, setItem: no, removeItem: no };
};

// A plan of 1,500 with nothing paid.
const plan = makeMembership({ id: 'ms1', memberId: 'm1', priceP: 150_000, joiningFeeP: 0 });
const pay = (over: Parameters<typeof makePayment>[0]) => makePayment({ membershipId: 'ms1', memberId: 'm1', amountP: 50_000, ...over });

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('what this device remembers', () => {
  it('one item for each plan, for each gym; dropping one leaves the others', () => {
    const s = memoryStore();
    noteFeeAsk(s, 'g1', 'ms1', NOW);
    noteFeeAsk(s, 'g1', 'ms2', NOW + 1);
    noteFeeAsk(s, 'g2', 'ms3', NOW);
    expect(readFeeAsks(s, 'g1').map((x) => x.ref).sort()).toEqual(['ms1', 'ms2']);
    expect(readFeeAsks(s, 'g2')).toEqual([{ ref: 'ms3', at: NOW }]);
    dropFeeAsk(s, 'g1', 'ms1');
    dropFeeAsk(s, 'g1', 'never-there');
    expect(readFeeAsks(s, 'g1')).toEqual([{ ref: 'ms2', at: NOW + 1 }]);
    expect([...s.data.keys()].sort()).toEqual(['forgeai.feeAsks.g1', 'forgeai.feeAsks.g2']);
    dropFeeAsk(s, 'g1', 'ms2');
    expect(readFeeAsks(s, 'g1')).toEqual([]);
  });

  it('a second note for the same plan keeps the first time; one older than 30 days is replaced', () => {
    const s = memoryStore();
    noteFeeAsk(s, 'g1', 'ms1', NOW);
    noteFeeAsk(s, 'g1', 'ms1', NOW + 5 * MIN);
    expect(readFeeAsks(s, 'g1')).toEqual([{ ref: 'ms1', at: NOW, last: NOW + 5 * MIN }]);
    const later = NOW + FEE_ASK_KEEP_MS + 1;
    noteFeeAsk(s, 'g1', 'ms1', later);
    expect(readFeeAsks(s, 'g1')).toEqual([{ ref: 'ms1', at: later }]);
  });

  it('a note from later than now (the clock was ahead) is replaced, so a payment can still match it', () => {
    const s = memoryStore();
    noteFeeAsk(s, 'g1', 'ms1', NOW + 60 * MIN);
    noteFeeAsk(s, 'g1', 'ms1', NOW);
    expect(readFeeAsks(s, 'g1')).toEqual([{ ref: 'ms1', at: NOW }]);
  });

  it('a try that is done forgets the note, but not one that was written again meanwhile', () => {
    const s = memoryStore();
    noteFeeAsk(s, 'g1', 'ms1', NOW);
    const [seen] = readFeeAsks(s, 'g1');
    noteFeeAsk(s, 'g1', 'ms1', NOW + MIN);
    finishFeeAsk(s, 'g1', seen, null);
    expect(readFeeAsks(s, 'g1')).toEqual([{ ref: 'ms1', at: NOW, last: NOW + MIN }]);
    const [again] = readFeeAsks(s, 'g1');
    // Another payment still waits on this device: the note waits for that one.
    finishFeeAsk(s, 'g1', again, NOW + 2 * MIN);
    expect(readFeeAsks(s, 'g1')).toEqual([{ ref: 'ms1', at: NOW + 2 * MIN, last: NOW + MIN }]);
    finishFeeAsk(s, 'g1', readFeeAsks(s, 'g1')[0], null);
    expect(readFeeAsks(s, 'g1')).toEqual([]);
  });

  it('at most 500 plans, the newest', () => {
    expect(FEE_ASKS_MAX).toBe(500);
    const s = memoryStore();
    s.setItem('forgeai.feeAsks.g1', JSON.stringify(Array.from({ length: 500 }, (_, i) => ({ ref: `ms${i}`, at: NOW + i }))));
    noteFeeAsk(s, 'g1', 'ms500', NOW + 500);
    const refs = readFeeAsks(s, 'g1').map((x) => x.ref);
    expect(refs).toHaveLength(500);
    expect(refs).toContain('ms500');
    expect(refs).toContain('ms1');
    expect(refs).not.toContain('ms0');
  });

  it('a blocked or missing browser store: the list stays in memory and nothing throws', () => {
    for (const [gym, s] of [['g-blocked', blockedStore()], ['g-none', null]] as const) {
      noteFeeAsk(s, gym, 'ms1', NOW);
      noteFeeAsk(s, gym, 'ms2', NOW + 1);
      expect(readFeeAsks(s, gym).map((x) => x.ref).sort()).toEqual(['ms1', 'ms2']);
      dropFeeAsk(s, gym, 'ms1');
      dropFeeAsk(s, gym, 'ms2');
      expect(readFeeAsks(s, gym)).toEqual([]);
    }
  });

  it('a list that is not readable is an empty list', () => {
    const s = memoryStore();
    s.setItem('forgeai.feeAsks.g1', 'not json');
    expect(readFeeAsks(s, 'g1')).toEqual([]);
    s.setItem('forgeai.feeAsks.g1', '[{"ref":"ms1"},{"ref":"ms2","at":5},null,7]');
    expect(readFeeAsks(s, 'g1')).toEqual([{ ref: 'ms2', at: 5 }]);
  });
});

describe('what to do with a note now', () => {
  const item = { ref: 'ms1', at: NOW };
  const step = (payments: ReturnType<typeof pay>[], now = NOW + 10 * MIN, m = plan) => feeAskStep(item, { memberships: [m], payments }, now);

  it('the payment is saved: close, counted from the payment, with what is left', () => {
    expect(step([pay({ createdAt: NOW + 2 * MIN })])).toEqual({ step: 'close', agoS: 8 * 60, leftP: 100_000, waitsFrom: null });
    // Two payments since the note: the newest counts.
    expect(step([pay({ id: 'p1', createdAt: NOW + MIN }), pay({ id: 'p2', createdAt: NOW + 4 * MIN })])).toEqual({ step: 'close', agoS: 6 * 60, leftP: 50_000, waitsFrom: null });
    // Fully paid: nothing is left.
    expect(step([pay({ amountP: 150_000, createdAt: NOW })])).toMatchObject({ step: 'close', leftP: 0 });
  });

  it('agoS is a whole number of 1 or more', () => {
    expect(step([pay({ createdAt: NOW })], NOW + 1).agoS).toBe(1);
    expect(step([pay({ createdAt: NOW })], NOW + 1500).agoS).toBe(2);
    // The clock of this device went back.
    expect(step([pay({ createdAt: NOW + MIN })], NOW).agoS).toBe(1);
  });

  it('a second press on Save: the receipt is older than that press but newer than the first note, so it closes', () => {
    const s = memoryStore();
    noteFeeAsk(s, 'g1', 'ms1', NOW);
    noteFeeAsk(s, 'g1', 'ms1', NOW + 2 * MIN);
    const [kept] = readFeeAsks(s, 'g1');
    expect(feeAskStep(kept, { memberships: [plan], payments: [pay({ createdAt: NOW + MIN })] }, NOW + 3 * MIN).step).toBe('close');
  });

  it('nothing was saved: wait. Also for a payment from before the note, a voided one, or one for another plan', () => {
    expect(step([]).step).toBe('wait');
    expect(step([pay({ createdAt: NOW - 1 })])).toMatchObject({ step: 'wait', leftP: 100_000 });
    expect(step([pay({ createdAt: NOW + MIN, voided: true })]).step).toBe('wait');
    expect(step([pay({ createdAt: NOW + MIN, membershipId: 'ms2' })]).step).toBe('wait');
  });

  it('the plan is cancelled or not in the records: close, with nothing left to pay', () => {
    expect(step([], NOW + 10 * MIN, { ...plan, cancelled: true })).toEqual({ step: 'close', agoS: 600, leftP: 0, waitsFrom: null });
    expect(feeAskStep(item, { memberships: [], payments: [] }, NOW + 10 * MIN)).toEqual({ step: 'close', agoS: 600, leftP: 0, waitsFrom: null });
  });

  it('a payment that still waits on this device is not counted: not for the step, not for what is left', () => {
    const waits = new Set(['p2']);
    const p1 = pay({ id: 'p1', createdAt: NOW + MIN });
    const p2 = pay({ id: 'p2', createdAt: NOW + 4 * MIN });
    const at = (payments: ReturnType<typeof pay>[]) => feeAskStep(item, { memberships: [plan], payments }, NOW + 10 * MIN, waits);
    expect(at([p2])).toMatchObject({ step: 'wait', leftP: 150_000, waitsFrom: NOW + 4 * MIN });
    expect(at([p1, p2])).toEqual({ step: 'close', agoS: 9 * 60, leftP: 100_000, waitsFrom: NOW + 4 * MIN });
  });

  it('after 30 days: dropped, but a payment that is there still closes', () => {
    const day31 = NOW + 31 * 86_400_000;
    expect(step([], day31).step).toBe('drop');
    expect(step([pay({ createdAt: NOW + MIN })], day31).step).toBe('close');
  });
});

describe('the later try', () => {
  const calls: Record<string, unknown>[] = [];
  let store: ReturnType<typeof memoryStore>;
  const answer = (make: () => Response | Promise<Response>) => {
    calls.length = 0;
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: { body: string }) => {
        calls.push({ url, ...(JSON.parse(init.body) as Record<string, unknown>) });
        return make();
      }),
    );
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const two = {
    gym: makeGym({ gymId: 'g1' }),
    memberships: [plan, makeMembership({ id: 'ms2', memberId: 'm2', priceP: 90_000, joiningFeeP: 0, cancelled: true })],
    payments: [] as ReturnType<typeof pay>[],
  };
  /** The server's records, as a reading just now gives them. */
  const fresh = (snapshot: FeeAskRecords['snapshot'], waiting: string[] = []) => vi.fn(async () => ({ snapshot, waitingIds: new Set(waiting) }));
  const round = (snapshot: FeeAskRecords['snapshot'], key = 'k1') => closeWaitingFeeAsks(key, snapshot, fresh(snapshot));
  beforeEach(() => {
    vi.stubGlobal('navigator', { onLine: true });
    store = memoryStore();
    vi.stubGlobal('localStorage', store);
    vi.spyOn(Date, 'now').mockReturnValue(NOW + 2 * MIN);
    noteFeeAsk(store, 'g1', 'ms1', NOW);
    noteFeeAsk(store, 'g1', 'ms2', NOW + MIN);
  });

  it('a good answer: only the ready item is sent, with its age and what is left, and it is forgotten', async () => {
    answer(() => json({ paidOnline: null, closed: 1 }));
    await round(two);
    expect(calls).toEqual([{ url: '/api/pay/settle', key: 'k1', kind: 'fee', ref: 'ms2', agoS: 60, leftP: 0 }]);
    expect(readFeeAsks(store, 'g1')).toEqual([{ ref: 'ms1', at: NOW }]);
    // Nothing is ready now: no call at all, and the records are not read either.
    const read = fresh(two);
    await closeWaitingFeeAsks('k1', two, read);
    expect(calls).toHaveLength(1);
    expect(read).not.toHaveBeenCalled();
  });

  const bothReady = { ...two, payments: [pay({ createdAt: NOW + MIN })] };

  it('no answer, a sign-in that ended or a server that cannot answer: everything is kept and the round ends after the first', async () => {
    for (const make of [() => Promise.reject(new Error('no internet')), () => json({ error: 'BAD_KEY' }, 401), () => json({ error: 'OFFLINE' }, 503), () => json({}, 503)]) {
      answer(make);
      await round(bothReady);
      expect(calls).toHaveLength(1);
      expect(readFeeAsks(store, 'g1')).toHaveLength(2);
    }
  });

  it('R-1418: the server says "try again" (our small database is away): no note is forgotten; "not set up" forgets, as before', async () => {
    answer(() => json({ error: 'TRY_AGAIN' }, 503));
    await round(bothReady);
    expect(readFeeAsks(store, 'g1')).toHaveLength(2);
    answer(() => json({ on: false, why: 'NOT_READY' }));
    await round(bothReady);
    expect(readFeeAsks(store, 'g1')).toHaveLength(0);
  });

  it('another error for one plan: that note is kept, and the round goes on with the next plan', async () => {
    answer(() => (calls[calls.length - 1].ref === 'ms2' ? json({ error: 'FAILED' }, 500) : json({ paidOnline: null, closed: 1 })));
    await round(bothReady);
    expect(calls.map((c) => c.ref).sort()).toEqual(['ms1', 'ms2']);
    expect(readFeeAsks(store, 'g1').map((x) => x.ref)).toEqual(['ms2']);
  });

  // Code review, 24 Dec 2026, find 1: the records on screen can be old.
  it('the saved copy does not know the plan: the fresh records do, and nothing was paid, so nothing is closed', async () => {
    answer(() => json({ paidOnline: null, closed: 1 }));
    dropFeeAsk(store, 'g1', 'ms2');
    const read = fresh({ ...two, memberships: [plan] });
    await closeWaitingFeeAsks('k1', { ...two, memberships: [] }, read);
    expect(read).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([]);
    expect(readFeeAsks(store, 'g1')).toEqual([{ ref: 'ms1', at: NOW }]);
  });

  it('the payment still waits on this device (the server can refuse it): nothing is closed', async () => {
    answer(() => json({ paidOnline: null, closed: 1 }));
    dropFeeAsk(store, 'g1', 'ms2');
    const paid = { ...two, payments: [pay({ id: 'p1', createdAt: NOW + MIN })] };
    await closeWaitingFeeAsks('k1', paid, fresh(paid, ['p1']));
    expect(calls).toEqual([]);
    // Sent and refused: it is not in the records any more, and the request stays.
    await closeWaitingFeeAsks('k1', paid, fresh(two));
    expect(calls).toEqual([]);
    // Sent and saved: closed.
    await closeWaitingFeeAsks('k1', paid, fresh(paid));
    expect(calls).toHaveLength(1);
    expect(readFeeAsks(store, 'g1')).toEqual([]);
  });

  it('one payment is saved and one still waits: closed for the first, and the note waits for the second', async () => {
    answer(() => json({ paidOnline: null, closed: 1 }));
    dropFeeAsk(store, 'g1', 'ms2');
    const paid = { ...two, payments: [pay({ id: 'p1', createdAt: NOW + 30_000 }), pay({ id: 'p2', createdAt: NOW + MIN })] };
    await closeWaitingFeeAsks('k1', paid, fresh(paid, ['p2']));
    expect(calls).toMatchObject([{ ref: 'ms1', agoS: 90, leftP: 100_000 }]);
    expect(readFeeAsks(store, 'g1')).toEqual([{ ref: 'ms1', at: NOW + MIN }]);
    await closeWaitingFeeAsks('k1', paid, fresh(paid));
    expect(calls[1]).toMatchObject({ ref: 'ms1', agoS: 60, leftP: 50_000 });
    expect(readFeeAsks(store, 'g1')).toEqual([]);
  });

  it('after sleep: another desk voided the receipt meanwhile, so nothing is closed', async () => {
    answer(() => json({ paidOnline: null, closed: 1 }));
    dropFeeAsk(store, 'g1', 'ms2');
    const voided = { ...two, payments: [pay({ createdAt: NOW + MIN, voided: true })] };
    await closeWaitingFeeAsks('k1', bothReady, fresh(voided));
    expect(calls).toEqual([]);
    expect(readFeeAsks(store, 'g1')).toHaveLength(1);
  });

  it('the records cannot be read, or this device has no internet: nothing is closed', async () => {
    answer(() => json({ paidOnline: null, closed: 1 }));
    await closeWaitingFeeAsks('k1', bothReady, () => Promise.reject(new Error('no internet')));
    vi.stubGlobal('navigator', { onLine: false });
    const read = fresh(bothReady);
    await closeWaitingFeeAsks('k1', bothReady, read);
    expect(read).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
    expect(readFeeAsks(store, 'g1')).toHaveLength(2);
  });

  it('the branch was changed while the records were read: nothing is closed', async () => {
    answer(() => json({ paidOnline: null, closed: 1 }));
    await closeWaitingFeeAsks('k1', bothReady, fresh({ ...bothReady, gym: makeGym({ gymId: 'g2' }) }));
    expect(calls).toEqual([]);
    expect(readFeeAsks(store, 'g1')).toHaveLength(2);
  });

  it('the desk noted the plan again while the answer was on its way: the note stays', async () => {
    dropFeeAsk(store, 'g1', 'ms1');
    answer(() => {
      noteFeeAsk(store, 'g1', 'ms2', NOW + 2 * MIN);
      return json({ paidOnline: null, closed: 1 });
    });
    await round(two);
    expect(calls).toHaveLength(1);
    expect(readFeeAsks(store, 'g1')).toEqual([{ ref: 'ms2', at: NOW + MIN, last: NOW + 2 * MIN }]);
  });

  it('online payments are not there at all (NOT_READY): forgotten, and the round goes on', async () => {
    answer(() => json({}, 404));
    await round(bothReady);
    expect(calls).toHaveLength(2);
    expect(readFeeAsks(store, 'g1')).toEqual([]);
  });

  it('another branch: only the list of the open one is tried', async () => {
    answer(() => json({ paidOnline: null, closed: 1 }));
    await round({ ...two, gym: makeGym({ gymId: 'g2' }) }, 'k2');
    expect(calls).toEqual([]);
    expect(readFeeAsks(store, 'g1')).toHaveLength(2);
  });

  it('cash with internet sends no age, as before', async () => {
    answer(() => json({ paidOnline: null, closed: 1 }));
    await settleForDesk('k1', 'fee', 'ms1', { amountP: 50_000, dueP: 150_000 });
    expect(calls).toEqual([{ url: '/api/pay/settle', key: 'k1', kind: 'fee', ref: 'ms1', amountP: 50_000, dueP: 150_000 }]);
  });
});

describe('when a note is written before cash', () => {
  const off = (why: Extract<DeskPay, { on: false }>['why']): DeskPay => ({ on: false, why });
  const on = { on: true } as DeskPay;
  let store: ReturnType<typeof memoryStore>;
  const fetched = vi.fn();
  beforeEach(() => {
    store = memoryStore();
    fetched.mockReset();
    vi.stubGlobal('localStorage', store);
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    vi.stubGlobal('fetch', fetched);
  });
  const cash = (state: DeskPay | null, kind: 'fee' | 'shop' = 'fee') => beforeDeskMoney({ key: 'k1', gymId: 'g1', state }, kind, 'ms1', { amountP: 50_000, dueP: 150_000 });

  it('the state is not known (no answer yet, no internet, a server error): noted', async () => {
    for (const state of [null, off('OFFLINE'), off('FAILED')]) {
      expect(payStateKnown(state)).toBe(false);
      expect(await cash(state)).toBeNull();
      expect(readFeeAsks(store, 'g1').map((x) => x.ref)).toEqual(['ms1']);
      dropFeeAsk(store, 'g1', 'ms1');
    }
    expect(fetched).not.toHaveBeenCalled();
  });

  it('online payments are known to be off: no note and no call', async () => {
    for (const state of [off('NOT_READY'), off('NO_MASTER_KEY'), off('DEMO')]) {
      expect(payStateKnown(state)).toBe(true);
      expect(await cash(state)).toBeNull();
      expect(readFeeAsks(store, 'g1')).toEqual([]);
    }
    expect(fetched).not.toHaveBeenCalled();
  });

  it('online payments are on: a good answer leaves no note, no answer leaves one', async () => {
    expect(payStateKnown(on)).toBe(true);
    fetched.mockImplementation(async () => new Response(JSON.stringify({ paidOnline: null, closed: 1 }), { status: 200 }));
    expect(await cash(on)).toBeNull();
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(readFeeAsks(store, 'g1')).toEqual([]);
    fetched.mockImplementation(async () => Promise.reject(new Error('no internet')));
    expect(await cash(on)).toBeNull();
    expect(readFeeAsks(store, 'g1').map((x) => x.ref)).toEqual(['ms1']);
  });

  it('a shop order is never noted', async () => {
    expect(await cash(null, 'shop')).toBeNull();
    expect(readFeeAsks(store, 'g1')).toEqual([]);
  });
});

describe('a cancelled plan, and a new request', () => {
  let store: ReturnType<typeof memoryStore>;
  const fetched = vi.fn();
  const good = async () => new Response(JSON.stringify({ paidOnline: null, closed: 1 }), { status: 200 });
  const on = { on: true } as DeskPay;
  beforeEach(() => {
    store = memoryStore();
    fetched.mockReset().mockImplementation(good);
    vi.stubGlobal('localStorage', store);
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    vi.stubGlobal('fetch', fetched);
  });

  it('a cancelled plan: noted before the call; a good answer forgets it, no answer keeps it', async () => {
    fetched.mockImplementation(async () => {
      expect(readFeeAsks(store, 'g1').map((x) => x.ref)).toEqual(['ms1']);
      return good();
    });
    await closeFeeAsk({ key: 'k1', gymId: 'g1', state: on }, 'ms1');
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(readFeeAsks(store, 'g1')).toEqual([]);
    fetched.mockImplementation(async () => Promise.reject(new Error('no internet')));
    await closeFeeAsk({ key: 'k1', gymId: 'g1', state: null }, 'ms1');
    expect(readFeeAsks(store, 'g1').map((x) => x.ref)).toEqual(['ms1']);
  });

  it('online payments are known to be off, or there is no gym key: no note and no call', async () => {
    await closeFeeAsk({ key: 'k1', gymId: 'g1', state: { on: false, why: 'NOT_READY' } }, 'ms1');
    await closeFeeAsk({ key: null, gymId: 'g1', state: on }, 'ms1');
    expect(fetched).not.toHaveBeenCalled();
    expect(readFeeAsks(store, 'g1')).toEqual([]);
  });

  it('a new request forgets the old note of its plan; a shop order leaves it', () => {
    noteFeeAsk(store, 'g1', 'ms1', NOW);
    forgetFeeAsk('g1', 'shop', 'ms1');
    forgetFeeAsk('g2', 'fee', 'ms1');
    expect(readFeeAsks(store, 'g1')).toHaveLength(1);
    forgetFeeAsk('g1', 'fee', 'ms1');
    expect(readFeeAsks(store, 'g1')).toEqual([]);
  });

  // The three places that call this (the browser tests of task 4.1 prove them on the screen).
  const src = (p: string) => readFileSync(join(__dirname, '../../src/crm', p), 'utf8').replace(/\r\n/g, '\n');
  it('the panel calls it: after a good request, after the cancel is saved, and each minute with fresh records', () => {
    expect(src('pay/CollectOnline.tsx')).toMatch(/const made = await makeRequest\([\s\S]*?\}\);\n(?: *\/\/.*\n)* *forgetFeeAsk\(gym\.gymId, p\.kind, p\.payRef\);\n *if \(made\.shopPaid\) \{\n(?: *\/\/.*\n)* *addShopPaid\(key, made\.shopPaid\);\n *return;\n *\}\n *setReq\(made\.request\);/);
    expect(src('ui/screens/MemberDetail.tsx')).toMatch(/await cancelMembership\(cancelling\.id, reason\);\n *closeFeeAsk\(cancelling\.id\);/);
    const job = src('pay/paidOnlineJob.tsx');
    expect(job).toContain('startVisiblePoll(() => closeWaitingFeeAsks(key, latest.current.snapshot, latest.current.freshRecords), CLOSE_EVERY_MS)');
    expect(job).toMatch(/const payOn = state\?\.on === true;/);
    expect(job).toMatch(/window\.addEventListener\('online', online\);/);
    expect(src('store.tsx')).toMatch(/const freshRecords = useCallback\(async \(\) => \{\n *try \{\n *if \(db\.refresh\) \{\n *await db\.refresh\(\);/);
  });
});

describe('the payment state belongs to one gym (code review, find 13)', () => {
  const gym = { upiId: null, name: 'Demo Gym', owner: true };
  const answerOf = (connectOn: boolean) => new Response(JSON.stringify({ connectOn, providers: [] }), { status: 200 });

  it('a change of branch during a reading: the new gym gets its own reading, and the late answer of the old one is not kept', async () => {
    const waiting = new Map<string, (r: Response) => void>();
    const fetched = vi.fn((_url: string, init: { body: string }) => new Promise<Response>((done) => void waiting.set((JSON.parse(init.body) as { key: string }).key, done)));
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    vi.stubGlobal('fetch', fetched);
    const a = load('branch-a', gym, true);
    const sameA = load('branch-a', gym, true);
    const b = load('branch-b', gym, true);
    expect(fetched).toHaveBeenCalledTimes(2); // one for each gym
    waiting.get('branch-b')?.(answerOf(true));
    expect(await b).toMatchObject({ on: true, connectOn: true });
    waiting.get('branch-a')?.(answerOf(false));
    expect(await a).toMatchObject({ on: true, connectOn: false });
    await sameA;
    // What is kept is still branch B's: no new reading for it.
    expect(await load('branch-b', gym, false)).toMatchObject({ connectOn: true });
    expect(fetched).toHaveBeenCalledTimes(2);
  });
});

describe('reading the payment state again while a note waits', () => {
  // The limit of one a minute lives as long as the page, so each test starts at a later hour.
  let clock = NOW + 100 * 86_400_000;
  let hours = 0;
  let store: ReturnType<typeof memoryStore>;
  const fetched = vi.fn();
  const gym = { gymId: 'g1', upiId: null, name: 'Demo Gym', owner: true };
  const noInternet = async () => Promise.reject(new Error('no internet'));
  const answers = async () => new Response(JSON.stringify({ connectOn: false, providers: [] }), { status: 200 });
  beforeEach(() => {
    hours += 1;
    clock = NOW + 100 * 86_400_000 + hours * 3_600_000;
    store = memoryStore();
    fetched.mockReset().mockImplementation(noInternet);
    vi.stubGlobal('localStorage', store);
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('fetch', fetched);
    vi.spyOn(Date, 'now').mockImplementation(() => clock);
    setDeskPay('k1', { on: false, why: 'OFFLINE' });
  });

  it('no note waits: no reading', async () => {
    await rereadDeskPay('k1', gym);
    expect(fetched).not.toHaveBeenCalled();
    noteFeeAsk(store, 'g2', 'ms9', clock); // another branch's note does not count
    await rereadDeskPay('k1', gym);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('a note waits: one reading a minute, until the state is known', async () => {
    noteFeeAsk(store, 'g1', 'ms1', clock);
    await rereadDeskPay('k1', gym);
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched.mock.calls[0][0]).toBe('/api/pay/desk');
    clock += 59_999;
    await rereadDeskPay('k1', gym);
    expect(fetched).toHaveBeenCalledTimes(1);
    clock += 1;
    fetched.mockImplementation(answers);
    await rereadDeskPay('k1', gym);
    expect(fetched).toHaveBeenCalledTimes(2);
    // Known now: no more readings, although the note still waits.
    clock += 10 * MIN;
    await rereadDeskPay('k1', gym);
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it('two at once make one reading', async () => {
    noteFeeAsk(store, 'g1', 'ms1', clock);
    await Promise.all([rereadDeskPay('k1', gym), rereadDeskPay('k1', gym)]);
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('the device says it has no internet: no reading, and the minute is not used up', async () => {
    noteFeeAsk(store, 'g1', 'ms1', clock);
    vi.stubGlobal('navigator', { onLine: false });
    await rereadDeskPay('k1', gym);
    expect(fetched).not.toHaveBeenCalled();
    vi.stubGlobal('navigator', { onLine: true });
    await rereadDeskPay('k1', gym);
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});

/**
 * R-947 (family D-14): a full browser never drops the desk's waiting payments or its offline copy
 * silently. These tests use a tiny in-memory IndexedDB stand-in whose next write can be made to
 * fail the way a full browser fails it (the transaction aborts with QuotaExceededError).
 */
import { afterEach, describe, expect, it } from 'vitest';

import { browserSavedCopy, keepForGood, type SavedGym } from '../../src/crm/data/savedCopy';
import { ROOM_WAITS, browserOutbox, isQuotaError, memoryOutbox, requestError, updateWithRoom, type OutboxItem, type OutboxStore, type Room } from '../../src/crm/data/outbox';
import { offlineReceiptGaps } from '../../src/crm/data/deskGaps';

// ------------------------------------------------------------------ a small IndexedDB stand-in

type Req = { result?: unknown; error?: unknown; onsuccess?: () => void; onerror?: () => void; onupgradeneeded?: () => void };

function quotaError(): Error {
  const e = new Error('The quota has been exceeded.');
  e.name = 'QuotaExceededError';
  return e;
}

class FakeIdb {
  stores = new Map<string, Map<unknown, unknown>>();
  /** The next transaction that writes aborts at commit (a full browser). */
  failNextWrite = false;
  /** The next put is refused by the browser itself: the request fails first, and the transaction's own error comes later. */
  failNextPut = false;

  open(name: string) {
    const req: Req = {};
    setTimeout(() => {
      const isNew = !this.stores.has(name);
      if (isNew) this.stores.set(name, new Map());
      req.result = this.db(name);
      if (isNew) req.onupgradeneeded?.();
      req.onsuccess?.();
    }, 0);
    return req;
  }

  private db(name: string) {
    const data = this.stores.get(name)!;
    const idb = this;
    return {
      createObjectStore: () => ({}),
      close: () => undefined,
      transaction: () => {
        const staged = new Map(data);
        let wrote = false;
        let refused: Req | null = null;
        const queue: Req[] = [];
        const t: { error: unknown; oncomplete?: () => void; onerror?: (ev?: unknown) => void; onabort?: () => void; objectStore: () => unknown } = {
          error: null,
          objectStore: () => store,
        };
        const op = (fn: () => unknown, write = false): Req => {
          const r: Req = {};
          r.result = fn();
          if (write) wrote = true;
          queue.push(r);
          return r;
        };
        const store = {
          get: (k: unknown) => op(() => (staged.has(k) ? JSON.parse(JSON.stringify(staged.get(k))) : undefined)),
          put: (v: unknown, k: unknown) => {
            const r = op(() => staged.set(k, JSON.parse(JSON.stringify(v))), true);
            if (idb.failNextPut) {
              idb.failNextPut = false;
              refused = r;
            }
            return r;
          },
          delete: (k: unknown) => op(() => staged.delete(k), true),
          clear: () => op(() => staged.clear(), true),
          getAllKeys: () => op(() => [...staged.keys()]),
        };
        const drain = () => {
          if (queue.length > 0) {
            const r = queue.shift()!;
            if (r === refused) {
              r.error = quotaError();
              r.onerror?.();
              t.onerror?.({ target: r }); // bubbles up while t.error is still empty
              t.error = r.error;
              t.onabort?.();
              return;
            }
            r.onsuccess?.();
            setTimeout(drain, 0);
            return;
          }
          if (wrote && idb.failNextWrite) {
            idb.failNextWrite = false;
            t.error = quotaError();
            // A quota failure at commit: only `abort` fires on the transaction.
            t.onabort?.();
            return;
          }
          data.clear();
          for (const [k, v] of staged) data.set(k, v);
          t.oncomplete?.();
        };
        setTimeout(drain, 0);
        return t;
      },
    };
  }
}

const g = globalThis as { indexedDB?: unknown };
afterEach(() => {
  delete g.indexedDB;
});

/** Resolves to 'timeout' when a promise never settles (a write that hangs for ever). */
function settle<T>(p: Promise<T>, ms = 500): Promise<{ ok: T } | { err: unknown } | 'timeout'> {
  return Promise.race([
    p.then((ok) => ({ ok }), (err: unknown) => ({ err })),
    new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), ms)),
  ]);
}

const copy = (savedAt: number): SavedGym => ({
  v: 1,
  savedAt,
  version: savedAt,
  gym: { gymId: 'g1', name: 'Iron Temple', joinCode: 'ABC123', createdAt: 1 },
  records: [],
});

// ------------------------------------------------------------------ the offline copy

describe('R-947: the offline copy on a full browser', () => {
  it('keeps the old copy when the new one does not fit (new copy written before the old one goes)', async () => {
    const idb = new FakeIdb();
    g.indexedDB = idb;
    const store = browserSavedCopy(true)!;
    await store.save('key-a', copy(100));
    idb.failNextWrite = true;
    const res = await settle(store.save('key-a', copy(200)));
    expect(res).not.toBe('timeout');
    expect(res).toHaveProperty('err');
    // The desk can still open the gym with no internet: yesterday's copy is still here.
    expect((await store.load('key-a'))?.savedAt).toBe(100);
  });

  it('the browser refuses the write itself: the reason "full" goes up, and the old copy stays', async () => {
    const idb = new FakeIdb();
    g.indexedDB = idb;
    const store = browserSavedCopy()!;
    await store.save('key-a', copy(100));
    idb.failNextPut = true;
    const err = await store.save('key-a', copy(200)).catch((e: unknown) => e);
    expect(isQuotaError(err)).toBe(true);
    expect((await store.load('key-a'))?.savedAt).toBe(100);
  });

  it('no room for both: the copy of another sign-in goes first, and the new one is kept (R-1316)', async () => {
    for (const way of ['failNextPut', 'failNextWrite'] as const) {
      const idb = new FakeIdb();
      g.indexedDB = idb;
      const store = browserSavedCopy()!;
      await store.save('key-a', copy(100));
      idb[way] = true;
      await store.save('key-b', copy(200));
      expect(await store.load('key-a'), way).toBeNull();
      expect((await store.load('key-b'))?.savedAt, way).toBe(200);
    }
  });

  it('asks the browser to keep the data, but not where a question would show (R-1316)', async () => {
    let asked = 0;
    const storage = { persist: async () => ((asked += 1), true) };
    expect(await keepForGood(storage, 'Mozilla/5.0 Chrome/140.0')).toBe(true);
    expect(await keepForGood(storage, 'Mozilla/5.0 (Windows NT 10.0; rv:145.0) Gecko/20100101 Firefox/145.0')).toBeNull();
    expect(asked).toBe(1);
    expect(await keepForGood({}, 'Chrome')).toBeNull();
    expect(await keepForGood({ persist: async () => Promise.reject(new Error('blocked')) }, 'Chrome')).toBeNull();
  });

  it('a write the browser aborts is reported as a failure, never left hanging', async () => {
    const idb = new FakeIdb();
    g.indexedDB = idb;
    const store = browserSavedCopy(true)!;
    idb.failNextWrite = true;
    const res = await settle(store.clear());
    expect(res).not.toBe('timeout');
    expect(res).toHaveProperty('err');
  });

  it('a new sign-in key still leaves only one gym on the device', async () => {
    const idb = new FakeIdb();
    g.indexedDB = idb;
    const store = browserSavedCopy(true)!;
    await store.save('key-a', copy(100));
    await store.save('key-b', copy(200));
    expect(await store.load('key-a')).toBeNull();
    expect((await store.load('key-b'))?.savedAt).toBe(200);
  });
});

// ------------------------------------------------------------------ the waiting list

const payment = (id: string): OutboxItem => ({
  id,
  kind: 'payment',
  at: 1,
  memberId: 'm1',
  records: [{ k: 'payment', id: `p-${id}`, d: { id: `p-${id}`, memberId: 'm1', amountP: 150000, receiptNo: '26/D1-0001' } }],
});

/** A store that is full until `room` is made. */
function fullUntilRoom(inner: OutboxStore): OutboxStore & { room: boolean } {
  const s = {
    room: false,
    load: (gymId: string) => inner.load(gymId),
    update: async (gymId: string, change: Parameters<OutboxStore['update']>[1]) => {
      if (!s.room) throw quotaError();
      return inner.update(gymId, change);
    },
  };
  return s;
}

/** Room with nothing to do in it, except what a test names. */
const room = (over: Partial<Room> = {}): Room => ({ make: async () => undefined, putBack: async () => undefined, pause: async () => undefined, ...over });
const add = (id: string) => (doc: Parameters<Parameters<OutboxStore['update']>[1]>[0]) => ({ ...doc, items: [...doc.items, payment(id)] });

describe('R-947: a payment taken offline is never refused because the browser is full', () => {
  it('reads a full browser in every spelling', () => {
    expect(isQuotaError(quotaError())).toBe(true);
    expect(isQuotaError({ name: 'QuotaExceededError' })).toBe(true);
    expect(isQuotaError(new Error('NS_ERROR_DOM_QUOTA_REACHED'))).toBe(true);
    expect(isQuotaError(new Error('Failed to fetch'))).toBe(false);
  });

  it('drops the offline copy of the gym (downloaded again later) and keeps the payment', async () => {
    const inner = memoryOutbox();
    const full = fullUntilRoom(inner);
    let copyDropped = 0;
    let back = 0;
    const res = await updateWithRoom(full, 'g1', add('a'), room({
      make: async () => {
        copyDropped += 1;
        full.room = true;
      },
      putBack: async () => void (back += 1),
    }));
    expect([copyDropped, back]).toEqual([1, 0]);
    expect(res.changed).toBe(true);
    expect((await inner.load('g1')).items.map((i) => i.id)).toEqual(['a']);
  });

  it('both ways a browser says "full": the copy gives way and the payment is on the device', async () => {
    for (const way of ['failNextPut', 'failNextWrite'] as const) {
      const idb = new FakeIdb();
      g.indexedDB = idb;
      const saved = browserSavedCopy()!;
      await saved.save('key-a', copy(100));
      const outbox = browserOutbox()!;
      idb[way] = true;
      const res = await updateWithRoom(outbox, 'g1', add('a'), room({ make: () => saved.clear() }));
      expect(res.changed, way).toBe(true);
      expect((await outbox.load('g1')).items.map((i) => i.id), way).toEqual(['a']);
      expect(await saved.load('key-a'), way).toBeNull();
    }
  });

  it('the room comes back a moment later: it waits, and keeps the payment once', async () => {
    const inner = memoryOutbox();
    const full = fullUntilRoom(inner);
    const waits: number[] = [];
    await updateWithRoom(full, 'g1', add('a'), room({
      pause: async (ms) => {
        waits.push(ms);
        if (waits.length === 2) full.room = true;
      },
    }));
    expect(waits).toEqual(ROOM_WAITS.slice(0, 2));
    expect((await inner.load('g1')).items.map((i) => i.id)).toEqual(['a']);
  });

  it('another failure after the copy went is thrown at once, with no wait, and the copy is put back', async () => {
    let n = 0;
    let back = 0;
    const waits: number[] = [];
    const odd: OutboxStore = {
      load: (gymId) => memoryOutbox().load(gymId),
      update: async () => {
        n += 1;
        throw n === 1 ? quotaError() : new Error('could not be opened');
      },
    };
    const r = room({ pause: async (ms) => void waits.push(ms), putBack: async () => void (back += 1) });
    await expect(updateWithRoom(odd, 'g1', () => null, r)).rejects.toThrow(/could not be opened/);
    expect([n, waits, back]).toEqual([2, [], 1]);
  });

  it('requestError: the error of the request, or null', () => {
    const e = quotaError();
    expect(requestError({ target: { error: e } })).toBe(e);
    for (const none of [undefined, null, {}, { target: null }, { target: {} }]) expect(requestError(none)).toBeNull();
  });

  it('still says so when even that does not make room (never a silent drop)', async () => {
    const full = fullUntilRoom(memoryOutbox());
    const waits: number[] = [];
    let back = 0;
    const r = room({ pause: async (ms) => void waits.push(ms), putBack: async () => void (back += 1) });
    await expect(updateWithRoom(full, 'g1', add('a'), r)).rejects.toThrow(/quota/i);
    expect([waits, back]).toEqual([[...ROOM_WAITS], 1]);
  });

  it('any other failure is not treated as a full browser (the copy stays)', async () => {
    let copyDropped = 0;
    const broken: OutboxStore = {
      load: async () => {
        throw new Error('x');
      },
      update: async () => {
        throw new Error('the waiting list on this device could not be opened');
      },
    };
    await expect(updateWithRoom(broken, 'g1', () => null, room({ make: async () => void (copyDropped += 1) }))).rejects.toThrow(/could not be opened/);
    expect(copyDropped).toBe(0);
  });
});

// ------------------------------------------------------------------ the owner sees a lost desk

const DAY = 24 * 3600_000;
const NOW = Date.UTC(2026, 11, 9, 12);
const pay = (receiptNo: string, createdAt: number) => ({ receiptNo, createdAt });

describe('R-947: a desk whose waiting payments never arrived is found from the server rows', () => {
  it('a missing offline number below a later one that arrived over a day ago is a gap', () => {
    const gaps = offlineReceiptGaps(
      [pay('2026-27/D1-0001', NOW - 3 * DAY), pay('2026-27/D1-0002', NOW - 3 * DAY), pay('2026-27/D1-0005', NOW - 2 * DAY)],
      NOW,
    );
    expect(gaps).toEqual([{ deskNo: 1, fy: '26-27', missing: ['2026-27/D1-0003', '2026-27/D1-0004'] }]);
  });

  it('waits a day before calling it lost (another desk may still be sending)', () => {
    expect(offlineReceiptGaps([pay('2026-27/D1-0001', NOW - 2 * DAY), pay('2026-27/D1-0003', NOW - 2 * 3600_000)], NOW)).toEqual([]);
  });

  it('no gap: a complete series, normal receipts, another desk, another year', () => {
    const gaps = offlineReceiptGaps(
      [
        pay('2026-27/D1-0001', NOW - 5 * DAY),
        pay('2026-27/D1-0002', NOW - 5 * DAY),
        pay('2026-27/D2-0001', NOW - 5 * DAY),
        pay('2025-26/D1-0001', NOW - 300 * DAY),
        pay('2026-27/0042', NOW - 5 * DAY),
      ],
      NOW,
    );
    expect(gaps).toEqual([]);
  });

  it('the first number of a series counts too (D1-0001 never arrived)', () => {
    expect(offlineReceiptGaps([pay('26-27/D3-0002', NOW - 2 * DAY)], NOW)).toEqual([{ deskNo: 3, fy: '26-27', missing: ['26-27/D3-0001'] }]);
  });

  it('reads branch prefixes', () => {
    expect(offlineReceiptGaps([pay('B2/26-27/D1-0003', NOW - 2 * DAY), pay('B2/26-27/D1-0001', NOW - 2 * DAY)], NOW, 'B2')).toEqual([
      { deskNo: 1, fy: '26-27', missing: ['B2/26-27/D1-0002'] },
    ]);
  });
});

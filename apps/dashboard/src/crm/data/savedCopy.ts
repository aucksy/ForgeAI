/**
 * Offline front desk, step 1 (owner #7, built R-55, 22 Oct 2026): a copy of the ONLINE gym kept on
 * this device, so the panel still opens and every member, plan and due can be looked up when the
 * internet is down. Step 2 kept desk check-ins made offline here too; step 3 (24 Oct 2026) moved
 * everything made offline (check-ins, payments, new members) to the waiting list in outbox.ts, which
 * is NOT cleared on sign-out. A copy that still carries step 2's `queued` is moved there once.
 *
 * Where: IndexedDB in this browser (a gym is far past localStorage's ~5 MB with years of
 * receipts). Which gym: the copy is filed under a one-way hash of the device's sign-in key, so
 * another gym's key (or none) can never open it. Gone: on sign-out, when the key stops working, or
 * when the owner removes this device (cloud.ts calls `clear`).
 *
 * It holds the same records the panel shows on screen, on the same desk device. The gym's privacy
 * notice says so (docs/launch/PRIVACY-NOTICE.md and -HI.md, "Where it is kept").
 */
import type { Visit } from '../types';
import type { CloudGymRow, CrmRecord, Rows } from './cloud';
import { R947_FULL_BROWSER, isQuotaError, requestError } from './outbox';

export interface SavedGym {
  /** Shape of this file; another number is ignored (never half-read). */
  v: 1;
  /** Epoch ms of the last good copy ("Last updated 7:42 pm"). */
  savedAt: number;
  version: number;
  gym: CloudGymRow;
  records: CrmRecord[];
  /** Step 2 only (read once, moved to outbox.ts; never written since step 3). */
  queued?: QueuedCheckIn[];
}

/**
 * Offline front desk, step 2 (R-55, 22 Oct 2026): a check-in at the desk while the internet is down.
 * It shows on screen at once (`visit`) and is sent with its real time when the internet is back. A
 * check-in has no receipt number, so sending it later can never clash with another desk.
 */
export interface QueuedCheckIn {
  memberId: string;
  day: string;
  source: Visit['source'];
  today: string;
  /** Epoch ms when it was made (the visit's own time on the server). */
  at: number;
  visit: Visit;
}

export interface SavedCopyStore {
  load(id: string): Promise<SavedGym | null>;
  save(id: string, copy: SavedGym): Promise<void>;
  clear(): Promise<void>;
}

/** Every row of `rows` as records (the same shape a pull brings), ready to keep. PURE. */
export function rowsToRecords(rows: Rows): CrmRecord[] {
  const out: CrmRecord[] = [];
  if (rows.gym) {
    // The gym record as the server holds it: the keys this version does not read (kept) go back flat beside the rest.
    const { kept, ...gym } = rows.gym;
    out.push({ k: 'gym', id: 'gym', d: kept ? { ...kept, ...gym } : gym });
  }
  for (const kind of ['member', 'plan', 'membership', 'payment', 'visit', 'enquiry', 'expense', 'workout_plan'] as const) {
    for (const [id, d] of rows[kind]) out.push({ k: kind, id, d });
  }
  return out;
}

/** A kept copy that can be used: this file's shape, with a gym and a list. PURE. */
export function usableCopy(raw: unknown): SavedGym | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<SavedGym>;
  if (c.v !== 1 || typeof c.version !== 'number' || typeof c.savedAt !== 'number') return null;
  if (!c.gym || typeof c.gym.gymId !== 'string' || !Array.isArray(c.records)) return null;
  if (c.queued !== undefined && !Array.isArray(c.queued)) return null;
  return c as SavedGym;
}

/** A one-way name for the sign-in key (FNV-1a, 2 x 32 bits): files the copy, never reveals the key. PURE. */
export function keyId(key: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ key.length;
  for (let i = 0; i < key.length; i += 1) {
    const c = key.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x01000197) >>> 0;
  }
  return `g${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
}

/** Is this failure "no internet" (not a refusal from the server)? PURE. */
export function isNetworkFailure(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err
        ? String((err as { message?: unknown }).message ?? '')
        : String(err ?? '');
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|timed? ?out|could not be reached/i.test(msg);
}

const DB = 'forgeai-offline';
const STORE = 'gyms';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('offline copy could not be opened'));
  });
}

function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>, abortFails = true): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        t.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        t.onerror = (ev) => {
          db.close();
          reject(requestError(ev) ?? t.error ?? new Error('offline copy not saved'));
        };
        // R-947: a full browser aborts the write at commit (QuotaExceededError) and fires only
        // `abort`: without this the save never settled and nobody knew the copy was not kept.
        // Only while the R-947 switch is on (abortFails; outbox.ts R947_FULL_BROWSER).
        if (abortFails) {
          t.onabort = () => {
            db.close();
            reject(t.error ?? new Error('offline copy not saved'));
          };
        }
      }),
  );
}

/**
 * The browser's own store (IndexedDB). One gym per device: a save replaces any older copy. R-947 (`fullBrowserSafe`,
 * default the R-947 switch, on since R-1316): the new copy is written first, and an aborted write fails.
 */
export function browserSavedCopy(fullBrowserSafe: boolean = R947_FULL_BROWSER): SavedCopyStore | undefined {
  if (typeof indexedDB === 'undefined') return undefined;
  const on = fullBrowserSafe;
  return {
    async load(id) {
      return usableCopy(await tx('readonly', (s) => s.get(id), on));
    },
    async save(id, copy) {
      if (!on) {
        // Before R-947: clear, then write (two steps).
        await tx('readwrite', (s) => s.clear(), false);
        await tx('readwrite', (s) => s.put(copy, id), false);
        return;
      }
      // R-947: ONE transaction that writes the new copy first and only then removes any other gym's.
      // It used to clear first and write after, in two steps: a full browser then kept NO copy at
      // all, and the desk could not open the gym offline. Now a write that does not fit changes
      // nothing (the transaction aborts as a whole) and yesterday's copy stays.
      const write = () =>
        tx('readwrite', (s) => {
          const put = s.put(copy, id);
          const keys = s.getAllKeys();
          keys.onsuccess = () => {
            for (const k of keys.result) if (k !== id) s.delete(k);
          };
          return put;
        });
      try {
        await write();
      } catch (e) {
        if (!isQuotaError(e)) throw e;
        // R-1316: no room for both. The copy of another sign-in or branch goes first, then one more try. This gym's own
        // older copy stays: it still opens with no internet, and the bar says from which day it is.
        const old = await tx('readonly', (s) => s.getAllKeys());
        const others = old.filter((k) => k !== id);
        if (others.length === 0) throw e;
        await tx('readwrite', (s) => {
          for (const k of others.slice(1)) s.delete(k);
          return s.delete(others[0]);
        });
        await write();
      }
    },
    async clear() {
      await tx('readwrite', (s) => s.clear(), on);
    },
  };
}

/**
 * R-1316: ask the browser not to empty this site by itself when the disk is low: what waits to be sent is only here.
 * No question shows in Chrome, Edge and Safari. Firefox would show one, so it is not asked. null: not asked, or no answer.
 */
export async function keepForGood(
  storage: { persist?: () => Promise<boolean> } | undefined = typeof navigator !== 'undefined' ? navigator.storage : undefined,
  agent: string = typeof navigator !== 'undefined' ? navigator.userAgent : '',
): Promise<boolean | null> {
  if (!storage?.persist || /firefox/i.test(agent)) return null;
  try {
    return await storage.persist();
  } catch (e) {
    console.warn('[offline desk] could not ask the browser to keep the data', e);
    return null;
  }
}

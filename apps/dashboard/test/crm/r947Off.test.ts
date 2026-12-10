/**
 * R-947 is ON HOLD (owner, 10 Dec 2026: it must not reach gyms until he approves its designs). The admin panel deploy
 * ships with its switch OFF. This file proves "off" means the desk works exactly as before R-947:
 *  - the switch line itself is false (scripts/ci/deploy_gate.py reads that line as the card's switch_proof);
 *  - the waiting list is NOT wrapped by roomyOutbox (cloud.ts fullBrowserOutbox gives back the options as given);
 *  - the offline copy is saved the old way: clear, then write, and an aborted write is not turned into a failure;
 *  - the R-947 readings (deskGaps.ts, storageBudget.ts) are imported by no file in src, so they are not in the build.
 * r947DeviceFull.test.ts and r947StorageBudget.test.ts keep testing the switched-on behaviour for the day he says yes.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { fullBrowserOutbox } from '../../src/crm/data/cloud';
import { R947_FULL_BROWSER, memoryOutbox } from '../../src/crm/data/outbox';
import { browserSavedCopy, type SavedCopyStore } from '../../src/crm/data/savedCopy';

const SRC = join(__dirname, '../../src');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? sourceFiles(join(dir, d.name)) : /\.(ts|tsx)$/.test(d.name) ? [join(dir, d.name)] : [],
  );
}

const g = globalThis as { indexedDB?: unknown };
afterEach(() => {
  delete g.indexedDB;
});

/** Records every IndexedDB call, in order, and lets each transaction complete. */
function recordingIdb(log: string[]) {
  const data = new Map<unknown, unknown>();
  return {
    open() {
      const req: { result?: unknown; onsuccess?: () => void; onupgradeneeded?: () => void } = {};
      setTimeout(() => {
        req.result = {
          createObjectStore: () => ({}),
          close: () => undefined,
          transaction: () => {
            const t: { oncomplete?: () => void; onerror?: () => void; onabort?: () => void; error: null; objectStore: () => unknown } = {
              error: null,
              objectStore: () => store,
            };
            const r = (name: string, fn: () => unknown) => {
              log.push(name);
              return { result: fn() } as { result: unknown; onsuccess?: () => void };
            };
            const store = {
              get: (k: unknown) => r('get', () => data.get(k)),
              put: (v: unknown, k: unknown) => r('put', () => data.set(k, v)),
              clear: () => r('clear', () => data.clear()),
              delete: (k: unknown) => r('delete', () => data.delete(k)),
              getAllKeys: () => r('getAllKeys', () => [...data.keys()]),
            };
            setTimeout(() => {
              log.push(`abort-handler:${t.onabort ? 'yes' : 'no'}`);
              t.oncomplete?.();
            }, 0);
            return t;
          },
        };
        req.onsuccess?.();
      }, 0);
      return req;
    },
  };
}

describe('R-947 switched off for the admin panel (owner hold, 10 Dec 2026)', () => {
  it('the switch is off', () => {
    expect(R947_FULL_BROWSER).toBe(false);
  });

  it('the waiting list is not wrapped: the options come back as given', () => {
    const outbox = memoryOutbox();
    const saved: SavedCopyStore = { load: async () => null, save: async () => undefined, clear: async () => undefined };
    const opts = { outbox, saved };
    expect(fullBrowserOutbox(opts)).toBe(opts);
    expect(fullBrowserOutbox(opts).outbox).toBe(outbox);
    // Switched on, it is wrapped (the behaviour the on-tests cover).
    expect(fullBrowserOutbox(opts, true).outbox).not.toBe(outbox);
  });

  it('the offline copy is saved the old way: clear, then write, with no abort handler', async () => {
    const log: string[] = [];
    g.indexedDB = recordingIdb(log);
    await browserSavedCopy()!.save('key-a', { v: 1, savedAt: 1, version: 1, gym: { gymId: 'g1', name: 'G', joinCode: 'A', createdAt: 1 }, records: [] } as never);
    expect(log).toEqual(['clear', 'abort-handler:no', 'put', 'abort-handler:no']);
  });

  it('switched on it writes the new copy first (the R-947 order)', async () => {
    const log: string[] = [];
    g.indexedDB = recordingIdb(log);
    await browserSavedCopy(true)!.save('key-a', { v: 1, savedAt: 1, version: 1, gym: { gymId: 'g1', name: 'G', joinCode: 'A', createdAt: 1 }, records: [] } as never);
    expect(log).toEqual(['put', 'getAllKeys', 'abort-handler:yes']);
  });

  it('no file in src imports the R-947 readings (deskGaps.ts, storageBudget.ts)', () => {
    const users = sourceFiles(SRC).filter((f) => /from\s+['"][^'"]*\/(deskGaps|storageBudget)['"]/.test(readFileSync(f, 'utf8')));
    expect(users).toEqual([]);
  });
});

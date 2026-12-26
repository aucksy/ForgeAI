/**
 * R-1316 (R-947, his yes of 26 Dec 2026 for the protection only): the protection of a full desk computer is ON, and its
 * three warning screens stay off. This file proves both:
 *  - the switch line is true, and the new offline copy is written first (what a full device keeps: offlinePayments.test.ts);
 *  - the readings behind the warning screens (deskGaps.ts, storageBudget.ts) are imported by no file in src;
 *  - switched off again, the desk works as before R-947 (the way back).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { R947_FULL_BROWSER } from '../../src/crm/data/outbox';
import { browserSavedCopy } from '../../src/crm/data/savedCopy';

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

describe('R-1316: the protection is on, the warning screens are not', () => {
  it('the switch is on', () => {
    expect(R947_FULL_BROWSER).toBe(true);
  });

  it('switched off, the offline copy is saved the old way: clear, then write, with no abort handler', async () => {
    const log: string[] = [];
    g.indexedDB = recordingIdb(log);
    await browserSavedCopy(false)!.save('key-a', { v: 1, savedAt: 1, version: 1, gym: { gymId: 'g1', name: 'G', joinCode: 'A', createdAt: 1 }, records: [] } as never);
    expect(log).toEqual(['clear', 'abort-handler:no', 'put', 'abort-handler:no']);
  });

  it('as shipped it writes the new copy first', async () => {
    const log: string[] = [];
    g.indexedDB = recordingIdb(log);
    await browserSavedCopy()!.save('key-a', { v: 1, savedAt: 1, version: 1, gym: { gymId: 'g1', name: 'G', joinCode: 'A', createdAt: 1 }, records: [] } as never);
    expect(log).toEqual(['put', 'getAllKeys', 'abort-handler:yes']);
  });

  it('no warning screen: no file in src imports the R-947 readings (deskGaps.ts, storageBudget.ts)', () => {
    const users = sourceFiles(SRC).filter((f) => /from\s+['"][^'"]*\/(deskGaps|storageBudget)['"]/.test(readFileSync(f, 'utf8')));
    expect(users).toEqual([]);
  });
});

/**
 * R-942 (owner, 8 Dec 2026: "So none of the workout data is backed up anywhere? ... Didn't we decide to backup this
 * data on supabase?" then "Okay build it"). The backup never stops silently:
 * 1. a sign-in (and "Bring back my workouts") wakes every waiting change, not only the internet coming back;
 * 2. the status line names the true reason, never "the internet" for every reason, and says when it last saved;
 * 3. the sign-in key lives in this device's secure store, never in a device backup (a restored old key ended his
 *    sign-in on 5 Dec); a key still in the old place moves once;
 * 4. after a sign-in the saved copy comes back by itself: no restore question.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));

import { ACCOUNT_WORDS, copyStatusLine } from '@/cloud/accountWords';
import { makeSessionStore, SESSION_PIECE_CHARS } from '@/cloud/sessionStore';

const SRC = join(__dirname, '..', '..', 'src');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8');
const when = (ms: number): string => `at ${ms}`;
const S = { waiting: 0, lastAt: null as number | null, needsSignIn: false, full: false, reason: null as 'offline' | 'signed-out' | 'server' | 'refused' | null };

describe('1. a sign-in wakes every waiting change', () => {
  it('wakeWaitingCopies makes every row due now except the ones the server refused', async () => {
    const c = await import('@/cloud/copyLocal');
    const ran: [string, unknown[]][] = [];
    await c.wakeWaitingCopies({ runAsync: async (sql: string, args: unknown[] = []) => void ran.push([sql, args]) } as never);
    expect(ran).toHaveLength(1);
    const [sql, args] = ran[0];
    expect(sql).toMatch(/UPDATE cloud_copy_queue SET next_try_at = 0/);
    expect(sql).toMatch(/last_error IS NULL OR last_error <> \?/);
    expect(args).toEqual(['refused']);
  });

  it('is called when a sign-in is kept and after Bring back works', () => {
    const adopt = read('cloud/account.ts');
    expect(adopt.slice(adopt.indexOf('async function adoptSignIn'))).toMatch(/wakeWaitingCopies\(/);
    const store = read('store/accountStore.ts');
    const bring = store.slice(store.indexOf('bringBack: async'), store.indexOf('bringBack: async') + 1500);
    expect(bring).toMatch(/wakeWaitingCopies\(/);
  });
});

describe('2. the status line says the true reason', () => {
  it('blames the internet only when the internet was the reason', () => {
    expect(copyStatusLine({ ...S, waiting: 2, reason: 'offline' }, when)).toMatch(/waiting for the internet/);
    for (const reason of ['signed-out', 'server', null] as const) {
      const line = copyStatusLine({ ...S, waiting: 2, reason }, when);
      expect(line, String(reason)).not.toMatch(/internet/);
      expect(line).toBe(ACCOUNT_WORDS.notSavedYet(2));
    }
  });

  it('says when it last saved while changes wait', () => {
    expect(copyStatusLine({ ...S, waiting: 1, reason: 'server', lastAt: 5 }, when)).toBe(`${ACCOUNT_WORDS.notSavedYet(1)} Last saved: at 5.`);
    expect(copyStatusLine({ ...S, waiting: 1, reason: 'offline', lastAt: 5 }, when)).toBe(`${ACCOUNT_WORDS.waiting(1)} Last saved: at 5.`);
  });

  it('only refused changes left: says a person has to look, never "tries again"', () => {
    expect(copyStatusLine({ ...S, waiting: 1, reason: 'refused' }, when)).toBe(ACCOUNT_WORDS.refusedWaiting(1));
  });

  it('signed out still asks to sign in, first', () => {
    expect(copyStatusLine({ ...S, waiting: 2, reason: 'signed-out', needsSignIn: true }, when)).toBe(ACCOUNT_WORDS.needsSignIn);
  });

  it('the reason comes from the oldest waiting change, read from the queue', () => {
    expect(read('cloud/copySync.ts')).toMatch(/reason: await waitingReason\(\)/);
    expect(read('cloud/copyLocal.ts')).toMatch(/SELECT last_error FROM cloud_copy_queue WHERE last_error IS NULL OR last_error <> \? ORDER BY edited_at/);
  });
});

describe('3. the sign-in key never travels in a device backup', () => {
  const fakes = () => {
    const secure = new Map<string, string>();
    const legacy = new Map<string, string>();
    const store = makeSessionStore({
      secure: {
        get: async (k) => secure.get(k) ?? null,
        set: async (k, v) => void secure.set(k, v),
        del: async (k) => void secure.delete(k),
      },
      legacy: {
        get: async (k) => legacy.get(k) ?? null,
        del: async (k) => void legacy.delete(k),
      },
    });
    return { secure, legacy, store };
  };

  it('a long session is kept in pieces and read back whole, also by a fresh start', async () => {
    const { secure, legacy, store } = fakes();
    const value = 'x'.repeat(5000) + 'é';
    await store.setItem('sb-key', value);
    expect(await store.getItem('sb-key')).toBe(value);
    for (const v of secure.values()) expect(v.length).toBeLessThanOrEqual(SESSION_PIECE_CHARS);
    expect(secure.size).toBeGreaterThan(2);
    const again = makeSessionStore({
      secure: { get: async (k) => secure.get(k) ?? null, set: async (k, v) => void secure.set(k, v), del: async (k) => void secure.delete(k) },
      legacy: { get: async (k) => legacy.get(k) ?? null, del: async (k) => void legacy.delete(k) },
    });
    expect(await again.getItem('sb-key')).toBe(value);
  });

  it('a write that dies half way keeps the last whole key', async () => {
    const secure = new Map<string, string>();
    let fail = false;
    const back = {
      secure: {
        get: async (k: string) => secure.get(k) ?? null,
        set: async (k: string, v: string) => {
          if (fail && k.endsWith('.1')) throw new Error('killed');
          secure.set(k, v);
        },
        del: async (k: string) => void secure.delete(k),
      },
      legacy: { get: async () => null, del: async () => undefined },
    };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await makeSessionStore(back).setItem('k', 'a'.repeat(3000));
    fail = true;
    await makeSessionStore(back).setItem('k', 'b'.repeat(3000));
    expect(await makeSessionStore(back).getItem('k')).toBe('a'.repeat(3000));
    warn.mockRestore();
  });

  it('a shorter session leaves no old pieces behind; remove clears all', async () => {
    const { secure, store } = fakes();
    await store.setItem('k', 'y'.repeat(5000));
    await store.setItem('k', 'short');
    expect(await store.getItem('k')).toBe('short');
    expect(secure.size).toBe(2); // the index and one piece
    await store.removeItem('k');
    expect(await store.getItem('k')).toBeNull();
    expect(secure.size).toBe(0);
  });

  it('a key in the old place is never used, only deleted (a backup may have brought it back)', async () => {
    const { legacy, store } = fakes();
    legacy.set('k', 'old-session');
    expect(await store.getItem('k')).toBeNull();
    expect(legacy.has('k')).toBe(false);
  });

  it('a failed write still keeps the sign-in until the app closes', async () => {
    const store = makeSessionStore({
      secure: { get: async () => null, set: async () => { throw new Error('keystore'); }, del: async () => undefined },
      legacy: { get: async () => null, del: async () => undefined },
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await store.setItem('k', 'new-session');
    expect(await store.getItem('k')).toBe('new-session');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('an unreadable secure store reads as signed out, never a crash', async () => {
    const store = makeSessionStore({
      secure: { get: async () => { throw new Error('keystore reset'); }, set: async () => undefined, del: async () => undefined },
      legacy: { get: async () => null, del: async () => undefined },
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await store.getItem('k')).toBeNull();
    warn.mockRestore();
  });

  it('the server sign-in uses it, and the iPhone key never leaves this phone', () => {
    const client = read('cloud/client.ts');
    // R-1132: through a door that shuts at a sign-out; behind it is the same store.
    expect(client).toMatch(/const own = closableStorage\(\);/);
    expect(client).toMatch(/storage: own\.storage/);
    expect(read('cloud/sessionStore.ts')).toMatch(/getItem: async \(k\) => \(open \? sessionStorage\.getItem\(k\) : null\)/);
    expect(client).not.toMatch(/storage: AsyncStorage/);
    expect(read('cloud/sessionStore.ts')).toMatch(/AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY/);
  });
});

describe('4. after a sign-in the saved copy comes back by itself', () => {
  it('no restore question, whatever the phone holds', async () => {
    const ra = await import('@/cloud/restoreAsk');
    for (const n of [0, 1, 2, 500]) expect(await ra.shouldAsk(n)).toBe(false);
  });
});

describe('R-942 G5 (fresh-eyes 9 Dec): a waiting line never leaves the member wondering if the workout is lost', () => {
  it('both not-saved lines say the changes are safe on this phone, singular and plural', () => {
    expect(ACCOUNT_WORDS.notSavedYet(1)).toBe('1 change is not saved to your account yet. It is safe on this phone, and MettleUp tries again by itself.');
    expect(ACCOUNT_WORDS.notSavedYet(2)).toContain('They are safe on this phone');
    expect(ACCOUNT_WORDS.refusedWaiting(1)).toBe('1 change could not be saved to your account. It is safe on this phone. Please tell us in Settings, Help and feedback.');
    expect(ACCOUNT_WORDS.refusedWaiting(3)).toContain('3 changes could not be saved to your account. They are safe');
  });
});

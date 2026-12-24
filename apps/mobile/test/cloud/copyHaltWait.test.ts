/**
 * join-one-journey (review, 24 Dec 2026): haltCopyAndWait stops waiting at its limit, also while a copy is being sent. A
 * copy that hung (a very slow network) kept the join page waiting for minutes. "Could not stop" (false) deletes and
 * forgets nothing: forgetDeadAccount (test/cloud/deadAccount.test.ts) and "Delete my account" let the copy go on.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ end: (): void => undefined, fail: (_e: Error): void => undefined }));
// The copy hangs at its first step until the test ends it.
vi.mock('@/cloud/copyLocal', () => ({
  initCloudCopySchema: () =>
    new Promise<void>((resolve, reject) => {
      h.end = resolve;
      h.fail = reject;
    }),
}));
vi.mock('@/db', () => ({ getDb: () => ({}), getMeta: async () => null, setMeta: async () => undefined }));
vi.mock('@/db/writeQueue', () => ({ enqueueWrite: async (f: () => unknown) => f(), onWriteDone: () => () => undefined }));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => false }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/tracker/db/dataStamp', () => ({ dataStamp: async () => 'x' }));

import { drainCopy, haltCopyAndWait, setCopyPaused } from '@/cloud/copySync';

let sending: Promise<unknown> = Promise.resolve();
beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  sending = drainCopy().catch(() => undefined);
});
afterEach(async () => {
  h.end();
  await sending;
  setCopyPaused(false);
});

/** 'waits' = no answer yet after this many milliseconds. */
const within = (p: Promise<boolean>, ms: number): Promise<boolean | 'waits'> => Promise.race([p, new Promise<'waits'>((r) => setTimeout(() => r('waits'), ms))]);

describe('haltCopyAndWait keeps its limit', () => {
  it('a copy that hangs: "could not stop" at the limit, not when the copy ends', async () => {
    expect(await within(haltCopyAndWait(40), 1500)).toBe(false);
  });
  it('a copy that ends in time: true, long before the limit', async () => {
    const halt = haltCopyAndWait(60_000);
    h.end();
    expect(await within(halt, 1500)).toBe(true);
  });
  it('a copy that fails in time has stopped too', async () => {
    const halt = haltCopyAndWait(60_000);
    h.fail(new Error('no database'));
    expect(await within(halt, 1500)).toBe(true);
  });
  it('the timer of the limit goes when the copy ends first', async () => {
    const set = vi.spyOn(globalThis, 'setTimeout');
    const cleared = vi.spyOn(globalThis, 'clearTimeout');
    const halt = haltCopyAndWait(45_678);
    h.end();
    expect(await halt).toBe(true);
    const at = set.mock.calls.findIndex((c) => Number(c[1]) > 40_000);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(cleared.mock.calls.length).toBeGreaterThan(0);
    set.mockRestore();
    cleared.mockRestore();
  });
});

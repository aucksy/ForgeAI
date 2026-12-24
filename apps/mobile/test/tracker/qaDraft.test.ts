/**
 * R-1132 (D7b): mettleup://qa-draft?reads=fail (tracker/services/qaDraft.ts). A store build (no 'readFail' stand-in)
 * can never be made to fail by the link; a QA build fails as many reads as asked, also after the app is closed.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ extra: {} as { qaStandIns?: string[] }, meta: new Map<string, string>() }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: h.extra } } }));
vi.mock('@/db', () => ({
  getMeta: async (k: string) => h.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void h.meta.set(k, v),
}));

import { armQaDraft, hasDraftStandIn, QA_DRAFT_READS_KEY, qaDraftCount, qaDraftRead } from '@/tracker/services/qaDraft';

beforeEach(() => {
  delete h.extra.qaStandIns;
  h.meta.clear();
});

describe('the qa-draft link', () => {
  it('reads=fail is 3 reads, n names another number (20 at most); anything else is none', () => {
    expect(qaDraftCount({ reads: 'fail' })).toBe(3);
    expect(qaDraftCount({ reads: 'fail', n: '6' })).toBe(6);
    expect(qaDraftCount({ reads: 'fail', n: '99' })).toBe(20);
    expect(qaDraftCount({ reads: 'fail', n: 'x' })).toBe(3);
    expect(qaDraftCount({ reads: 'ok', n: '6' })).toBe(0);
    expect(qaDraftCount({})).toBe(0);
  });

  it('NEGATIVE: a store build ignores it, even with a count left in the database', async () => {
    expect(hasDraftStandIn(h.extra)).toBe(false);
    expect(hasDraftStandIn(undefined)).toBe(false);
    expect(await armQaDraft(3)).toBe(false);
    expect(h.meta.size).toBe(0);
    h.meta.set(QA_DRAFT_READS_KEY, '3');
    await expect(qaDraftRead()).resolves.toBeUndefined();
    expect(h.meta.get(QA_DRAFT_READS_KEY)).toBe('3');
  });

  it('a QA build: the next 3 reads fail, then reads work; 0 takes it back', async () => {
    h.extra.qaStandIns = ['readFail'];
    expect(await armQaDraft(3)).toBe(true);
    for (let i = 0; i < 3; i += 1) await expect(qaDraftRead()).rejects.toThrow('failed on purpose');
    await expect(qaDraftRead()).resolves.toBeUndefined();
    expect(h.meta.get(QA_DRAFT_READS_KEY)).toBe('');
    await armQaDraft(6);
    await armQaDraft(0);
    await expect(qaDraftRead()).resolves.toBeUndefined();
  });
});

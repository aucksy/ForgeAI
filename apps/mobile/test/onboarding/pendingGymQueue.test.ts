/**
 * TF-210 (phone run 50858034600, U917 L4): Android Back on the join screen ("Verify later") saves the gym and finishes
 * setup at the same moment. Setup writes on its own connection; the save went round the write queue, so it could commit
 * beside setup, which then failed with "database is locked" and asked "Kilograms or pounds?".
 * This test proves the ORDER only (the database is made up here); uat-rel-r917-life.yaml covers the real screen.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const log = vi.hoisted(() => [] as string[]);
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => null }));
vi.mock('@/db', () => ({
  getMeta: async () => null,
  setMeta: async () => {
    log.push('gym write');
  },
}));

import { enqueueWrite } from '@/db/writeQueue';
import { clearPendingGym, savePendingGym } from '@/onboarding/pendingGym';

const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Stands for setup's transaction: nothing else may write while it runs. */
const setup = () =>
  enqueueWrite(async () => {
    log.push('setup starts');
    await tick(20);
    log.push('setup ends');
  });

describe('TF-210: the gym to verify later is saved through the write queue', () => {
  beforeEach(() => {
    log.length = 0;
  });

  it('the reported moment: the gym save and setup start together; the save never lands while setup runs', async () => {
    const saved = savePendingGym({ joinCode: 'ABC123', gymName: 'QA Test Gym' });
    await Promise.all([saved, setup()]);
    expect(log.filter((l) => l === 'gym write')).toHaveLength(1);
    expect(log.indexOf('setup ends')).toBe(log.indexOf('setup starts') + 1);
  });

  it('forgetting the gym waits for a running write too', async () => {
    const s = setup();
    await tick(5);
    await Promise.all([clearPendingGym(), s]);
    expect(log).toEqual(['setup starts', 'setup ends', 'gym write']);
  });

  it('negative: a gym with no usable code writes nothing', async () => {
    await savePendingGym({ joinCode: '', gymName: 'QA Test Gym' });
    expect(log).toEqual([]);
  });
});

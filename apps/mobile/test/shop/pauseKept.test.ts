/** R-1206 (F401): the pause that the phone keeps, so its line shows with no internet and before the gym answers. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));

import { GymJobStopped } from '@/shop/gymJobStopped';
import { keepPause, PAUSE_STORAGE_KEY, readKeptPause } from '@/shop/pauseKept';

const PAUSE = { from: '2026-11-03', to: '2026-11-09' };
const mine = async (): Promise<void> => undefined;

beforeEach(() => mem.clear());

describe('the kept pause', () => {
  it('comes back for this member only', async () => {
    await keepPause('m1', PAUSE, mine);
    expect(await readKeptPause('m1')).toEqual(PAUSE);
    expect(await readKeptPause('m2')).toBeNull();
  });

  it('no pause any more: the kept one goes', async () => {
    await keepPause('m1', PAUSE, mine);
    await keepPause('m1', null, mine);
    expect(mem.has(PAUSE_STORAGE_KEY)).toBe(false);
  });

  it('negative: after an erase or another gym nothing is kept and nothing is removed', async () => {
    const gone = async (): Promise<void> => {
      throw new GymJobStopped();
    };
    await keepPause('m1', PAUSE, gone);
    expect(mem.size).toBe(0);
    await keepPause('m1', PAUSE, mine);
    await keepPause('m1', null, gone);
    expect(await readKeptPause('m1')).toEqual(PAUSE);
  });

  it('a kept value that cannot be read is no pause', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (const bad of ['{', 'null', '7', JSON.stringify({ memberId: 'm1' }), JSON.stringify({ memberId: 'm1', from: '2026-11-09', to: '2026-11-03' })]) {
      mem.set(PAUSE_STORAGE_KEY, bad);
      expect(await readKeptPause('m1')).toBeNull();
    }
    warn.mockRestore();
  });
});

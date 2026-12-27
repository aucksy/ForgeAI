/**
 * R-1270 (openspec erase-clears-the-watch): the step of the erase that tells the watch to forget its copy, with the real
 * eraseDevice.ts and restCard.ts and a stand-in for the phone's native part.
 *
 *  - it is tried once more, then it counts as failed, and the next start does it while the phone is empty;
 *  - an older native part, or none (iPhone), fails nothing;
 *  - signing out and deleting only the account never tell the watch to forget.
 */
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import { join } from 'node:path';

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

// react-native and the other native packages share one stub file, so this one stand-in is all of them: the phone's
// storage (eraseFakes.ts), and an Android phone, because only there does restCard.ts load its native part.
vi.mock('react-native', async () => {
  const { fakeNative } = await import('./eraseFakes');
  return { ...fakeNative, Platform: { OS: 'android' } };
});
vi.mock('@/lib/keys', () => ({
  setOpenAiKey: async () => undefined,
  setAnthropicKey: async () => undefined,
  setGroqKey: async () => undefined,
}));

import { mem, resetFakes } from './eraseFakes';
import { eraseWatchCopy, retryEraseLeft } from '@/onboarding/eraseDevice';
import { ERASE_LEFT_KEY } from '@/onboarding/eraseList';
import { syncWatchAccent } from '@/tracker/services/restCard';

/** The phone's native part. restCard.ts loads it with require() inside a function, which vi.mock does not reach (as in restDone.test.ts). */
const native: { clearWatch?: () => boolean; setWatchAccent: (hex: string | null) => boolean } = { setWatchAccent: () => true };
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const realLoad = loader._load;
loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'expo-modules-core') {
    return { requireOptionalNativeModule: (n: string) => (n === 'ForgeRest' ? native : null) };
  }
  return realLoad.call(this, request, ...rest);
};
afterAll(() => {
  loader._load = realLoad;
});

const noFiles = {
  documentDirectory: null,
  cacheDirectory: null,
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [] as string[],
};
const leaveNote = (): void => void mem.set(ERASE_LEFT_KEY, JSON.stringify({ steps: ['watch'], files: [] }));

const clear = vi.fn<() => boolean>();

beforeEach(() => {
  resetFakes();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  clear.mockReset();
  clear.mockReturnValue(true);
  native.clearWatch = clear;
});

describe('the step that tells the watch to forget (R-1270)', () => {
  it('tells it once', async () => {
    await expect(eraseWatchCopy()).resolves.toEqual([]);
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it('it fails one time: tried again at once, and nothing is left', async () => {
    clear.mockImplementationOnce(() => {
      throw new Error('Play services');
    });
    await expect(eraseWatchCopy()).resolves.toEqual([]);
    expect(clear).toHaveBeenCalledTimes(2);
  });

  it('it fails two times: the step is named as failed', async () => {
    clear.mockImplementation(() => {
      throw new Error('Play services');
    });
    await expect(eraseWatchCopy()).resolves.toEqual(['watch']);
    expect(clear).toHaveBeenCalledTimes(2);
  });

  it('the phone\'s part answers "no" (it has no context): that is a failure too', async () => {
    clear.mockReturnValue(false);
    await expect(eraseWatchCopy()).resolves.toEqual(['watch']);
  });

  it('an older native part does not know it: nothing fails', async () => {
    delete native.clearWatch;
    await expect(eraseWatchCopy()).resolves.toEqual([]);
    expect(clear).not.toHaveBeenCalled();
  });

  it('after it the next workout hands the gym\'s colour over again, also the same one', async () => {
    const hand = vi.fn((_hex: string | null) => true);
    native.setWatchAccent = hand;
    syncWatchAccent();
    hand.mockClear();
    syncWatchAccent();
    expect(hand).not.toHaveBeenCalled(); // the same colour goes once
    await eraseWatchCopy();
    syncWatchAccent();
    expect(hand).toHaveBeenCalledTimes(1);
  });
});

describe('what an erase left for the next start', () => {
  it('while the phone is empty the watch is told then, and the note goes', async () => {
    leaveNote();
    await retryEraseLeft({ hasProfile: false, fs: noFiles });
    expect(clear).toHaveBeenCalledTimes(1);
    expect(mem.has(ERASE_LEFT_KEY)).toBe(false);
  });

  it('it fails again: the note stays', async () => {
    leaveNote();
    clear.mockReturnValue(false);
    await retryEraseLeft({ hasProfile: false, fs: noFiles });
    expect(JSON.parse(mem.get(ERASE_LEFT_KEY) ?? '{}')).toEqual({ steps: ['watch'], files: [] });
  });

  it('the watch is told first: a slow step before it could give a new workout time to start', async () => {
    const order: string[] = [];
    clear.mockImplementation(() => order.push('watch') > 0);
    const slow = {
      ...noFiles,
      cacheDirectory: 'cache/',
      readDirectoryAsync: async () => {
        order.push('cache');
        return [] as string[];
      },
    };
    mem.set(ERASE_LEFT_KEY, JSON.stringify({ steps: ['cache', 'watch'], files: [] }));
    await retryEraseLeft({ hasProfile: false, fs: slow });
    expect(order).toEqual(['watch', 'cache']);
  });

  it('negative: someone set the app up meanwhile: the watch is not told', async () => {
    leaveNote();
    await retryEraseLeft({ hasProfile: true, fs: noFiles });
    expect(clear).not.toHaveBeenCalled();
    expect(mem.has(ERASE_LEFT_KEY)).toBe(false);
  });
});

describe('[source-text check] the copy of the watch\'s screen diary goes on both sides', () => {
  const read = (file: string): string => readFileSync(join(__dirname, '../..', file), 'utf8');
  /** The text of one Kotlin function, up to its closing brace at two spaces. */
  const body = (src: string, name: string): string => new RegExp(`\\n  fun ${name}\\([\\s\\S]*?\\n  \\}`).exec(src)?.[0] ?? '';

  it('the phone deletes its own copy of the item', () => {
    const fn = body(read('modules/forge-rest/android/src/main/java/com/forgeai/rest/WearSync.kt'), 'clearWatch');
    expect(fn).toContain('.path(WearWire.PATH_WATCH_DIAG)');
    expect(fn).toContain('.deleteDataItems(uri)');
  });

  it('the watch deletes the item that it wrote', () => {
    const fn = body(read('android/wear/src/main/java/com/forgeai/wear/AmbientDiag.kt'), 'forget');
    expect(fn).toContain('.path(PATH)');
    expect(fn).toContain('.deleteDataItems(uri)');
  });
});

describe('negative: the workouts stay on the phone, so the watch keeps its copy', () => {
  it.each(['cloud/account.ts', 'onboarding/db/dataActions.ts'])('%s never tells the watch to forget', (file) => {
    const src = readFileSync(join(__dirname, '../../src', file), 'utf8');
    expect(src).not.toMatch(/clearWatch|eraseWatchCopy/);
  });
});

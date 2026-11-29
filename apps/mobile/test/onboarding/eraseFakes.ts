/**
 * R-632: one stand-in for the phone's storage and pop-up calls in the erase tests.
 *
 * In this test lane AsyncStorage, expo-notifications and expo-file-system all resolve to the same native
 * stub (vitest.config.ts), so a test that mocks one of them mocks them all. This fake therefore carries
 * every call the erase makes on any of them: an in-memory AsyncStorage, the three pop-up calls, and no
 * file folders (so the file steps do nothing; they are tested on their own in eraseLeftBehind.test.ts).
 */
import { vi } from 'vitest';

export const mem = new Map<string, string>();

export const notifications = {
  unregisterForNotificationsAsync: vi.fn(async () => undefined),
  cancelAllScheduledNotificationsAsync: vi.fn(async () => undefined),
  dismissAllNotificationsAsync: vi.fn(async () => undefined),
};

const storage = {
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
  removeItem: async (k: string) => void mem.delete(k),
  mergeItem: async (k: string, v: string) => void mem.set(k, v),
  getAllKeys: async () => [...mem.keys()],
  multiRemove: async (keys: readonly string[]) => {
    for (const k of keys) mem.delete(k);
  },
  multiGet: async (keys: readonly string[]) => keys.map((k) => [k, mem.get(k) ?? null] as const),
};

/** The module every stubbed specifier resolves to in these tests. */
export const fakeNative = {
  __esModule: true,
  default: storage,
  ...storage,
  ...notifications,
  documentDirectory: null,
  cacheDirectory: null,
};

export function resetFakes(): void {
  mem.clear();
  for (const f of Object.values(notifications)) {
    f.mockReset();
    f.mockImplementation(async () => undefined);
  }
}

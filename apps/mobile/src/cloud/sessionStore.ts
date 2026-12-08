/**
 * R-942 (owner, 8 Dec 2026): where the server sign-in key lives. Never in a device backup.
 *
 * On 5 Dec 2026 he reinstalled the app. Android's own backup brought AsyncStorage back, and with it an OLD sign-in
 * key. The server saw an already-used key, took it as stolen and ended the sign-in on every phone; the copy then
 * stopped. So the key now lives in this device's secure store (expo-secure-store):
 * - Android: the "SecureStore" file is excluded in our backup rules (plugins/backup-rules), and its Keystore key never
 *   leaves the phone anyway.
 * - iPhone: the Keychain with AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: never in a backup or on a new phone, and still
 *   writable while the phone is locked (a background renewal must never lose the new key).
 * A restored or new phone therefore starts signed out (cleanly), never with an old key.
 *
 * The key is a few KB; it is kept in pieces of at most 1,800 characters. A write puts the pieces under a NEW version
 * name, then switches the index in one write, then deletes the old version: a kill mid-write leaves the old key whole.
 * The value is kept in memory too, so each server call does not decrypt it again.
 * A key still in the old place (AsyncStorage) is never used and is deleted on the first read: it may be an old key a
 * backup brought back (both G2 reviewers, 8 Dec 2026). Each phone signs in once after this update.
 */
export const SESSION_PIECE_CHARS = 1800;

export interface SecureBackend {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  del(key: string): Promise<void>;
}

export interface LegacyBackend {
  get(key: string): Promise<string | null>;
  del(key: string): Promise<void>;
}

export interface SessionStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** SecureStore keys allow letters, digits, ".", "-" and "_" only. PURE. */
const safe = (key: string): string => key.replace(/[^A-Za-z0-9._-]/g, '_');

export function makeSessionStore(b: { secure: SecureBackend; legacy: LegacyBackend }): SessionStore {
  const memory = new Map<string, string | null>();
  const indexKey = (k: string) => `${safe(k)}.index`;
  const pieceKey = (k: string, ver: string, i: number) => `${safe(k)}.${ver}.${i}`;
  const parseIndex = (ix: string | null): { ver: string; count: number } | null => {
    if (!ix) return null;
    const [ver, n] = ix.split(':');
    const count = Number(n);
    return ver && Number.isInteger(count) && count > 0 ? { ver, count } : null;
  };

  const readSecure = async (k: string): Promise<string | null> => {
    const ix = parseIndex(await b.secure.get(indexKey(k)));
    if (!ix) return null;
    const parts: string[] = [];
    for (let i = 0; i < ix.count; i++) {
      const p = await b.secure.get(pieceKey(k, ix.ver, i));
      if (p === null) return null;
      parts.push(p);
    }
    return parts.join('');
  };

  // Every failure is logged (never silent); the caller goes on, signed out at worst.
  const logged = (what: string) => (e: unknown): null => {
    console.warn(`[account] ${what}`, e);
    return null;
  };

  const dropVersion = async (k: string, ix: { ver: string; count: number } | null): Promise<void> => {
    if (!ix) return;
    for (let i = 0; i < ix.count; i++) await b.secure.del(pieceKey(k, ix.ver, i)).catch(logged('could not delete an old sign-in piece'));
  };

  const writeSecure = async (k: string, value: string): Promise<void> => {
    const old = parseIndex(await b.secure.get(indexKey(k)).catch(logged('could not read the old sign-in index')));
    const ver = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const count = Math.max(1, Math.ceil(value.length / SESSION_PIECE_CHARS));
    for (let i = 0; i < count; i++) await b.secure.set(pieceKey(k, ver, i), value.slice(i * SESSION_PIECE_CHARS, (i + 1) * SESSION_PIECE_CHARS));
    await b.secure.set(indexKey(k), `${ver}:${count}`);
    await dropVersion(k, old);
  };

  return {
    async getItem(k) {
      if (memory.has(k)) return memory.get(k) ?? null;
      let v: string | null;
      try {
        v = await readSecure(k);
      } catch (e) {
        console.warn('[ForgeErr] [account] the sign-in on this phone could not be read; signed out', e);
        return null;
      }
      if (v === null) {
        // A key in the old place is never used: it may be an old one a device backup brought back (the 5 Dec bug).
        // It is deleted, so no later backup carries it; the member signs in once (R-942 G2: no move-over).
        const old = await b.legacy.get(k).catch(logged('could not read the old-place sign-in'));
        if (old !== null) {
          await b.legacy.del(k).catch((e: unknown) => console.warn('[account] could not delete the old sign-in', e));
          console.log('[account] an old-place sign-in was deleted; sign in again once');
        }
      }
      memory.set(k, v);
      return v;
    },
    async setItem(k, value) {
      memory.set(k, value);
      try {
        await writeSecure(k, value);
      } catch (e) {
        console.warn('[ForgeErr] [account] could not keep the sign-in on this phone; it lasts until the app closes', e);
      }
    },
    async removeItem(k) {
      memory.set(k, null);
      const ix = parseIndex(await b.secure.get(indexKey(k)).catch(logged('could not read the sign-in index')));
      await b.secure.del(indexKey(k)).catch(logged('could not delete the sign-in index'));
      await dropVersion(k, ix);
      await b.legacy.del(k).catch(logged('could not delete the old-place sign-in'));
    },
  };
}

/** The app's one store: the native modules load only when first used (the test lane stubs them). */
export const sessionStorage: SessionStore = (() => {
  let store: Promise<SessionStore> | null = null;
  const real = (): Promise<SessionStore> =>
    (store ??= (async () => {
      const SecureStore = await import('expo-secure-store');
      const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
      const opts = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
      return makeSessionStore({
        secure: {
          get: (k) => SecureStore.getItemAsync(k, opts),
          set: (k, v) => SecureStore.setItemAsync(k, v, opts),
          del: (k) => SecureStore.deleteItemAsync(k, opts),
        },
        legacy: { get: (k) => AsyncStorage.getItem(k), del: (k) => AsyncStorage.removeItem(k) },
      });
    })());
  return {
    getItem: async (k) => (await real()).getItem(k),
    setItem: async (k, v) => (await real()).setItem(k, v),
    removeItem: async (k) => (await real()).removeItem(k),
  };
})();

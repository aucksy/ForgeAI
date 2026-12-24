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
 *
 * R-1132: writes, removals and first reads run one after another, so a removal always comes after a write that started
 * before it. The first use after an app start also clears a sign-in that belongs to nobody (clearOwnerless).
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

/** What the app itself needs besides the library's three calls. */
export interface AppSessionStore extends SessionStore {
  /** Takes the sign-in out of this phone, with the library's two extra keys, and returns what was there. */
  takeSession(key: string): Promise<string | null>;
}

/** SecureStore keys allow letters, digits, ".", "-" and "_" only. PURE. */
const safe = (key: string): string => key.replace(/[^A-Za-z0-9._-]/g, '_');

export function makeSessionStore(b: { secure: SecureBackend; legacy: LegacyBackend }): AppSessionStore {
  const memory = new Map<string, string | null>();
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
    const mine = last.then(run);
    last = mine.catch(() => undefined);
    return mine;
  };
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

  const removeStored = async (k: string): Promise<void> => {
    const ix = parseIndex(await b.secure.get(indexKey(k)).catch(logged('could not read the sign-in index')));
    await b.secure.del(indexKey(k)).catch(logged('could not delete the sign-in index'));
    await dropVersion(k, ix);
    await b.legacy.del(k).catch(logged('could not delete the old-place sign-in'));
  };

  const readStored = async (k: string): Promise<string | null> => {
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
    // Written or removed while this read ran: that is the newer truth.
    if (memory.has(k)) return memory.get(k) ?? null;
    memory.set(k, v);
    return v;
  };

  const removeItem = (k: string): Promise<void> => {
    memory.set(k, null);
    return inTurn(() => removeStored(k));
  };

  return {
    async getItem(k) {
      return memory.has(k) ? (memory.get(k) ?? null) : inTurn(() => readStored(k));
    },
    setItem(k, value) {
      memory.set(k, value);
      return inTurn(async () => {
        try {
          await writeSecure(k, value);
        } catch (e) {
          console.warn('[ForgeErr] [account] could not keep the sign-in on this phone; it lasts until the app closes', e);
        }
      });
    },
    removeItem,
    async takeSession(k) {
      const known = memory.has(k) ? (memory.get(k) ?? null) : undefined;
      // Not read yet on this run: read it in the same turn as the removal, past the memory.
      const kept = known !== undefined ? Promise.resolve(known) : inTurn(() => readSecure(k).catch(logged('could not read the sign-in')));
      await Promise.all([kept, removeItem(k), removeItem(`${k}-code-verifier`), removeItem(`${k}-user`)]);
      return kept;
    },
  };
}

/** How long the first use waits for the phone's database before it leaves everything as it is. */
const OWNER_WAIT_MS = 8000;

/** Whose sign-in may be in the storage: the user ids of the stored account and the linked gym account. undefined = could not be told. */
async function signInOwners(): Promise<string[] | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const read = async (): Promise<string[] | undefined> => {
    try {
      // The first use can come before the database is open: wait for the open that runs already (as plan/plusServer.ts).
      const { initDb } = await import('@/db');
      await initDb();
      const { getStoredAccount } = await import('./accountMeta');
      const { getIdentity } = await import('./session');
      const owners: string[] = [];
      const account = await getStoredAccount();
      if (account) owners.push(account.userId);
      const gym = await getIdentity();
      if (gym) owners.push(gym.memberId);
      return owners;
    } catch (e) {
      console.warn('[account] could not check whose sign-in is on this phone', e);
      return undefined;
    }
  };
  const late = new Promise<undefined>((done) => {
    timer = setTimeout(() => done(undefined), OWNER_WAIT_MS);
  });
  try {
    return await Promise.race([read(), late]);
  } finally {
    clearTimeout(timer);
  }
}

/** The user id inside a stored sign-in; null = not readable (the library then decides itself). PURE. */
export function signInUserOf(kept: string | null): string | null {
  if (!kept) return null;
  try {
    const id = (JSON.parse(kept) as { user?: { id?: unknown } | null } | null)?.user?.id;
    return typeof id === 'string' && id ? id : null;
  } catch {
    // Never print the value itself.
    console.warn('[account] the kept sign-in could not be read at the start');
    return null;
  }
}

/**
 * R-1132: the first use after an app start. A sign-in still in the storage belongs to nobody (no account is stored and
 * no gym account is linked), or to another account than the one of this phone: the app stopped in the middle of an
 * erase, a sign-out or a sign-in. It goes before the client can read it. In doubt (the database does not answer, or the
 * sign-in does not say whose it is) nothing changes.
 */
async function clearOwnerless(store: AppSessionStore): Promise<void> {
  const owners = await signInOwners();
  if (owners === undefined) return;
  const [{ SUPABASE_URL }, { sessionKey }] = await Promise.all([import('./config'), import('./address')]);
  if (!SUPABASE_URL) return;
  const key = sessionKey(SUPABASE_URL);
  if (owners.length > 0) {
    const user = signInUserOf(await store.getItem(key));
    if (user === null || owners.includes(user)) return;
  }
  await store.takeSession(key);
}

/** The app's one store: the native modules load only when first used (the test lane stubs them). */
export const sessionStorage: AppSessionStore = (() => {
  let store: Promise<AppSessionStore> | null = null;
  const real = (): Promise<AppSessionStore> =>
    (store ??= (async () => {
      const SecureStore = await import('expo-secure-store');
      const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
      const opts = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
      const made = makeSessionStore({
        secure: {
          get: (k) => SecureStore.getItemAsync(k, opts),
          set: (k, v) => SecureStore.setItemAsync(k, v, opts),
          del: (k) => SecureStore.deleteItemAsync(k, opts),
        },
        legacy: { get: (k) => AsyncStorage.getItem(k), del: (k) => AsyncStorage.removeItem(k) },
      });
      await clearOwnerless(made);
      return made;
    })());
  return {
    getItem: async (k) => (await real()).getItem(k),
    setItem: async (k, v) => (await real()).setItem(k, v),
    removeItem: async (k) => (await real()).removeItem(k),
    takeSession: async (k) => (await real()).takeSession(k),
  };
})();

/** The app's store for one client. After close() that client finds nothing and writes nothing (client.ts dropSupabase). */
export function closableStorage(): { storage: SessionStore; close: () => void } {
  let open = true;
  return {
    storage: {
      getItem: async (k) => (open ? sessionStorage.getItem(k) : null),
      setItem: async (k, v) => (open ? sessionStorage.setItem(k, v) : undefined),
      removeItem: async (k) => (open ? sessionStorage.removeItem(k) : undefined),
    },
    close: () => {
      open = false;
    },
  };
}

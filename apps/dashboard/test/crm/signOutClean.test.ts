/**
 * R-850 slice 1 (21 Dec 2026): every sign-out on this browser clears the help questions (Sign out, a dead key or a
 * removed person, a lost shop key). The helper is tested, and a source-text check keeps every clearCloudGym() caller
 * calling it (the pattern of pushKeepAlive.test.ts).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAsideLocalGym } from '../../src/crm/auth/AuthProvider';
import { sendBrowserGym } from '../../src/crm/auth/GoOnlineCard';
import { STORAGE_KEY } from '../../src/crm/data/local';
import { cleanOnSignOut } from '../../src/crm/logic/signOutClean';

const read = (p: string) => readFileSync(join(__dirname, '../../src/crm', p), 'utf8');

class FakeStorage {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

/** The body of each function (const x = useCallback / a function) that calls clearCloudGym(). */
function callersOfClear(code: string): string[] {
  const out: string[] = [];
  let at = code.indexOf('clearCloudGym();');
  while (at >= 0) {
    const start = Math.max(code.lastIndexOf('useCallback(', at), code.lastIndexOf('function ', at));
    const end = code.indexOf('\n  }', at);
    out.push(code.slice(start, end));
    at = code.indexOf('clearCloudGym();', at + 1);
  }
  return out;
}

describe('R-850: sign-out clears the help questions', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Sign out: cleanOnSignOut empties the help keys in both browser stores', () => {
    const local = new FakeStorage();
    const session = new FakeStorage();
    local.setItem('mettleup_help_questions:g1:owner', '[]');
    local.setItem('mettleup_feedback_sender:g1:owner', 'abcdefgh-1234');
    local.setItem('forgeai.cloudGym.v1', '{}');
    session.setItem('mettleup_help_questions:demo:owner', '[]');
    vi.stubGlobal('localStorage', local);
    vi.stubGlobal('sessionStorage', session);
    cleanOnSignOut();
    expect([...local.m.keys()]).toEqual(['forgeai.cloudGym.v1']);
    expect([...session.m.keys()]).toEqual([]);
  });

  it('Sign out and "Dead key or removed person": signOut and lost both clean up after the offline copy', () => {
    const auth = read('auth/AuthProvider.tsx');
    const signOut = auth.slice(auth.indexOf('const signOut = useCallback'), auth.indexOf('const lost = useCallback'));
    expect(signOut).toMatch(/forgetOfflineCopy\(\);\s*\r?\n\s*cleanOnSignOut\(\);/);
    const lost = auth.slice(auth.indexOf('const lost = useCallback'));
    expect(lost.slice(0, lost.indexOf('\n  }, ['))).toMatch(/forgetOfflineCopy\(\);\s*\r?\n\s*cleanOnSignOut\(\);/);
  });

  it('every function that calls clearCloudGym() also calls cleanOnSignOut() (AuthProvider and ShopProvider)', () => {
    for (const file of ['auth/AuthProvider.tsx', 'shop/ShopProvider.tsx']) {
      const bodies = callersOfClear(read(file));
      expect(bodies.length, file).toBeGreaterThan(0);
      for (const b of bodies) expect(b, `${file}: ${b.slice(0, 60)}`).toContain('cleanOnSignOut();');
    }
  });

  it('still works: other tabs follow sign-out (the storage listener is unchanged)', () => {
    expect(read('auth/AuthProvider.tsx')).toContain('e.key === CLOUD_GYM_KEY');
  });
});

/** R-1226 (F555): a shared computer keeps no old member list, and never loses an only copy. */
describe('R-1226: a gym that is safe online leaves no copy, an only copy stays', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AT);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const AT = Date.UTC(2026, 11, 23, 3, 31);
  const OLD = `${STORAGE_KEY}-before-online-`;
  const ONLY = `${STORAGE_KEY}-only-copy-`;
  const gymText = (lists: Record<string, unknown[]>) => JSON.stringify({ version: 1, snapshot: { gym: { gymId: 'gym_local' }, ...lists } });
  const FULL = gymText({ members: [{ id: 'm1', fullName: 'Asha Verma' }], payments: [{ id: 'p1' }] });
  const storeWith = (o: Record<string, string>) => {
    const st = new FakeStorage();
    for (const [k, v] of Object.entries(o)) st.setItem(k, v);
    return st;
  };
  const keys = (st: FakeStorage) => [...st.m.keys()];
  const asStorage = (st: FakeStorage) => st as unknown as Storage;

  it('Put a gym online, then sign out: the text that went up is removed at once, and no copy is made', () => {
    const st = storeWith({ [STORAGE_KEY]: FULL, 'forgeai.theme.v1': 'light' });
    setAsideLocalGym(asStorage(st), FULL);
    expect(keys(st)).toEqual(['forgeai.theme.v1']);
    vi.stubGlobal('localStorage', st);
    cleanOnSignOut();
    expect(keys(st)).toEqual(['forgeai.theme.v1']);
  });

  it('A save during the copy: the stored text is not the text that went up, so it stays as an only copy', () => {
    const later = gymText({ members: [{ id: 'm1' }], payments: [{ id: 'p1' }, { id: 'p2' }] });
    const st = storeWith({ [STORAGE_KEY]: later });
    setAsideLocalGym(asStorage(st), FULL);
    expect(keys(st)).toEqual([`${ONLY}${AT}`]);
    expect([...st.m.values()]).toEqual([later]);
    vi.stubGlobal('localStorage', st);
    cleanOnSignOut();
    expect([...st.m.values()]).toEqual([later]);
  });

  it('the copy upwards says which text went up last, also when a save came in during the third round', async () => {
    const run = async (texts: (string | null)[]) => {
      const sent: unknown[] = [];
      const read = () => {
        const raw = texts.length > 1 ? texts.shift()! : texts[0];
        return { raw, snap: raw && raw !== 'damaged' ? ({ of: raw } as never) : null };
      };
      const last = await sendBrowserGym(read, async (snap) => void sent.push(snap), async () => undefined);
      return { last, sent };
    };
    expect(await run(['a'])).toEqual({ last: 'a', sent: [{ of: 'a' }] });
    expect(await run(['a', 'b', 'b'])).toEqual({ last: 'b', sent: [{ of: 'a' }, { of: 'b' }] });
    // Three rounds, the store changed after the third: "d" goes up in the last look, and so does a later "e".
    expect(await run(['a', 'b', 'c', 'd', 'd'])).toEqual({ last: 'd', sent: [{ of: 'a' }, { of: 'b' }, { of: 'c' }, { of: 'd' }] });
    expect((await run(['a', 'b', 'c', 'd', 'd', 'e'])).last).toBe('e');
    // A browser that never stops saving: no good end, so the card says "Tap the button again to continue".
    await expect(run(['a', 'b', 'c', 'd', 'd', 'e', 'f', 'g'])).rejects.toThrow('kept saving');
    // A blocked or damaged store: the panel's own records went up, not this text.
    expect((await run([null])).last).toBe(null);
    expect((await run(['damaged'])).last).toBe(null);
  });

  let failed: ReturnType<typeof storeWith> | null = null;
  /** Another tab saves payment p2 while the old owner key is retired; `fails`: the send after it does not get through. */
  const saveWhileRetiring = async (fails: boolean) => {
    const later = gymText({ members: [{ id: 'm1' }], payments: [{ id: 'p1' }, { id: 'p2' }] });
    const st = storeWith({ [STORAGE_KEY]: FULL });
    failed = st;
    const up: string[] = [];
    let retired = false;
    const last = await sendBrowserGym(
      () => {
        const raw = st.getItem(STORAGE_KEY);
        return { raw, snap: raw ? JSON.parse(raw).snapshot : null };
      },
      async (snap) => {
        if (retired && fails) throw new Error('no internet');
        up.push(...(snap?.payments ?? []).map((p) => p.id));
      },
      async () => {
        retired = true;
        st.setItem(STORAGE_KEY, later);
      },
    );
    setAsideLocalGym(asStorage(st), last);
    return { up, st, later };
  };

  it('a payment saved in another tab while the old key is retired goes up too, and no copy stays', async () => {
    const { up, st } = await saveWhileRetiring(false);
    expect(up).toEqual(['p1', 'p1', 'p2']);
    expect(keys(st)).toEqual([]);
  });

  it('that last send fails: the card says so, the gym is not online yet, and this browser still holds every record', async () => {
    await expect(saveWhileRetiring(true)).rejects.toThrow('no internet');
    expect(keys(failed!)).toEqual([STORAGE_KEY]);
    expect(failed!.getItem(STORAGE_KEY)).toContain('p2');
  });

  it('only "Put your gym online" says what went up; every other sign-in keeps the only copy', () => {
    expect(read('auth/GoOnlineCard.tsx')).toContain('adopt(signed, { online: true, demo: false, sentText });');
    for (const f of ['auth/SignInForms.tsx', 'auth/ForgotPin.tsx', 'branches/BranchProvider.tsx']) expect(read(f), f).not.toContain('sentText');
  });

  it('sign-out and page open leave every set-aside copy in place: each can be an only copy', () => {
    const all = { [`${OLD}1`]: FULL, [`${OLD}${AT}`]: FULL, [`${ONLY}${AT}`]: FULL, [STORAGE_KEY]: FULL };
    const st = storeWith(all);
    vi.stubGlobal('localStorage', st);
    cleanOnSignOut();
    expect(keys(st)).toEqual(Object.keys(all));
    // Page open: nothing in the sign-in code or the clean-up knows the old name (the browser proof is J20 in e2e/online.spec.mjs).
    for (const f of ['auth/AuthProvider.tsx', 'logic/signOutClean.ts']) expect(read(f), f).not.toContain('before-online');
  });

  it('Sign in to a gym over a gym that was never sent: it stays as an only copy, also after sign-out', () => {
    for (const list of ['members', 'plans', 'payments', 'visits', 'enquiries', 'expenses', 'workoutPlans']) {
      const text = gymText({ members: [], [list]: [{ id: 'x1' }] });
      const st = storeWith({ [STORAGE_KEY]: text });
      setAsideLocalGym(asStorage(st));
      vi.stubGlobal('localStorage', st);
      cleanOnSignOut();
      expect([...st.m.values()], list).toEqual([text]);
      expect(keys(st)[0].startsWith(ONLY), list).toBe(true);
    }
    // An empty gym leaves nothing behind.
    const empty = storeWith({ [STORAGE_KEY]: gymText({ members: [] }) });
    setAsideLocalGym(asStorage(empty));
    expect(keys(empty)).toEqual([]);
  });

  it('a full browser: the only copy cannot be moved, so it stays where it is', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const st = storeWith({ [STORAGE_KEY]: FULL });
    st.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    setAsideLocalGym(asStorage(st));
    expect(keys(st)).toEqual([STORAGE_KEY]);
  });

  it('Unsent payment at sign-out: the clean-up never opens the store of waiting payments (IndexedDB)', () => {
    // Only this. That a waiting payment is sent after the next sign-in: offlinePayments.test.ts ("signed out and in again").
    const calls: string[] = [];
    vi.stubGlobal('indexedDB', { open: (n: string) => calls.push(n), deleteDatabase: (n: string) => calls.push(n) });
    vi.stubGlobal('localStorage', storeWith({ [STORAGE_KEY]: FULL }));
    cleanOnSignOut();
    expect(calls).toEqual([]);
  });
});

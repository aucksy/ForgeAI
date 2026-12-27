/**
 * R-1299: "If you have saved workouts, they come in by themselves when your connection is better." is true. She signs in
 * on a new phone (Google on Android, Apple on iPhone), the copy of her workouts does not come, she taps "Continue without
 * waiting" and answers the setup questions. The internet comes back: her workouts and her saved profile come in with no
 * tap, and nothing of this phone is sent before. The app's own sign-in, setup and watcher run on a REAL database; only
 * the phone's internet news, the sign-in sheets and the server are made up. Made-up data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type QueueOp, type ServerItem } from '@/cloud/copyPlan';
import type { CopyApi } from '@/cloud/copySync';
import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

const h = vi.hoisted(() => ({ os: 'android', net: [] as ((s: { isConnected: boolean; isInternetReachable: boolean }) => void)[], ways: [] as string[] }));

// AsyncStorage, the legacy file system, the secure store and react-native share one stub module (vitest.config.ts): all shapes here.
vi.mock('@react-native-async-storage/async-storage', () => ({
  Platform: { get OS() { return h.os; }, select: (o: Record<string, unknown>) => o[h.os] ?? o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false, size: 0 }),
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [],
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined, getAllKeys: async () => [], multiRemove: async () => undefined },
}));
vi.mock('@react-native-community/netinfo', () => ({
  default: {
    addEventListener: (f: (typeof h.net)[number]) => {
      h.net.push(f);
      return () => void h.net.splice(h.net.indexOf(f), 1);
    },
    fetch: async () => ({ isConnected: true, isInternetReachable: true }),
  },
}));
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'k', googleWebClientId: '123.apps.googleusercontent.com' } } },
}));
vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: () => undefined,
    hasPlayServices: async () => true,
    signIn: async () => ({ type: 'success', data: { idToken: 'test-id-token', user: { email: 'member@example.com', name: 'Copy Owner' } } }),
    signOut: async () => undefined,
  },
  isErrorWithCode: () => false,
  statusCodes: {},
}));
vi.mock('expo-apple-authentication', () => ({
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  signInAsync: async () => ({ user: 'apple-1', identityToken: 'test-id-token', email: null, fullName: { givenName: 'Copy', familyName: 'Owner' } }),
}));
vi.mock('expo-crypto', () => ({
  randomUUID: () => globalThis.crypto.randomUUID(),
  digestStringAsync: async (_way: string, s: string) => s,
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
}));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    auth: {
      signInWithIdToken: async (a: { provider: string }) => {
        h.ways.push(a.provider);
        return { data: { user: { id: 'user-1', email: 'member@example.com' } }, error: null };
      },
      updateUser: async () => ({ data: null, error: null }),
      getSession: async () => ({ data: { session: { user: { id: 'user-1' } } }, error: null }),
      verifyOtp: async () => ({ data: { user: { id: 'user-1' } }, error: null }),
    },
    functions: { invoke: async () => ({ data: { ok: true, token_hash: 'test-hash' }, error: null }) },
  }),
  hasSupabase: () => false,
}));

const SAVED: OnboardingInput = {
  name: 'Saved Name',
  phoneE164: null,
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: '',
  bodyWeightKg: null,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};
const DAY = 86_400_000;
/** 90 days before this run, so no date here grows old. */
const T = Math.floor(Date.now() / DAY) * DAY - 90 * DAY + 6 * 3600_000;

let db: RealDb;
const rows = new Map<string, ServerItem>();
const srv = { down: false, puts: 0 };
const api: CopyApi = {
  put: async (ops: readonly QueueOp[]) => {
    srv.puts++;
    if (srv.down) return { ok: false, failure: 'offline' };
    for (const o of ops) rows.set(`${o.kind}:${o.id}`, { kind: o.kind, id: o.id, v: 1, data: o.data, editedAt: o.editedAt });
    return { ok: true, data: { saved: ops.length, older: 0, olderIds: [] } };
  },
  get: async (afterKind: string, afterId: string, limit: number) => {
    if (srv.down) return { ok: false, failure: 'offline' };
    const after = `${afterKind}\u0000${afterId}`;
    const items = [...rows.values()].sort((a, b) => (`${a.kind}\u0000${a.id}` < `${b.kind}\u0000${b.id}` ? -1 : 1)).filter((r) => `${r.kind}\u0000${r.id}` > after).slice(0, limit);
    const last = items[items.length - 1];
    return { ok: true, data: { items, rows: items.length, last: last ? { kind: last.kind, id: last.id } : null } };
  },
};
const names = (): string[] => db.all<{ name: string }>('SELECT name FROM user_profile').map((r) => r.name);
const workouts = (): string[] => db.all<{ id: string }>('SELECT id FROM workout_sessions ORDER BY id').map((r) => r.id);
const news = (on: boolean): void => {
  for (const f of [...h.net]) f({ isConnected: on, isInternetReachable: on });
};
async function newPhone(): Promise<void> {
  vi.resetModules();
  h.net.length = 0;
  db = await bootRealApp();
  (await import('@/cloud/copySync')).setCopyApi(api);
}

/** Her old phone: a saved profile and two workouts are in the account. */
async function oldPhone(): Promise<void> {
  await newPhone();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(SAVED);
  for (const [i, id] of ['w-1', 'w-2'].entries()) {
    const at = T + i * DAY;
    db.raw.run(`INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source) VALUES ('${id}', '${new Date(at).toISOString().slice(0, 10)}', ${at}, ${at + 3600_000}, 'push', 'manual')`);
    db.raw.run(`INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) SELECT 's-${id}', '${id}', id, 1, 90, 5, 0 FROM exercises WHERE name = 'Barbell Bench Press'`);
  }
  await (await import('@/cloud/accountMeta')).setStoredAccount({ userId: 'user-1', email: null, name: null, since: 1 });
  const copy = await import('@/cloud/copySync');
  await copy.copyNow('first', { force: true });
  copy.stopWatchingCloudCopy();
  expect([...rows.keys()].filter((k) => k.startsWith('w:'))).toEqual(['w:w-1', 'w:w-2']);
}

beforeEach(() => {
  rows.clear();
  Object.assign(srv, { down: false, puts: 0 });
  h.ways.length = 0;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(async () => {
  (await import('@/cloud/copySync')).stopWatchingCloudCopy();
  vi.restoreAllMocks();
});

describe('"Continue without waiting": saved workouts come in by themselves', () => {
  for (const [os, way] of [['android', 'google'], ['ios', 'apple']] as const) {
    it(`${os}: the internet comes back, and her workouts and her saved profile are there with no tap`, async () => {
      h.os = 'android';
      await oldPhone();
      h.os = os;
      await newPhone();
      Object.assign(srv, { down: true, puts: 0 });
      const saved = rows.get('u:me')?.data;
      const { useAccount } = await import('@/store/accountStore');
      const r = await useAccount.getState().signIn({ fromWelcome: true, way });
      expect(r).toMatchObject({ kind: 'signed-in', copyFailed: true });
      expect(h.ways).toEqual([way]);
      // "Continue without waiting", then the setup questions with new answers.
      const { useOnboarding } = await import('@/onboarding/store/onboardingStore');
      await useOnboarding.getState().complete({ ...SAVED, name: 'New Answers' });
      // Still no internet, longer than the first tries of the app: nothing came, and nothing of this phone went out.
      await vi.waitFor(() => expect(h.net.length).toBeGreaterThan(0), { timeout: 5_000 });
      news(false);
      await new Promise((done) => setTimeout(done, 4_500));
      expect([names(), workouts(), srv.puts]).toEqual([['New Answers'], [], 0]);
      srv.down = false;
      await new Promise((done) => setTimeout(done, 1_000));
      expect(workouts()).toEqual([]);
      // Nobody taps anything: only the phone says that the internet is back.
      news(true);
      await vi.waitFor(() => expect(workouts()).toEqual(['w-1', 'w-2']), { timeout: 10_000, interval: 100 });
      await vi.waitFor(() => expect(names()).toEqual(['Saved Name']), { timeout: 5_000 });
      // The saved profile online is still the saved one.
      await new Promise((done) => setTimeout(done, 500));
      expect(rows.get('u:me')?.data).toBe(saved);
    });

    it(`${os}: the internet comes back while she still answers the questions: her saved profile stays the one that counts`, async () => {
      h.os = 'android';
      await oldPhone();
      h.os = os;
      await newPhone();
      Object.assign(srv, { down: true, puts: 0 });
      const saved = rows.get('u:me')?.data;
      const { useAccount } = await import('@/store/accountStore');
      expect(await useAccount.getState().signIn({ fromWelcome: true, way })).toMatchObject({ kind: 'signed-in', copyFailed: true });
      await vi.waitFor(() => expect(h.net.length).toBeGreaterThan(0), { timeout: 5_000 });
      news(false);
      srv.down = false;
      news(true);
      // Her workouts are in; this phone has no profile yet, so the saved one waits and nothing goes out.
      await vi.waitFor(() => expect(workouts()).toEqual(['w-1', 'w-2']), { timeout: 10_000, interval: 100 });
      await new Promise((done) => setTimeout(done, 1_000));
      expect([names(), srv.puts]).toEqual([[], 0]);
      // Now she taps "Start training" with new answers.
      const { useOnboarding } = await import('@/onboarding/store/onboardingStore');
      await useOnboarding.getState().complete({ ...SAVED, name: 'New Answers' });
      news(true);
      await vi.waitFor(() => expect(names()).toEqual(['Saved Name']), { timeout: 15_000, interval: 100 });
      await new Promise((done) => setTimeout(done, 1_500));
      expect([names(), workouts(), rows.get('u:me')?.data]).toEqual([['Saved Name'], ['w-1', 'w-2'], saved]);
      // The bring-back ended: a later change of hers goes up again.
      expect(await (await import('@/db')).getMeta('cloud_copy_merge_pending')).not.toBe('1');
    });
  }
});

describe('a sign-in with her WhatsApp number: her saved profile stays the one that counts', () => {
  const signIn = async (): Promise<typeof import('@/store/accountStore')> => {
    h.os = 'android';
    await oldPhone();
    await newPhone();
    srv.puts = 0;
    const store = await import('@/store/accountStore');
    const r = await store.useAccount.getState().signIn({ phone: { proof: 'test-proof', firstName: 'Asha', mobile10: '9876500101' } } as never);
    expect(r.kind).toBe('signed-in');
    await new Promise((done) => setTimeout(done, 1_000));
    expect([names(), workouts(), srv.puts]).toEqual([[], ['w-1', 'w-2'], 0]);
    return store;
  };
  const pending = async (): Promise<string | null | undefined> => (await import('@/db')).getMeta('cloud_copy_merge_pending');

  it('the app closed before the setup was ready: new answers do not take its place', async () => {
    const { useAccount } = await signIn();
    const saved = rows.get('u:me')?.data;
    // A closed app forgets what was only in memory.
    useAccount.setState({ welcomeProfile: null });
    const { useOnboarding } = await import('@/onboarding/store/onboardingStore');
    await useOnboarding.getState().complete({ ...SAVED, name: 'New Answers' });
    news(true);
    await vi.waitFor(() => expect(names()).toEqual(['Saved Name']), { timeout: 15_000, interval: 100 });
    await new Promise((done) => setTimeout(done, 1_500));
    expect([names(), workouts(), rows.get('u:me')?.data]).toEqual([['Saved Name'], ['w-1', 'w-2'], saved]);
    expect(await pending()).not.toBe('1');
  });

  it('STILL WORKS: the saved profile sets the app up, the bring-back ends, and a later change goes up', async () => {
    const { useAccount } = await signIn();
    const kept = useAccount.getState().welcomeProfile;
    expect(kept?.name).toBe('Saved Name');
    const { useOnboarding } = await import('@/onboarding/store/onboardingStore');
    await useOnboarding.getState().complete(kept!);
    await useAccount.getState().takeSavedProfile();
    expect(await pending()).not.toBe('1');
    expect(names()).toEqual(['Saved Name']);
    db.raw.run("UPDATE user_profile SET name = 'Changed Later'");
    await (await import('@/cloud/copySync')).copyNow('test', { force: true });
    expect(rows.get('u:me')?.data).toContain('Changed Later');
  });
});

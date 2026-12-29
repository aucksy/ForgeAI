/**
 * R-1340 (F485, F486): kg or lb, and the gym that she is in, on a new phone. Before, the saved profile said kg for
 * everyone, so a member who uses lb read kg on a new phone; and a member who joined gym B still read her old gym A in
 * Profile. The app's own sign-in, setup, copy and gym name run on a REAL database; the phone's own storage, the sign-in
 * sheets and the server are made up. Made-up data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CopyApi } from '@/cloud/copySync';
import type { QueueOp, ServerItem } from '@/cloud/copyPlan';
import { packProfile, type ProfileRow, unpackProfile } from '@/cloud/pack';
import type { OnboardingInput } from '@/onboarding/form';
import type { GymLink } from '@/shop/types';
import type { UnitSystem } from '@/types/models';
import { MemIo } from '../backup/memIo';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

const h = vi.hoisted(() => ({
  os: 'android',
  user: 'user-1',
  deaf: false,
  extra: {} as Record<string, unknown>,
  store: new Map<string, string>(),
  net: [] as ((s: { isConnected: boolean; isInternetReachable: boolean }) => void)[],
  ways: [] as string[],
}));

// AsyncStorage, the legacy file system, the secure store and react-native share one stub module (vitest.config.ts): all shapes here.
vi.mock('@react-native-async-storage/async-storage', () => ({
  Platform: { get OS() { return h.os; }, select: (o: Record<string, unknown>) => o[h.os] ?? o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false, size: 0 }),
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [],
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
  default: {
    getItem: (k: string) => (h.deaf ? new Promise(() => undefined) : Promise.resolve(h.store.get(k) ?? null)),
    setItem: async (k: string, v: string) => void h.store.set(k, v),
    removeItem: async (k: string) => void h.store.delete(k),
    getAllKeys: async () => [...h.store.keys()],
    multiRemove: async (ks: string[]) => ks.forEach((k) => h.store.delete(k)),
  },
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
  default: { get expoConfig() { return { extra: { ...h.extra, supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'k', googleWebClientId: '123.apps.googleusercontent.com' } }; } },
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
        return { data: { user: { id: h.user, email: 'member@example.com' } }, error: null };
      },
      updateUser: async () => ({ data: null, error: null }),
      getSession: async () => ({ data: { session: { user: { id: h.user } } }, error: null }),
      verifyOtp: async () => ({ data: { user: { id: h.user } }, error: null }),
    },
    functions: { invoke: async () => ({ data: { ok: true, token_hash: 'test-hash' }, error: null }) },
  }),
  hasSupabase: () => false,
  dropSupabase: () => undefined,
}));

const ANSWERS: OnboardingInput = {
  name: 'Asha',
  phoneE164: null,
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 165,
  gymName: '',
  bodyWeightKg: null,
  targets: { calorieTarget: 2000, proteinTargetG: 110, carbsTargetG: 230, fatTargetG: 60 },
};
/** A year ago: a day that never goes stale against the real clock. */
const SINCE = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
const PROFILE: ProfileRow = {
  name: 'Asha', age: 30, height_cm: 165, goal: 'muscle', experience: 'intermediate', gym_name: '', member_since_iso: SINCE,
  calorie_target: 2000, protein_target_g: 110, carbs_target_g: 230, fat_target_g: 60, unit_system: 'metric', language: 'en', bio: null, link: null,
};
const DAY = 86_400_000;
const T = Math.floor(Date.now() / DAY) * DAY - 90 * DAY + 6 * 3600_000;

let db: RealDb;
const rows = new Map<string, ServerItem>();
const srv = { down: false, out: false, phone: 0 };
const api: CopyApi = {
  put: async (ops: readonly QueueOp[]) => {
    if (srv.down) return { ok: false, failure: 'offline' };
    const olderIds: { kind: QueueOp['kind']; id: string }[] = [];
    for (const o of ops) {
      const was = rows.get(`${o.kind}:${o.id}`);
      if (was && was.editedAt > o.editedAt) olderIds.push({ kind: o.kind, id: o.id });
      else rows.set(`${o.kind}:${o.id}`, { kind: o.kind, id: o.id, v: 1, data: o.data, editedAt: o.editedAt });
    }
    return { ok: true, data: { saved: ops.length - olderIds.length, older: olderIds.length, olderIds } } as Awaited<ReturnType<CopyApi['put']>>;
  },
  get: async (afterKind: string, afterId: string, limit: number) => {
    if (srv.down) return { ok: false, failure: 'offline' };
    if (srv.out) return { ok: false, failure: 'signed-out' };
    const key = (r: { kind: string; id: string }): string => `${r.kind}\u0000${r.id}`;
    const items = [...rows.values()].sort((a, b) => (key(a) < key(b) ? -1 : 1)).filter((r) => key(r) > `${afterKind}\u0000${afterId}`).slice(0, limit);
    const end = items[items.length - 1];
    return { ok: true, data: { items, rows: items.length, last: end ? { kind: end.kind, id: end.id } : null } };
  },
};

/** The profile that her account holds. `ago`: how long before now it was saved. */
const save = (p: Partial<ProfileRow>, ago = DAY): void => void rows.set('u:me', { kind: 'u', id: 'me', v: 1, data: packProfile({ ...PROFILE, ...p }), editedAt: Date.now() - ago });
const online = (): ProfileRow => unpackProfile(rows.get('u:me')?.data ?? '')!;
const here = (): { unit: string; gym: string; name: string } | undefined => db.all<{ unit: string; gym: string; name: string }>('SELECT unit_system AS unit, gym_name AS gym, name FROM user_profile')[0];
const mark = async (k: string): Promise<string | null> => (await import('@/db')).getMeta(k);

const settings = async (): Promise<typeof import('@/store/settingsStore').useSettings> => (await import('@/store/settingsStore')).useSettings;
/** The unit that every screen reads. */
const shown = async (): Promise<UnitSystem> => (await settings()).getState().unitSystem;

/** The server for the app that runs now. A copy that still runs in an app closed before (or in the test before) gets no answer. */
async function server(): Promise<void> {
  const mine = ++srv.phone;
  const off = { ok: false, failure: 'offline' } as const;
  (await import('@/cloud/copySync')).setCopyApi({
    ...api,
    put: async (...a) => (mine === srv.phone ? api.put(...a) : off),
    get: async (...a) => (mine === srv.phone ? api.get(...a) : off),
  });
}
/** Another phone, or the same one after an erase of everything. */
async function newPhone(): Promise<void> {
  h.net.length = 0;
  h.store.clear();
  db = await bootRealApp();
  await server();
}
/** The app is closed and opened again on this phone: only the database and the phone's own storage stay. */
async function restart(): Promise<void> {
  (await import('@/cloud/copySync')).stopWatchingCloudCopy();
  // A real restart ends a copy that still runs; here the old one would write over the new one's answer.
  await (await import('@/cloud/copySync')).haltCopyAndWait(10_000);
  h.net.length = 0;
  db = await bootRealApp({ db });
  await server();
  await (await settings()).persist.rehydrate();
  await (await import('@/onboarding/store/onboardingStore')).useOnboarding.getState().start();
  await gymNameNow();
}
/** What the root layout does at each start and at each change of the gym link. */
async function gymNameNow(): Promise<void> {
  const { applyGymName, deviceGymNameDeps } = await import('@/onboarding/gymNameFill');
  const useGymShop = await gymStore();
  await applyGymName(deviceGymNameDeps(() => useGymShop.getState().link?.gymName, () => useGymShop.getState().link?.memberId));
}
const link = (gymName: string): GymLink => ({ memberKey: `key ${gymName}`, memberId: `member of ${gymName}`, gymId: `id ${gymName}`, gymName, joinCode: 'ABC234', name: 'Asha' });
/** The gym store as an open app has it: read from the phone's storage. */
async function gymStore(): Promise<typeof import('@/shop/gymStore').useGymShop> {
  const { useGymShop } = await import('@/shop/gymStore');
  if (!useGymShop.persist.hasHydrated()) await useGymShop.persist.rehydrate();
  return useGymShop;
}
async function joins(gymName: string): Promise<void> {
  (await gymStore()).getState().setLink(link(gymName));
}
async function setup(a: Partial<OnboardingInput> = {}): Promise<void> {
  await (await import('@/onboarding/store/onboardingStore')).useOnboarding.getState().complete({ ...ANSWERS, ...a });
}
async function copy(): Promise<void> {
  // A call while a copy runs joins it, and that one may have read the profile before the last change.
  const sync = await import('@/cloud/copySync');
  await sync.haltCopyAndWait(10_000);
  sync.setCopyPaused(false);
  await (await import('@/cloud/copySync')).copyNow('test', { force: true });
}
type Way = 'google' | 'apple' | 'phone';
async function signIn(way: Way, fromWelcome = true): Promise<Awaited<ReturnType<ReturnType<typeof import('@/store/accountStore').useAccount.getState>['signIn']>>> {
  const { useAccount } = await import('@/store/accountStore');
  const r = await useAccount.getState().signIn(way === 'phone' ? { phone: { proof: 'test-proof', firstName: 'Asha', mobile10: '9876500101' } } : { fromWelcome, way });
  expect(r.kind).toBe('signed-in');
  return r;
}
/** Out of the welcome: the gym that she joined just now (its link is on the phone), or '' for none. */
async function opens(gymName: string): Promise<void> {
  if (gymName) await joins(gymName);
  const { finishStraightIn } = await import('@/onboarding/phoneSignInApi');
  expect(await finishStraightIn('Asha', gymName)).toBe('in');
  await gymNameNow();
}
/** A phone in use with an account: its profile is in the account, as an older version of the app wrote it (always kg). */
async function phoneInUse(o: { shows: UnitSystem; row?: UnitSystem; gym?: string; name?: string }): Promise<void> {
  await newPhone();
  await setup({ gymName: o.gym ?? '', name: o.name ?? 'Asha' });
  db.raw.run('UPDATE user_profile SET unit_system = ?', [o.row ?? 'metric']);
  await (await import('@/cloud/accountMeta')).setStoredAccount({ userId: h.user, email: null, name: null, since: 1 });
  await copy();
  (await settings()).getState().setUnitSystem(o.shows);
}
function workout(id: string, i = 0): void {
  const at = T + i * DAY;
  db.raw.run(`INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source) VALUES ('${id}', '${new Date(at).toISOString().slice(0, 10)}', ${at}, ${at + 3600_000}, 'push', 'manual')`);
  db.raw.run(`INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) SELECT 's-${id}', '${id}', id, 1, 90, 5, 0 FROM exercises WHERE name = 'Barbell Bench Press'`);
}
const workouts = (): string[] => db.all<{ id: string }>('SELECT id FROM workout_sessions ORDER BY id').map((r) => r.id);
/** A tap on Settings, "Units": exactly what the page does. */
async function taps(u: UnitSystem): Promise<void> {
  (await settings()).getState().setUnitSystem(u);
  await (await import('@/cloud/unitKeeper')).keepUnit(u);
}

/** A backup file of this phone, with the app's own code. */
async function backupFile(): Promise<Uint8Array> {
  workout('w-file');
  const io = new MemIo();
  const { deviceSettingsIo } = await import('@/backup/backupSettings');
  const r = await (await import('@/backup/backupSave')).saveBackupZip(io, { app: 'MettleUp', appVersion: '0.88.0', units: await shown(), settings: await deviceSettingsIo.read(), now: new Date() });
  if (r.kind !== 'saved') throw new Error(`not saved: ${r.kind}`);
  return io.files.get(r.uri)!;
}
/** "Replace everything on this phone" with that file. */
async function restoreFile(zip: Uint8Array): Promise<void> {
  const io = new MemIo();
  io.put('file:///cache/picked.zip', zip);
  const opened = await (await import('@/backup/backupOpen')).openBackup(io, 'file:///cache/picked.zip');
  if (!opened.ok) throw new Error(opened.why);
  const { deviceSettingsIo } = await import('@/backup/backupSettings');
  expect((await (await import('@/backup/backupRestore')).restoreBackup(io, opened.backup, 'replace', { settings: deviceSettingsIo })).kind).toBe('restored');
}

beforeEach(() => {
  rows.clear();
  h.ways.length = 0;
  Object.assign(srv, { down: false, phone: srv.phone + 1 });
  Object.assign(h, { os: 'android', user: 'user-1', deaf: false, extra: {} });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(async () => {
  vi.useRealTimers();
  (await import('@/cloud/copySync')).stopWatchingCloudCopy();
  vi.restoreAllMocks();
});

describe('kg or lb goes with the member', () => {
  for (const [os, way] of [['android', 'google'], ['ios', 'apple']] as const) {
    it(`pounds on a new phone, Google or Apple (${way})`, async () => {
      h.os = os;
      save({ unit_system: 'imperial', gym_name: '' });
      await newPhone();
      await signIn(way);
      expect([await shown(), here()?.unit]).toEqual(['imperial', 'imperial']);
      await copy();
      expect(online().unit_system).toBe('imperial');
    });
  }

  it('pounds on a new phone, with a saved gym ("Welcome back", then "Verify later")', async () => {
    save({ unit_system: 'imperial', gym_name: 'Gym A' });
    await newPhone();
    expect((await signIn('google')).kind).toBe('signed-in');
    await opens('');
    expect([await shown(), here()]).toEqual(['imperial', { unit: 'imperial', gym: 'Gym A', name: 'Asha' }]);
  });

  it('pounds on a new phone, WhatsApp number', async () => {
    save({ unit_system: 'imperial' });
    await newPhone();
    // R-1303: a first try that failed at the save left this mark.
    await (await import('@/onboarding/straightInNote')).markStraightInNote('due');
    await signIn('phone');
    await opens('Gym B');
    expect([await shown(), here()]).toEqual(['imperial', { unit: 'imperial', gym: 'Gym B', name: 'Asha' }]);
    // R-1303: the app was set up as they had it, so no note says "We set you up as New to lifting and Build muscle".
    expect(await mark('straight_in_note')).not.toBe('due');
  });

  it('R-1303, still works: a new member who goes straight into the gym gets the note about the answers that the app picked', async () => {
    await newPhone();
    await opens('Gym B');
    expect(here()?.gym).toBe('Gym B');
    expect(await mark('straight_in_note')).toBe('due');
  });

  it('the copy comes later: the unit on the screen stays now, lb from the next start', async () => {
    save({ unit_system: 'imperial', name: 'Saved Name' });
    await newPhone();
    srv.down = true;
    await signIn('google');
    await setup();
    srv.down = false;
    await copy();
    expect([here()?.name, await shown()]).toEqual(['Saved Name', 'metric']);
    await restart();
    expect(await shown()).toBe('imperial');
    await copy();
    expect(online().unit_system).toBe('imperial');
    // The next start finds pounds and forgets the mark.
    await restart();
    expect([await shown(), await mark('unit_waiting')]).toEqual(['imperial', '']);
  });

  it('the setup was answered before the copy came: kg picked there, lb from the next start', async () => {
    save({ unit_system: 'imperial' });
    await newPhone();
    srv.down = true;
    await signIn('google');
    (await settings()).getState().setUnitSystem('metric');
    await setup({ bodyWeightKg: 70 });
    srv.down = false;
    await copy();
    expect(await shown()).toBe('metric');
    expect(db.all('SELECT weight_kg FROM body_weight')).toEqual([{ weight_kg: 70 }]);
    await restart();
    expect(await shown()).toBe('imperial');
  });

  it('a unit that was not saved at the first start is written again at the second', async () => {
    save({ unit_system: 'imperial' });
    await newPhone();
    srv.down = true;
    await signIn('google');
    await setup();
    srv.down = false;
    await copy();
    await restart();
    h.store.delete('forgeai-settings'); // the phone did not keep it
    await restart();
    expect(await shown()).toBe('imperial');
  });

  it('the copy comes while she trains: a workout in progress keeps kg to its end', async () => {
    save({ unit_system: 'imperial' });
    await newPhone();
    srv.down = true;
    await signIn('google');
    await setup();
    srv.down = false;
    await copy();
    await (await import('@/db')).setMeta('activeWorkoutDraft', JSON.stringify({ exercises: [{ id: 'x' }] }));
    await restart();
    expect(await shown()).toBe('metric');
    await (await import('@/db')).setMeta('activeWorkoutDraft', '');
    await restart();
    expect(await shown()).toBe('imperial');
  });

  it('a tap on Units: the next copy holds it', async () => {
    await phoneInUse({ shows: 'metric' });
    await taps('imperial');
    await copy();
    expect([await shown(), online().unit_system]).toEqual(['imperial', 'imperial']);
    await taps('metric');
    await copy();
    expect([await shown(), online().unit_system]).toEqual(['metric', 'metric']);
  });

  it('a member who uses pounds now updates the app: nothing changes here, the copy says lb, one time', async () => {
    await phoneInUse({ shows: 'imperial' });
    expect(online().unit_system).toBe('metric');
    await restart();
    await copy();
    expect([await shown(), online().unit_system, await mark('unit_sent')]).toEqual(['imperial', 'imperial', '1']);
  });

  it('an old phone with an older profile: the newer name and targets stay, and lb', async () => {
    await phoneInUse({ shows: 'imperial', name: 'Old Name' });
    save({ name: 'New Name', calorie_target: 2450 }, -1000);
    await restart();
    await copy();
    expect(online()).toMatchObject({ name: 'New Name', calorie_target: 2450, unit_system: 'imperial' });
    expect(here()?.name).toBe('New Name');
  });

  it('the correction deletes nothing: another phone chose "Start fresh"', async () => {
    await phoneInUse({ shows: 'imperial' });
    workout('w-1');
    workout('w-2', 1);
    await copy();
    // The correction ran in that copy already: owed again, as on the first start of the new version.
    await (await import('@/db')).setMeta('unit_sent', '');
    db.raw.run("UPDATE user_profile SET unit_system = 'metric'");
    for (const r of rows.values()) if (r.kind === 'w') Object.assign(r, { data: null, editedAt: Date.now() + 1000 });
    await copy();
    expect(workouts()).toEqual(['w-1', 'w-2']);
    expect(online().unit_system).toBe('imperial');
  });

  it('a real choice of kg on another phone: each phone keeps its unit, no later start changes the kept one', async () => {
    await phoneInUse({ shows: 'imperial' });
    await restart();
    await copy();
    save({ unit_system: 'metric' }, -1000);
    await (await import('@/db')).setMeta('cloud_copy_merge_pending', '1');
    await copy();
    await restart();
    await copy();
    expect([await shown(), online().unit_system]).toEqual(['imperial', 'metric']);
  });

  it('a real choice of kg on another phone, for a member who set up in lb with this version', async () => {
    await newPhone();
    (await settings()).getState().setUnitSystem('imperial');
    await setup();
    await signIn('google', false);
    await copy();
    // As on a phone that sent it with the setup alone.
    await (await import('@/db')).setMeta('unit_sent', '');
    expect(online().unit_system).toBe('imperial');
    save({ unit_system: 'metric' }, -1000);
    await (await import('@/db')).setMeta('cloud_copy_merge_pending', '1');
    await copy();
    await copy();
    expect([await shown(), online().unit_system]).toEqual(['imperial', 'metric']);
  });

  it('two phones in use, kg here and lb there: a later bring-back leaves kg here', async () => {
    await phoneInUse({ shows: 'metric' });
    save({ unit_system: 'imperial' }, -1000);
    await (await import('@/db')).setMeta('cloud_copy_merge_pending', '1');
    await copy();
    await restart();
    expect([await shown(), await mark('unit_waiting')]).toEqual(['metric', null]);
  });

  it('kg here and lb on her other phone: the copy forgets its records after many deletes, and kg stays here', async () => {
    await phoneInUse({ shows: 'metric' });
    for (let i = 0; i < 30; i++) workout(`w-${i}`, i);
    await copy();
    save({ unit_system: 'imperial' }, -1000);
    db.raw.run("DELETE FROM set_entries WHERE session_id NOT IN ('w-0', 'w-1')");
    db.raw.run("DELETE FROM workout_sessions WHERE id NOT IN ('w-0', 'w-1')");
    await copy();
    expect(await mark('cloud_copy_merge_pending')).toBe('1');
    await copy();
    await restart();
    expect([workouts().length, await shown(), await mark('unit_waiting')]).toEqual([30, 'metric', null]);
  });

  it('lb waits for the next start, and she then picks kg on another phone: kg stays', async () => {
    save({ unit_system: 'imperial' });
    await newPhone();
    srv.down = true;
    await signIn('google');
    await setup();
    srv.down = false;
    await copy();
    expect(await mark('unit_waiting')).toBe('imperial');
    save({ unit_system: 'metric' }, -1000);
    await (await import('@/db')).setMeta('cloud_copy_merge_pending', '1');
    await copy();
    await restart();
    expect([await shown(), online().unit_system]).toEqual(['metric', 'metric']);
  });

  it('she deletes her account and signs in to an older one that says kg: her lb goes there too', async () => {
    await phoneInUse({ shows: 'imperial' });
    await copy();
    expect(await mark('unit_sent')).toBe('1');
    await (await import('@/cloud/account')).forgetAccountHere();
    h.user = 'user-2';
    rows.clear();
    save({ unit_system: 'metric' });
    await signIn('google', false);
    await copy();
    expect([await shown(), online().unit_system]).toEqual(['imperial', 'imperial']);
  });

  it.each([false, true])('STILL WORKS: a restored file that says kg shows kg first, and the saved lb from the next start (lb was a tap: %s)', async (tap) => {
    await phoneInUse({ shows: 'metric' });
    const file = await backupFile();
    if (tap) await taps('imperial');
    else (await settings()).getState().setUnitSystem('imperial');
    await copy();
    expect(online().unit_system).toBe('imperial');
    await restoreFile(file);
    expect(await shown()).toBe('metric');
    await copy();
    await restart();
    expect(await shown()).toBe('imperial');
  });

  it('STILL WORKS: a backup file on a new phone with no sign-in brings its unit', async () => {
    await phoneInUse({ shows: 'metric' });
    await taps('imperial');
    const file = await backupFile();
    await newPhone();
    await restoreFile(file);
    expect([await shown(), here()?.unit]).toEqual(['imperial', 'imperial']);
  });

  it('a tap on this phone wins over a copy that says lb', async () => {
    await newPhone();
    await setup();
    await taps('metric');
    save({ unit_system: 'imperial' });
    await signIn('google', false);
    await restart();
    expect(await shown()).toBe('metric');
  });

  it('an old copy that says kg: her lb stays, and the copy then says lb', async () => {
    save({ unit_system: 'metric' });
    await newPhone();
    (await settings()).getState().setUnitSystem('imperial');
    await setup();
    await signIn('google', false);
    await copy();
    expect([await shown(), online().unit_system]).toEqual(['imperial', 'imperial']);
  });

  it('a new member: the unit of the setup is in her first copy, kg and lb', async () => {
    for (const u of ['metric', 'imperial'] as const) {
      rows.clear();
      await newPhone();
      await signIn('google');
      (await settings()).getState().setUnitSystem(u);
      await setup();
      await copy();
      expect([await shown(), here()?.unit, online().unit_system]).toEqual([u, u, u]);
    }
  });

  it('the settings of the phone never load: the copy still sends, the app opens, no unit is written', async () => {
    await phoneInUse({ shows: 'imperial', name: 'Before' });
    (await import('@/cloud/copySync')).stopWatchingCloudCopy();
    h.deaf = true;
    db = await bootRealApp({ db });
    await server();
    db.raw.run("UPDATE user_profile SET name = 'After'");
    const from = Date.now();
    await copy();
    expect(Date.now() - from).toBeLessThan(6_000);
    expect(online()).toMatchObject({ name: 'After', unit_system: 'metric' });
    await (await import('@/db')).setMeta('unit_waiting', 'imperial');
    const { useOnboarding } = await import('@/onboarding/store/onboardingStore');
    await useOnboarding.getState().start();
    expect(useOnboarding.getState().status).toBe('ready');
    expect(await mark('unit_waiting')).toBe('imperial');
  });

  it('no internet at the correction: the next copy does it', async () => {
    await phoneInUse({ shows: 'imperial' });
    srv.down = true;
    await copy();
    expect([online().unit_system, await mark('unit_sent')]).toEqual(['metric', null]);
    srv.down = false;
    await copy();
    expect(online().unit_system).toBe('imperial');
  });

  it('the sign-in is lost at the correction (R-1343): the phone learns it now, and a good copy takes the mark away', async () => {
    // Nothing waits to be sent, so only the correction asks the server.
    await phoneInUse({ shows: 'imperial' });
    srv.out = true;
    await copy();
    srv.out = false;
    expect([await mark('cloud_copy_needs_sign_in'), await mark('unit_sent')]).toEqual(['1', null]);
    await copy();
    expect([(await mark('cloud_copy_needs_sign_in')) || null, await mark('unit_sent')]).toEqual([null, '1']);
  });

  it('the write of the unit fails at the start: the app opens, and it is in the log', async () => {
    await phoneInUse({ shows: 'metric' });
    await (await import('@/db')).setMeta('unit_waiting', 'imperial');
    const s = await settings();
    s.setState({ setUnitSystem: () => { throw new Error('disk full'); } });
    const { useOnboarding } = await import('@/onboarding/store/onboardingStore');
    await useOnboarding.getState().start();
    expect(useOnboarding.getState().status).toBe('ready');
    expect(vi.mocked(console.warn).mock.calls.some((c) => String(c[0]).includes('[ForgeErr] unit'))).toBe(true);
  });

  it('demo data stays in kg, and a tap there is not kept', async () => {
    await newPhone();
    (await settings()).getState().setUnitSystem('imperial');
    await (await import('@/onboarding/store/onboardingStore')).useOnboarding.getState().loadDemo();
    await taps('imperial');
    expect([here()?.unit, await mark('unit_picked')]).toEqual(['metric', null]);
  });
});

describe('Profile names the gym that she is in', () => {
  it('another gym after "Welcome back": gym B, also after a second bring-back and a restart', async () => {
    save({ gym_name: 'Gym A' });
    await newPhone();
    await signIn('google');
    await opens('Gym B');
    expect(here()?.gym).toBe('Gym B');
    await (await import('@/store/accountStore')).useAccount.getState().bringBack();
    await restart();
    await copy();
    expect([here()?.gym, online().gym_name]).toEqual(['Gym B', 'Gym B']);
  });

  it('another gym with the WhatsApp number', async () => {
    save({ gym_name: 'Gym A' });
    await newPhone();
    await signIn('phone');
    await opens('Gym B');
    await copy();
    expect([here()?.gym, online().gym_name]).toEqual(['Gym B', 'Gym B']);
  });

  it('joined first, signed in second', async () => {
    save({ gym_name: 'Gym A' });
    await newPhone();
    await setup();
    await joins('Gym B');
    await gymNameNow();
    await signIn('google', false);
    await copy();
    expect([here()?.gym, online().gym_name]).toEqual(['Gym B', 'Gym B']);
  });

  it('two gyms with one number: the copy brought gym A, then she picks gym B', async () => {
    save({ gym_name: 'Gym A' });
    await newPhone();
    await setup();
    await joins('Gym A');
    await gymNameNow();
    await signIn('google', false);
    expect(here()?.gym).toBe('Gym A');
    await joins('Gym B');
    await gymNameNow();
    expect(here()?.gym).toBe('Gym B');
  });

  it('a later join, or the desk adds her later; then a second change of gym', async () => {
    save({ gym_name: 'Gym A' });
    await newPhone();
    await signIn('google');
    await opens('');
    expect(here()?.gym).toBe('Gym A');
    await restart();
    await joins('Gym B');
    await gymNameNow();
    expect(here()?.gym).toBe('Gym B');
    await joins('Gym C');
    await gymNameNow();
    expect(here()?.gym).toBe('Gym C');
  });

  it('two phones in two gyms: the old phone never puts its gym over the newer one', async () => {
    await phoneInUse({ shows: 'metric', gym: 'Gym A' });
    await joins('Gym A');
    save({ gym_name: 'Gym B' }, -1000);
    await (await import('@/db')).setMeta('cloud_copy_merge_pending', '1');
    await copy();
    await restart();
    await copy();
    expect(online().gym_name).toBe('Gym B');
  });

  it('a typed gym name stays: after a join, and after a later bring-back', async () => {
    save({ gym_name: 'Gym A' });
    await newPhone();
    await signIn('google');
    await opens('');
    db.raw.run("UPDATE user_profile SET gym_name = 'My gym'");
    await joins('Gym B');
    await gymNameNow();
    await copy();
    expect(here()?.gym).toBe('My gym');
    save({ gym_name: 'My gym', bio: 'new bio' }, -1000);
    await (await import('@/db')).setMeta('cloud_copy_merge_pending', '1');
    await copy();
    await restart();
    expect(here()?.gym).toBe('My gym');
  });

  it('a typed gym name stays after she restores an older backup file', async () => {
    await phoneInUse({ shows: 'metric', gym: 'My gym' });
    await joins('Gym B');
    const file = await backupFile();
    db.raw.run('UPDATE user_profile SET calorie_target = 2450');
    await copy();
    await restoreFile(file);
    await copy();
    await restart();
    await copy();
    expect([here()?.gym, online().gym_name, online().calorie_target]).toEqual(['My gym', 'My gym', 2450]);
  });

  it('the app stops after the saved profile came in: the next start makes the gym name right', async () => {
    save({ gym_name: 'Gym A' });
    await newPhone();
    await setup();
    await joins('Gym B');
    await gymNameNow();
    const fill = await import('@/onboarding/gymNameFill');
    const stop = vi.spyOn(fill, 'applyGymName').mockResolvedValue('none');
    await signIn('google', false);
    stop.mockRestore();
    expect(here()?.gym).toBe('Gym A');
    await restart();
    expect(here()?.gym).toBe('Gym B');
  });

  it('the same gym, also with other spaces, and a name of more than 60 letters', async () => {
    const long = `Gym ${'A'.repeat(70)}`;
    for (const [saved, joined, says] of [['Gym A', 'Gym A', 'Gym A'], ['Gym  A ', 'Gym B', 'Gym B'], [long, 'Gym B', 'Gym B']]) {
      save({ gym_name: saved });
      await newPhone();
      await signIn('google');
      await opens(joined);
      expect(here()?.gym).toBe(says);
    }
  });

  it('an app update that reads the copy one time changes no unit and no typed gym name', async () => {
    await phoneInUse({ shows: 'metric', gym: 'My gym' });
    await joins('Gym B');
    await (await import('@/db')).setMeta('cloud_copy_detail', '');
    await restart();
    await copy();
    expect([await shown(), here()?.gym, online().gym_name]).toEqual(['metric', 'My gym', 'My gym']);
  });

  it('no gym name yet: a join fills it, as before', async () => {
    await newPhone();
    await setup();
    await joins('Gym B');
    await gymNameNow();
    expect([here()?.gym, await mark('gym_name_from_copy')]).toEqual(['Gym B', null]);
  });
});

describe('each account starts with its own unit and gym', () => {
  /** An earlier account: pounds, gym A, only the setup answers on the phone, signed out. */
  const earlierAccount = async (): Promise<void> => {
    await newPhone();
    (await settings()).getState().setUnitSystem('imperial');
    await signIn('google');
    await setup();
    await joins('Gym A');
    await gymNameNow();
    await taps('imperial');
    await copy();
    expect(online()).toMatchObject({ unit_system: 'imperial', gym_name: 'Gym A' });
    await (await import('@/store/accountStore')).useAccount.getState().signOut();
    h.user = 'user-2';
    rows.clear();
  };

  it('a different account signs in: kg and gym C, here and in the account', async () => {
    await earlierAccount();
    save({ name: 'Second', unit_system: 'metric', gym_name: 'Gym C' });
    await signIn('google', false);
    await copy();
    await restart();
    await copy();
    expect([await shown(), here()]).toEqual(['metric', { unit: 'metric', gym: 'Gym C', name: 'Second' }]);
    expect(online()).toMatchObject({ unit_system: 'metric', gym_name: 'Gym C' });
  });

  it('a new account signs in: kg and no gym name, here and in the account', async () => {
    await earlierAccount();
    await signIn('google', false);
    await copy();
    await restart();
    await copy();
    expect([await shown(), here()?.unit, here()?.gym]).toEqual(['metric', 'metric', '']);
    expect(online()).toMatchObject({ unit_system: 'metric', gym_name: '' });
  });

  it.each(['Old gym', null])('joins gym C first, and then signs in (saved gym: %s): gym C, here and in the account', async (saved) => {
    await earlierAccount();
    await joins('Gym C');
    await gymNameNow();
    if (saved) save({ name: 'Second', gym_name: saved });
    await signIn('phone', false);
    await copy();
    await restart();
    await copy();
    expect([here()?.gym, online().gym_name]).toEqual(['Gym C', 'Gym C']);
  });

  it('after an erase: kg and an empty gym name', async () => {
    await earlierAccount();
    const { useOnboarding } = await import('@/onboarding/store/onboardingStore');
    await useOnboarding.getState().erase();
    await setup({ name: 'Second' });
    expect([await shown(), here()]).toEqual(['metric', { unit: 'metric', gym: '', name: 'Second' }]);
    expect([await mark('unit_picked'), await mark('unit_sent'), await mark('gym_name_from_copy')]).toEqual([null, null, null]);
  });

  it('STILL WORKS: she signs out and keeps the data: the phone stays in lb', async () => {
    await phoneInUse({ shows: 'imperial' });
    await (await import('@/store/accountStore')).useAccount.getState().signOut();
    await restart();
    expect(await shown()).toBe('imperial');
  });
});

describe('STILL WORKS: the rest of the return', () => {
  it('her saved profile and each stored kg number are the same', async () => {
    await phoneInUse({ shows: 'imperial' });
    workout('w-1');
    await copy();
    const saved = { ...PROFILE, name: 'Saved Name', age: 41, unit_system: 'imperial', gym_name: 'Gym A', bio: 'My bio', link: 'https://example.com' };
    save(saved);
    await newPhone();
    srv.down = true;
    await signIn('google');
    await setup();
    srv.down = false;
    await copy();
    expect(db.all('SELECT name, age, height_cm, goal, calorie_target, bio, link FROM user_profile')).toEqual([
      { name: 'Saved Name', age: 41, height_cm: 165, goal: 'muscle', calorie_target: 2000, bio: 'My bio', link: 'https://example.com' },
    ]);
    expect(db.all('SELECT weight_kg, reps FROM set_entries')).toEqual([{ weight_kg: 90, reps: 5 }]);
  });

  it('"Edit profile" after the return: the new name and target go up, with lb and her gym', async () => {
    save({ unit_system: 'imperial', gym_name: 'Gym A' });
    await newPhone();
    await signIn('google');
    await opens('Gym B');
    // The copy of the sign-in ends first: a copy that already runs does not see a later change, the next one does.
    await copy();
    await (await import('@/db/queuedWrites')).updateProfile({ name: 'New Name', heightCm: 170 });
    await copy();
    expect(online()).toMatchObject({ name: 'New Name', height_cm: 170, unit_system: 'imperial', gym_name: 'Gym B' });
    expect(await shown()).toBe('imperial');
  });
});

describe('the made-up saved profile of a test build', () => {
  const link2 = { answer: 'ok', first: 'Priya', last: 'Sharma', then: 'back', units: 'lb', gym: 'QA Old Gym' } as const;
  it('comes in with no account, only as the kept object', async () => {
    h.extra = { qaStandIns: ['googleSignIn'] };
    await newPhone();
    const qa = await import('@/cloud/qaGoogle');
    const { bringBackCopy } = await import('@/cloud/copySync');
    await setup();
    const made = qa.qaSavedProfile(link2, h.extra);
    expect(await bringBackCopy(Date.now, [{ ...made! }])).toMatchObject({ ok: false });
    expect(await bringBackCopy(Date.now, [made!])).toMatchObject({ ok: true });
    expect(here()).toEqual({ unit: 'imperial', gym: 'QA Old Gym', name: 'Priya Sharma' });
  });
  it('NEGATIVE: a store build makes none and lets none in', async () => {
    await newPhone();
    const qa = await import('@/cloud/qaGoogle');
    expect(qa.qaSavedProfile(link2, {})).toBeNull();
    qa.qaSavedProfile(link2, { qaStandIns: ['googleSignIn'] });
    await setup();
    expect(await (await import('@/cloud/copySync')).bringBackCopy(Date.now, [qa.keptQaItem()!])).toMatchObject({ ok: false });
  });
});

// R-1406 (F649): the mark of "We set you up as ..." also decides whether "Make my plan" asks the goal and the experience.
describe('the app says "We set you up as ..." only when it picked the goal and the experience itself', () => {
  const mark = (): string | undefined => db.all<{ value: string }>(`SELECT value FROM meta WHERE key = 'straight_in_note'`)[0]?.value;

  it('a saved profile that came back: no mark (old code: "due", so the line was not true)', async () => {
    save({ goal: 'strength', experience: 'advanced' });
    await newPhone();
    await signIn('phone');
    await opens('Gym B');
    expect(mark()).toBeUndefined();
    expect(db.all('SELECT goal, experience FROM user_profile')).toEqual([{ goal: 'strength', experience: 'advanced' }]);
  });

  it('still works: no saved profile, the app picked both: the mark is "due"', async () => {
    await newPhone();
    await opens('Gym B');
    expect(mark()).toBe('due');
    expect(db.all('SELECT goal, experience FROM user_profile')).toEqual([{ goal: 'muscle', experience: 'beginner' }]);
  });
});

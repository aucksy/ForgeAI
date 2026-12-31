/**
 * R-1302, rows 1, 2 and 3: a fault of our server, and no internet, on the account card of "Backup and restore". The card
 * is drawn for real (test/helpers/draw.ts) over the real account store, the real copy and a real database. Before, no
 * test drew these lines, none ran "Bring back my workouts" against a server error, and the wake at "the internet is
 * back" was only called by hand, with no send after it.
 * Stand-ins: our server (what the Supabase client answers), the phone's internet signal and clock, and the kit.
 */
import { createElement } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { draw, phone, type Drawn } from '../helpers/draw';
import { bootRealApp, type RealDb } from '../helpers/realDb';

// The set-up of the first test loads the whole app: more than the usual 10 seconds on a slow computer.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

type Row = { k: string; i: string; v: number; d: string | null; e: number };
const USER = '11111111-2222-3333-4444-555555555555';
const server = vi.hoisted(() => ({
  /** 'fault' = it answers with an error that the app does not know; 'none' = no answer comes. */
  state: 'well' as 'well' | 'fault' | 'none',
  rows: new Map<string, Row>(),
  /** The app listens to the phone's internet signal. */
  heard: false,
}));

vi.mock('@/cloud/client', () => {
  type Answer = { data: unknown; error: unknown; status: number };
  type Call = Promise<Answer> & { abortSignal: () => Call; setHeader: () => Call };
  const answer = (fn: string, args: { p_items?: Row[]; p_after_id?: string }): Answer => {
    if (server.state === 'none') return { data: null, error: { code: '', message: 'TypeError: Network request failed' }, status: 0 };
    if (server.state === 'fault') return { data: null, error: { code: 'XX000', message: 'internal error' }, status: 500 };
    if (fn === 'member_copy_put') {
      for (const r of args.p_items ?? []) server.rows.set(`${r.k}:${r.i}`, r);
      return { data: { saved: args.p_items?.length ?? 0, older: 0, olderIds: [] }, error: null, status: 200 };
    }
    // One page holds all of this small copy.
    if (fn === 'member_copy_get') return { data: args.p_after_id ? [] : [...server.rows.values()], error: null, status: 200 };
    return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' }, status: 404 };
  };
  return {
    getSupabase: () => ({
      auth: { getSession: async () => ({ data: { session: { access_token: 't', user: { id: USER } } }, error: null }) },
      rpc: (fn: string, args: { p_items?: Row[]; p_after_id?: string } = {}) => {
        const call: Call = Object.assign(Promise.resolve().then(() => answer(fn, args)), { abortSignal: () => call, setHeader: () => call });
        return call;
      },
    }),
    dropSupabase: () => undefined,
    hasSupabase: () => true,
  };
});
// One stand-in file for react-native, the phone's storage and the legacy file system (vitest.config.ts).
vi.mock('react-native', async () =>
  (await import('../helpers/draw')).nativePart({
    documentDirectory: 'file:///docs/',
    cacheDirectory: 'file:///cache/',
    getInfoAsync: async () => ({ exists: false, size: 0 }),
    readDirectoryAsync: async () => [],
    getFreeDiskStorageAsync: async () => 1e12,
  }),
);
vi.mock('@react-native-community/netinfo', async () => {
  const net = (await import('../helpers/draw')).netInfoPart().default as { addEventListener: (f: () => void) => () => void };
  return {
    default: {
      ...net,
      addEventListener: (f: () => void) => {
        server.heard = true;
        return net.addEventListener(f);
      },
    },
  };
});
vi.mock('react-native-svg', () => ({ default: 'View', Path: () => null }));
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'k', googleWebClientId: '123.apps.googleusercontent.com' } } },
}));
vi.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: { configure: () => undefined }, isErrorWithCode: () => false, statusCodes: {} }));
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return { useRouter: () => ({ push: () => undefined }), useFocusEffect: (fn: () => (() => void) | undefined) => useEffect(fn, [fn]) };
});
vi.mock('@/components/ui', async () => ({ ...(await import('../helpers/draw')).kitPart(), askConfirm: async () => false }));
vi.mock('@/components/ui/InlineError', () => ({ InlineError: () => null }));
vi.mock('@/components/settings/PhoneBackup', () => ({ PhoneBackup: () => null }));
vi.mock('@/components/settings/Under18Status', () => ({ Under18Status: () => null, useUnder18State: () => [null, async () => undefined] }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, warn: () => undefined }));
vi.mock('@/onboarding/phoneSignInApi', () => ({ usePhoneSignInShown: () => true }));
vi.mock('@/onboarding/components/SignFirst', () => ({ AppleButton: () => null }));
vi.mock('@/plan/memberPlanStore', async () => ({ useMemberPlan: await (await import('../helpers/draw')).storePart({ bought: null }), deleteTakesLife: () => false }));
vi.mock('@/shop/gymStore', async () => ({ useGymShop: await (await import('../helpers/draw')).storePart({ link: null }) }));
vi.mock('@/shop/JoinAgreement', () => ({ JoinAgreement: () => null }));
vi.mock('@/shop/useTermsAgreement', () => ({ useTermsAgreement: () => ({ ask: false, ticked: true, tick: () => undefined, check: async () => null }) }));
vi.mock('@/theme/appearance', async () => ({ useAppearance: await (await import('../helpers/draw')).storePart({ scheme: 'dark' }) }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: { getState: () => ({ active: null }) } }));

const ONE_WAITS = '1 change is not saved to your account yet. It is safe on this phone, and MettleUp tries again by itself. Last saved: 12 Oct, 18:30.';
const ONE_WAITS_FOR_INTERNET = '1 change is waiting for the internet. It is saved by itself when you are online. Last saved: 12 Oct, 18:30.';

let db: RealDb;
let sync: typeof import('@/cloud/copySync');
let page: Drawn | null = null;

const realTimeout = setTimeout;
/** Waits in real time (at most 20 s) while the made-up clock stands still: a slow computer never makes a test red. */
async function until(what: () => boolean): Promise<void> {
  for (let i = 0; i < 2000 && !what(); i += 1) {
    await new Promise<void>((go) => void realTimeout(go, 10));
    await page?.settle();
  }
}
/** The clock goes on: each timer that is due runs, and all that it started ends. */
async function pass(ms: number): Promise<void> {
  for (let done = 0; done < ms; done += 500) {
    await vi.advanceTimersByTimeAsync(500);
    await vi.dynamicImportSettled();
    await page?.settle();
  }
}
let ids: Record<string, string> = {};
/** One workout with one set, saved in this moment through the app's own line of saves (its end starts a copy). */
async function saveWorkout(id: string): Promise<void> {
  const { enqueueWrite } = await import('@/db/writeQueue');
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const at = Date.now() - 3600_000;
  const exerciseId = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0].id;
  await enqueueWrite(async () => {
    const s = await createSession({ dateISO: '2026-10-12', dayType: 'push', source: 'manual', startedAt: at, endedAt: at + 1800_000 });
    await addSetsWithMeta(s.id, [{ exerciseId, weightKg: 80, reps: 5, isWarmup: false }]);
    ids[id] = s.id;
  });
}
const inAccount = (id: string): boolean => server.rows.has(`w:${ids[id]}`);
const why = (): Record<string, string | null> =>
  Object.fromEntries(db.all<{ item_id: string; last_error: string | null }>("SELECT item_id, last_error FROM cloud_copy_queue WHERE kind = 'w'").map((q) => [q.item_id, q.last_error]));

async function openCard(): Promise<Drawn> {
  const { AccountCard } = await import('@/components/settings/AccountCard');
  const p = draw(createElement(AccountCard));
  page = p;
  await p.until(() => p.words().includes('Bring back my workouts'));
  return p;
}

beforeAll(async () => {
  // These two hold the made-up phone of this file, before the app's modules start new.
  await import('react-native');
  await import('@react-native-community/netinfo');
});

beforeEach(async () => {
  phone.reset();
  Object.assign(server, { state: 'well', heard: false });
  server.rows.clear();
  ids = {};
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date(2026, 9, 12, 18, 30) });
  db = await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding({
    name: 'Asha',
    phoneE164: '+919876500000',
    goal: 'muscle',
    experience: 'intermediate',
    age: 30,
    heightCm: 175,
    gymName: '',
    bodyWeightKg: 78,
    targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
  });
  await (await import('@/cloud/accountMeta')).setStoredAccount({ userId: USER, email: 'asha@example.com', name: 'Asha', since: 1 });
  sync = await import('@/cloud/copySync');
  // As when the app starts: the watch comes first. Then her first workout goes to the account.
  sync.watchCloudCopy();
  await until(() => server.heard);
  await saveWorkout('first');
  await sync.copyNow('first', { force: true });
  expect(inAccount('first')).toBe(true);
});
afterEach(async () => {
  sync.stopWatchingCloudCopy();
  page?.unmount();
  page = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
  await db.closeAsync();
});

describe('R-1302 row 1: saving while our server has a fault', () => {
  it('the card says: not saved to the account yet, safe on this phone, tries again by itself; and never the internet', async () => {
    const p = await openCard();
    server.state = 'fault';
    await saveWorkout('second');
    await sync.copyNow('saved', { force: true });
    await until(() => p.live().includes(ONE_WAITS));
    expect(p.live()).toContain(ONE_WAITS);
    expect(p.text()).not.toContain('internet');
  });
});

describe('R-1302 row 2: "Bring back my workouts"', () => {
  it('our server has a fault: the note names MettleUp, not her internet; and it works when the server is well', async () => {
    const p = await openCard();
    server.state = 'fault';
    await p.tap('Bring back my workouts');
    await p.until(() => p.words().some((w) => w.includes('not back yet')));
    expect(p.live()).toContain('MettleUp has a problem right now, so your workouts are not back yet. Try again in a few minutes.');
    expect(p.text()).not.toContain('internet');
    expect(db.count('workout_sessions')).toBe(1);
    server.state = 'well';
    await p.tap('Bring back my workouts');
    await p.until(() => p.words().includes('Everything was already on this phone.'));
    expect(p.text()).not.toContain('MettleUp has a problem right now');
  });

  it('no internet: the note names the internet, as before', async () => {
    const p = await openCard();
    server.state = 'none';
    await p.tap('Bring back my workouts');
    await p.until(() => p.words().some((w) => w.includes('Could not reach')));
    expect(p.live()).toContain('Could not reach MettleUp to bring your workouts back. Check your internet, or try again in a few minutes.');
  });
});

describe('R-1302 row 3: still works', () => {
  it('no internet: the card names the internet, as before', async () => {
    const p = await openCard();
    server.state = 'none';
    await saveWorkout('second');
    await sync.copyNow('saved', { force: true });
    await until(() => p.live().includes(ONE_WAITS_FOR_INTERNET));
    expect(p.live()).toContain(ONE_WAITS_FOR_INTERNET);
  });

  it('the internet is back: a change that failed on a server fault and one that failed with no internet both go at once', async () => {
    const p = await openCard();
    // The start is over, and more than a minute passes (the wake runs at most once a minute).
    await pass(70_000);

    server.state = 'fault';
    await saveWorkout('fault');
    await pass(8500);
    await until(() => why()[ids.fault] === 'server');
    expect(why()).toEqual({ [ids.fault]: 'server' });

    server.state = 'none';
    phone.setOnline(false);
    await saveWorkout('offline');
    await pass(8500);
    await until(() => why()[ids.offline] === 'offline');
    expect(why()).toEqual({ [ids.fault]: 'server', [ids.offline]: 'offline' });

    // Both would wait 30 seconds for their next try. 2 seconds after the signal they are in the account.
    server.state = 'well';
    phone.setOnline(true);
    await pass(2000);
    await until(() => inAccount('fault') && inAccount('offline') && Object.keys(why()).length === 0);
    expect([inAccount('fault'), inAccount('offline')]).toEqual([true, true]);
    expect(why()).toEqual({});
    const saved = 'Your workouts are saved to your MettleUp account automatically. Last saved: 12 Oct, 18:31.';
    await until(() => p.live().includes(saved));
    expect(p.live()).toContain(saved);
  });
});

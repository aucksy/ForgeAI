/**
 * F153, task 3.4: the two switches of the old ranking end at the start of the app. Serves "member who had the old switches on".
 * Real here: the start (phoneSync.ts), the saved settings, the gym link, the sender of the day totals. A stand-in: the server.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const mem = new Map<string, string>();
  const back: ((s: string) => void)[] = [];
  const store = { getItem: async (k: string) => mem.get(k) ?? null, setItem: async (k: string, v: string) => void mem.set(k, v), removeItem: async (k: string) => void mem.delete(k) };
  return { mem, native: { default: store, AppState: { addEventListener: (_: string, f: (s: string) => void) => (back.push(f), { remove: () => undefined }) } }, asked: [] as string[], back, board: 'ok', stop: 'ok' };
});
vi.mock('react-native', () => h.native);
vi.mock('@react-native-async-storage/async-storage', () => h.native);
vi.mock('@/shop/gymApi', () => {
  const answer = (how: string) => (how === 'ok' ? { ok: true, data: true } : how === 'missing' ? { ok: false, missing: true } : { ok: false, error: { kind: 'offline' } });
  return {
    apiBoardPush: async (key: string, _days: unknown, name: boolean) => (h.asked.push(`push ${key} name=${name}`), answer(h.board)),
    apiMateStop: async (key: string) => (h.asked.push(`stop ${key}`), answer(h.stop)),
  };
});
vi.mock('@/shop/feed/feedSync', () => ({ feedSync: { wake: async () => undefined } }));
vi.mock('@/shop/machineBusySync', () => ({ syncMachinesQuietly: async () => undefined }));
vi.mock('@/shop/trainerSync', () => ({ shareWithTrainers: async () => undefined }));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => null }));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => false }));
vi.mock('@/tracker/services/volumeService', () => ({ getLiftedTotalsBetween: async () => [] }));
vi.mock('@/tracker/db/routineRepo', () => ({ getRoutine: async () => null }));
vi.mock('@/tracker/phone/healthConnect', () => ({ retryOwedHealth: async () => undefined }));
vi.mock('@/tracker/phone/healthRead', () => ({ readHealthWeights: async () => undefined }));
vi.mock('@/tracker/phone/native', () => ({ phoneNative: () => null }));
vi.mock('@/tracker/phone/reminders', () => ({ refreshReminders: async () => undefined }));
vi.mock('@/tracker/phone/widgets', () => ({ refreshWidgets: async () => undefined, clearShortcuts: () => undefined }));

const LINK = { memberKey: 'key-1', memberId: 'm1', gymId: 'g1', gymName: 'Iron House', joinCode: 'IRON01', name: 'Asha' };
const OFF = { showNameOnBoard: false, boardNamePending: false, shareWorkoutsWithGym: false, mateSharePending: false };
const ON = { ...OFF, showNameOnBoard: true, shareWorkoutsWithGym: true };
const BOTH = ['push key-1 name=false', 'stop key-1'];
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 80));

const prefsNow = async () => (await import('@/tracker/phone/phonePrefs')).usePhonePrefs;
async function four(): Promise<typeof OFF> {
  const p = (await prefsNow()).getState();
  return { showNameOnBoard: p.showNameOnBoard, boardNamePending: p.boardNamePending, shareWorkoutsWithGym: p.shareWorkoutsWithGym, mateSharePending: p.mateSharePending };
}
/** What the phone has saved before the app starts. */
async function saved(old: typeof OFF, link: typeof LINK | null = LINK): Promise<void> {
  vi.resetModules();
  (await prefsNow()).setState(old);
  (await import('@/shop/gymStore')).useGymShop.setState({ link: link as never });
  await settle();
}
/** A start of the app: every module new, only the storage stays. The age is read later than the start, as in the app. */
async function start(under18 = false): Promise<string[]> {
  vi.resetModules();
  h.asked = [];
  // Loaded before the start, so that a slow disk does not move a call out of the wait below.
  await Promise.all([import('@/shop/feed/feedOldSwitches'), import('@/shop/leaderboard')]);
  (await import('@/tracker/phone/phoneSync')).startPhoneSync();
  await vi.waitFor(async () => expect((await import('@/shop/gymStore')).useGymShop.persist.hasHydrated()).toBe(true));
  await settle();
  const early = [...h.asked];
  expect(early.filter((x) => x.startsWith('push'))).toEqual([]);
  (await import('@/shop/termsReask')).setUnder18Hold(under18);
  await settle();
  return [...h.asked].sort();
}

beforeEach(() => {
  h.mem.clear();
  h.board = 'ok';
  h.stop = 'ok';
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('the old switches end at the start', () => {
  it('both on: one send with the name off and one stop; then they are off, and the next start asks nothing', async () => {
    await saved(ON);
    expect(await start()).toEqual(BOTH);
    expect(await four()).toEqual(OFF);
    expect(await start()).toEqual([]);
  });

  it('switched off before, but the gym never heard it: the same', async () => {
    await saved({ ...OFF, boardNamePending: true, mateSharePending: true });
    expect(await start()).toEqual(BOTH);
    expect(await four()).toEqual(OFF);
  });

  it('each one alone ends only itself', async () => {
    await saved({ ...OFF, showNameOnBoard: true });
    expect(await start()).toEqual(['push key-1 name=false']);
    await saved({ ...OFF, shareWorkoutsWithGym: true });
    expect(await start()).toEqual(['stop key-1']);
  });

  it.each(['offline', 'missing'])('no yes of the server (%s): the settings stay, and the next start tries again', async (how) => {
    await saved(ON);
    h.board = how;
    h.stop = how;
    expect(await start()).toEqual(BOTH);
    expect(await four()).toEqual(ON);
    h.board = 'ok';
    h.stop = 'ok';
    expect(await start()).toEqual(BOTH);
    expect(await four()).toEqual(OFF);
  });

  it('no yes at the start: a return to the app asks again, and a second return in the same moment does not', async () => {
    await saved(ON);
    h.stop = 'offline';
    await start();
    h.asked = [];
    h.stop = 'ok';
    h.back.at(-1)!('active');
    h.back.at(-1)!('active');
    await settle();
    expect(h.asked.filter((x) => x.startsWith('stop'))).toEqual(['stop key-1']);
    expect(await four()).toEqual(OFF);
  });

  it('one of the two fails: only that one is asked again', async () => {
    await saved(ON);
    h.stop = 'offline';
    await start();
    expect(await four()).toEqual({ ...OFF, shareWorkoutsWithGym: true });
    h.stop = 'ok';
    expect(await start()).toEqual(['stop key-1']);
  });

  it('both off, or in no gym: no call', async () => {
    await saved(OFF);
    expect(await start()).toEqual([]);
    await saved(ON, null);
    expect(await start()).toEqual([]);
  });

  it('a member under 18: the shared workouts are deleted, and no numbers go', async () => {
    await saved(ON);
    expect(await start(true)).toEqual(['stop key-1']);
  });

  it('the new switch stays off', async () => {
    await saved(ON);
    await start();
    // Not the whole store: the feed also writes down in which gym the phone is, at its own moment.
    const { on, state, outbox } = (await import('@/shop/feed/feedStore')).useFeedStore.getState();
    expect({ on, state, outbox }).toEqual({ on: null, state: null, outbox: [] });
    expect(await four()).toEqual(OFF);
  });
});

describe('the end of the set-up and the demo load bring none of them back', () => {
  it('in a gym only the marks stay that the gym must hear it; in no gym nothing', async () => {
    const { keptAfterSetUp, keptWithDemo } = await import('@/tracker/phone/gymChoicesKept');
    const p = { ...(await prefsNow()).getState(), ...ON };
    for (const kept of [keptAfterSetUp(p, true), keptWithDemo(p, true)]) {
      expect(kept).toMatchObject({ boardNamePending: true, mateSharePending: true });
      expect('showNameOnBoard' in kept || 'shareWorkoutsWithGym' in kept).toBe(false);
    }
    for (const kept of [keptAfterSetUp(p, false), keptWithDemo(p, false)]) expect(kept).toEqual({});
  });
});

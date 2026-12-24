/**
 * R-1132 (saved-data-safe 2.2): an answer of the gym belongs to the phone, the sign-in and the gym it was asked for.
 * After an erase, another account's sign-in, or a leave or change of gym it writes nothing, and the next look asks
 * again. When nothing happened, all of it arrives. On a REAL database; the gym's server is a stand-in. Made-up data.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import type { GymLink } from '@/shop/types';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 60_000 });

type Hook = () => Promise<void>;
const h = vi.hoisted(() => ({
  store: new Map<string, string>(),
  asked: [] as string[],
  /** The gym's answers, by what is asked and the member key; each is held at `gate` when there is one. */
  answers: {} as Record<string, unknown>,
  gate: null as null | (() => Promise<void>),
  /** Run once, right after that step of a job. */
  after: {} as Record<string, (() => Promise<void>) | undefined>,
  started: [] as (string | null)[],
}));
const step = async (name: string): Promise<void> => {
  const f = h.after[name];
  delete h.after[name];
  await f?.();
};

vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => false, shareAsync: async () => undefined }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.0.0', extra: {} } } }));
vi.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: {}, isErrorWithCode: () => false, statusCodes: {} }));
// AsyncStorage, the legacy file system and react-native share one stub module (vitest.config.ts): all shapes here, last.
vi.mock('@react-native-async-storage/async-storage', () => ({
  Platform: { OS: 'test', select: (o: Record<string, unknown>) => o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false, size: 0 }),
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [],
  default: {
    getItem: async (k: string) => {
      const v = h.store.get(k) ?? null;
      await step(`read ${k}`);
      return v;
    },
    setItem: async (k: string, v: string) => void h.store.set(k, v),
    removeItem: async (k: string) => void h.store.delete(k),
    getAllKeys: async () => [...h.store.keys()],
    multiRemove: async (keys: string[]) => keys.forEach((k) => h.store.delete(k)),
  },
}));
vi.mock('@/shop/gymApi', () => {
  const ask = (what: string) => async (key: string) => {
    h.asked.push(`${what} ${key}`);
    await h.gate?.();
    return h.answers[`${what} ${key}`] ?? { ok: false, error: { kind: 'offline' } };
  };
  return { apiGymMeasures: ask('measures'), apiGymDiets: ask('diets'), apiGymWod: ask('wod'), apiGymPlans: ask('plans'), apiLeaveQuietly: async () => false };
});
vi.mock('@/tracker/services/plansService', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/plansService');
  return {
    ...real,
    resolveSharedRoutines: async (...a: Parameters<typeof real.resolveSharedRoutines>) => {
      const r = await real.resolveSharedRoutines(...a);
      await step('resolved');
      return r;
    },
  };
});
vi.mock('@/tracker/services/routineMerge', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/routineMerge');
  return {
    ...real,
    saveImportedFolder: async (...a: Parameters<typeof real.saveImportedFolder>) => {
      const r = await real.saveImportedFolder(...a);
      await step('saved');
      return r;
    },
  };
});
vi.mock('@/tracker/db/folderRepo', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/db/folderRepo');
  return {
    ...real,
    listFolders: async () => {
      const r = await real.listFolders();
      await step('folders');
      return r;
    },
  };
});
vi.mock('@/tracker/services/todayStart', () => ({ startShownWorkout: async (_nav: unknown, id: string | null) => void h.started.push(id) }));

const MEMBER: OnboardingInput = {
  name: 'Gym Member',
  phoneE164: null,
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: '',
  bodyWeightKg: null,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};
const ACCOUNT = { userId: 'user-1', email: 'member@example.com', name: 'Gym Member', since: 1 };
const LINK = { memberKey: 'key-1', memberId: 'm1', gymId: 'g1', gymName: 'Iron Temple', joinCode: 'IRON01', name: 'Asha' } as GymLink;
const OTHER = { ...LINK, memberKey: 'key-2', memberId: 'm2', gymId: 'g2', gymName: 'Steel Yard', joinCode: 'STEEL2' } as GymLink;

let db: RealDb;
const count = (table: string, where = '1 = 1'): number => db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`)[0].n;
/** The exercise only the gym's workout has: made on the phone when a job goes on. */
const SLED = "name LIKE 'Coach Sled%'";
const shop = async () => (await import('@/shop/gymStore')).useGymShop;
const erase = async (): Promise<void> => void (await (await import('@/onboarding/db/dataActions')).eraseAllData());
const accountIs = async (userId: string): Promise<void> => (await import('@/cloud/accountMeta')).setStoredAccount({ ...ACCOUNT, userId });

/** What can end a job; `null` = nothing happens. */
const ENDS: [string, Hook][] = [
  ['the phone is erased', erase],
  ['another account signs in', () => accountIs('user-2')],
  ['the member leaves the gym', async () => (await shop()).getState().unlink(null)],
  ['the member changes to another gym', async () => (await shop()).getState().setLink(OTHER)],
];

/** A held answer: the job waits at it (`reached`) until `open()`. */
function hold(): { open: () => void; reached: Promise<void> } {
  let open = (): void => undefined;
  let here = (): void => undefined;
  const opened = new Promise<void>((r) => { open = r; });
  const reached = new Promise<void>((r) => { here = r; });
  h.gate = () => {
    here();
    return opened;
  };
  return { open: () => { h.gate = null; open(); }, reached };
}

const EX = (name: string) => ({ name, catalogKey: null, logType: 'weight_reps', sets: 3, repMin: 6, repMax: 10, primary: ['quads'], videoUrl: 'https://youtu.be/sled' });
async function wodAnswer(gymId = 'g1', name = 'Leg day') {
  const { gymWodAnswerFromRow } = await import('@/shop/gymWod');
  const { todayISO } = await import('@/lib/date');
  const day = todayISO();
  return { ok: true, data: gymWodAnswerFromRow({ ok: true, gymId, gymName: 'Gym', today: day, wod: { day, name, exercises: [EX('Coach Sled Push'), EX('Coach Sled Pull')], updatedAt: 1 } }) };
}
async function plansAnswer(ids = ['p1', 'p2']) {
  const { gymPlansFromRow } = await import('@/shop/gymPlans');
  return { ok: true, data: gymPlansFromRow({ ok: true, gymId: 'g1', gymName: 'Gym', plans: ids.map((id) => ({ id, version: 1, name: `Plan ${id}`, routines: [{ name: 'Legs', dayType: 'legs', exercises: [EX(`Coach Sled ${id}`)] }] })) }) };
}
const DAY = { id: 'd1', dateISO: '2026-10-01', weightKg: 78, bodyFat: null, tape: {}, byName: null };

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  h.store.clear();
  h.asked = [];
  h.answers = {};
  h.gate = null;
  h.after = {};
  h.started = [];
  db = await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  await accountIs('user-1');
  (await shop()).getState().setLink(LINK);
  h.answers['measures key-1'] = { ok: true, data: { ok: true, gymId: 'g1', gymName: 'Gym', days: [DAY] } };
  h.answers['diets key-1'] = { ok: true, data: { ok: true, gymId: 'g1', gymName: 'Gym', plans: [] } };
  h.answers['wod key-1'] = await wodAnswer();
  h.answers['plans key-1'] = await plansAnswer();
});

/** Runs a read, lets `end` happen while the gym answers, and gives back what the read said. */
async function during<T>(job: () => Promise<T>, end: Hook | null): Promise<T> {
  const g = hold();
  const running = job();
  await g.reached;
  await end?.();
  g.open();
  return running;
}

const M = 'forgeai-gym-measures';
const D = 'forgeai-gym-diets';
const V = 'forgeai-trainer-videos-wod';
const P = 'forgeai-trainer-videos-plans';
const KNOWN = 'forgeai-gym-plans-known';

describe('measurements and diet plans of the gym', () => {
  const measures = async (now = 1) => (await import('@/tracker/services/gymBodySync')).syncGymMeasures(LINK, { now });
  const diets = async (now = 1) => (await import('@/tracker/services/gymBodySync')).syncGymDiets(LINK, { now });

  it('nothing happens: both are kept, and not asked again at once', async () => {
    expect(await during(measures, null)).toBe(true);
    expect((await during(diets, null)).kind).toBe('fresh');
    expect([h.store.has(M), h.store.has(D)]).toEqual([true, true]);
    await measures(2);
    await diets(2);
    expect(h.asked).toEqual(['measures key-1', 'diets key-1']);
  });

  for (const [what, end] of ENDS) {
    it(`${what} while the gym answers: nothing is kept, and the next look asks again`, async () => {
      expect(await during(measures, end)).toBe(false);
      expect(h.store.has(M)).toBe(false);
      (await shop()).getState().setLink(LINK);
      await accountIs('user-1');
      expect(await during(diets, end)).toEqual({ kind: 'kept' });
      expect(h.store.has(D)).toBe(false);
      (await shop()).getState().setLink(LINK);
      expect(await measures(2)).toBe(true);
      expect((await diets(2)).kind).toBe('fresh');
      expect(h.asked).toHaveLength(4);
    });
  }

  it('the phone is erased while the kept measurements are read: nothing is kept', async () => {
    h.after[`read ${M}`] = erase;
    expect(await measures()).toBe(false);
    expect(h.store.has(M)).toBe(false);
  });
});

describe('the workout of the day', () => {
  const read = async (link = LINK, now = 1) => (await import('@/tracker/services/gymWodSync')).readGymWod(link, { now });
  const start = async (): Promise<'started' | 'stopped'> => {
    const { startGymWod } = await import('@/tracker/services/gymWodSync');
    const a = await wodAnswer();
    if (!a.data?.ok || !a.data.wod) throw new Error('no workout in the fixture');
    return startGymWod({} as never, { gymId: 'g1', gymName: 'Gym' }, a.data.wod).then(() => 'started' as const, () => 'stopped' as const);
  };

  it('nothing happens: it is shown, its video links are kept, and it is not asked again at once', async () => {
    expect((await during(read, null))?.wod?.name).toBe('Leg day');
    expect(h.store.has(V)).toBe(true);
    await read(LINK, 2);
    expect(h.asked).toHaveLength(1);
  });

  for (const [what, end] of ENDS) {
    it(`${what} while the gym answers: no card, no links, and the next look asks again`, async () => {
      expect(await during(read, end)).toBeNull();
      expect(h.store.has(V)).toBe(false);
      (await shop()).getState().setLink(LINK);
      expect((await read(LINK, 2))?.wod?.name).toBe('Leg day');
      expect(h.asked).toHaveLength(2);
    });
  }

  it('a read that still runs for the old gym is never the answer for the new one', async () => {
    h.answers['wod key-2'] = await wodAnswer('g2', 'Push day');
    const g = hold();
    const old = read();
    await g.reached;
    (await shop()).getState().setLink(OTHER);
    const next = read(OTHER);
    const same = read(OTHER);
    await new Promise((r) => setTimeout(r, 5));
    g.open();
    expect([(await old)?.wod?.name, (await next)?.wod?.name, (await same)?.wod?.name]).toEqual([undefined, 'Push day', 'Push day']);
    expect(h.asked).toEqual(['wod key-1', 'wod key-2']);
    expect((await read(OTHER, 2))?.wod?.name).toBe('Push day');
    expect(h.asked).toHaveLength(2);
  });

  it('Start, nothing happens: the folder, its exercises and the started workout', async () => {
    expect(await start()).toBe('started');
    expect([count('exercises', SLED), count('plan_days'), h.started.length]).toEqual([2, 1, 1]);
  });

  // `folders`: what was already saved when it stopped (an erase empties it).
  for (const [what, end] of ENDS) {
    const erased = end === erase;
    it(`Start, and ${what} before the exercises are made: nothing is written or started`, async () => {
      h.after.folders = end;
      expect(await start()).toBe('stopped');
      expect([count('exercises', SLED), count('plan_days'), h.started.length]).toEqual([0, 0, 0]);
    });
    it(`Start, and ${what} before the save: no folder, nothing started`, async () => {
      h.after.resolved = end;
      expect(await start()).toBe('stopped');
      expect([count('exercises', SLED), count('plan_days'), h.started.length]).toEqual([erased ? 0 : 2, 0, 0]);
    });
    it(`Start, and ${what} before the workout opens: nothing started`, async () => {
      h.after.saved = end;
      expect(await start()).toBe('stopped');
      expect([count('plan_days'), h.started.length]).toEqual([erased ? 0 : 1, 0]);
    });
  }

  it('Start on a card of the gym from before: nothing is written', async () => {
    (await shop()).getState().setLink(OTHER);
    expect(await start()).toBe('stopped');
    expect([count('exercises', SLED), count('plan_days')]).toEqual([0, 0]);
  });
});

/** Holds the write queue: what is asked for meanwhile waits behind it, in order. */
async function queueHeld(): Promise<() => void> {
  const { enqueueWrite } = await import('@/db/writeQueue');
  let open = (): void => undefined;
  const held = new Promise<void>((r) => { open = r; });
  void enqueueWrite(() => held);
  return open;
}
const soon = (): Promise<void> => new Promise((r) => setTimeout(r, 20));

describe('the plans of the gym', () => {
  const sync = async (now = 1) => (await import('@/tracker/services/gymPlansSync')).syncGymPlans(LINK, { now });
  const file = async () => {
    const a = await plansAnswer(['p1']);
    if (!a.data?.ok) throw new Error('no plan in the fixture');
    return a.data.plans[0].file;
  };

  it('nothing happens: both plans, their links and the known list are kept', async () => {
    expect(await during(sync, null)).toBe(true);
    expect([count('plan_days'), count('exercises', SLED), h.store.has(P), JSON.parse(h.store.get(KNOWN) ?? '[]').length]).toEqual([2, 2, true, 2]);
    await sync(2);
    expect(h.asked).toHaveLength(1);
  });

  for (const [what, end] of ENDS) {
    const erased = end === erase;
    it(`${what} while the gym answers: nothing is kept, and the next look asks again`, async () => {
      expect(await during(sync, end)).toBe(false);
      expect([count('plan_days'), count('exercises', SLED), h.store.has(P), h.store.has(KNOWN)]).toEqual([0, 0, false, false]);
      (await shop()).getState().setLink(LINK);
      expect(await sync(2)).toBe(true);
      expect(h.asked).toHaveLength(2);
    });
    it(`${what} after the first plan: the second is not saved`, async () => {
      h.after.saved = end;
      expect(await sync()).toBe(false);
      expect([count('plan_days'), count('exercises', SLED), h.store.has(KNOWN)]).toEqual([erased ? 0 : 1, erased ? 0 : 1, false]);
    });
    it(`${what} between a plan's exercises and its folder: the folder is not saved`, async () => {
      h.after.resolved = end;
      expect(await sync()).toBe(false);
      expect([count('plan_days'), h.store.has(KNOWN)]).toEqual([0, false]);
    });
    it(`${what} after the last plan: the known list is not written`, async () => {
      h.answers['plans key-1'] = await plansAnswer(['p1']);
      h.after.saved = end;
      expect(await sync()).toBe(false);
      expect(h.store.has(KNOWN)).toBe(false);
    });
  }

  for (const erased of [false, true]) {
    it(`exercises that wait for their turn, ${erased ? 'behind an erase: none is made' : 'no erase: both are made'}`, async () => {
      const { resolveSharedRoutines } = await import('@/tracker/services/plansService');
      const f = await file();
      const open = await queueHeld();
      const erasing = erased ? erase() : Promise.resolve();
      await soon();
      const job = resolveSharedRoutines(f).then(() => 'done', () => 'stopped');
      await soon();
      open();
      await erasing;
      expect([await job, count('exercises', SLED)]).toEqual(erased ? ['stopped', 0] : ['done', 1]);
    });

    it(`a folder that waits for its turn, ${erased ? 'behind an erase: it is not saved' : 'no erase: it is saved'}`, async () => {
      const { saveImportedFolder } = await import('@/tracker/services/routineMerge');
      // No exercise in it: an exercise that the erase took would stop the save by itself.
      const routines = [{ name: 'Legs', dayType: 'legs' as const, exercises: [] }];
      const open = await queueHeld();
      const erasing = erased ? erase() : Promise.resolve();
      await soon();
      const job = saveImportedFolder(null, 'Shared', routines, {}, { follow: false, todayISO: '2026-10-01' }).then(() => 'done', () => 'stopped');
      await soon();
      open();
      await erasing;
      expect([await job, count('plan_days'), count('workout_plans', "name = 'Shared'")]).toEqual(erased ? ['stopped', 0, 0] : ['done', 1, 1]);
    });
  }
});

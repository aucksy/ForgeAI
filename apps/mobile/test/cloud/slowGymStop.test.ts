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
  /** The member keys that the gym was told have left. */
  left: [] as string[],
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
    setItem: async (k: string, v: string) => {
      h.store.set(k, v);
      await step(`kept ${k}`);
    },
    removeItem: async (k: string) => void h.store.delete(k),
    getAllKeys: async () => [...h.store.keys()],
    multiRemove: async (keys: string[]) => keys.forEach((k) => h.store.delete(k)),
  },
}));
// The server's client brings a web address package that needs a real phone; no test here asks a server.
vi.mock('@/cloud/client', () => ({ getSupabase: () => { throw new Error('no server in this test'); }, hasSupabase: () => false }));
vi.mock('@/shop/gymApi', () => {
  const ask = (what: string) => async (key: string) => {
    h.asked.push(`${what} ${key}`);
    await h.gate?.();
    return h.answers[`${what} ${key}`] ?? { ok: false, error: { kind: 'offline' } };
  };
  return {
    apiGymMeasures: ask('measures'),
    apiGymDiets: ask('diets'),
    apiGymWod: ask('wod'),
    apiGymPlans: ask('plans'),
    apiMemberJoinDay: ask('joinDay'),
    apiTrainerShare3: ask('trainer3'),
    apiTrainerShare2: ask('trainer2'),
    apiTrainerShare: ask('trainer1'),
    apiMateShare: ask('mates'),
    apiJoin: ask('join'),
    apiProducts: ask('products'),
    apiAutoReminders: ask('reminders'),
    apiMembership: ask('membership'),
    apiGymTimings: ask('hours'),
    apiDeskRead: ask('desk'),
    apiBoardPush: ask('board'),
    apiMachineBusy: ask('machines'),
    apiMachinePush: ask('starts'),
    apiOffers: ask('offers'),
    apiOfferDays: ask('dates'),
    apiJoinOffer: ask('offerJoin'),
    apiLeaveOffer: ask('offerLeave'),
    apiLeaveQuietly: async (key: string) => {
      h.left.push(key);
      return true;
    },
  };
});
vi.mock('@/tracker/services/todayStart', () => ({ startShownWorkout: async (_nav: unknown, id: string | null) => void h.started.push(id) }));

/**
 * A step after each of these, around the real module of THIS start of the app: a vi.mock factory runs one time for the
 * whole file, so it would keep the first test's database.
 */
function wrapSteps(): void {
  vi.doMock('@/tracker/services/historyFeed', async (orig) => {
    const real = (await orig()) as typeof import('@/tracker/services/historyFeed');
    return {
      ...real,
      getHistoryPage: async (...a: Parameters<typeof real.getHistoryPage>) => {
        const r = await real.getHistoryPage(...a);
        await step('history');
        return r;
      },
    };
  });
  vi.doMock('@/tracker/services/volumeService', async (orig) => {
    const real = (await orig()) as typeof import('@/tracker/services/volumeService');
    return {
      ...real,
      getSessionTotalsBetween: async (...a: Parameters<typeof real.getSessionTotalsBetween>) => {
        const r = await real.getSessionTotalsBetween(...a);
        await step('totals');
        return r;
      },
      // R-1157: the leaderboard shows the kg you lift, by its own read.
      getLiftedTotalsBetween: async (...a: Parameters<typeof real.getLiftedTotalsBetween>) => {
        const r = await real.getLiftedTotalsBetween(...a);
        await step('totals');
        return r;
      },
    };
  });
  vi.doMock('@/tracker/services/plansService', async (orig) => {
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
  vi.doMock('@/tracker/services/routineMerge', async (orig) => {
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
  vi.doMock('@/tracker/db/folderRepo', async (orig) => {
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
}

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
  h.left = [];
  wrapSteps();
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
    expect([count('plan_days'), count('exercises', SLED), h.store.has(P), (JSON.parse(h.store.get(KNOWN) ?? '[]') as string[]).filter((k) => !k.includes('#')).length]).toEqual([2, 2, true, 2]);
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

  const ask = async (link: GymLink, force = false) => (await import('@/tracker/services/gymPlansSync')).syncGymPlans(link, { now: 1, force });
  const gone = async (): Promise<Record<string, boolean>> =>
    Object.fromEntries((await (await import('@/tracker/db/folderRepo')).listFolders()).flatMap((f) => (f.settings.fromGym ? [[f.settings.fromGym.gymId, f.settings.fromGym.gone === true]] : [])));
  const newGym = async (): Promise<void> => {
    const a = await plansAnswer(['p9']);
    if (!a.data?.ok) throw new Error('no plan in the fixture');
    h.answers['plans key-2'] = { ok: true, data: { ...a.data, gymId: 'g2', gymName: 'Steel Yard' } };
  };

  it('a read that still runs for the old gym: the new gym starts its own, and gets its plans', async () => {
    await newGym();
    const g = hold();
    const old = ask(LINK);
    await g.reached;
    (await shop()).getState().setLink(OTHER);
    const next = ask(OTHER);
    const same = ask(OTHER, true);
    await soon();
    g.open();
    expect(await Promise.all([old, next, same])).toEqual([false, true, true]);
    expect(h.asked).toEqual(['plans key-1', 'plans key-2']);
    expect(await gone()).toEqual({ g2: false });
  });

  it('the member changes the gym while a plan of the old one is saved: the new plans come after it', async () => {
    await newGym();
    h.answers['plans key-1'] = await plansAnswer(['p1']);
    let next: Promise<boolean> | null = null;
    h.after.resolved = async () => {
      h.after.saved = async () => {
        (await shop()).getState().setLink(OTHER);
        next = ask(OTHER);
        await soon();
      };
    };
    expect(await ask(LINK)).toBe(false);
    expect(await next).toBe(true);
    expect(await gone()).toEqual({ g1: true, g2: false });
  });

  it('the old folders are still being relabelled after a leave: the new gym gets its plans', async () => {
    await newGym();
    expect(await ask(LINK)).toBe(true);
    (await shop()).getState().setLink(OTHER);
    const { retireGymFolders } = await import('@/tracker/services/gymPlansSync');
    const label = retireGymFolders();
    expect([await ask(OTHER), await label]).toEqual([true, true]);
    expect(await gone()).toEqual({ g1: true, g2: false });
  });

  it('the first read of the new gym fails while the relabel still waits: the next read comes after the relabel', async () => {
    await newGym();
    const plans = h.answers['plans key-2'];
    h.answers['plans key-2'] = { ok: false, error: { kind: 'offline' } };
    const g = hold();
    const old = ask(LINK);
    await g.reached;
    h.gate = null;
    (await shop()).getState().setLink(OTHER);
    const { retireGymFolders } = await import('@/tracker/services/gymPlansSync');
    const label = retireGymFolders();
    const offline = ask(OTHER);
    await soon();
    h.answers['plans key-2'] = plans;
    const next = ask(OTHER);
    await soon();
    g.open();
    await Promise.all([old, label, offline, next]);
    expect(await ask(OTHER)).toBeDefined();
    expect(await gone()).toEqual({ g2: false });
  });

  it('two looks in the same gym share one read', async () => {
    const { syncGymPlans } = await import('@/tracker/services/gymPlansSync');
    expect(await during(() => Promise.all([syncGymPlans(LINK), syncGymPlans(LINK, { force: true })]), null)).toEqual([true, true]);
    expect(h.asked).toEqual(['plans key-1']);
  });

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

describe('the opening hours of the gym', () => {
  const HOURS = 'forgeai-gym-hours';
  const read = async (now = 1) => {
    h.answers['hours key-1'] = { ok: true, data: { gymId: 'g1', gymName: 'Iron Temple', hours: null } };
    return (await import('@/shop/gymTimingsSync')).syncGymHours(LINK, { now });
  };

  it('nothing happens: they are kept, and not asked again at once', async () => {
    expect((await during(read, null))?.gymId).toBe('g1');
    expect(h.store.has(HOURS)).toBe(true);
    expect(await read(2)).toBeNull();
    expect(h.asked).toHaveLength(1);
  });

  for (const [what, end] of ENDS) {
    it(`${what} while the gym answers: nothing is kept, and the next look asks again`, async () => {
      expect(await during(read, end)).toBeNull();
      expect(h.store.has(HOURS)).toBe(false);
      (await shop()).getState().setLink(LINK);
      expect((await read(2))?.gymId).toBe('g1');
      expect(h.asked).toHaveLength(2);
    });
  }
});

describe('the membership of the gym', () => {
  const KEPT = 'forgeai-membership';
  const REMINDERS = 'forgeai-gym-reminders';
  const YES = { ok: true, gymName: 'Iron Temple', memberName: 'Asha', day: '2026-12-18', next: null, lastEndedOn: null, visitsThisMonth: 0, current: { planName: 'Gold', startsOn: '2026-12-01', endsOn: '2027-11-30', ptSessions: null, ptUsed: 0, trainer: null } } as const;
  const noted = async () => (await import('@/plan/memberPlanStore')).useMemberPlan.getState().gym?.memberId ?? null;
  const card = async () => (await import('@/shop/verifiedNote')).useVerifiedNote.getState().gymName;
  const sync = async (): Promise<void> => {
    const { fallbackAnswer } = await import('@/shop/autoReminders');
    for (const key of ['key-1', 'key-2']) {
      h.answers[`reminders ${key}`] = { ok: true, data: fallbackAnswer() };
      h.answers[`membership ${key}`] = { ok: true, data: YES };
    }
    return (await import('@/shop/gymReminders')).syncGymReminders();
  };

  it('nothing happens: the switches, the membership and its plan are kept', async () => {
    await during(sync, null);
    expect([h.store.has(REMINDERS), h.store.has(KEPT), await noted()]).toEqual([true, true, 'm1']);
    expect(h.asked).toHaveLength(2);
  });

  it('an account signs in while the gym answers, in the same gym: it asks once more and keeps that', async () => {
    await during(sync, () => accountIs('user-2'));
    expect(h.asked).toHaveLength(4);
    expect([h.store.has(REMINDERS), h.store.has(KEPT), await noted()]).toEqual([true, true, 'm1']);
  });

  for (const [what, end] of ENDS) {
    if (what !== 'another account signs in') {
      it(`${what} while the gym answers: nothing is kept`, async () => {
        let rest: Promise<unknown> = Promise.resolve();
        // An erase waits for this read before it forgets the reminders: the answer comes when the data is gone.
        await during(sync, end !== erase ? end : async () => {
          const { eraseMark } = await import('@/db/eraseMark');
          const mark = eraseMark();
          rest = erase();
          while (eraseMark() === mark) await soon();
        });
        expect(h.asked).toHaveLength(2);
        expect([h.store.has(REMINDERS), h.store.has(KEPT), await noted()]).toEqual([false, false, null]);
        await rest;
      });
    }

    const keep = async (): Promise<void> => {
      const { beginGymJob } = await import('@/shop/gymJob');
      await (await import('@/shop/membershipKept')).keepMembership('m1', YES, { stillMine: beginGymJob('key-1') });
    };
    it(`${what} while the kept membership is read: the new one is not kept`, async () => {
      h.after[`read ${KEPT}`] = end;
      await keep();
      expect([h.store.has(KEPT), await noted()]).toEqual([false, null]);
    });
    it(`${what} right after it is kept: its plan is not noted`, async () => {
      h.after[`kept ${KEPT}`] = end;
      await keep();
      expect(await noted()).toBeNull();
    });

    it(`${what} while the desk answers: no card and nothing kept, and the next front asks again`, async () => {
      const { keepMembership } = await import('@/shop/membershipKept');
      await keepMembership('m1', { ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Iron Temple', deskAsk: { at: 1 } }, { quiet: true });
      const before = h.store.get(KEPT);
      h.answers['desk key-1'] = 'in';
      h.answers['membership key-1'] = { ok: true, data: YES };
      const front = async (now = 1_000_000) => (await import('@/shop/deskAskFront')).deskAskFrontOnce(now);
      expect(await during(front, end)).toBe('other');
      expect([await card(), h.asked]).toEqual([null, ['desk key-1']]);
      if (end !== erase) expect(h.store.get(KEPT)).toBe(before);
      (await shop()).getState().setLink(LINK);
      h.store.set(KEPT, before ?? '');
      expect(await front(1_000_001)).toBe('in');
      expect([await card(), JSON.parse(h.store.get(KEPT) ?? '{}').answer.ok]).toEqual(['Iron Temple', true]);
    });
  }

  it('the two cards that ask for it begin before they read and hand it on', async () => {
    const { readFileSync } = await import('node:fs');
    const { join: path } = await import('node:path');
    const src = (f: string): string => readFileSync(path(__dirname, '..', '..', 'src', 'shop', f), 'utf8');
    for (const [f, begin, first] of [
      ['MembershipCard.tsx', 'const stillMine = beginGymJob(link.memberKey);', 'await Promise.all([readKeptMembership('],
      ['PlanEndsCard.tsx', 'const stillMine = beginGymJob(memberKey);', 'await readKeptMembership('],
    ]) {
      const s = src(f);
      expect(s).toContain(begin);
      expect(s.indexOf(begin)).toBeLessThan(s.indexOf(first));
      const saves = s.match(/void keepMembership\([^;]*?\)(;|\.then)/g) ?? [];
      expect(saves.length).toBeGreaterThan(0);
      for (const x of saves) expect(x).toContain('stillMine }');
    }
  });
});

describe('joining a gym', () => {
  const NEW = { ...OTHER, memberKey: 'key-new', memberId: 'm-new' } as GymLink;
  const join = async () => {
    (await shop()).getState().unlink(null);
    h.answers['join STEEL2'] = { ok: true, data: NEW };
    return (await import('@/shop/gymActions')).joinGym('STEEL2', 'Asha');
  };

  for (const [what, end] of [['nothing happens', null], ['the backup sign-in finishes', () => accountIs('user-2')]] as [string, Hook | null][]) {
    it(`${what} while the gym answers: the phone is in the gym`, async () => {
      expect(await during(join, end)).toBeNull();
      expect((await shop()).getState().link?.memberKey).toBe('key-new');
      expect(h.left).toEqual([]);
    });
  }

  it('the phone is erased while the gym answers: it is in no gym, and the gym is told', async () => {
    expect(await during(join, erase)).toBe("Couldn't join just now. Try again.");
    expect((await shop()).getState().link).toBeNull();
    await soon();
    expect(h.left).toEqual(['key-new']);
  });

  // join-one-journey, "under 18": the tap of the join page is its questions, the age first, and then the join.
  for (const [what, age, joins] of [['16', 16, false], ['17', 17, false], ['18', 18, true], ['30', 30, true]] as [string, number, boolean][]) {
    it(`her profile says ${what}: ${joins ? 'the join goes on' : 'the words show, no later question is asked and the gym hears nothing'}`, async () => {
      db.raw.run('UPDATE user_profile SET age = ?', [age]);
      const { tapQuestions } = await import('@/onboarding/tapQuestions');
      const { under18Stop } = await import('@/shop/under18Stop');
      const { UNDER18_JOIN_WORDS } = await import('@/shop/joinSharing');
      let later = 0;
      const asked = await tapQuestions(() => false, [
        under18Stop,
        () => {
          later += 1;
          return null;
        },
      ]);
      if (asked.kind === 'go') expect(await join()).toBeNull();
      expect(asked).toEqual(joins ? { kind: 'go' } : { kind: 'words', words: UNDER18_JOIN_WORDS });
      expect(later).toBe(joins ? 1 : 0);
      expect(h.asked.filter((x) => x.startsWith('join '))).toEqual(joins ? ['join STEEL2'] : []);
      if (!joins) expect(h.asked).toEqual([]);
      expect((await shop()).getState().link?.memberKey).toBe(joins ? 'key-new' : 'key-1');
    });
  }
});

describe('the gym lets the member go (join-one-journey F475)', () => {
  const rows = () => ({
    workouts: db.all('SELECT * FROM workout_sessions ORDER BY id'),
    sets: db.all('SELECT * FROM set_entries ORDER BY id'),
    routines: db.all('SELECT id FROM plan_days ORDER BY id'),
  });
  const labels = async (): Promise<[string, boolean][]> =>
    (await (await import('@/tracker/db/folderRepo')).listFolders()).map((f) => [f.name, f.settings.fromGym?.gone === true]);
  /** One workout with two sets; with a routine, it was made from that routine. */
  const workout = (id: string, day: number, exercise: string, routineId: string | null): void => {
    const at = Date.UTC(2026, 10, day, 6);
    db.raw.run('INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source, routine_id) VALUES (?, ?, ?, ?, ?, ?, ?)', [
      id, new Date(at).toISOString().slice(0, 10), at, at + 3600_000, 'legs', 'manual', routineId,
    ]);
    for (const n of [1, 2]) db.raw.run('INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) SELECT ?, ?, id, ?, 60, 8, 0 FROM exercises WHERE name = ?', [`${id}-${n}`, id, n, exercise]);
  };
  const train = async (): Promise<void> => {
    h.answers['plans key-1'] = await plansAnswer(['p1']);
    expect(await (await import('@/tracker/services/gymPlansSync')).syncGymPlans(LINK, { now: 1 })).toBe(true);
    workout('own-1', 2, 'Barbell Bench Press', null);
    workout('own-2', 4, 'Barbell Squat', null);
    workout('gym-1', 6, 'Coach Sled p1', db.all<{ id: string }>('SELECT id FROM plan_days')[0].id);
    expect([count('workout_sessions'), count('set_entries')]).toEqual([3, 6]);
  };

  it('every workout stays, with its sets and the routine of the gym; only the label of the plan changes', async () => {
    await train();
    const before = rows();
    const named = (await labels()).map(([name]) => name);
    const { gymLetGo } = await import('@/shop/gymActions');
    gymLetGo('key-1');
    expect((await shop()).getState().link).toBeNull();
    // The label and the look at her account go on in the background.
    for (let i = 0; i < 100 && !(await labels()).some(([, gone]) => gone); i += 1) await soon();
    await (await import('@/cloud/deadAccountLook')).deadAccountLook();
    expect(await labels()).toEqual(named.map((name) => [name, true]));
    expect(rows()).toEqual(before);
  });

  it('negative: a late answer about another key changes nothing', async () => {
    await train();
    const before = rows();
    const { gymLetGo } = await import('@/shop/gymActions');
    gymLetGo('key-2');
    gymLetGo(null);
    await soon();
    expect((await shop()).getState().link?.memberKey).toBe('key-1');
    expect((await labels()).map(([, gone]) => gone)).toEqual([false]);
    expect(rows()).toEqual(before);
  });
});

describe('the shares with the gym', () => {
  const JOIN_DAY = 'forgeai-gym-join-day';
  const SINCE = 'forgeai-gym-share-since';
  const OK = { ok: true, data: true };
  const MISSING = { ok: false, missing: true };
  const trainers = async (t: 'start' | 'workout' = 'workout') => (await import('@/shop/trainerSync')).shareWithTrainers(t);
  const mates = async (t: 'start' | 'workout' = 'workout') => (await import('@/shop/mateSync')).shareWithMates(t);

  const switchesOn = async (): Promise<void> => {
    const prefs = (await import('@/tracker/phone/phonePrefs')).usePhonePrefs;
    prefs.setState({ shareWithTrainers: true, trainerSharePending: false, shareWorkoutsWithGym: true, mateSharePending: false });
    const terms = await import('@/shop/termsReask'); // the member ticked the terms and is an adult
    terms.setTermsPaused(false);
    terms.setUnder18Hold(false);
  };

  const ready = async (): Promise<void> => {
    await switchesOn();
    for (const key of ['key-1', 'key-2']) {
      h.answers[`joinDay ${key}`] = { ok: true, data: '2026-01-05' };
      for (const what of ['trainer3', 'trainer2', 'trainer1', 'mates']) h.answers[`${what} ${key}`] = OK;
    }
  };
  const back = async (): Promise<void> => {
    await switchesOn(); // an erase puts them off
    (await shop()).getState().setLink(LINK);
    await accountIs('user-1');
  };

  it('nothing happens: both go once, the start date is kept, and the next look waits', async () => {
    await ready();
    expect([await during(trainers, null), await mates()]).toEqual(['sent', 'sent']);
    expect(JSON.parse(h.store.get(JOIN_DAY) ?? '{}')).toEqual({ memberId: 'm1', day: '2026-01-05' });
    expect([await trainers('start'), await mates('start')]).toEqual(['throttled', 'throttled']);
    expect(h.asked).toEqual(['joinDay key-1', 'trainer3 key-1', 'mates key-1']);
  });

  // R-1278: the demo load leaves the switches as they were, so each sender itself keeps the demo on the phone.
  it('the demo is loaded and both switches are on: the trainers get nothing', async () => {
    await ready();
    await (await import('@/db')).setMeta('demo_data', '1');
    expect(await trainers()).toBe('demo');
    expect(h.asked).toEqual([]);
  });
  it('the demo is loaded and both switches are on: the gym mates get nothing', async () => {
    await ready();
    await (await import('@/db')).setMeta('demo_data', '1');
    expect(await mates()).toBe('demo');
    expect(h.asked).toEqual([]);
  });

  it('nothing happens, and an older gym server: the shorter shares go in turn', async () => {
    await ready();
    h.answers['trainer3 key-1'] = MISSING;
    h.answers['trainer2 key-1'] = MISSING;
    expect(await trainers()).toBe('sent');
    expect(h.asked).toEqual(['joinDay key-1', 'trainer3 key-1', 'trainer2 key-1', 'trainer1 key-1']);
  });

  for (const [what, end] of ENDS) {
    it(`${what} while the share for the trainers is made: nothing goes, no start date is kept, and the next look sends`, async () => {
      await ready();
      expect(await during(trainers, end)).toBe('failed');
      expect(h.asked).toEqual(['joinDay key-1']);
      expect([h.store.has(JOIN_DAY), h.store.has(SINCE)]).toEqual([false, false]);
      await back();
      expect(await trainers('start')).toBe('sent');
    });
    for (const [older, first] of [['12-month', ['trainer3']], ['recent-workouts', ['trainer3', 'trainer2']]] as const) {
      it(`${what} while the gym says that it has no ${older} share: no shorter one goes`, async () => {
        await ready();
        for (const x of first) h.answers[`${x} key-1`] = MISSING;
        h.gate = async () => {
          // `end` comes in the answer to the last of `first`.
          if (h.asked[h.asked.length - 1] !== `${first[first.length - 1]} key-1`) return;
          h.gate = null;
          await end();
        };
        expect(await trainers()).toBe('failed');
        expect(h.asked).toEqual(['joinDay key-1', ...first.map((x) => `${x} key-1`)]);
      });
    }
    it(`${what} while the share for the gym mates is made: nothing goes, and the next look sends`, async () => {
      await ready();
      expect(await mates()).toBe('sent');
      h.asked = [];
      h.after.history = end;
      expect(await mates()).toBe('failed');
      expect(h.asked).toEqual([]);
      await back();
      expect(await mates('start')).toBe('sent');
      expect(h.asked).toEqual(['mates key-1']);
    });
  }
});

describe('the leaderboard, the busy machines and the offer of the gym', () => {
  const OFFER_KEPT = 'forgeai-offer-kept';
  const board = async () => (await import('@/shop/leaderboardSync')).pushBoard('workout');
  const machines = async () => (await import('@/shop/machineBusySync')).syncMachines(LINK, 'workout');
  const offer = async () => (await import('@/shop/offerActions')).syncOfferDates(LINK);
  const reread = async () => (await import('@/shop/offerActions')).rereadKeptOffer(LINK);
  const ready = async (): Promise<void> => {
    (await import('@/tracker/phone/phonePrefs')).usePhonePrefs.setState({ shareMachineUse: true });
    const terms = await import('@/shop/termsReask');
    terms.setTermsPaused(false);
    terms.setUnder18Hold(false);
    h.answers['board key-1'] = { ok: true, data: true };
    h.answers['machines key-1'] = { ok: true, data: { on: true, keys: ['leg_press'], machines: [] } };
    h.answers['starts key-1'] = { ok: true, data: true };
    const { offersFromRow } = await import('@/shop/offer');
    const o = { id: 'o-1', title: 'Workout offer', workouts: 10, windowDays: 30, rewardDays: 3, minMinutes: 20, minSets: 6, joinUntil: '2026-11-30', countAppCheckins: true, open: true };
    const me = { joinedOn: '2026-11-01', windowEndsOn: '2026-11-30', counted: 0, days: [], left: false, earned: false, given: false, givenDays: null, newEnd: null, undone: false };
    h.answers['offers key-1'] = { ok: true, data: offersFromRow({ ok: true, gymName: 'Iron Temple', offer: o, me, canJoin: 'JOINED' }) };
  };

  it('R-1278: the demo is loaded and the name is on: the leaderboard gets nothing', async () => {
    await ready();
    (await import('@/tracker/phone/phonePrefs')).usePhonePrefs.setState({ showNameOnBoard: true });
    await (await import('@/db')).setMeta('demo_data', '1');
    expect(await board()).toBe('demo');
    expect(h.asked).toEqual([]);
  });
  it('R-1278: the demo is loaded and the machines switch is on: the gym is asked which machines it has, and gets no workout start', async () => {
    await ready();
    await (await import('@/db')).setMeta('demo_data', '1');
    expect((await machines())?.on).toBe(true);
    expect(h.asked).toEqual(['machines key-1']);
  });

  it('nothing happens: the totals and the starts go, and the offer is kept', async () => {
    await ready();
    expect(await board()).toBe('sent');
    expect((await during(machines, null))?.on).toBe(true);
    expect((await during(offer, null)).kind).toBe('answer');
    expect(h.store.has(OFFER_KEPT)).toBe(true);
    expect(h.asked).toEqual(['board key-1', 'machines key-1', 'starts key-1', 'offers key-1']);
    h.store.delete(OFFER_KEPT);
    await during(reread, null);
    expect(h.store.has(OFFER_KEPT)).toBe(true);
  });

  for (const [what, end] of ENDS) {
    it(`${what} while the totals are read: they do not go`, async () => {
      await ready();
      h.after.totals = end;
      expect(await board()).toBe('failed');
      expect(h.asked).toEqual([]);
    });
    it(`${what} while the gym says which machines it has: no workout start goes`, async () => {
      await ready();
      await during(machines, end);
      expect(h.asked).toEqual(['machines key-1']);
    });
    it(`${what} while the gym sends its offer: it is not kept`, async () => {
      await ready();
      expect(await during(offer, end)).toEqual({ kind: 'stale' });
      expect(h.store.has(OFFER_KEPT)).toBe(false);
    });
    it(`${what} while the background read of the offer waits: it is not kept`, async () => {
      await ready();
      await during(reread, end);
      expect(h.store.has(OFFER_KEPT)).toBe(false);
    });
  }
});

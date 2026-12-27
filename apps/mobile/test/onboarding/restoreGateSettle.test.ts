/**
 * R-1291 (F474): "Welcome back" asks the server first if the account still exists. Only a reset by the gym, with nothing
 * newer on the phone, empties it; every other answer keeps everything. The database, the server and the stores are fakes.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const f = vi.hoisted(() => ({
  answer: { ok: true, data: { state: 'here' } } as unknown,
  asked: [] as string[],
  newer: 0 as number | 'fails',
  open: false as boolean | 'fails',
  busy: false,
  erase: null as null | (() => Promise<string[]>),
  erased: 0,
  kept: 0,
  forgets: true,
  forgot: 0,
  meta: [] as [string, string][],
  marks: 0,
  duringErase: null as unknown,
}));
// One object for both: vitest.config.ts gives native packages one stub file.
const native = vi.hoisted(() => ({ Platform: { OS: 'android' }, getItemAsync: async () => null, setItemAsync: async () => void (f.marks += 1) }));
vi.mock('react-native', () => native);
vi.mock('expo-secure-store', () => native);
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => ACC }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: async () => false }));
vi.mock('@/cloud/account', () => ({
  signInState: async () => 'none',
  forgetDeadAccount: async () => {
    f.forgot += 1;
    return f.forgets;
  },
}));
vi.mock('@/cloud/copyApi', () => ({
  apiAccountState: async (id: string) => {
    f.asked.push(id);
    return f.answer;
  },
}));
vi.mock('@/store/accountStore', () => ({ useAccount: { getState: () => ({ busy: f.busy }) } }));
vi.mock('@/shop/pendingInvite', () => ({
  keepLinksOver: async (run: () => Promise<unknown>) => {
    f.kept += 1;
    return run();
  },
}));
vi.mock('@/onboarding/store/onboardingStore', () => ({
  useOnboarding: {
    getState: () => ({
      erase: async () => {
        f.erased += 1;
        return f.erase ? f.erase() : [];
      },
    }),
  },
}));
vi.mock('@/onboarding/db/dataActions', () => ({
  workoutsSince: async () => {
    if (f.newer === 'fails') throw new Error('locked');
    return f.newer;
  },
  workoutInProgress: async () => {
    if (f.open === 'fails') throw new Error('locked');
    return f.open;
  },
}));
vi.mock('@/db', () => ({ setMeta: async (k: string, v: string) => void f.meta.push([k, v]) }));

import { goneStep } from '@/onboarding/restoreGate';
import { askGoneAgain, askRestoreGate, openRestoreGate, useRestoreGate } from '@/onboarding/restoreGateRun';

const ACC = { userId: 'u1', email: 'a@b.c', name: 'Asha', since: 1, phoneEnd: null };
const reset = { ok: true, data: { state: 'reset', at: 1000 } };
const none = { ok: false, failure: 'offline' };
const g = () => useRestoreGate.getState();

/** The install mark is written behind the page. */
const settled = () => new Promise((r) => setTimeout(r, 5));

beforeEach(async () => {
  await settled();
  Object.assign(f, { answer: { ok: true, data: { state: 'here' } }, asked: [], newer: 0, open: false, busy: false, erase: null, erased: 0, kept: 0, forgets: true, forgot: 0, meta: [], marks: 0, duringErase: null });
  useRestoreGate.setState({ view: 'open', account: null, asked: false, phoneWay: false, settling: false, askAgain: false });
});

describe('goneStep (pure)', () => {
  it('only a reset with nothing newer erases', () => {
    expect(goneStep({ state: 'reset', newerWorkouts: 0, workoutOpen: false })).toBe('erase');
    expect(goneStep({ state: 'reset', newerWorkouts: 1, workoutOpen: false })).toBe('forget');
    expect(goneStep({ state: 'reset', newerWorkouts: 0, workoutOpen: true })).toBe('forget');
    expect(goneStep({ state: 'reset', newerWorkouts: null, workoutOpen: false })).toBe('forget');
    expect(goneStep({ state: 'reset', newerWorkouts: 0, workoutOpen: null })).toBe('forget');
    expect(goneStep({ state: 'gone', newerWorkouts: 0, workoutOpen: false })).toBe('forget');
    expect(goneStep({ state: 'here', newerWorkouts: 0, workoutOpen: false })).toBe('stay');
    expect(goneStep({ state: 'none', newerWorkouts: 0, workoutOpen: false })).toBe('stay');
  });
});

describe('the start of the app', () => {
  it('a reset test member: the phone is emptied behind the start frame, and the gate opens for good', async () => {
    f.answer = reset;
    f.erase = async () => {
      f.duringErase = { view: g().view, settling: g().settling };
      return [];
    };
    await askRestoreGate(true);
    expect(f.asked).toEqual(['u1']);
    expect([f.erased, f.kept, f.forgot]).toEqual([1, 1, 0]);
    // No button of "Welcome back" is on the screen in that time.
    expect(f.duringErase).toEqual({ view: 'checking', settling: true });
    expect(g()).toMatchObject({ view: 'open', account: null, settling: false });
    await settled();
    expect(f.marks).toBe(1);
  });
  it('one step of the erase failed: the phone is empty, so the gate opens too', async () => {
    f.answer = reset;
    f.erase = async () => ['watch'];
    await askRestoreGate(true);
    expect(g().view).toBe('open');
  });
  it('an erase that throws: "Welcome back" shows, nothing else', async () => {
    f.answer = reset;
    f.erase = async () => {
      throw new Error('locked');
    };
    await askRestoreGate(true);
    expect(g()).toMatchObject({ view: 'signFirst', account: ACC, settling: false, askAgain: false });
    await settled();
    expect(f.marks).toBe(0);
  });
  it.each([
    ['a newer workout', { newer: 1 }],
    ['a workout in progress', { open: true }],
    ['a count that fails', { newer: 'fails' }],
    ['a look at the open workout that fails', { open: 'fails' }],
  ])('reset, but %s: never an erase; the account is forgotten and the sign-in page shows once more', async (_n, set) => {
    f.answer = reset;
    Object.assign(f, set);
    await askRestoreGate(true);
    expect([f.erased, f.forgot]).toEqual([0, 1]);
    expect(g().view).toBe('open');
    expect(f.meta).toEqual([['upgrade_signin_seen', '']]);
  });
  it('gone: everything stays, the account is forgotten', async () => {
    f.answer = { ok: true, data: { state: 'gone' } };
    await askRestoreGate(true);
    expect([f.erased, f.forgot]).toEqual([0, 1]);
    expect(g().view).toBe('open');
  });
  it('gone, but it could not be forgotten: "Welcome back" shows, and asks again later', async () => {
    f.answer = { ok: true, data: { state: 'gone' } };
    f.forgets = false;
    await askRestoreGate(true);
    expect(g()).toMatchObject({ view: 'signFirst', account: ACC, settling: false, askAgain: true });
    expect(f.meta).toEqual([]);
    f.forgets = true;
    await askGoneAgain();
    expect(f.forgot).toBe(2);
    expect(g()).toMatchObject({ view: 'open', askAgain: false });
  });
  it('still works: the account exists: "Welcome back", never asked again', async () => {
    await askRestoreGate(true);
    expect(g()).toMatchObject({ view: 'signFirst', account: ACC, settling: false, askAgain: false });
    expect([f.erased, f.forgot]).toEqual([0, 0]);
  });
  it('no answer: "Welcome back", nothing goes, and it may ask once more', async () => {
    f.answer = none;
    await askRestoreGate(true);
    expect(g()).toMatchObject({ view: 'signFirst', askAgain: true });
    expect([f.erased, f.forgot]).toEqual([0, 0]);
  });
  it('a sign-in at work stops the erase', async () => {
    f.answer = reset;
    f.busy = true;
    await askRestoreGate(true);
    expect(f.erased).toBe(0);
    expect(g().view).toBe('signFirst');
  });
});

describe('"Welcome back" asks again until there is an answer', () => {
  const noAnswerFirst = async () => {
    f.answer = none;
    await askRestoreGate(true);
  };
  it('no answer again: the next moment asks again; a clear answer ends it', async () => {
    await noAnswerFirst();
    await askGoneAgain();
    expect(g()).toMatchObject({ view: 'signFirst', askAgain: true });
    f.answer = { ok: true, data: { state: 'here' } };
    await askGoneAgain();
    await askGoneAgain();
    expect(f.asked).toEqual(['u1', 'u1', 'u1']);
    expect(g()).toMatchObject({ view: 'signFirst', askAgain: false });
  });
  it('never two questions at once: the internet and the app come back in the same moment', async () => {
    await noAnswerFirst();
    f.answer = { ok: true, data: { state: 'here' } };
    await Promise.all([askGoneAgain(), askGoneAgain()]);
    expect(f.asked).toHaveLength(2);
  });
  it('follows the answer', async () => {
    await noAnswerFirst();
    f.answer = reset;
    await askGoneAgain();
    expect(f.erased).toBe(1);
    expect(g().view).toBe('open');
  });
  it('not in the phone sign-in, not in another sign-in, and the question is kept for later', async () => {
    await noAnswerFirst();
    useRestoreGate.setState({ phoneWay: true });
    await askGoneAgain();
    useRestoreGate.setState({ phoneWay: false });
    f.busy = true;
    await askGoneAgain();
    expect(f.asked).toHaveLength(1);
    f.busy = false;
    await askGoneAgain();
    expect(f.asked).toHaveLength(2);
  });
  it('not after a clear answer', async () => {
    await askRestoreGate(true);
    await askGoneAgain();
    expect(f.asked).toHaveLength(1);
  });
  it('a sign-in that starts while the server thinks: nothing goes, and the question is kept for later', async () => {
    await noAnswerFirst();
    f.answer = new Proxy(reset, {});
    const wait = askGoneAgain();
    useRestoreGate.setState({ phoneWay: true });
    await wait;
    expect(f.erased).toBe(0);
    expect(g()).toMatchObject({ view: 'signFirst', phoneWay: true, askAgain: true });
    useRestoreGate.setState({ phoneWay: false });
    await askGoneAgain();
    expect(f.erased).toBe(1);
    expect(g().view).toBe('open');
  });
  it('the page is left for good while the server thinks: nothing goes, and no question is kept', async () => {
    await noAnswerFirst();
    f.answer = reset;
    const wait = askGoneAgain();
    openRestoreGate(true);
    await wait;
    expect(f.erased).toBe(0);
    expect(g()).toMatchObject({ view: 'open', askAgain: false });
  });
});

/**
 * R-1298 and R-1296: the sign-in page and the Google button of the welcome, drawn for real (test/helpers/draw.ts) and
 * tapped. Only the native parts, the phone's database and the answer of the sign-in are made up. Scenarios of
 * openspec/changes/join-no-dead-ends (join-start) that this file proves:
 *  - the workouts take longer than 15 seconds;
 *  - "Try again" on a very weak signal;
 *  - the copy of the workouts does not come (Android, also with no internet); "Try again" with no internet;
 *  - a new member signs in: the page hands over one time, after the answer;
 *  - a gym code comes while she signs in (the page hands over to the join page).
 * R-1296: a refused sign-in of the Google button shows what to do there, and the erase link.
 * The last part tests the renderer itself.
 */
import { createContext, createElement, memo, useContext, useEffect, useLayoutEffect, useReducer, useRef, useState, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SignInOutcome } from '@/store/accountStore';

type SignInOpts = { fromWelcome?: boolean; way?: 'google' | 'apple'; onPicked?: () => void };
const srv = vi.hoisted(() => ({
  meta: new Map<string, string>(),
  invite: null as string | null,
  /** Each sign-in that runs: a test answers it. */
  runs: [] as { opts: SignInOpts; answer: (o: SignInOutcome) => void; fail: (e: Error) => void }[],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@react-native-community/netinfo', async () => (await import('../helpers/draw')).netInfoPart());
vi.mock('react-native-reanimated', async () => (await import('../helpers/draw')).motionPart());
vi.mock('react-native-svg', () => ({ default: 'View', Path: () => null }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: 'View' }));
vi.mock('expo-router', () => ({ useRouter: () => ({ replace: () => undefined, back: () => undefined, canGoBack: () => false }) }));
vi.mock('expo-apple-authentication', () => ({
  AppleAuthenticationButton: 'Pressable',
  AppleAuthenticationButtonType: { CONTINUE: 1 },
  AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 2 },
}));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/ui/PressScale', () => ({ PressScale: 'Pressable' }));
vi.mock('@/components/ui/useAnnounce', () => ({ useAnnounce: () => undefined }));
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text' }));
vi.mock('@/components/HelpVideoRow', () => ({ HelpVideoRow: () => null, HelpVideoButton: () => null }));
vi.mock('@/components/brand/MettleUpLogo', () => ({ MettleUpLogo: () => null }));
vi.mock('@/components/settings/BackupFilePanels', () => ({ refreshAfterRestore: async () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, thud: () => undefined, tap: () => undefined }));
vi.mock('@/lib/helpVideosStore', () => ({ askHelpVideos: async () => undefined }));
vi.mock('@/theme/appearance', () => ({ useAppearance: (pick: (s: { scheme: string }) => unknown) => pick({ scheme: 'dark' }) }));
vi.mock('@/db', () => ({
  getMeta: async (k: string) => srv.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void srv.meta.set(k, v),
}));
vi.mock('@/cloud/drive', () => ({ isDriveConfigured: () => true, peekNewestDriveBackup: async () => null, signOutDrive: async () => undefined }));
vi.mock('@/cloud/googleHere', () => ({ driveRestoreHere: () => true, googleSignInHere: () => true }));
vi.mock('@/shop/gymApi', () => ({ apiPreview: async () => ({ ok: true, data: { gymName: 'Iron Paradise', joinCode: 'IRONPA', brand: null } }) }));
vi.mock('@/shop/pendingInvite', () => ({ peekPendingInvite: () => srv.invite }));
vi.mock('@/onboarding/findGymAsk', () => ({ noteSignInPassed: () => undefined }));
vi.mock('@/onboarding/store/onboardingStore', async () => ({ useOnboarding: await (await import('../helpers/draw')).storePart({ status: 'welcome', erasedNote: null }) }));
vi.mock('@/onboarding/components/ErasedNote', () => ({ ErasedNote: () => null }));
vi.mock('@/shop/gymStore', async () => ({ useGymShop: await (await import('../helpers/draw')).storePart({ link: null }) }));
vi.mock('@/store/backupStore', async () => ({ useBackup: await (await import('../helpers/draw')).storePart({ busy: false }) }));
vi.mock('@/store/accountStore', async () => ({
  useAccount: await (await import('../helpers/draw')).storePart({
    ready: true,
    configured: true,
    busy: false,
    account: null as unknown,
    init: async () => undefined,
    signIn: (opts: SignInOpts) => new Promise<SignInOutcome>((answer, fail) => void srv.runs.push({ opts, answer, fail })),
  }),
}));

import { copyFailureWords } from '@/cloud/accountWords';
import { SignFirst, type SignFirstDone } from '@/onboarding/components/SignFirst';
import { WelcomeGoogle } from '@/onboarding/components/WelcomeGoogle';
import { DOWN_LIMIT_MS, SIGN_FIRST_WORDS as W } from '@/onboarding/signFirst';
import { useAccount } from '@/store/accountStore';

import { draw, phone, type Drawn } from '../helpers/draw';

const ACCOUNT = { userId: 'u1', email: null, name: 'Priya Sharma', since: 1, way: 'google' as const };
const signedIn = (more: object = {}): SignInOutcome =>
  ({ kind: 'signed-in', setUp: true, name: 'Priya Sharma', note: null, nameParts: { first: 'Priya', last: 'Sharma', full: 'Priya Sharma' }, ...more }) as unknown as SignInOutcome;
const failed = (more: object = {}): SignInOutcome => ({ kind: 'error', words: 'The words of Settings.', ...more }) as unknown as SignInOutcome;
const later = async (p: Drawn, ms: number): Promise<void> => {
  await vi.advanceTimersByTimeAsync(ms);
  await p.settle();
};

beforeEach(() => {
  phone.reset();
  srv.meta.clear();
  srv.runs.length = 0;
  srv.invite = null;
  useAccount.setState({ account: null });
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** The page as the welcome draws it with no gym code; `go` ticks the box and taps Google. */
function open(more: { owedWay?: 'google' | 'apple' } = {}): { p: Drawn; done: SignFirstDone[]; started: () => number; go: () => Promise<void>; running: () => boolean; offline: (off: boolean) => Promise<void> } {
  const done: SignFirstDone[] = [];
  let started = 0;
  let running = false;
  const page = (offline: boolean): ReactElement =>
    createElement(SignFirst, {
      code: null,
      finding: false,
      offline,
      onOffline: (off: boolean) => {
        if (off !== offline) void p.redraw(page(off));
      },
      onDone: (d: SignFirstDone) => void done.push(d),
      onPhone: () => undefined,
      onOtherWays: () => undefined,
      onOfflineStart: () => void (started += 1),
      onRunning: (r: boolean) => void (running = r),
      ...more,
    });
  const p = draw(page(false));
  return {
    p,
    done,
    started: () => started,
    running: () => running,
    offline: (off) => p.redraw(page(off)),
    go: async () => {
      if (p.has('join-agreement-change')) await p.tap('join-agreement-change');
      await p.tap('sign-first-google');
    },
  };
}

describe('the workouts take longer than 15 seconds', () => {
  it('the account is known and the server is slow: after 15 seconds the page says that it looks for her saved workouts', async () => {
    const { p, done, go } = open();
    await go();
    srv.runs[0].opts.onPicked?.();
    useAccount.setState({ account: ACCOUNT });
    await later(p, DOWN_LIMIT_MS - 1);
    expect(p.has('sign-first-slow')).toBe(false);
    await later(p, 1);
    expect(p.has('sign-first-slow')).toBe(true);
    expect(p.words()).toContain('Looking for your saved workouts. On a slow connection this can take a minute.');
    // It is no failure: no card, no "sign in later", and she is not moved on.
    expect(p.has('sign-first-down')).toBe(false);
    expect(p.text()).not.toMatch(/sign in later/i);
    expect(done).toEqual([]);
    // The answer comes: the line goes and the page hands over.
    srv.runs[0].answer(signedIn());
    await p.settle();
    expect(p.has('sign-first-slow')).toBe(false);
    expect(done).toHaveLength(1);
  });
  it('never: with no account yet the same 15 seconds show the card with "Start a workout", not this line', async () => {
    const { p, go } = open();
    await go();
    srv.runs[0].opts.onPicked?.();
    await later(p, DOWN_LIMIT_MS);
    expect(p.has('sign-first-slow')).toBe(false);
    expect(p.has('sign-first-down')).toBe(true);
  });
  it('never: her time in the list of accounts does not count', async () => {
    const { p, go } = open();
    await go();
    await later(p, 4 * DOWN_LIMIT_MS);
    expect(p.has('sign-first-down')).toBe(false);
    expect(p.has('sign-first-slow')).toBe(false);
  });
});

describe('"Try again" on a very weak signal', () => {
  it('the wait starts again: 15 more seconds, then the card with "Start a workout" comes again; the ended request lets a new one start', async () => {
    const { p, started, go } = open();
    await go();
    srv.runs[0].opts.onPicked?.();
    await later(p, DOWN_LIMIT_MS);
    expect(p.words()).toContain(W.downBody);
    await later(p, 5_000);
    await p.tap('sign-first-down-retry');
    expect(p.has('sign-first-down')).toBe(false);
    expect(p.words()).toContain(W.signingIn);
    await later(p, DOWN_LIMIT_MS - 1);
    expect(p.has('sign-first-down')).toBe(false);
    await later(p, 1);
    expect(p.has('sign-first-down')).toBe(true);
    // One request ran all this time. It ends (after 30 seconds: address.test.ts), and "Try again" gives the button back.
    expect(srv.runs).toHaveLength(1);
    srv.runs[0].answer(failed());
    await p.settle();
    await p.tap('sign-first-down-retry');
    await p.tap('sign-first-google');
    expect(srv.runs).toHaveLength(2);
    srv.runs[1].opts.onPicked?.();
    await later(p, DOWN_LIMIT_MS);
    await p.tap(W.offlineGo);
    expect(started()).toBe(1);
  });
});

describe('the copy of the workouts does not come', () => {
  const noCopy = async (online: boolean): Promise<ReturnType<typeof open>> => {
    const o = open();
    await o.go();
    useAccount.setState({ account: ACCOUNT });
    phone.online = online;
    srv.runs[0].answer(online ? signedIn({ copyFailed: true, note: copyFailureWords('offline') }) : failed({ signedIn: true }));
    await o.p.settle();
    return o;
  };
  it('"Try again" and "Continue without waiting" show on the page, and no line says to sign in later', async () => {
    const { p, done, running } = await noCopy(true);
    expect(p.words()).toEqual(expect.arrayContaining([W.notBack, 'Try again', 'Continue without waiting']));
    expect(p.text()).not.toMatch(/sign in later/i);
    expect(done).toEqual([]);
    expect(running()).toBe(true);
    await p.tap('Try again');
    expect(srv.runs).toHaveLength(2);
    srv.runs[1].answer(signedIn());
    await p.settle();
    expect(done).toEqual([{ kind: 'setup', skipName: true, name: { first: 'Priya', last: 'Sharma', full: 'Priya Sharma' } }]);
  });
  it('signed in, then the internet goes before the workouts come: the line says that there is no internet', async () => {
    const { p, go } = open();
    await go();
    useAccount.setState({ account: ACCOUNT });
    phone.online = false;
    srv.runs[0].answer(signedIn({ copyFailed: true, note: copyFailureWords('offline') }));
    await p.settle();
    expect(p.words()).toEqual(expect.arrayContaining([W.retryOffline, 'Try again', 'Continue without waiting']));
    expect(p.words()).not.toContain(W.notBack);
  });
  it('with no internet too: the line says why, and changes when the internet is back', async () => {
    const { p, offline } = await noCopy(false);
    expect(p.words()).toEqual(expect.arrayContaining(['You are signed in, but there is no internet. Connect and try again.', 'Try again', 'Continue without waiting']));
    expect(p.has('sign-first-offline')).toBe(false);
    expect(p.text()).not.toMatch(/sign in later/i);
    // "Try again" with no internet: the button does not go dead, and the page still says why.
    await p.tap('Try again');
    srv.runs[1].answer(failed({ signedIn: true }));
    await p.settle();
    expect(p.words()).toContain(W.retryOffline);
    phone.online = true;
    await offline(false);
    expect(p.words()).toContain(W.notBack);
    expect(p.text()).not.toMatch(/no internet/i);
  });
  it('"Continue without waiting" goes on to the setup with her name', async () => {
    const { p, done } = await noCopy(true);
    await p.tap('sign-first-continue');
    expect(done).toEqual([{ kind: 'setup', skipName: true, name: { first: 'Priya', last: 'Sharma', full: 'Priya Sharma' } }]);
  });
  it('the app was closed before they came: the page opens on "Try again" and asks for no new tick', async () => {
    useAccount.setState({ account: ACCOUNT });
    const { p } = open({ owedWay: 'google' });
    await p.settle();
    expect(p.words()).toEqual(expect.arrayContaining([W.notBack, 'Try again', 'Continue without waiting']));
    expect(p.has('join-agreement-change')).toBe(false);
    await p.tap('Try again');
    expect(srv.runs).toHaveLength(1);
    expect(srv.runs[0].opts.way).toBe('google');
    expect(p.words()).not.toContain(W.notBackApple);
  });
  it('R-1299: with Apple the line names Apple\'s own button, and that button tries again', async () => {
    useAccount.setState({ account: ACCOUNT });
    const { p } = open({ owedWay: 'apple' });
    // Apple's own button is loaded after the page is drawn (TF-450): wait until it can be tapped, on a slow machine too.
    await p.until(() => typeof p.byId('sign-first-apple').onPress === 'function');
    expect(p.words()).toContain('You are signed in. We could not check for saved workouts yet. Tap "Continue with Apple" to try again.');
    expect(p.words()).not.toContain(W.notBack);
    expect(p.has('sign-first-google')).toBe(false);
    await p.tap('sign-first-apple');
    expect(srv.runs[0].opts.way).toBe('apple');
    // The copy does not come again, with the note that the real sign-in sends: the line still names Apple's button.
    srv.runs[0].answer(signedIn({ copyFailed: true, note: copyFailureWords('offline') }));
    await p.settle();
    expect(p.words()).toContain(W.notBackApple);
    expect(p.text()).not.toMatch(/safe on this phone/i);
  });
  it('R-1299: under "Continue without waiting" a line says that saved workouts come in by themselves; not before', async () => {
    const { p } = await noCopy(true);
    expect(p.words()).toContain('If you have saved workouts, they come in by themselves when your connection is better.');
    expect(p.has('sign-first-come-by-themselves')).toBe(true);
    expect(open().p.words()).not.toContain(W.comeByThemselves);
  });
});

describe('the answer comes one time', () => {
  it('a new member with no gym link: nothing is handed over before the answer, then the setup one time', async () => {
    const { p, done, go } = open();
    await go();
    useAccount.setState({ account: ACCOUNT });
    await later(p, 3_000);
    expect(done).toEqual([]);
    srv.runs[0].answer(signedIn());
    await later(p, 60_000);
    expect(done.map((d) => d.kind)).toEqual(['setup']);
  });
  it('a gym code comes after her tap: the join page, not the setup questions', async () => {
    const { p, done, go } = open();
    await go();
    srv.invite = 'IRONPA';
    srv.runs[0].answer(signedIn());
    await p.settle();
    expect(done.map((d) => d.kind)).toEqual(['join']);
  });
});

describe('R-1296: the Google button of the welcome, refused', () => {
  const google = (backupOnly = false): Drawn =>
    draw(createElement(WelcomeGoogle, { onName: () => undefined, gymCodeWaiting: true, keptWorkouts: 0, onContinue: () => undefined, backupOnly }));
  const refuse = async (p: Drawn, noWorkouts: boolean): Promise<void> => {
    await p.settle();
    if (p.has('join-agreement-change')) await p.tap('join-agreement-change');
    await p.tap(W.google);
    expect(srv.runs).toHaveLength(1);
    srv.runs[0].answer(failed({ refused: true, noWorkouts }));
    await p.settle();
  };
  it('another person\'s workouts are on the phone: the sentence for this page and the erase link', async () => {
    const p = google();
    await refuse(p, false);
    expect(p.words()).toContain('This phone has another person’s workouts. Sign in with that person’s account, or erase this phone below to use a different account.');
    expect(p.words()).toContain('Erase the workouts on this phone and start fresh');
    expect(p.text()).not.toContain('The words of Settings.');
    p.unmount();
  });
  it('only data, no workouts: "data" in the sentence and in the link', async () => {
    const p = google();
    await refuse(p, true);
    expect(p.words()).toContain('This phone has another person’s data. Sign in with that person’s account, or erase this phone below to use a different account.');
    expect(p.words()).toContain('Erase this phone’s data and start fresh');
    p.unmount();
  });
  it('never after a join on this welcome ("Sign in to back up"): no erase link, and the words of Settings stay', async () => {
    const p = google(true);
    await refuse(p, false);
    expect(p.words()).toContain('The words of Settings.');
    expect(p.has('sign-first-erase')).toBe(false);
    p.unmount();
  });
});

describe('the renderer of these tests (test/helpers/draw.ts)', () => {
  const text = (id: string, words: string): ReactElement => createElement('Text', { testID: id } as object, words);
  const button = (id: string, onPress: () => void, disabled = false): ReactElement => createElement('Pressable', { testID: id, onPress, disabled } as object, text(`${id}-t`, id));

  it('state: a tap draws the new value; two changes in one tap both count; a button that is off is an error', async () => {
    const Count = (): ReactElement => {
      const [n, setN] = useState(0);
      const [m, add] = useReducer((s: number, a: number) => s + a, 10);
      return createElement('View', null, text('n', `${n} ${m}`), button('more', () => {
        setN((x) => x + 1);
        setN((x) => x + 1);
        add(5);
      }), button('off', () => setN(99), true));
    };
    const p = draw(createElement(Count));
    expect(p.words()[0]).toBe('0 10');
    await p.tap('more');
    expect(p.words()[0]).toBe('2 15');
    let said = '';
    await p.tap('off').catch((e: Error) => void (said = e.message));
    expect(said).toContain('is off');
    expect(p.words()[0]).toBe('2 15');
  });
  it('effects: run after the draw, again only when their values change, cleaned up before and at the end', async () => {
    const log: string[] = [];
    const Part = ({ id }: { id: string }): ReactElement => {
      const box = useRef<unknown>(null);
      useLayoutEffect(() => void log.push(`layout ${box.current !== null}`), []);
      useEffect(() => {
        log.push(`start ${id}`);
        return () => void log.push(`end ${id}`);
      }, [id]);
      return createElement('View', { ref: box } as object);
    };
    const p = draw(createElement(Part, { id: 'a' }));
    await p.redraw(createElement(Part, { id: 'a' }));
    expect(log).toEqual(['layout true', 'start a']);
    await p.redraw(createElement(Part, { id: 'b' }));
    p.unmount();
    expect(log).toEqual(['layout true', 'start a', 'end a', 'start b', 'end b']);
  });
  it('a key: another key is a new part with new state; the same key keeps it', async () => {
    const Keep = ({ first }: { first: string }): ReactElement => text('k', useState(first)[0]);
    const p = draw(createElement(Keep, { key: '1', first: 'one' }));
    await p.redraw(createElement(Keep, { key: '1', first: 'two' }));
    expect(p.words()).toEqual(['one']);
    await p.redraw(createElement(Keep, { key: '2', first: 'two' }));
    expect(p.words()).toEqual(['two']);
  });
  it('a store, a context and a memo part are read; the page follows the store', async () => {
    const Ctx = createContext('none');
    const Who = memo(() => text('who', `${useContext(Ctx)} ${useAccount((s) => s.account?.name ?? 'nobody')}`));
    const p = draw(createElement(Ctx.Provider, { value: 'gym' }, createElement(Who)));
    expect(p.words()).toEqual(['gym nobody']);
    useAccount.setState({ account: ACCOUNT });
    await p.settle();
    expect(p.words()).toEqual(['gym Priya Sharma']);
  });
});

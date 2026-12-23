/**
 * F394 (join-one-journey 8.1; first-day-fixes design F394): the welcome waits until the account store has read this
 * phone. A read that failed or never answered left a bare spinner for good. Now: a failed read shows "We couldn't open
 * your account" at once, a read with no answer shows it after 15 s, "Try again" reads again, and a late answer never
 * writes over a sign-in.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ read: vi.fn(), signIn: vi.fn() }));

vi.mock('@/db', () => ({ getMeta: vi.fn(async () => null), setMeta: vi.fn(async () => undefined) }));
vi.mock('@/cloud/accountMeta', async (orig) => ({ ...(await orig<Record<string, unknown>>()), getStoredAccount: h.read }));
vi.mock('@/cloud/account', () => ({
  isAccountConfigured: () => true,
  lastGoogleNameParts: () => null,
  REFUSED_OTHER_PERSON: 'refused-other-person',
  signInWithGoogle: h.signIn,
  signInWithPhoneProof: vi.fn(),
  signOutAccount: vi.fn(async () => undefined),
}));
vi.mock('@/cloud/appleSignIn', () => ({ lastAppleNameParts: () => null, signInWithApple: vi.fn() }));
vi.mock('@/cloud/copyLocal', () => ({ wakeWaitingCopies: vi.fn(async () => undefined) }));
vi.mock('@/cloud/pack', () => ({ unpackProfile: () => null }));
vi.mock('@/cloud/copySync', () => ({
  bringBackCopy: vi.fn(),
  copyNow: vi.fn(async () => undefined),
  copyStatus: vi.fn(async () => null),
  forgetCopyStamp: vi.fn(),
  profileUnder18: async () => false,
  // The sign-in ends right after the account is written: this test is about the account, not the workouts.
  pullCopy: vi.fn(async () => ({ ok: false, failure: 'offline' })),
  restoreMarks: vi.fn(async () => undefined),
  setCopyPaused: vi.fn(),
  stopWatchingCloudCopy: vi.fn(),
  watchCloudCopy: vi.fn(),
}));

import { ACCOUNT_WAIT_MS, ACCOUNT_WAIT_WORDS, accountWaitStuck } from '@/onboarding/accountWait';

const acc = (userId: string) => ({ userId, email: null, name: null, since: 1 });

/** An answer that comes when the test says so. */
function later<T>() {
  let answer: (v: T) => void = () => undefined;
  const promise = new Promise<T>((r) => {
    answer = r;
  });
  return { promise, answer };
}

async function store() {
  return (await import('@/store/accountStore')).useAccount;
}

/** The read has been asked for (init loads the account module first). */
const asked = (times: number): Promise<unknown> => vi.waitFor(() => expect(h.read).toHaveBeenCalledTimes(times));

beforeEach(() => {
  vi.resetModules();
  h.read.mockReset();
  h.signIn.mockReset();
});

describe('F394: when the account wait is stuck', () => {
  it('The read fails: at once', () => {
    expect(accountWaitStuck({ ready: false, failed: true, waitedMs: 0 })).toBe(true);
  });
  it('The read never answers: at 15 seconds', () => {
    expect(ACCOUNT_WAIT_MS).toBe(15000);
    expect(accountWaitStuck({ ready: false, failed: false, waitedMs: 15000 })).toBe(true);
  });
  it('NEGATIVE: not before 15 seconds, and never once the account was read', () => {
    expect(accountWaitStuck({ ready: false, failed: false, waitedMs: 14999 })).toBe(false);
    expect(accountWaitStuck({ ready: true, failed: true, waitedMs: 99999 })).toBe(false);
  });
  it('the words', () => {
    expect(ACCOUNT_WAIT_WORDS).toEqual({
      title: "We couldn't open your account",
      line: 'Your phone took too long to load it. Try again, or sign in again.',
      retry: 'Try again',
      signIn: 'Sign in again',
    });
  });
});

describe('F394: the account store', () => {
  it('Try again reads again: a failed read says so, the next one that works opens the account', async () => {
    const useAccount = await store();
    h.read.mockRejectedValueOnce(new Error('database is locked'));
    await expect(useAccount.getState().init()).rejects.toThrow('database is locked');
    expect(useAccount.getState()).toMatchObject({ ready: false, failed: true, account: null });

    const second = later<unknown>();
    h.read.mockReturnValueOnce(second.promise);
    const again = useAccount.getState().init();
    // The spinner is back at once, before the new read has answered.
    expect(useAccount.getState().failed).toBe(false);
    second.answer(acc('u1'));
    await again;
    expect(useAccount.getState()).toMatchObject({ ready: true, failed: false, configured: true, account: { userId: 'u1' } });
    expect(h.read).toHaveBeenCalledTimes(2);
  });

  it('A late answer does not undo a sign-in', async () => {
    const useAccount = await store();
    const slow = later<unknown>();
    h.read.mockReturnValueOnce(slow.promise);
    const first = useAccount.getState().init();
    await asked(1);
    h.signIn.mockResolvedValue(acc('new'));
    await useAccount.getState().signIn({ way: 'google' });
    expect(useAccount.getState()).toMatchObject({ ready: true, failed: false, account: { userId: 'new' } });

    slow.answer(null); // what the phone held before the sign-in: nobody
    await first;
    expect(useAccount.getState().account).toMatchObject({ userId: 'new' });
  });

  it('the first read answers after "Try again" was tapped: an older answer never replaces a newer one', async () => {
    const useAccount = await store();
    const one = later<unknown>();
    const two = later<unknown>();
    h.read.mockReturnValueOnce(one.promise).mockReturnValueOnce(two.promise);
    const first = useAccount.getState().init();
    await asked(1);
    const second = useAccount.getState().init();
    await asked(2);
    two.answer(acc('two'));
    await second;
    one.answer(acc('one'));
    await first;
    expect(useAccount.getState().account).toMatchObject({ userId: 'two' });
  });

  it('two reads at the start and the newer one hangs: the older answer is used, so the welcome does not wait 15 s', async () => {
    const useAccount = await store();
    const one = later<unknown>();
    h.read.mockReturnValueOnce(one.promise).mockReturnValueOnce(later<unknown>().promise);
    const first = useAccount.getState().init();
    await asked(1);
    void useAccount.getState().init();
    await asked(2);
    one.answer(null);
    await first;
    expect(useAccount.getState()).toMatchObject({ ready: true, account: null });
  });

  it('STILL WORKS: Settings reads the account again each time it opens, and a failed read there takes nothing away', async () => {
    const useAccount = await store();
    h.read.mockResolvedValueOnce(acc('u1'));
    await useAccount.getState().init();
    h.read.mockResolvedValueOnce(null); // the background signed the account out
    await useAccount.getState().init();
    expect(useAccount.getState()).toMatchObject({ ready: true, account: null });
    h.read.mockRejectedValueOnce(new Error('busy'));
    await expect(useAccount.getState().init()).rejects.toThrow('busy');
    expect(useAccount.getState()).toMatchObject({ ready: true, failed: false });
  });

  it('a read that began before "Sign out" never signs the member in again', async () => {
    const useAccount = await store();
    h.read.mockResolvedValueOnce(acc('u1'));
    await useAccount.getState().init();
    const slow = later<unknown>();
    h.read.mockReturnValueOnce(slow.promise);
    const reading = useAccount.getState().init();
    await asked(2);
    await useAccount.getState().signOut();
    slow.answer(acc('u1'));
    await reading;
    expect(useAccount.getState().account).toBeNull();
  });
});

describe('F394: the welcome uses it', () => {
  const screen = readFileSync(resolve(__dirname, '../../src/onboarding/components/WelcomeScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');

  it('the stuck card is drawn in the wait, with both ways on', () => {
    expect(screen).toContain('accountWaitStuck({ ready: accountReady, failed: accountFailed, waitedMs })');
    expect(screen).toMatch(/firstView === 'wait' && accountStuck \? \([\s\S]{0,200}<AccountStuck[\s\S]{0,200}onRetry=\{retryAccount\} onSignIn=\{\(\) => setAccountGaveUp\(true\)\}/);
    // The spinner stays for the first 15 seconds.
    expect(screen).toContain('testID="welcome-account-wait"');
  });
  it('"Try again" shows the spinner, starts a new 15 seconds and reads the phone again', () => {
    const retry = screen.slice(screen.indexOf('const retryAccount = '), screen.indexOf('const retryAccount = ') + 400);
    expect(retry).toContain('setWaitedMs(0);');
    expect(retry).toContain('setWaitTry((n) => n + 1);');
    expect(retry).toContain('useAccount.getState().init()');
  });
  it('the 15 seconds are one timer, cleared when the wait ends', () => {
    expect(screen).toMatch(/if \(!accountWaiting\) return;[\s\S]{0,200}setTimeout\(\(\) => setWaitedMs\(ACCOUNT_WAIT_MS\), ACCOUNT_WAIT_MS\);\n\s*return \(\) => clearTimeout\(t\);\n\s*\}, \[accountWaiting, waitTry\]\);/);
  });
});

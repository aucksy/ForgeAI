/**
 * join-one-journey A3 (F481, his iPhone, 23 Dec 2026): "Find your gym" opens one time after a sign-in with no gym, for a
 * new and for a saved profile, and comes back after a closed app. One case for each scenario of "iPhone asks for the gym
 * one time". joinPathAtStart runs for real on a fake phone storage; the page's own ways out are source checks.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const on = vi.hoisted(() => ({
  account: null as { userId: string } | null,
  link: null as { joinCode: string } | null,
  remembered: null as { joinCode: string } | null,
}));
// AsyncStorage and react-native resolve to ONE stub file (vitest.config.ts): this mock carries the fake storage.
vi.mock('react-native', async () => (await import('./eraseFakes')).fakeNative);
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => on.account }));
vi.mock('@/shop/gymStore', () => ({
  useGymShop: { getState: () => ({ link: on.link }), persist: { hasHydrated: () => true, rehydrate: async () => undefined } },
}));
vi.mock('@/onboarding/pendingGym', () => ({ readPendingGym: async () => on.remembered, savePendingGym: async () => undefined }));
vi.mock('@/onboarding/gymFirstApi', () => ({ appHeldWaiting: async () => null, forgetSavedHeld: async () => undefined }));

import { mem, resetFakes } from './eraseFakes';
import { findGymAskDue, FIND_GYM_ASK_MS } from '@/onboarding/connectGym';
import { clearFindGymAsk, FIND_GYM_ASK_KEY, forgetFindGymAsk, hasSignInPassed, noteSignInPassed } from '@/onboarding/findGymAsk';
import { joinPathAtStart, type JoinAtStart } from '@/onboarding/joinAtStart';
import { FIND_CHECK_KEY } from '@/shop/findGymCheck';

const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');
const PAGE = '/find-gym?from=iphonecode';
/** The first screen straight after the welcome, on an iPhone, with nothing waiting. */
const AFTER_WELCOME: JoinAtStart = { iphone: true, fromWelcome: true, onLink: false, landed: false, verified: false, onJoinPage: false };
/** The next time the app is opened from its icon. */
const NEXT_START: JoinAtStart = { ...AFTER_WELCOME, fromWelcome: false };

beforeEach(async () => {
  resetFakes();
  await forgetFindGymAsk();
  on.account = { userId: 'u1' };
  on.link = null;
  on.remembered = null;
});

describe('findGymAskDue (pure)', () => {
  const NOW = 1_800_000_000_000;
  const due = { iphone: true, fromWelcome: true, signedIn: true, inGym: false, codeWaiting: false, landed: false, verified: false, savedAskAt: null, nowMs: NOW };
  it('after the welcome with an account and no gym', () => {
    expect(findGymAskDue(due)).toBe(true);
  });
  it.each([
    ['Android', { iphone: false }],
    ['no account', { signedIn: false }],
    ['in a gym', { inGym: true }],
    ['a gym code waits', { codeWaiting: true }],
    ['"Skip for now", "Verify later" or welcome back', { landed: true }],
    ['verified on the welcome', { verified: true }],
    ['a plain start, nothing saved', { fromWelcome: false }],
  ])('never: %s', (_name, change) => {
    expect(findGymAskDue({ ...due, ...change })).toBe(false);
  });
  it('a saved ask counts for 7 days, and never for a gym, a code or Android', () => {
    const next = { ...due, fromWelcome: false, signedIn: false };
    expect(findGymAskDue({ ...next, savedAskAt: NOW - FIND_GYM_ASK_MS + 1 })).toBe(true);
    expect(findGymAskDue({ ...next, savedAskAt: NOW - FIND_GYM_ASK_MS })).toBe(false);
    expect(findGymAskDue({ ...next, savedAskAt: NOW - 1, inGym: true })).toBe(false);
    expect(findGymAskDue({ ...next, savedAskAt: NOW - 1, codeWaiting: true })).toBe(false);
    expect(findGymAskDue({ ...next, savedAskAt: NOW - 1, iphone: false })).toBe(false);
  });
});

describe('M4: the phone closed the app while she was in WhatsApp for "Find your gym"', () => {
  const check = (person: string | null, left = 5 * 60_000): void =>
    void mem.set(FIND_CHECK_KEY, JSON.stringify({ start: { id: '0a1b2c3d-0000-4000-8000-000000000001', code: '123456', waNumber: '919999999999', waText: 'MettleUp code 123456.', expiresAt: Date.now() + left }, mobile: '9876500100', first: 'Asha', person }));
  it('the page opens again, on Android too', async () => {
    check('u1');
    expect(await joinPathAtStart({ ...NEXT_START, iphone: false })).toBe('/find-gym');
  });
  it.each([
    ['another account', 'u2', {}, null],
    ['she is in a gym now', 'u1', {}, { joinCode: 'IRONPA' }],
    ['a gym link was tapped', 'u1', { onLink: true }, null],
    ['a join page is open', 'u1', { onJoinPage: true }, null],
  ] as const)('never: %s', async (_name, person, change, link) => {
    check(person);
    on.link = link;
    expect(await joinPathAtStart({ ...NEXT_START, iphone: false, ...change })).toBeNull();
  });
  it('never: the check is too old', async () => {
    check('u1', -60 * 60_000);
    expect(await joinPathAtStart({ ...NEXT_START, iphone: false })).toBeNull();
  });
});

describe('iPhone asks for the gym one time (F481)', () => {
  it('Apple sign-in, the account has a profile with no gym (his case): the page opens on top of the app', async () => {
    // A saved profile opens the app by itself: no setup steps, no mark of any kind, only the account.
    expect(await joinPathAtStart(AFTER_WELCOME)).toBe(PAGE);
    expect(mem.has(FIND_GYM_ASK_KEY)).toBe(true);
  });
  it('Apple sign-in, new account: the page opens after "Start training"', async () => {
    // The test builds' made-up sign-in stores no account: the mark that SignFirst sets counts.
    on.account = null;
    noteSignInPassed();
    expect(await joinPathAtStart(AFTER_WELCOME)).toBe(PAGE);
    const sf = src('onboarding/components/SignFirst.tsx');
    expect(sf).toContain("if (answer.kind === 'signed-in') noteSignInPassed();");
  });
  it('the phone closes the app on Find your gym: it opens at the next starts, for 7 days', async () => {
    await joinPathAtStart(AFTER_WELCOME);
    const first = mem.get(FIND_GYM_ASK_KEY);
    expect(await joinPathAtStart(NEXT_START)).toBe(PAGE);
    // The 7 days count from the first time.
    expect(mem.get(FIND_GYM_ASK_KEY)).toBe(first);
    mem.set(FIND_GYM_ASK_KEY, String(Date.now() - FIND_GYM_ASK_MS));
    expect(await joinPathAtStart(NEXT_START)).toBeNull();
  });
  it('skip, Back, swipe back, scan then "Verify later", type a code: the page goes away and never opens by itself again', async () => {
    await joinPathAtStart(AFTER_WELCOME);
    await clearFindGymAsk();
    expect(await joinPathAtStart(NEXT_START)).toBeNull();
    // Losing the focus covers a page that closes and a page that another one covers (the scanner, the join screen).
    const page = src('app/find-gym.tsx');
    expect(page).toMatch(/useFocusEffect\(\s*useCallback\(\(\) => \{\s*if \(!iphoneCode\) return undefined;\s*return \(\) => void clearFindGymAsk\(\);\s*\}, \[iphoneCode\]\),\s*\);/);
  });
  it('Skip, Back and "Verify later" on the "other account" card open the Workout tab; from the Gym tab, Back goes back', () => {
    const page = src('app/find-gym.tsx');
    expect(page).toMatch(/const leave = \(\): void => \{\s*if \(iphoneCode\) router\.replace\('\/workout'\);\s*else if \(router\.canGoBack\(\)\) router\.back\(\);\s*else router\.replace\('\/shop'\);/);
    expect(page).toContain('onPress={leave} testID="find-gym-skip"');
    expect(page).toMatch(/<NumberTaken [^\n]*onLater=\{leave\}/);
    expect(page).toMatch(/onBack=\{step\.kind === 'checking' \? \(\) => undefined : leave\}/);
  });
  it('verify later on the join screen: she came by a link and said later', async () => {
    expect(await joinPathAtStart({ ...AFTER_WELCOME, landed: true })).toBeNull();
    expect(mem.has(FIND_GYM_ASK_KEY)).toBe(false);
  });
  it('a gym link or check-in poster in this run: the gym is known', async () => {
    expect(await joinPathAtStart({ ...AFTER_WELCOME, onLink: true })).toBeNull();
  });
  it('no account: the page does not open by itself', async () => {
    on.account = null;
    expect(await joinPathAtStart(AFTER_WELCOME)).toBeNull();
    expect(await joinPathAtStart(NEXT_START)).toBeNull();
  });
  it('Android: the app opens as now', async () => {
    expect(await joinPathAtStart({ ...AFTER_WELCOME, iphone: false })).toBeNull();
    expect(mem.has(FIND_GYM_ASK_KEY)).toBe(false);
  });
  it('a remembered gym ("Join {gym}" on the Gym tab): not asked', async () => {
    on.remembered = { joinCode: 'CC12AB' };
    expect(await joinPathAtStart(AFTER_WELCOME)).toBeNull();
    expect(mem.has(FIND_GYM_ASK_KEY)).toBe(false);
  });
  it('a join page is open already: nothing opens over it', async () => {
    expect(await joinPathAtStart({ ...AFTER_WELCOME, onJoinPage: true })).toBeNull();
  });
  it('in a gym: not asked, and an old ask goes; every join removes it', async () => {
    mem.set(FIND_GYM_ASK_KEY, String(Date.now()));
    on.link = { joinCode: 'CC12AB' };
    expect(await joinPathAtStart(NEXT_START)).toBeNull();
    expect(mem.has(FIND_GYM_ASK_KEY)).toBe(false);
    const actions = src('shop/gymActions.ts');
    const join = actions.slice(actions.indexOf('export async function joinGym('), actions.indexOf('export async function leaveGym('));
    expect(join.indexOf('void clearFindGymAsk();')).toBeGreaterThan(join.indexOf('useGymShop.getState().setLink(r.data);'));
  });
  it('an erase: the next person is not asked for the last person', async () => {
    noteSignInPassed();
    await joinPathAtStart(AFTER_WELCOME);
    await forgetFindGymAsk();
    on.account = null;
    expect(hasSignInPassed()).toBe(false);
    expect(await joinPathAtStart(AFTER_WELCOME)).toBeNull();
    expect(await joinPathAtStart(NEXT_START)).toBeNull();
    expect(src('onboarding/eraseDevice.ts')).toContain('await forgetFindGymAsk();');
  });
});

describe('app/_layout.tsx opens the page', () => {
  it('only when no link and no check-in waits, and only while this start is still on', () => {
    const l = src('app/_layout.tsx');
    expect(l).toMatch(/if \(!code && !checkIn\)\s*void joinPathAtStart\(\{/);
    expect(l).toContain("iphone: Platform.OS === 'ios',");
    expect(l).toContain('fromWelcome: justWelcomed || fromWelcome,');
    expect(l).toContain('if (path && live) router.push(path as never);');
  });
});

// R-908 (owner, 5 Dec 2026, Android 0.81.0): "I agreed and I continued, and it showed me the same screen again."
// The start-up terms check had no once guard and no "already showing" guard, and the sheet closed one copy at a
// time (router.back). Guard for the family: a start-up sheet opens once per app open, never over itself, and
// closing it closes every copy. Plus the short sheet's 3 optional feature switches.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const meta = new Map<string, string>();
const push = vi.fn();

vi.mock('@/db', () => ({
  getMeta: vi.fn(async (k: string) => meta.get(k) ?? null),
  setMeta: vi.fn(async (k: string, v: string) => {
    meta.set(k, v);
  }),
}));
vi.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => push(...a) } }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: vi.fn(async () => false) }));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: vi.fn(async () => null) }));
vi.mock('@/shop/pushToken', () => ({ syncPushToken: vi.fn(async () => undefined) }));
const tickSent = vi.fn(async () => ({ ok: true }));
vi.mock('@/shop/gymApi', () => ({ apiTermsTick: (...a: unknown[]) => tickSent(...(a as [])) }));
vi.mock('@/tracker/phone/phonePrefs', () => ({
  usePhonePrefs: {
    getState: () => ({
      setShareWithTrainers: () => undefined,
      setTrainerSharePending: () => undefined,
      setShareMachineUse: () => undefined,
      setGymMessagesOn: () => undefined,
    }),
  },
}));
vi.mock('@/shop/gymStore', () => ({
  useGymShop: {
    persist: { hasHydrated: () => true, onFinishHydration: () => () => undefined },
    getState: () => ({ link: { memberId: 'm1', memberKey: 'k1' } }),
  },
}));

import * as jsTyped from '@/shop/joinSharing';
import { AGREED_KEY, agreementRecord } from '@/shop/joinTerms';
import * as reaskTyped from '@/shop/termsReask';
import * as runTyped from '@/shop/termsTickRun';

// Tests first (R-908): the new names are not on main yet, so they are read loosely and every test that needs the
// build is expected to fail. The build commit turns them into plain typed tests.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;
const run = runTyped as unknown as Loose;
const { SHARING_NONE, withSwitch } = jsTyped as unknown as Loose;
const { REASK_WORDS, reaskAfterList, sharingFromPrefs, shownFeatures } = reaskTyped as unknown as Loose;

const src = (p: string) => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

// Load the mocked modules once first: two checks importing them at the same moment could reach the real module.
beforeAll(async () => {
  await import('@/cloud/copySync');
  await import('@/cloud/accountMeta');
  await import('expo-router');
  await import('@/shop/pushToken');
  await import('@/shop/gymApi');
  await import('@/shop/useTermsAgreement');
  // One check first: its first dynamic imports from inside src can reach the real modules once (seen locally).
  await run.startTermsCheck();
});

beforeEach(() => {
  meta.clear();
  push.mockClear();
  run.resetTermsCheckForTests?.();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('R-908: the terms sheet opens once per app open', () => {
  it.fails('a second check in the same open pushes nothing', async () => {
    await run.startTermsCheck();
    await run.startTermsCheck();
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('after Agree, the check pushes nothing (the tick is kept)', async () => {
    await run.agreeFromReask({ trainers: true, machines: false, messages: true });
    run.resetTermsCheckForTests?.();
    await run.startTermsCheck();
    expect(push).not.toHaveBeenCalled();
  });

  it.fails('never pushes the sheet while one is showing', async () => {
    run.termsSheetShown(true);
    await run.startTermsCheck();
    expect(push).not.toHaveBeenCalled();
    run.termsSheetShown(false);
  });

  it('a current tick: no sheet', async () => {
    meta.set(AGREED_KEY, agreementRecord(Date.now()));
    await run.startTermsCheck();
    expect(push).not.toHaveBeenCalled();
  });

  it.fails('each push and close writes a log line', async () => {
    await run.startTermsCheck();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('[terms] opening the terms sheet'));
  });
});

describe('R-908: closing the sheet closes only its own copies (G2 A3)', () => {
  it.fails('counts the copies on top of the stack, never a screen under them', () => {
    expect(run.topSheetCopies(['(tabs)', 'terms-changed', 'terms-changed'])).toBe(2);
    expect(run.topSheetCopies(['(tabs)', 'workout/[id]', 'terms-changed'])).toBe(1);
    expect(run.topSheetCopies(['(tabs)', 'terms-changed', 'j/[code]'])).toBe(0);
  });

  it.fails('dismisses exactly its copies, or goes home when it is the only screen', () => {
    const nav = { canDismiss: vi.fn(() => true), dismiss: vi.fn(), replace: vi.fn() };
    run.closeTermsSheet(nav, 2, 'continue');
    expect(nav.dismiss).toHaveBeenCalledWith(2);
    expect(nav.replace).not.toHaveBeenCalled();
    const alone = { canDismiss: vi.fn(() => false), dismiss: vi.fn(), replace: vi.fn() };
    run.closeTermsSheet(alone, 1, 'back');
    expect(alone.replace).toHaveBeenCalledWith('/');
    expect(alone.dismiss).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('[terms] closing the terms sheet'), 'back', 1);
  });

  it.fails('the sheet closes with closeTermsSheet and topSheetCopies (never router.back or dismissAll)', () => {
    const screen = src('app/terms-changed.tsx');
    expect(screen).toContain('closeTermsSheet(router, topSheetCopies(');
    expect(screen).not.toContain('leave(router');
    expect(screen).not.toContain('dismissAll');
    expect(screen).toContain('termsSheetShown(');
  });
});

describe('R-908 G2 A1: a new person on the phone is checked again', () => {
  it.fails('the start-up sheets run once per open, and again after a reset', () => {
    expect(run.claimStartupSheets()).toBe(true);
    expect(run.claimStartupSheets()).toBe(false);
    run.resetStartupSheets();
    expect(run.claimStartupSheets()).toBe(true);
  });

  it.fails('after a reset the terms check runs again', async () => {
    await run.startTermsCheck();
    run.resetStartupSheets();
    await run.startTermsCheck();
    expect(push).toHaveBeenCalledTimes(2);
  });

  it.fails('the layout resets on the welcome (erase, start fresh) and on a sign-out', () => {
    const layout = src('app/_layout.tsx');
    expect(layout).toContain('claimStartupSheets()');
    expect(layout).toMatch(/status === 'welcome'\) resetStartupSheets\(\)/);
    expect(layout).toMatch(/prev\.account != null && s\.account == null\) resetStartupSheets\(\)/);
  });
});

describe('R-908 G2 A2: Continue does not wait for the server', () => {
  it.fails('agree finishes while the gym server never answers; the tick is kept on the phone', async () => {
    tickSent.mockImplementationOnce(() => new Promise(() => undefined));
    const done = await Promise.race([
      run.agreeFromReask({ trainers: true, machines: true, messages: true }).then(() => 'done'),
      new Promise((r) => setTimeout(() => r('waited'), 2000)),
    ]);
    expect(done).toBe('done');
    expect(meta.get(AGREED_KEY)).toBeTruthy();
  });
});

describe('R-908: the short sheet, 3 optional feature switches', () => {
  it.fails('one switch for each of the three sharing parts, each starting as the member switch is now', () => {
    expect(REASK_WORDS.features.map((f) => f.key)).toEqual(['trainers', 'machines', 'messages']);
    const now = sharingFromPrefs({ shareWithTrainers: true, shareMachineUse: false, gymMessagesOn: true });
    expect(REASK_WORDS.features.map((f) => now[f.key])).toEqual([true, false, true]);
  });
  it.fails('a switch changes only its own part', () => {
    const all = { trainers: true, machines: true, messages: true };
    expect(withSwitch(all, 'machines', false)).toEqual({ trainers: true, machines: false, messages: true });
    expect(withSwitch(SHARING_NONE, 'messages', true)).toEqual({ ...SHARING_NONE, messages: true });
  });
  it.fails('each feature says what it shares in Learn more; the trainer line keeps "never your body weight or photos"', () => {
    for (const f of REASK_WORDS.features) expect(f.more.split(/\s+/).length, f.key).toBeLessThanOrEqual(40);
    expect(REASK_WORDS.features[0].more).toMatch(/up to the last 12 months/);
    expect(REASK_WORDS.features[0].more).toMatch(/never see your body weight or photos/);
    expect(REASK_WORDS.features[1].more).toMatch(/without your name/);
  });
});

describe('R-908 G2 A4/A5: which features show', () => {
  const keys = (os: string, machinesOn: boolean) => shownFeatures({ os, machinesOn }).map((f) => f.key);
  it.fails('iPhone: no "Get news from your gym" (no gym pop-ups on iPhone)', () => {
    expect(keys('ios', true)).toEqual(['trainers', 'machines']);
  });
  it.fails('Android: all three when the gym has busy machines on', () => {
    expect(keys('android', true)).toEqual(['trainers', 'machines', 'messages']);
  });
  it.fails('"See how busy the gym is" only when the gym has busy machines on', () => {
    expect(keys('android', false)).toEqual(['trainers', 'messages']);
    expect(keys('ios', false)).toEqual(['trainers']);
  });
  it.fails('the line under What changed: the gym part only in a gym', () => {
    expect(reaskAfterList(false)).toBe('If you go back without agreeing, we ask you again next time you open the app.');
    expect(reaskAfterList(true)).toBe(
      'If you go back without agreeing, we ask you again next time you open the app. Until you agree, your gym sees only your leaderboard numbers.',
    );
  });
});

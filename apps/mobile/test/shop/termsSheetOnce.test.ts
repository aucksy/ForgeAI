// R-908 (owner, 5 Dec 2026, Android 0.81.0): "I agreed and I continued, and it showed me the same screen again."
// The start-up terms check had no once guard and no "already showing" guard, and the sheet closed one copy at a
// time (router.back). Guard for the family: a start-up sheet opens once per app open, never over itself, and
// closing it closes every copy. Plus the short sheet's 3 optional feature switches.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const meta = new Map<string, string>();
const push = vi.fn();
const db = { writeFails: false };

vi.mock('@/db', () => ({
  getMeta: vi.fn(async (k: string) => meta.get(k) ?? null),
  setMeta: vi.fn(async (k: string, v: string) => {
    if (db.writeFails) throw new Error('disk full');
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

import { setIphoneGymAlertsForTests } from '@/shop/iphoneGymAlerts';
import { SHARING_NONE, withSwitch } from '@/shop/joinSharing';
import { AGREED_KEY, agreementRecord } from '@/shop/joinTerms';
import { choiceToSave, REASK_WORDS, reaskAfterList, setUnder18Hold, sharingFromPrefs, shownFeatures, termsPaused } from '@/shop/termsReask';
import * as run from '@/shop/termsTickRun';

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

// Gym pop-ups on iPhone are switched off in a normal build (iphoneGymAlerts.ts); a test that needs them switches them on.
afterEach(() => setIphoneGymAlertsForTests(null));
beforeEach(() => {
  meta.clear();
  db.writeFails = false;
  push.mockClear();
  run.resetTermsCheckForTests();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('R-908: the terms sheet opens once per app open', () => {
  it('two overlapping start-up checks push the sheet once', async () => {
    await Promise.all([run.startTermsCheck(), run.startTermsCheck()]);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('/terms-changed');
  });

  it('a second check in the same open pushes nothing', async () => {
    await run.startTermsCheck();
    await run.startTermsCheck();
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('after Agree, the check pushes nothing (the tick is kept)', async () => {
    await run.agreeFromReask({ trainers: true, machines: false, messages: true });
    run.resetTermsCheckForTests();
    await run.startTermsCheck();
    expect(push).not.toHaveBeenCalled();
  });

  it('never pushes the sheet while one is showing', async () => {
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

  it('each push and close writes a log line', async () => {
    await run.startTermsCheck();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('[terms] opening the terms sheet'));
  });
});

describe('R-908: closing the sheet closes only its own copies (G2 A3)', () => {
  it('counts the copies on top of the stack, never a screen under them', () => {
    expect(run.topSheetCopies(['(tabs)', 'terms-changed', 'terms-changed'])).toBe(2);
    expect(run.topSheetCopies(['(tabs)', 'workout/[id]', 'terms-changed'])).toBe(1);
    expect(run.topSheetCopies(['(tabs)', 'terms-changed', 'j/[code]'])).toBe(0);
  });

  it('dismisses exactly its copies, or goes home when it is the only screen', () => {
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

  it('the sheet closes with closeTermsSheet and topSheetCopies (never router.back or dismissAll)', () => {
    const screen = src('app/terms-changed.tsx');
    expect(screen).toContain('closeTermsSheet(router, topSheetCopies(');
    expect(screen).not.toContain('leave(router');
    expect(screen).not.toContain('dismissAll');
    expect(screen).toContain('termsSheetShown(');
  });
});

describe('R-908 G2 A1: a new person on the phone is checked again', () => {
  it('the start-up sheets run once per open, and again after a reset', () => {
    expect(run.claimStartupSheets()).toBe(true);
    expect(run.claimStartupSheets()).toBe(false);
    run.resetStartupSheets();
    expect(run.claimStartupSheets()).toBe(true);
  });

  it('after a reset the terms check runs again', async () => {
    await run.startTermsCheck();
    run.resetStartupSheets();
    await run.startTermsCheck();
    expect(push).toHaveBeenCalledTimes(2);
  });

  it('the layout resets on the welcome (erase, start fresh) and on a sign-out', () => {
    const layout = src('app/_layout.tsx');
    expect(layout).toContain('claimStartupSheets()');
    expect(layout).toMatch(/status === 'welcome'\) \{\s*resetStartupSheets\(\);/);
    expect(layout).toMatch(/prev\.account != null && s\.account == null\) resetStartupSheets\(\)/);
  });
});

describe('R-908 G2 A2: Continue does not wait for the server', () => {
  it('agree finishes while the gym server never answers; the tick is kept on the phone', async () => {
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
  it('one switch for each of the three sharing parts, each starting as the member switch is now', () => {
    expect(REASK_WORDS.features.map((f) => f.key)).toEqual(['trainers', 'machines', 'messages']);
    const now = sharingFromPrefs({ shareWithTrainers: true, shareMachineUse: false, gymMessagesOn: true });
    expect(REASK_WORDS.features.map((f) => now[f.key])).toEqual([true, false, true]);
  });
  it('a switch changes only its own part', () => {
    const all = { trainers: true, machines: true, messages: true };
    expect(withSwitch(all, 'machines', false)).toEqual({ trainers: true, machines: false, messages: true });
    expect(withSwitch(SHARING_NONE, 'messages', true)).toEqual({ ...SHARING_NONE, messages: true });
  });
  it('each feature says what it shares in Learn more; the trainer line keeps "never your body weight or photos"', () => {
    for (const f of REASK_WORDS.features) expect(f.more.split(/\s+/).length, f.key).toBeLessThanOrEqual(40);
    expect(REASK_WORDS.features[0].more).toMatch(/up to the last 12 months/);
    expect(REASK_WORDS.features[0].more).toMatch(/never see your body weight or photos/);
    expect(REASK_WORDS.features[1].more).toMatch(/without your name/);
  });
});

describe('R-908 G2 A4/A5: which features show', () => {
  const keys = (os: string, machinesOn: boolean) => shownFeatures({ os, machinesOn }).map((f) => f.key);
  it('iPhone: no "Get news from your gym" (no gym pop-ups on iPhone)', () => {
    expect(keys('ios', true)).toEqual(['trainers', 'machines']);
    expect(keys('ios', false)).toEqual(['trainers']);
  });
  it('F444 R1, the switch on: iPhone shows "Get news from your gym" too', () => {
    setIphoneGymAlertsForTests(true);
    expect(keys('ios', true)).toEqual(['trainers', 'machines', 'messages']);
    expect(keys('ios', false)).toEqual(['trainers', 'messages']);
  });
  it('Android: all three when the gym has busy machines on', () => {
    expect(keys('android', true)).toEqual(['trainers', 'machines', 'messages']);
  });
  it('"See how busy the gym is" only when the gym has busy machines on', () => {
    expect(keys('android', false)).toEqual(['trainers', 'messages']);
    expect(keys('ios', false)).toEqual(['trainers']);
  });
  it('the line under What changed: the gym part only in a gym', () => {
    expect(reaskAfterList(false)).toBe('If you go back without agreeing, we ask you again next time you open the app.');
    expect(reaskAfterList(true)).toBe(
      'If you go back without agreeing, we ask you again next time you open the app. Until you agree, the optional features above are paused. Your gym still sees your name, check-ins, payments and leaderboard numbers.',
    );
  });
});

describe('R-908 G5: a failed save keeps the sheet open', () => {
  it('agree says true once the phone keeps the tick', async () => {
    await expect(run.agreeFromReask({ trainers: true, machines: false, messages: true })).resolves.toBe(true);
    expect(meta.get(AGREED_KEY)).toBeTruthy();
  });
  it('agree says false when the tick cannot be saved, and the sharing pause stays on', async () => {
    setUnder18Hold(false);
    db.writeFails = true;
    await expect(run.agreeFromReask({ trainers: true, machines: true, messages: true })).resolves.toBe(false);
    expect(meta.get(AGREED_KEY)).toBeUndefined();
    expect(termsPaused()).toBe(true);
  });
  it('the sheet closes only after a kept tick; otherwise it shows the app line and Continue tries again', () => {
    const screen = src('app/terms-changed.tsx');
    expect(screen).toMatch(/if \(ok\) \{\s*close\('continue'\);/);
    expect(screen).toContain('else setSaveFailed(true);');
    expect(screen).toContain('REASK_WORDS.saveFailed');
    expect(screen).toContain('testID="terms-changed-save-failed"');
    expect(REASK_WORDS.saveFailed).toBe('Could not save. Please try again.');
    // the same words as the app's existing line (no new words)
    expect(src('components/analytics/BalanceCard.tsx')).toContain(REASK_WORDS.saveFailed);
  });
});

describe('R-908 G5: a switch hidden on this sheet is saved OFF', () => {
  const all = { trainers: true, machines: true, messages: true };
  it('busy machines off at the gym: machine use is saved off even though it starts on', () => {
    expect(choiceToSave(all, shownFeatures({ os: 'android', machinesOn: false }))).toEqual({ trainers: true, machines: false, messages: true });
  });
  it('iPhone: gym news is saved off (no switch shown)', () => {
    expect(choiceToSave(all, shownFeatures({ os: 'ios', machinesOn: true }))).toEqual({ trainers: true, machines: true, messages: false });
  });
  it('F444 R1, the switch on: iPhone: the gym news switch shows, so the join box keeps it ON', () => {
    setIphoneGymAlertsForTests(true);
    expect(choiceToSave(all, shownFeatures({ os: 'ios', machinesOn: true }))).toEqual({ trainers: true, machines: true, messages: true });
  });
  it('F444 R1 NEGATIVE: an iPhone member saved OFF before starts OFF on the terms sheet and stays OFF unless she turns it on', () => {
    setIphoneGymAlertsForTests(true);
    const start = sharingFromPrefs({ shareWithTrainers: true, trainerSharePending: false, shareMachineUse: true, gymMessagesOn: false } as never);
    expect(start.messages).toBe(false);
    expect(choiceToSave(start, shownFeatures({ os: 'ios', machinesOn: true })).messages).toBe(false);
    expect(src('app/terms-changed.tsx')).toContain('useState(() => sharingFromPrefs(usePhonePrefs.getState()))');
  });
  it('a shown switch keeps the member choice, on or off', () => {
    const c = { trainers: false, machines: true, messages: false };
    expect(choiceToSave(c, shownFeatures({ os: 'android', machinesOn: true }))).toEqual(c);
  });
  it('the sheet saves choiceToSave of the switches it shows', () => {
    expect(src('app/terms-changed.tsx')).toMatch(/const saved = inGym \? choiceToSave\(choice, features\) : null;\s*const ok = await agreeFromReask\(saved\);/);
  });
});

describe('R-908 G5: back from the background, the terms are checked again', () => {
  const startOpen = async () => {
    expect(run.claimStartupSheets()).toBe(true);
    await run.startTermsCheck();
  };
  it('after Back without agreeing, a return from the background opens the sheet again', async () => {
    await startOpen();
    expect(push).toHaveBeenCalledTimes(1);
    await run.recheckTermsOnReturn();
    expect(push).toHaveBeenCalledTimes(2);
  });
  it('never before the start-up check of this open has run', async () => {
    await run.recheckTermsOnReturn();
    expect(run.claimStartupSheets()).toBe(true);
    await run.recheckTermsOnReturn();
    expect(push).not.toHaveBeenCalled();
  });
  it('never while the sheet is showing (its Terms link leaves the app and comes back)', async () => {
    await startOpen();
    run.termsSheetShown(true);
    await run.recheckTermsOnReturn();
    expect(push).toHaveBeenCalledTimes(1);
    run.termsSheetShown(false);
  });
  it('LOOP CHECK: after Agree, returns open nothing', async () => {
    await startOpen();
    await run.agreeFromReask({ trainers: true, machines: true, messages: true });
    push.mockClear();
    await run.recheckTermsOnReturn();
    await run.recheckTermsOnReturn();
    expect(push).not.toHaveBeenCalled();
  });
  it('two returns at the same moment push once', async () => {
    await startOpen();
    push.mockClear();
    await Promise.all([run.recheckTermsOnReturn(), run.recheckTermsOnReturn()]);
    expect(push).toHaveBeenCalledTimes(1);
  });
  it('the layout checks on a real return from the background, never over an open workout', () => {
    const layout = src('app/_layout.tsx');
    expect(layout).toContain('m.recheckTermsOnReturn()');
    const at = layout.indexOf('m.recheckTermsOnReturn()');
    const block = layout.slice(layout.lastIndexOf("AppState.addEventListener('change'", at), at);
    expect(block).toContain("s === 'background'");
    expect(block).toContain('if (w.active || !w.hydrated) return;');
  });
});

describe('R-908 G5: Continue is pinned at the bottom (always on screen at the largest text)', () => {
  it('the page does not scroll as a whole; the list scrolls with its bar shown, Continue sits under it', () => {
    const screen = src('app/terms-changed.tsx');
    expect(screen).toContain('scroll={false}');
    expect(screen).toContain('showsVerticalScrollIndicator');
    expect(screen.indexOf('</ScrollView>')).toBeLessThan(screen.indexOf('testID="terms-changed-continue"'));
    expect(screen).not.toContain('<Card');
  });
});

/**
 * R-715: the iPhone app's first store build. Every line below is a "Sees" or "Must NOT see" line of
 * docs/designs/R-715.md. Pure answers only (vitest runs with Platform.OS 'android', so each iPhone answer takes the
 * iPhone flag as an argument). Android keeps every answer it gives today.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { EMPTY_PLAN, type PlanBlob } from '@/plan/memberPlan';

const SRC = join(__dirname, '..', '..', 'src');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8');

describe('R-715 Google sign-in is hidden on iPhone only', () => {
  it('googleSignInHere: no on iPhone, yes on Android', async () => {
    const { googleSignInHere } = await import('@/cloud/googleHere');
    expect(googleSignInHere(true)).toBe(false);
    expect(googleSignInHere(false)).toBe(true);
  });

  it('the welcome never shows the Google section on iPhone', async () => {
    const { welcomeGoogleShown } = await import('@/onboarding/welcomeStart');
    const all = { driveReady: true, configured: true, inGym: true, gymCodeWaiting: false };
    expect(welcomeGoogleShown(all, true)).toBe(false);
    expect(welcomeGoogleShown(all, false)).toBe(true);
  });

  it('every Google button and the Drive link read the same iPhone check', () => {
    for (const f of ['onboarding/components/WelcomeScreen.tsx', 'components/settings/AccountCard.tsx', 'app/settings/backup.tsx']) {
      expect(read(f), f).toContain('googleSignInHere(');
    }
  });
});

describe('R-715 MettleUp Plus is hidden on iPhone, gym-paid Plus stays', () => {
  const trial: PlanBlob = { ...EMPTY_PLAN, trialStartedOn: '2026-11-20' };
  const ended: PlanBlob = { ...EMPTY_PLAN, trialStartedOn: '2026-10-01' };
  const staff: PlanBlob = { ...EMPTY_PLAN, staff: { gymName: 'Iron Temple' } as PlanBlob['staff'] };
  const gym: PlanBlob = { ...EMPTY_PLAN, gym: { memberId: 'm1', gymName: 'Iron Temple', endsOn: null, lockAfterEnd: false } };

  it('a free month or the free part opens everything on iPhone (no lock, no pop-up, no row)', async () => {
    const { accessOf } = await import('@/plan/memberPlan');
    const a = accessOf as unknown as (b: PlanBlob, t: string, qa: boolean, on: boolean, iphone: boolean) => { why: string };
    expect(a(trial, '2026-11-30', false, true, true).why).toBe('off');
    expect(a(ended, '2026-11-30', false, true, true).why).toBe('off');
    // Android: exactly as today.
    expect(a(trial, '2026-11-30', false, true, false).why).toBe('trial');
    expect(a(ended, '2026-11-30', false, true, false).why).toBe('free');
  });

  it('R-721: gym-paid and staff Plus are everything open on iPhone too, with no Plus words (Android keeps them)', async () => {
    const { accessOf } = await import('@/plan/memberPlan');
    const a = accessOf as unknown as (b: PlanBlob, t: string, qa: boolean, on: boolean, iphone: boolean) => { why: string };
    expect(a(staff, '2026-11-30', false, true, true).why).toBe('off');
    expect(a(gym, '2026-11-30', false, true, true).why).toBe('off');
    expect(a(staff, '2026-11-30', false, true, false).why).toBe('staff');
    expect(a(gym, '2026-11-30', false, true, false).why).toBe('gym');
  });

  it('R-721: the Plan page never opens on iPhone (gym and staff too); Find my gym never', async () => {
    const { plusPageOpen } = await import('@/plan/memberPlan');
    for (const why of ['gym', 'staff', 'bought', 'trial', 'free', 'off'] as const) expect(plusPageOpen({ page: 'plus', qaBuild: true, gateOn: true, iphone: true, why })).toBe(false);
    expect(plusPageOpen({ page: 'find-gym', qaBuild: true, gateOn: true, iphone: true, why: 'gym' })).toBe(false);
    // Android: switched on or a QA build, as today.
    expect(plusPageOpen({ page: 'plus', qaBuild: false, gateOn: false, iphone: false, why: 'gym' })).toBe(false);
    expect(plusPageOpen({ page: 'find-gym', qaBuild: true, gateOn: false, iphone: false, why: 'off' })).toBe(true);
  });

  it('the Settings row: never on iPhone (R-721); Android whenever Plus is on', async () => {
    const { plusRowShown } = await import('@/plan/memberPlan');
    expect(plusRowShown('gym', true)).toBe(false); // R-721: no Plan row on iPhone
    expect(plusRowShown('staff', true)).toBe(false);
    expect(plusRowShown('bought', true)).toBe(false);
    expect(plusRowShown('bought', false)).toBe(true);
    expect(plusRowShown('off', false)).toBe(false);
  });

  it('the iPhone Plus page never names Google Play or the watch', async () => {
    const { plusPaidLines } = await import('@/plan/planWords');
    expect(plusPaidLines(true).join(' ')).not.toMatch(/watch|Google Play/i);
    expect(plusPaidLines(false).join(' ')).toMatch(/watch/i);
  });
});

describe('R-715 the rest-over sound on iPhone', () => {
  it('sounds play on iPhone and Android', async () => {
    const { soundsHere } = await import('@/tracker/services/workoutSounds');
    expect(soundsHere('ios')).toBe(true);
    expect(soundsHere('android')).toBe(true);
    expect(soundsHere('web')).toBe(false);
  });

  it('iPhone mixes with the music and keeps the silent switch; Android ducks as today', async () => {
    const { audioModeFor } = await import('@/tracker/services/workoutSounds');
    expect(audioModeFor('ios')).toEqual({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false });
    expect(audioModeFor('android')).toEqual({ playsInSilentMode: false, interruptionMode: 'duckOthers', shouldPlayInBackground: false });
  });

  it('the Settings line no longer says rest alerts are missing (R-720: outside the app too)', async () => {
    const { NOT_ON_IPHONE_YET } = await import('@/components/settings/settingsLines');
    expect(NOT_ON_IPHONE_YET).not.toContain('rest alerts');
    expect(NOT_ON_IPHONE_YET).toContain('reminders');
  });
});

describe('R-715 no edge swipe out of a live workout', () => {
  it('the live workout and the screens with their own steps turn the swipe off', async () => {
    const { NO_SWIPE_BACK } = await import('@/lib/swipeBack');
    expect([...NO_SWIPE_BACK].sort()).toEqual(['import/routines', 'plan/build', 'routines/first', 'session/active']);
  });

  it('the app layout reads that list', () => {
    const s = read('app/_layout.tsx');
    expect(s).toContain('NO_SWIPE_BACK.map');
    expect(s).toContain('gestureEnabled: false');
  });
});

describe('R-715 crash reports from iPhone reach the same place as Android', () => {
  it('the crash reporter has no platform branch and starts from the app entry on both phones', () => {
    const c = read('lib/crashReport.ts');
    expect(c).not.toMatch(/Platform\.OS|onIphone/);
    expect(readFileSync(join(SRC, '..', 'index.js'), 'utf8')).toContain("import './src/lib/crashReport';");
  });
});

describe('R-715 no dead button and no other store named on iPhone', () => {
  it('the under-18 delete on iPhone points to the old phone or Help and feedback', async () => {
    const { under18DeleteWords } = await import('@/cloud/ageRule');
    expect(under18DeleteWords('signInNeeded', 'ios')).toMatch(/old phone|used before/);
    expect(under18DeleteWords('signInNeeded', 'ios')).toContain('Help and feedback');
    expect(under18DeleteWords('signInNeeded', 'android')).toBe('Sign in once to delete your saved copy.');
  });

  it('a newer backup says App Store on iPhone, Play Store on Android', async () => {
    const { backupVersionWords } = await import('@/cloud/backupWords');
    const f = backupVersionWords as unknown as (v: unknown, app: number, os: 'ios' | 'android') => string | null;
    expect(f(9, 1, 'ios')).toContain('App Store');
    expect(f(9, 1, 'android')).toContain('Play Store');
  });
});

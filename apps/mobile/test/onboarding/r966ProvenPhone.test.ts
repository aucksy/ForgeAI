/**
 * R-966 (F360; owner's test 10 Dec 2026): she typed and proved her number on WhatsApp during setup, but Profile's
 * "Mobile number" stayed empty. A number proven by the gym's WhatsApp check (first try only) now fills Profile's box
 * when it is empty; a number she typed is never overwritten, one she removed never comes back, and on the welcome
 * (no profile yet) it waits up to 24 hours for setup to finish.
 */
import { afterEach, describe, expect, it } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import {
  applyProvenPhone,
  keepProvenPhone,
  PHONE_REMOVED_KEY,
  PROVEN_KEEP_MS,
  PROVEN_PHONE_KEY,
  type FillResult,
  type ProvenDeps,
} from '@/onboarding/provenPhone';
import { bootRealApp, uninstallRealDb } from '../helpers/realDb';

const NOW = 1_765_400_000_000;

function deps(profile: { exists: boolean; phone: string | null }) {
  const store = new Map<string, string>();
  let t = NOW;
  const d: ProvenDeps = {
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => void store.set(k, v),
    removeItem: async (k) => void store.delete(k),
    fill: async (phone): Promise<FillResult> => {
      if (!profile.exists) return 'noProfile';
      if (profile.phone) return 'kept';
      profile.phone = phone;
      return 'filled';
    },
    now: () => t,
  };
  return { d, store, profile, later: (ms: number) => (t += ms) };
}

describe('R-966 the proven number fills an empty Profile box', () => {
  it('set-up app, empty box: filled at once, nothing left waiting', async () => {
    const x = deps({ exists: true, phone: null });
    expect(await keepProvenPhone('9876543210', 1, x.d)).toBe('filled');
    expect(x.profile.phone).toBe('9876543210');
    expect(x.store.has(PROVEN_PHONE_KEY)).toBe(false);
  });
  it('a number she typed in Profile is never overwritten', async () => {
    const x = deps({ exists: true, phone: '+919999900000' });
    expect(await keepProvenPhone('9876543210', 1, x.d)).toBe('kept');
    expect(x.profile.phone).toBe('+919999900000');
    expect(x.store.has(PROVEN_PHONE_KEY)).toBe(false);
  });
  it('on the welcome (no profile yet) it waits, then fills when setup is done', async () => {
    const x = deps({ exists: false, phone: null });
    expect(await keepProvenPhone('9876543210', 1, x.d)).toBe('noProfile');
    expect(x.store.has(PROVEN_PHONE_KEY)).toBe(true);
    x.profile.exists = true;
    x.later(60_000);
    expect(await applyProvenPhone(x.d)).toBe('filled');
    expect(x.profile.phone).toBe('9876543210');
    expect(x.store.has(PROVEN_PHONE_KEY)).toBe(false);
  });
  it('a waiting number older than 24 hours is dropped (a backup restored later never fills Profile)', async () => {
    const x = deps({ exists: false, phone: null });
    await keepProvenPhone('9876543210', 1, x.d);
    x.profile.exists = true;
    x.later(PROVEN_KEEP_MS + 1);
    expect(await applyProvenPhone(x.d)).toBe('none');
    expect(x.profile.phone).toBeNull();
    expect(x.store.has(PROVEN_PHONE_KEY)).toBe(false);
  });
  it('"Try another number" (maybe a family member\'s): Profile is not filled', async () => {
    const x = deps({ exists: true, phone: null });
    expect(await keepProvenPhone('9876543210', 2, x.d)).toBe('skipped');
    expect(x.profile.phone).toBeNull();
  });
  it('a number she removed in Profile never comes back', async () => {
    const x = deps({ exists: true, phone: null });
    await x.d.setItem(PHONE_REMOVED_KEY, '1');
    expect(await keepProvenPhone('9876543210', 1, x.d)).toBe('skipped');
    expect(x.profile.phone).toBeNull();
  });
  it('nothing waiting: nothing to do', async () => {
    const x = deps({ exists: true, phone: null });
    expect(await applyProvenPhone(x.d)).toBe('none');
  });
});

describe('R-966 the fill in real SQL', () => {
  afterEach(() => uninstallRealDb());
  const MEMBER: OnboardingInput = {
    name: 'Mum',
    phoneE164: null,
    goal: 'muscle',
    experience: 'beginner',
    age: 58,
    heightCm: 160,
    gymName: '',
    bodyWeightKg: 60,
    targets: { calorieTarget: 1800, proteinTargetG: 90, carbsTargetG: 200, fatTargetG: 60 },
  };

  it('no profile -> noProfile; empty -> filled; typed -> kept', async () => {
    await bootRealApp();
    const { fillMemberPhoneIfEmpty, getMemberPhone, setMemberPhone, completeOnboarding } = await import('@/onboarding/db/dataActions');
    expect(await fillMemberPhoneIfEmpty('9876543210')).toBe('noProfile');
    await completeOnboarding(MEMBER);
    expect(await getMemberPhone()).toBeNull();
    expect(await fillMemberPhoneIfEmpty('9876543210')).toBe('filled');
    expect(await getMemberPhone()).toBe('9876543210');
    await setMemberPhone('+919999900000');
    expect(await fillMemberPhoneIfEmpty('9876543210')).toBe('kept');
    expect(await getMemberPhone()).toBe('+919999900000');
    await setMemberPhone('');
    expect(await fillMemberPhoneIfEmpty('9876543210')).toBe('filled');
  });
});

/**
 * Onboarding night build, integration (15 Dec 2026): the joins between builder S (sign-in, welcome-back mark),
 * builder J (join screen, back mode) and builder G (Gym tab door, Find my gym). Final-merge items 1-7.
 * Both phones: none of this has a Platform branch (checked below where it matters).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const meta = new Map<string, string>();
const complete = vi.fn(async (_p: unknown) => undefined);
let profileSaved = false;

vi.mock('@/db', () => ({
  getMeta: vi.fn(async (k: string) => meta.get(k) ?? null),
  setMeta: vi.fn(async (k: string, v: string) => void meta.set(k, v)),
}));
vi.mock('@/cloud/copySync', () => ({ setCopyPaused: vi.fn(), bringBackCopy: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/cloud/accountMeta', () => ({ MERGE_PENDING_KEY: 'merge_pending' }));
vi.mock('@/onboarding/db/dataActions', () => ({ hasMemberProfile: vi.fn(async () => profileSaved) }));
vi.mock('@/onboarding/store/onboardingStore', () => ({
  useOnboarding: { getState: () => ({ complete: async (p: unknown) => { await complete(p); profileSaved = true; } }) },
}));
vi.mock('@/onboarding/connectGym', () => ({ takeWelcomeDone: vi.fn() }));

const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

const PROFILE = { name: 'Priya Shah', gymName: 'Crispy Curves', unitSystem: 'metric', bodyWeightKg: 61, goal: 'strength' };
const mark = (gymName: string | null = 'Crispy Curves') =>
  JSON.stringify({ back: { firstName: 'Priya', workouts: 12, photoUrl: null, gymCode: null, gymName }, profile: PROFILE });

beforeEach(() => {
  meta.clear();
  complete.mockClear();
  profileSaved = false;
});

describe('item 1: the welcome-back details carry her saved gym name', () => {
  it('welcomeBackFrom and a reopened mark both keep the gym name, so her own gym matches', async () => {
    const { welcomeBackFrom, parseWelcomeBackMark } = await import('@/onboarding/welcomeBackMark');
    expect(welcomeBackFrom({ name: 'Priya Shah', gym_name: ' Crispy Curves ' }, 12, null)?.gymName).toBe('Crispy Curves');
    expect(parseWelcomeBackMark(mark())?.back.gymName).toBe('Crispy Curves');
    const { backFindRoute } = await import('@/onboarding/welcomeBack');
    const gym = { gymId: 'g1', gymName: 'Crispy Curves', joinCode: '3A9DE2' };
    const back = parseWelcomeBackMark(mark())!.back;
    // Her own gym is the one found: it joins (no second "confirm your gym" screen).
    expect(backFindRoute({ taken: false, gymName: back.gymName ?? null, gyms: [gym as never] }).kind).toBe('auto');
  });
  it('must not: a solo lifter (no gym name) gets no back mode', async () => {
    const { welcomeBackFrom } = await import('@/onboarding/welcomeBackMark');
    expect(welcomeBackFrom({ name: 'Priya', gym_name: '' }, 4, null)).toBeNull();
  });
});

describe('item 4: every way out of back mode keeps her saved profile (data loss class)', () => {
  it('finishWelcomeBack sets the app up from her SAVED profile, and a join names the new gym', async () => {
    meta.set('welcome_back', mark());
    const { finishWelcomeBack } = await import('@/onboarding/welcomeBackMark');
    expect(await finishWelcomeBack({ gymName: 'Iron Den' })).toBe(true);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(complete.mock.calls[0]![0]).toEqual({ ...PROFILE, gymName: 'Iron Den' });
    expect(meta.get('welcome_back')).toBe('');
  });
  it('"Verify later" (no gym joined) keeps her saved gym name and body weight', async () => {
    meta.set('welcome_back', mark());
    const { finishWelcomeBack } = await import('@/onboarding/welcomeBackMark');
    expect(await finishWelcomeBack({ gymName: '' })).toBe(true);
    expect(complete.mock.calls[0]![0]).toEqual(PROFILE);
  });
  it('must not: with no mark nothing is set up and the caller goes its own way', async () => {
    const { finishWelcomeBack } = await import('@/onboarding/welcomeBackMark');
    expect(await finishWelcomeBack()).toBe(false);
    expect(complete).not.toHaveBeenCalled();
  });
  it('the straight-in finish (join, Verify later, Back, found gym) leaves through finishWelcomeBack when a mark waits', () => {
    const f = src('onboarding/phoneSignInApi.ts');
    const fn = f.slice(f.indexOf('export async function finishStraightIn'), f.indexOf('export function straightInHeld'));
    const guard = fn.indexOf('readWelcomeBack()');
    expect(guard).toBeGreaterThan(-1);
    // The guard runs before any default profile is made or saved.
    expect(guard).toBeLessThan(fn.indexOf('straightInDraft('));
    expect(guard).toBeLessThan(fn.indexOf('.complete(input)'));
    expect(fn).toMatch(/finishWelcomeBack\(\{ gymName \}\)/);
    expect(fn).not.toMatch(/Platform\.OS/);
  });
});

describe('items 2 and 3: back mode opens from the sign-in and after a kill', () => {
  it('the sign-in back answer and a reopened mark both draw the back-mode join screen; the setup steps wait', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    expect(w).toMatch(/const wb = welcomeBackOf\(d\);\s*setBack\(wb\);/);
    expect(w).toMatch(/if \(mark\) setBack\(mark\.back\);/);
    const steps = w.slice(w.indexOf('const stepsNow ='), w.indexOf('useEffect(', w.indexOf('const stepsNow =')));
    expect(steps).toContain('back == null');
    expect(steps).toContain("backHold === 'none'");
    // S's firstScreen says 'steps' once signed in: J's join screen and back mode must still show then.
    expect(w).toContain("const pastSignIn = firstView === 'today' || firstView === 'steps';");
    expect(w).toMatch(/quiet: pastSignIn && quietJoinShown\(\{ android: true,/);
    expect(w).not.toContain("firstView === 'today' &&");
  });
});

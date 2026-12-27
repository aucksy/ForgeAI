/**
 * R-1291: the ends of "Welcome back, {name}". A save that fails never asks the setup questions (their answers would take
 * the place of her saved profile), and a test member whom the gym started again starts new. Fakes only.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const f = vi.hoisted(() => ({
  meta: {} as Record<string, string>,
  metaFails: false,
  stored: { userId: 'u1' } as { userId: string } | null,
  step: 'stay',
  busy: false,
  erased: 0,
  linksKept: 0,
  round: 0,
}));
vi.mock('@/db', () => ({
  getMeta: async (k: string) => {
    if (f.metaFails) throw new Error('locked');
    return f.meta[k] ?? null;
  },
  setMeta: async (k: string, v: string) => void (f.meta[k] = v),
}));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => f.stored, MERGE_PENDING_KEY: 'mp' }));
vi.mock('@/onboarding/restoreGateRun', () => ({ readGone: async () => ({ answer: 'reset', step: f.step }) }));
vi.mock('@/store/accountStore', () => ({ useAccount: { getState: () => ({ busy: f.busy }) } }));
vi.mock('@/shop/pendingInvite', () => ({
  keepLinksOver: async (run: () => Promise<unknown>) => {
    f.linksKept += 1;
    return run();
  },
}));
vi.mock('@/onboarding/store/onboardingStore', () => ({
  useOnboarding: {
    getState: () => ({ erase: async () => (f.erased += 1) }),
    setState: (fn: (s: { welcomeRound: number }) => { welcomeRound: number }) => void (f.round = fn({ welcomeRound: f.round }).welcomeRound),
  },
}));

import { newRunOfBackMark, settleBackMark, useBackSettling, WELCOME_BACK_KEY } from '@/onboarding/welcomeBackMark';

const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');
const part = (text: string, from: string, to: string): string => text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from)));

beforeEach(() => {
  newRunOfBackMark();
  Object.assign(f, { meta: { [WELCOME_BACK_KEY]: 'x' }, metaFails: false, stored: { userId: 'u1' }, step: 'stay', busy: false, erased: 0, linksKept: 0, round: 0 });
});

describe('fault 1: the gym started a test member again while the app was closed on this page', () => {
  it('only the answer "erase" empties the phone; the scanned gym stays and the page starts new', async () => {
    f.step = 'erase';
    expect(await settleBackMark()).toBe(true);
    expect([f.erased, f.linksKept, f.round]).toEqual([1, 1, 1]);
  });
  it.each(['stay', 'forget'])('"%s" changes nothing', async (step) => {
    f.step = step;
    expect(await settleBackMark()).toBe(false);
    expect([f.erased, f.round]).toEqual([0, 0]);
  });
  it('no account on this phone, or a sign-in at work: nothing', async () => {
    f.step = 'erase';
    f.stored = null;
    expect(await settleBackMark()).toBe(false);
    f.stored = { userId: 'u1' };
    f.busy = true;
    newRunOfBackMark();
    expect(await settleBackMark()).toBe(false);
    expect(f.erased).toBe(0);
  });
  it('once in each run of the app, and the spinner ends with the answer', async () => {
    const first = settleBackMark();
    expect(useBackSettling.getState().settling).toBe(true);
    expect(await Promise.all([first, settleBackMark()])).toEqual([false, false]);
    f.step = 'erase';
    expect(await settleBackMark()).toBe(false);
    expect([f.erased, useBackSettling.getState().settling]).toEqual([0, false]);
  });
  it('the welcome asks before it draws the page, and is drawn anew by its round', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    expect(w.indexOf('if (mark && (await m.settleBackMark())) return;')).toBeLessThan(w.indexOf('if (mark) setBack(mark.back);'));
    expect(src('app/_layout.tsx')).toMatch(/<Fragment key=\{welcomeRound\}>\s*<WelcomeScreen \/>/);
  });
});

describe('fault 6: a save that fails never replaces the saved profile', () => {
  it('all three ends ask keepWelcomeBack before the setup questions', () => {
    const api = src('onboarding/gymFirstApi.ts');
    const found = part(api, 'async function onFound(', '\n}\n');
    expect(found.indexOf('keepWelcomeBack(')).toBeGreaterThan(0);
    expect(found.indexOf('keepWelcomeBack(')).toBeLessThan(found.indexOf('needsSteps: {'));
    const w = src('onboarding/components/WelcomeScreen.tsx');
    const end = part(w, 'const finishOnGymTab = async', '\n  };\n');
    expect(end).toContain('if (!(await keepWelcomeBack({ firstName: first, gymName, verified: false }))) stepsAfterJoin();');
    const straight = part(src('onboarding/phoneSignInApi.ts'), "going straight into the gym failed", 'finally');
    expect(straight.indexOf('keepWelcomeBack(')).toBeLessThan(straight.indexOf('return askSteps('));
  });
  it('the page says it, with one button, before every other view', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    expect(w.indexOf('{!started && saveFailed ? (')).toBeGreaterThan(0);
    expect(w.indexOf('{!started && saveFailed ? (')).toBeLessThan(w.indexOf("!started && view === 'phone' && phoneOn ? ("));
    expect(w).toContain('<SetupNotSaved onRetry={() => void saveSetupAgain()} busy={saving} />');
    const words = src('onboarding/accountWait.ts');
    for (const s of ['We could not save your setup', 'Nothing is lost. Try again.']) expect(words).toContain(s);
    expect(src('onboarding/components/AccountStuck.tsx')).toContain('testID="welcome-not-saved-retry"');
    expect(src('onboarding/components/AccountStuck.tsx')).toContain('testID="welcome-not-saved"');
  });
});

describe('faults 4 and 5: the found gym page', () => {
  it('its link says "Skip for now" on both pages of Welcome back, in all three places', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    expect(w.match(/onOtherWays=\{\(\) => joinLater\(''\)\}\s*otherWaysLabel=\{JOIN_VERIFIED_WORDS\.skipForNow\}/g)).toHaveLength(2);
    const q = src('onboarding/components/JoinQuiet.tsx');
    expect(q.match(/<TextLink label=\{otherWaysLabel\}/g)).toHaveLength(3);
    expect(q).toContain('otherWaysLabel = W.notYourGym');
  });
  it('a proof that is too old, or a refused join: the words go with the new page', () => {
    const api = src('onboarding/gymFirstApi.ts');
    expect(api).toContain('useGymFirst.setState({ ...START, backFind: { ...b, route: null }, error: GYM_FIRST_WORDS.verifyTooOld });');
    expect(api).toContain("useGymFirst.setState({ backFind: { ...b, route: { kind: 'verified', gym } }, error: words });");
    expect(src('onboarding/gymFirst.ts')).toContain("verifyTooOld: 'Too much time has passed. Verify your number with WhatsApp again.'");
  });
});

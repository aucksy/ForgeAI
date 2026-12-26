/**
 * Code-review fixes, 15 Dec 2026.
 * R-1059: the "is this number on another account?" check. Offline, a timeout or a server error used to count as
 * "not taken", so the join went on blind. Now a timeout or network error is tried once more; still no answer = no
 * join, and the screen shows its own "could not check" line with the button to try again. Only an old server
 * without the function still passes (accepted: 0164 is live).
 * R-1057: the sign-in screen's 15 s "We could not connect to MettleUp" count started before the 18+ tick check and
 * the Google/Apple account picker, so a slow pick showed it wrongly. Now it starts when the picker has returned.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { numberCheckFrom, numberCheckWithRetry, type NumberCheckTry } from '@/onboarding/numberTaken';

const h = vi.hoisted(() => ({
  account: { id: 'u1' } as unknown,
  answers: [] as ({ data: unknown; error: unknown } | 'throw')[],
  calls: 0,
  gone: false,
  looks: 0,
}));
vi.mock('@/store/accountStore', () => ({ useAccount: { getState: () => ({ account: h.account }) } }));
vi.mock('@/cloud/account', () => ({
  forgetDeadAccount: async () => {
    h.looks += 1;
    return h.gone;
  },
}));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    rpc: () => ({
      abortSignal: async () => {
        h.calls += 1;
        const a = h.answers.shift() ?? { data: null, error: { message: 'TypeError: Network request failed', code: '' } };
        if (a === 'throw') throw new Error('offline');
        return a;
      },
    }),
  }),
}));

const src = (rel: string): string => readFileSync(resolve(__dirname, '../../src', rel), 'utf8');
const NET = { data: null, error: { message: 'AbortError: The operation was aborted.', code: '' } };

describe('R-1059: no answer never means "not taken"', () => {
  it('offline, a timeout, a lapsed sign-in or a bad proof is "no answer"', () => {
    expect(numberCheckFrom(null, { code: '' })).toBe('no-answer');
    expect(numberCheckFrom(null, {})).toBe('no-answer');
    expect(numberCheckFrom({ error: 'SIGN_IN' }, null)).toBe('no-answer');
    expect(numberCheckFrom({ error: 'NO_SECRET' }, null)).toBe('no-answer');
    expect(numberCheckFrom({ ok: true }, null)).toBe('no-answer');
  });

  it('a real "not taken" answer still lets the join go on', () => {
    expect(numberCheckFrom({ ok: true, taken: false }, null)).toBe('free');
  });

  it('a timeout or network error is tried exactly once more', async () => {
    const tries: NumberCheckTry[] = [{ check: 'no-answer', transport: true }, { check: 'free', transport: false }];
    const once = vi.fn(async () => tries.shift() as NumberCheckTry);
    expect(await numberCheckWithRetry(once)).toBe('free');
    expect(once).toHaveBeenCalledTimes(2);
    const never = vi.fn(async (): Promise<NumberCheckTry> => ({ check: 'no-answer', transport: true }));
    expect(await numberCheckWithRetry(never)).toBe('no-answer');
    expect(never).toHaveBeenCalledTimes(2);
  });

  it('negative: a real reply (taken, free, or the server\'s own error) is never asked twice', async () => {
    for (const t of [
      { check: 'taken', transport: false },
      { check: 'free', transport: false },
      { check: 'no-answer', transport: false },
    ] as NumberCheckTry[]) {
      const once = vi.fn(async () => t);
      expect(await numberCheckWithRetry(once)).toBe(t.check);
      expect(once).toHaveBeenCalledTimes(1);
    }
  });

  describe('numberCheckNow against a stand-in server', () => {
    beforeEach(() => {
      h.account = { id: 'u1' };
      h.answers = [];
      h.calls = 0;
      h.gone = false;
      h.looks = 0;
    });
    const now = async (): Promise<string> => (await import('@/onboarding/numberTakenApi')).numberCheckNow('proof-1');

    it('timed out twice: "no answer" after exactly two asks', async () => {
      h.answers = [NET, NET];
      expect(await now()).toBe('no-answer');
      expect(h.calls).toBe(2);
    });
    it('offline (the call throws) twice: "no answer"', async () => {
      h.answers = ['throw', 'throw'];
      expect(await now()).toBe('no-answer');
      expect(h.calls).toBe(2);
    });
    it('timed out once, then a real answer: that answer wins', async () => {
      h.answers = [NET, { data: { ok: true, taken: true }, error: null }];
      expect(await now()).toBe('taken');
      h.calls = 0;
      h.answers = [NET, { data: { ok: true, taken: false }, error: null }];
      expect(await now()).toBe('free');
      expect(h.calls).toBe(2);
    });
    it('the server says SIGN_IN: "no answer", asked once only', async () => {
      h.answers = [{ data: { error: 'SIGN_IN' }, error: null }];
      expect(await now()).toBe('no-answer');
      expect(h.calls).toBe(1);
    });
    it('F475: no answer because the account of this phone was deleted: forgotten, so there is nothing to clash with', async () => {
      h.gone = true;
      h.answers = [{ data: { error: 'SIGN_IN' }, error: null }];
      expect(await now()).toBe('free');
      expect(h.looks).toBe(1);
    });
    it('negative: a taken number stays taken, and a real answer never looks for a deleted account', async () => {
      h.gone = true;
      h.answers = [{ data: { ok: true, taken: true }, error: null }];
      expect(await now()).toBe('taken');
      expect(h.looks).toBe(0);
    });
    it('accepted: an old server without the function lets the join go on', async () => {
      h.answers = [{ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }];
      expect(await now()).toBe('free');
      expect(h.calls).toBe(1);
    });
    it('negative: not signed in asks nothing (nothing to clash with)', async () => {
      h.account = null;
      expect(await now()).toBe('free');
      expect(h.calls).toBe(0);
    });
  });

  it('every caller stops on "no answer" before any search, join or claim, with the screen\'s own try-again line', () => {
    const g = src('onboarding/gymFirstApi.ts');
    const on = g.slice(g.indexOf('async function onProof(proof: string)'), g.indexOf('async function onProof(proof: string)') + 3000);
    const stop = on.indexOf("if (check === 'no-answer') {");
    expect(stop).toBeGreaterThan(-1);
    expect(stop).toBeLessThan(on.indexOf('await joinHeldNow()'));
    expect(on.slice(stop, on.indexOf('await joinHeldNow()'))).toContain('useGymFirst.setState({ ...START, error: GYM_FIRST_WORDS.verifyError });');
    expect(on.slice(stop, on.indexOf('await joinHeldNow()'))).toContain('takenAskedFor = null;');

    const back = g.slice(g.indexOf('async function onBackProof'), g.indexOf('async function backGo'));
    const bStop = back.indexOf("if (check === 'no-answer') {");
    expect(bStop).toBeGreaterThan(-1);
    expect(bStop).toBeLessThan(back.indexOf('findGyms(proof'));
    expect(back.slice(bStop, back.indexOf('findGyms(proof'))).toContain('return;');

    const f = src('app/find-gym.tsx');
    const fn = f.slice(f.indexOf('const search = useCallback('), f.indexOf('// R-1060 (D8)'));
    const fStop = fn.indexOf("if (check === 'no-answer') {");
    expect(fStop).toBeGreaterThan(-1);
    expect(fStop).toBeLessThan(fn.indexOf('await findGyms(proof, first)'));
    expect(fn.slice(fStop, fn.indexOf('await findGyms('))).toContain('setError(findProblemWords(await whyNoAnswer()));');
  });

  it('negative: no caller still treats the answer as a yes/no (a "no answer" string would read as taken)', () => {
    for (const rel of ['onboarding/gymFirstApi.ts', 'app/find-gym.tsx']) {
      expect(src(rel)).not.toMatch(/if \(await numberCheckNow\(/);
      expect(src(rel)).not.toContain('numberTakenNow');
    }
  });
});

describe('R-1057: the 15 s "could not connect" count starts after the account picker, both phones', () => {
  const sf = src('onboarding/components/SignFirst.tsx');
  const go = sf.slice(sf.indexOf('const go = async (way: Way)'), sf.indexOf('const signInAsOther'));

  it('the count is started only by the picker\'s return (passed into the sign-in), never at the tap', () => {
    expect(go).not.toContain('const timer = setTimeout');
    const start = go.indexOf('const startDownCount = (): void => {');
    expect(start).toBeGreaterThan(-1);
    expect(go).toContain('const answer = await ask(way, startDownCount);');
    // The only setTimeout in the tap handler sits inside startDownCount.
    expect(go.match(/setTimeout\(/g)?.length).toBe(1);
    expect(go.indexOf('setTimeout(')).toBeGreaterThan(start);
    expect(sf).toContain('signIn({ fromWelcome: true, way, onPicked })');
  });

  it('Google (Android and iPhone): the count starts after the picker returns, before the server call', () => {
    const a = src('cloud/account.ts');
    const fn = a.slice(a.indexOf('export async function signInWithGoogle(onPicked?: () => void)'));
    const picked = fn.indexOf('onPicked?.();');
    expect(picked).toBeGreaterThan(fn.indexOf('await GoogleSignin.signIn()'));
    expect(picked).toBeGreaterThan(fn.indexOf("=== 'cancelled') return null;"));
    expect(picked).toBeLessThan(fn.indexOf('signInWithIdToken'));
  });

  it('Apple (iPhone): the count starts after the sheet returns, before the server call', () => {
    const a = src('cloud/appleSignIn.ts');
    const fn = a.slice(a.indexOf('export async function signInWithApple(onPicked?: () => void)'));
    const picked = fn.indexOf('onPicked?.();');
    expect(picked).toBeGreaterThan(fn.indexOf('await Apple.signInAsync('));
    expect(picked).toBeLessThan(fn.indexOf('signInWithIdToken'));
  });

  it('negative: a closed picker never starts the count (onPicked sits after the cancel return)', () => {
    const a = src('cloud/account.ts');
    const fn = a.slice(a.indexOf('export async function signInWithGoogle('));
    expect(fn.indexOf('return null;')).toBeLessThan(fn.indexOf('onPicked?.();'));
    const s = src('store/accountStore.ts');
    expect(s).toContain('signInWithApple(opts.onPicked)');
    expect(s).toContain('signInWithGoogle(opts.onPicked)');
  });
});

/**
 * The join screens say the true thing (26 Dec 2026):
 * - F475: "No internet" only when the call reached no server; a slow or failing server has its own words, and the kind
 *   that the retry rules read does not change.
 * - K3: a person with no gym who refuses the camera reads about joining and can type the code.
 * - K5: the gym icon offer waits until she is back on a main tab.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ answers: [] as { data: unknown; error: unknown; status: number }[], connected: true }));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({ rpc: () => ({ abortSignal: async () => h.answers.shift() }) }),
}));

vi.mock('@react-native-community/netinfo', () => ({
  default: { fetch: async () => ({ isConnected: h.connected, isInternetReachable: h.connected }) },
}));

import { gotNoAnswer } from '@/onboarding/joinQuiet';
import { checkInErrorText } from '@/shop/checkIn';
import { checkProblemFrom, checkProblemWords, findProblemWords, scanToJoinWords } from '@/shop/findGym';
import { startCheck } from '@/shop/findGymApi';
import { cancelErrorText, iconOfferMayShow, joinErrorText, leaveCancelFailText, placeFailure, previewErrorText, refreshErrorText, switchReachWords, type GymError } from '@/shop/gym';
import { apiFindGyms, apiPhoneSignIn, apiPreview } from '@/shop/gymApi';

const read = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');
const lost = { data: null, error: { message: 'TypeError: Network request failed' }, status: 0 };
const stopped = { data: null, error: { message: 'AbortError: Aborted' }, status: 0 };
const serverSlow = { data: null, error: { message: 'canceling statement due to statement timeout', code: '57014' }, status: 500 };
const broken = { data: null, error: { message: 'something else', code: 'XX000' }, status: 500 };
const noFunction = { data: null, error: { message: 'Could not find the function', code: 'PGRST202' }, status: 404 };
const SLOW = 'MettleUp did not answer. Try again in a moment.';

beforeEach(() => {
  h.answers.length = 0;
});

describe('F475: the search for her gym', () => {
  const problem = async (a: typeof lost): Promise<string> => {
    h.answers.push(a);
    const r = await apiFindGyms('p', 'Asha');
    return r.ok ? 'ok' : r.problem;
  };
  it('no server reached: OFFLINE; too slow, or stopped by the server: SLOW; another error: OTHER', async () => {
    expect(await problem(lost)).toBe('OFFLINE');
    expect(await problem(stopped)).toBe('SLOW');
    expect(await problem(serverSlow)).toBe('SLOW');
    expect(await problem(broken)).toBe('OTHER');
  });
  it('the words', () => {
    expect(findProblemWords('SLOW')).toBe(SLOW);
    expect(checkProblemWords('SLOW')).toBe(SLOW);
    expect(findProblemWords('OFFLINE')).toBe('No internet. Connect and try again.');
    expect(checkProblemWords('OFFLINE')).toBe('No internet. Connect and try again.');
  });
  it('phone sign-in: OFFLINE only when no server was reached, also through the older search', async () => {
    const signIn = async (...a: (typeof lost)[]): Promise<string> => {
      h.answers.push(...a);
      const r = await apiPhoneSignIn('p', 'Asha');
      return r.ok ? 'ok' : r.problem;
    };
    expect(await signIn(lost)).toBe('OFFLINE');
    expect(await signIn(stopped)).toBe('SLOW');
    expect(await signIn(serverSlow)).toBe('SLOW');
    expect(await signIn(noFunction, lost)).toBe('OFFLINE');
    expect(await signIn(noFunction, stopped)).toBe('SLOW');
  });
  it('the start of the verify: a 503 that says TRY_AGAIN is not "not open yet"', () => {
    expect(checkProblemFrom(503, { error: 'TRY_AGAIN' })).toBe('TRY_AGAIN');
    expect(checkProblemFrom(503, { error: 'NOT_AVAILABLE' })).toBe('NOT_AVAILABLE');
    // R-1145: a 503 with no word of ours is a server in trouble, so it is "did not answer" too.
    expect(checkProblemFrom(503, null)).toBe('SLOW');
  });
});

describe('F475: the gym screens', () => {
  const preview = async (a: typeof lost): Promise<GymError> => {
    h.answers.push(a);
    const r = await apiPreview('ABC123');
    if (r.ok) throw new Error('expected a failure');
    return r.error;
  };
  it('a server that answered with an error never reads "No internet"; the retry still sees no answer', async () => {
    const e = await preview(serverSlow);
    expect(e.kind).toBe('offline');
    expect(gotNoAnswer(e.kind)).toBe(true);
    expect(previewErrorText(e)).toBe("The gym didn't answer. Try again in a moment.");
    const all = [previewErrorText(e), joinErrorText(e), refreshErrorText(e, false), cancelErrorText(e), leaveCancelFailText(e, 'leave', 1), placeFailure(e, [], []).message, switchReachWords({ ok: false, error: e }, 'Old Gym', 'RAMS')];
    for (const w of all) expect(w).not.toMatch(/internet|online/i);
  });
  it('negative: with no signal the words stay', async () => {
    const e = await preview(lost);
    expect(e).toEqual({ kind: 'offline' });
    expect(previewErrorText(e)).toBe("No internet. Try again when you're online.");
    expect(joinErrorText(e)).toBe("No internet. Try again when you're online.");
  });
});

describe('K3: the scanner with the camera refused', () => {
  it('no gym: words about joining and the code, never check-in', () => {
    const w = scanToJoinWords(false)!;
    for (const line of [w.asking, w.refused, w.camOff]) {
      expect(line).toMatch(/QR code/);
      expect(line).toMatch(/join/);
      expect(line).toMatch(/type your gym’s code/);
      expect(line).not.toMatch(/check/i);
    }
    expect(w.camOff).toMatch(/Settings/);
  });
  it('negative: in a gym the check-in words stay', () => {
    expect(scanToJoinWords(true)).toBeNull();
  });
  it('[source-text check] the refused card has the second button, and only the join scanner passes it', () => {
    const panel = read('shop/PosterScanner.tsx');
    const refused = panel.slice(panel.indexOf("if (view !== 'live' && permission)"), panel.indexOf('<CameraView'));
    expect(refused).toContain('{noCameraAction ? <GhostButton label={noCameraAction.label} onPress={noCameraAction.onPress} testID="poster-scanner-type-code" /> : null}');
    const screen = read('shop/ScanPosterScreen.tsx');
    expect(screen).toContain('scanToJoinWords(inGym) ??');
    expect(screen).toContain('noCameraAction={noCamera.typeCode ? {');
  });
});

describe('F475: check-in and the start of the WhatsApp check', () => {
  it('check-in: a server that answered slowly is not "Your phone is offline"', () => {
    expect(checkInErrorText({ kind: 'offline' } as GymError)).toContain('Your phone is offline.');
    expect(checkInErrorText({ kind: 'offline', answered: true } as GymError)).toBe('We could not reach the gym. Wait a moment, then tap Check in.');
  });
  it('the check start: our own 15 seconds are SLOW; no server at all is OFFLINE only when the phone has no internet', async () => {
    const real = { fetch: globalThis.fetch, setTimeout: globalThis.setTimeout };
    try {
      globalThis.fetch = (async () => {
        throw new TypeError('Network request failed');
      }) as typeof fetch;
      expect(await startCheck('9876500101')).toEqual({ ok: false, problem: 'SLOW' }); // R-1145: the phone has internet
      h.connected = false;
      expect(await startCheck('9876500101')).toEqual({ ok: false, problem: 'OFFLINE' });
      h.connected = true;
      // The 15 s timer fires at once; the call then ends the way an aborted fetch does.
      globalThis.setTimeout = ((run: () => void) => (run(), 0)) as unknown as typeof setTimeout;
      globalThis.fetch = (async (_u: unknown, init?: RequestInit) => {
        throw new Error(init?.signal?.aborted ? 'Aborted' : 'not aborted');
      }) as typeof fetch;
      expect(await startCheck('9876500101')).toEqual({ ok: false, problem: 'SLOW' });
    } finally {
      h.connected = true;
      globalThis.fetch = real.fetch;
      globalThis.setTimeout = real.setTimeout;
    }
  });
});

describe('K5: the gym icon offer waits for a main tab', () => {
  it('never over the workout summary or another open page; yes on every tab', () => {
    expect(iconOfferMayShow(['session', 'finish'])).toBe(false);
    expect(iconOfferMayShow(['session', '[id]'])).toBe(false);
    expect(iconOfferMayShow([])).toBe(false);
    expect(iconOfferMayShow(['(tabs)', 'workout'])).toBe(true);
    expect(iconOfferMayShow(['(tabs)', 'shop'])).toBe(true);
  });
  it('[source-text check] the link is still saved on every page, and the page change makes it look again', () => {
    const s = read('shop/GymIconOffer.tsx');
    expect(s).toMatch(/const seen = await linkSeenAt\(linkCode\);\s*if \(!onTabs\) return;/);
    expect(s).toContain('}, [linkCode, workoutsDone, toFront, onTabs]);');
    expect(s).toContain('}, [queued, opening, onTabs]);');
  });
});

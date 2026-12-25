/**
 * R-1145: "Find my gym" and the sign-in with a number say "No internet" only when the phone has none. The real calls
 * run; only the gym server's client, the web call and the phone's own connection state are made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  fns: [] as string[],
  answers: [] as { data: unknown; error: unknown; status: number }[],
  connected: true,
  web: null as { status: number; body: unknown } | null,
}));

vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    rpc: (fn: string) => ({
      abortSignal: async () => {
        h.fns.push(fn);
        return h.answers.shift();
      },
    }),
  }),
}));
vi.mock('@react-native-community/netinfo', () => ({ default: { fetch: async () => ({ isConnected: h.connected }) } }));
vi.mock('@/lib/fetchTimeout', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  fetchWithTimeout: async () => {
    if (!h.web) throw new Error('Network request failed');
    return new Response(JSON.stringify(h.web.body), { status: h.web.status });
  },
}));

import { startCheck } from '@/shop/findGymApi';
import { apiFindGyms, apiPhoneSignIn } from '@/shop/gymApi';

const lost = { data: null, error: { message: 'TypeError: Network request failed' }, status: 0 };
const slow = { data: null, error: { message: 'AbortError: The operation was aborted' }, status: 0 };
const serverSlow = { data: null, error: { message: 'canceling statement due to statement timeout' }, status: 500 };
const noSuchFunction = { data: null, error: { code: 'PGRST202', message: 'no function' }, status: 404 };

beforeEach(() => {
  h.fns.length = 0;
  h.answers.length = 0;
  h.connected = true;
  h.web = null;
});

describe('the start of the check', () => {
  it('no answer: the phone says if it has internet', async () => {
    expect(await startCheck('9876543210')).toEqual({ ok: false, problem: 'NO_ANSWER' });
    h.connected = false;
    expect(await startCheck('9876543210')).toEqual({ ok: false, problem: 'OFFLINE' });
  });

  it('a fault of our server is "no answer"; its own refusals stay', async () => {
    h.web = { status: 503, body: {} };
    expect(await startCheck('9876543210')).toEqual({ ok: false, problem: 'NO_ANSWER' });
    h.web = { status: 429, body: { error: 'TOO_MANY' } };
    expect(await startCheck('9876543210')).toEqual({ ok: false, problem: 'TOO_MANY' });
  });
});

describe('the search on the gym server', () => {
  it('Find my gym: no server reached, no answer in time, a slow server', async () => {
    h.answers.push(lost, slow, serverSlow);
    expect(await apiFindGyms('proof', 'Asha')).toEqual({ ok: false, problem: 'OFFLINE' });
    expect(await apiFindGyms('proof', 'Asha')).toEqual({ ok: false, problem: 'NO_ANSWER' });
    expect(await apiFindGyms('proof', 'Asha')).toEqual({ ok: false, problem: 'NO_ANSWER' });
  });

  it('the sign-in with a number: the same', async () => {
    h.answers.push(lost, slow, { data: null, error: { message: 'NEW_WORD' }, status: 400 });
    expect(await apiPhoneSignIn('proof', 'Asha')).toEqual({ ok: false, problem: 'OFFLINE' });
    expect(await apiPhoneSignIn('proof', 'Asha')).toEqual({ ok: false, problem: 'NO_ANSWER' });
    expect(await apiPhoneSignIn('proof', 'Asha')).toEqual({ ok: false, problem: 'OTHER' });
  });

  it('an older gym server: the old search that gets no answer in time is "no answer" too', async () => {
    h.answers.push(noSuchFunction, slow, noSuchFunction, lost);
    expect(await apiPhoneSignIn('proof', 'Asha')).toEqual({ ok: false, problem: 'NO_ANSWER' });
    expect(await apiPhoneSignIn('proof', 'Asha')).toEqual({ ok: false, problem: 'OFFLINE' });
    expect(h.fns).toEqual(['phone_sign_in_find', 'member_find_gyms', 'phone_sign_in_find', 'member_find_gyms']);
  });
});

/**
 * R-1302: a sign-in that could not be renewed before the cloud copy goes. Our server answered with an error = a fault of
 * our server; no answer at all = the internet. The error is the real one of the server library. Nothing is sent here.
 */
import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ error: null as Error | null, sent: 0 }));
vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    auth: { getSession: async () => ({ data: { session: null }, error: h.error }) },
    rpc: () => {
      h.sent += 1;
      throw new Error('nothing may be sent without the sign-in');
    },
  }),
}));

import { apiCopyPut } from '@/cloud/copyApi';

beforeEach(() => {
  h.sent = 0;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('the sign-in could not be renewed', () => {
  it('our server answered with an error: a fault of our server', async () => {
    h.error = new AuthRetryableFetchError('Service Unavailable', 503);
    expect(await apiCopyPut([])).toEqual({ ok: false, failure: 'server' });
    expect(h.sent).toBe(0);
  });

  it('no answer came: the internet', async () => {
    h.error = new AuthRetryableFetchError('Network request failed', 0);
    expect(await apiCopyPut([])).toEqual({ ok: false, failure: 'offline' });
    expect(h.sent).toBe(0);
  });
});

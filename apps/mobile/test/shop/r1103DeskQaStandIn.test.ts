/**
 * R-1103 (1b lab proof, 19 Dec 2026): the cloud phone has no real WhatsApp proof, so the server answers "Ask the desk
 * to add me" with NO_PROOF and no phone test reaches "Request sent to {gym}". A QA-build-only stand-in
 * (mettleup://qa-plan?desk=sent, set through the same gate as setQaMembership) answers a made-up "sent" and keeps the
 * desk read "waiting". Off (and in any build that is not a QA build) the real server calls are made.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  calls: [] as string[],
  answers: [] as { data: unknown; error: unknown; status: number }[],
}));

vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    rpc: (fn: string) => ({
      abortSignal: async () => {
        h.calls.push(fn);
        return h.answers.shift() ?? { data: null, error: { message: 'Failed to fetch' }, status: 0 };
      },
    }),
  }),
}));

import { apiAskDesk, apiDeskRead } from '@/shop/gymApi';
import { setQaDesk } from '@/shop/membershipQa';

const ok = (data: unknown) => ({ data, error: null, status: 200 });

beforeEach(() => {
  h.calls.length = 0;
  h.answers.length = 0;
  setQaDesk({ desk: 'off' }, true);
});

describe('R-1103: the QA desk stand-in', () => {
  it('on in a QA build: "sent" (not linked) with no server call, and the read says waiting', async () => {
    setQaDesk({ desk: 'sent' }, true);
    expect(await apiAskDesk('key-a')).toEqual({ ok: true, linked: false });
    expect(await apiDeskRead('key-a')).toBe('waiting');
    expect(h.calls).toEqual([]);
  });

  it('off: the real member_ask_desk call is made and its answer read (NO_PROOF on the cloud phone)', async () => {
    h.answers.push(ok({ error: 'NO_PROOF' }));
    expect(await apiAskDesk('key-a')).toEqual({ ok: false, problem: 'NO_PROOF' });
    expect(h.calls).toEqual(['member_ask_desk']);
  });

  it('negative: a build that is not a QA build never turns it on (Preview and store builds)', async () => {
    setQaDesk({ desk: 'sent' }, false);
    h.answers.push(ok({ error: 'NO_PROOF' }));
    expect(await apiAskDesk('key-a')).toEqual({ ok: false, problem: 'NO_PROOF' });
    h.answers.push(ok(false));
    await apiDeskRead('key-a');
    expect(h.calls[0]).toBe('member_ask_desk');
    expect(h.calls[1]).toBe('member_relink');
  });

  it('desk=off turns it off again', async () => {
    setQaDesk({ desk: 'sent' }, true);
    setQaDesk({ desk: 'off' }, true);
    h.answers.push(ok({ error: 'NO_PROOF' }));
    expect(await apiAskDesk('key-a')).toEqual({ ok: false, problem: 'NO_PROOF' });
    expect(h.calls).toEqual(['member_ask_desk']);
  });
});

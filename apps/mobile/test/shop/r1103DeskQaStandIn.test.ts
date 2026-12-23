/**
 * R-1103 (1b lab proof, 19 Dec 2026): the cloud phone has no real WhatsApp proof, so the server answers "Ask the desk
 * to add me" with NO_PROOF and no phone test reaches "Request sent to {gym}". A QA-build-only stand-in
 * (mettleup://qa-plan?desk=sent, set through the same gate as setQaMembership) answers a made-up "sent" and keeps the
 * desk read "waiting". Off (and in any build that is not a QA build) the real server calls are made.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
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

describe('R-1103 round 2 (run 50458427235): the link read on the welcome sets the stand-in too', () => {
  // The desk flow opens mettleup://qa-plan?...&desk=sent while the welcome shows; gymFirstApi.applyQaFindLink reads it
  // there (not app/qa-plan.tsx), so desk=sent was dropped and the live server answered NO_PROOF ("verification has
  // expired"). Same gate as qa-plan.tsx: only when applyQaPlan says this is a 'memberPlan' QA build.
  const api = readFileSync(path.resolve(__dirname, '../../src/onboarding/gymFirstApi.ts'), 'utf8');
  const fn = api.slice(api.indexOf('export function applyQaFindLink'), api.indexOf('export function applyQaFindLink') + 1500);
  it('applyQaFindLink passes desk=... on with the QA-build answer of applyQaPlan', () => {
    expect(fn).toContain('const planBuild = applyQaPlan(p);');
    expect(fn).toContain('if (p.desk || p.deskNext) setQaDesk(p, planBuild);');
    // negative: the link reader stops before anything at all in a build that is not a QA build
    expect(fn).toContain('!isQaJoinProofBuild()) return false;');
  });
});

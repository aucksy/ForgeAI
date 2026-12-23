/**
 * 1b desk-adds-missing-member (design E1, E7, E8; tasks 2.1): "Ask the desk to add me" (member_ask_desk, 0167) and the
 * fresh read behind "Try again" (member_relink, then member_membership). F400: the desk sold her first plan, which
 * links her and deletes her pending number, so the relink alone said "not linked" and Try again did nothing. The read
 * now asks the membership too. Each server answer and offline are read here, with a faked server.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  calls: [] as { fn: string; args: Record<string, unknown> }[],
  answers: [] as { data: unknown; error: unknown; status: number }[],
}));

vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    rpc: (fn: string, args: Record<string, unknown>) => ({
      abortSignal: async () => {
        h.calls.push({ fn, args });
        return h.answers.shift() ?? { data: null, error: { message: 'Failed to fetch' }, status: 0 };
      },
    }),
  }),
}));

import { apiAskDesk, apiDeskRead, apiRemoveDeskPhoto, apiSendDeskPhoto } from '@/shop/gymApi';
import { membershipFromRow, membershipToRow } from '@/shop/membership';

const ok = (data: unknown) => ({ data, error: null, status: 200 });
const lost = { data: null, error: { message: 'Failed to fetch' }, status: 0 };
const broken = { data: null, error: { message: 'something else', code: 'XX000' }, status: 500 };
const PLAN = {
  ok: true,
  gymName: 'Crispy Curves',
  memberName: 'Sita',
  day: '2026-12-18',
  current: { planName: 'Monthly', startsOn: '2026-12-18', endsOn: '2027-01-17' },
  next: null,
  lastEndedOn: null,
  visitsThisMonth: 0,
};

beforeEach(() => {
  h.calls.length = 0;
  h.answers.length = 0;
});

describe('apiAskDesk: each answer of member_ask_desk', () => {
  it('sent: one request, not linked; the call carries only the member key', async () => {
    h.answers.push(ok({ ok: true, linked: false, sent: true, gymName: 'Crispy Curves' }));
    expect(await apiAskDesk('key-a')).toEqual({ ok: true, linked: false });
    expect(h.calls).toEqual([{ fn: 'member_ask_desk', args: { p_key: 'key-a' } }]);
  });
  it('the list has her number now: linked (the found path)', async () => {
    h.answers.push(ok({ ok: true, linked: true }));
    expect(await apiAskDesk('key-a')).toEqual({ ok: true, linked: true });
  });
  it('her "Joined online" request is still open: nothing new sent, joinWaiting', async () => {
    h.answers.push(ok({ ok: true, linked: false, sent: true, joinWaiting: true }));
    expect(await apiAskDesk('key-a')).toEqual({ ok: true, linked: false, joinWaiting: true });
  });
  it('R-1135: a server with the photo step says if the request has a photo, and the time of the first ask', async () => {
    h.answers.push(ok({ ok: true, linked: false, sent: true, photo: false, askedAt: 1766040000000 }));
    expect(await apiAskDesk('key-a')).toEqual({ ok: true, linked: false, photo: false, askedAt: 1766040000000 });
  });
  it('each refusal is told apart', async () => {
    for (const e of ['NO_PROOF', 'GYM_CLOSED', 'TOO_MANY', 'DECLINED'] as const) {
      h.answers.push(ok({ error: e }));
      expect(await apiAskDesk('key-a')).toEqual({ ok: false, problem: e });
    }
  });
  it('offline: OFFLINE, never a guess', async () => {
    h.answers.push(lost);
    expect(await apiAskDesk('key-a')).toEqual({ ok: false, problem: 'OFFLINE' });
  });
  it('negative: NO_GYM, a server error or an unreadable answer is OTHER (never "sent")', async () => {
    h.answers.push(ok({ error: 'NO_GYM' }), broken, ok({ ok: true }), ok(null));
    for (let i = 0; i < 4; i++) expect(await apiAskDesk('key-a')).toEqual({ ok: false, problem: 'OTHER' });
  });
});

describe('apiDeskRead: relink, then membership (F400)', () => {
  it("the owner's case F400: relink says not linked (the plan sale used the pending number), membership says in -> in", async () => {
    h.answers.push(ok({ ok: true, linked: false }), ok(PLAN));
    expect(await apiDeskRead('key-a')).toBe('in');
    expect(h.calls.map((c) => c.fn)).toEqual(['member_relink', 'member_membership']);
  });
  it('the desk added her number: relink links her -> in, no second read', async () => {
    h.answers.push(ok({ ok: true, linked: true }));
    expect(await apiDeskRead('key-a')).toBe('in');
    expect(h.calls.map((c) => c.fn)).toEqual(['member_relink']);
  });
  it('her request waits -> waiting', async () => {
    h.answers.push(ok({ ok: true, linked: false }), ok({ error: 'NOT_ON_ROSTER', gymName: 'Crispy Curves', deskAsk: { at: 1766040000000 } }));
    expect(await apiDeskRead('key-a')).toBe('waiting');
  });
  it('her "Joined online" request waits -> waiting (never a second request, review P7)', async () => {
    h.answers.push(ok({ ok: true, linked: false }), ok({ error: 'NOT_ON_ROSTER', gymName: 'Crispy Curves', joinWaiting: { planName: 'Monthly' } }));
    expect(await apiDeskRead('key-a')).toBe('waiting');
  });
  it('the desk closed it as not a member -> declined', async () => {
    h.answers.push(ok({ ok: true, linked: false }), ok({ error: 'NOT_ON_ROSTER', gymName: 'Crispy Curves', deskAskDeclined: true, deskPhone: '+919820012345', deskWhatsApp: true }));
    expect(await apiDeskRead('key-a')).toBe('declined');
  });
  it('no request (closed, 30 days passed, an old WhatsApp mark) -> notSent', async () => {
    h.answers.push(ok({ ok: true, linked: false }), ok({ error: 'NOT_ON_ROSTER', gymName: 'Crispy Curves' }));
    expect(await apiDeskRead('key-a')).toBe('notSent');
    h.answers.push(ok({ ok: true, linked: false }), ok({ error: 'NO_PHONE', gymName: 'Crispy Curves' }));
    expect(await apiDeskRead('key-a')).toBe('notSent');
  });
  it('offline at the relink -> offline, no membership read', async () => {
    h.answers.push(lost);
    expect(await apiDeskRead('key-a')).toBe('offline');
    expect(h.calls.map((c) => c.fn)).toEqual(['member_relink']);
  });
  it('offline at the membership read -> offline', async () => {
    h.answers.push(ok({ ok: true, linked: false }), lost);
    expect(await apiDeskRead('key-a')).toBe('offline');
  });
  it('negative: a membership answer that cannot be read is never "notSent" (no new "Ask" offered on a guess)', async () => {
    h.answers.push(ok({ ok: true, linked: false }), broken);
    expect(await apiDeskRead('key-a')).toBe('offline');
  });
});

describe('R-1135: the photo of her face goes with her request', () => {
  it('send: her key and the picture, one call; remove: her key only', async () => {
    h.answers.push(ok({ ok: true, photo: true }), ok({ ok: true, removed: true }));
    expect(await apiSendDeskPhoto('key-a', '/9j/abc')).toEqual({ ok: true, photo: true });
    expect(await apiRemoveDeskPhoto('key-a')).toEqual({ ok: true, photo: false });
    expect(h.calls).toEqual([
      { fn: 'member_desk_photo', args: { p_key: 'key-a', p_photo: '/9j/abc' } },
      { fn: 'member_desk_photo_remove', args: { p_key: 'key-a' } },
    ]);
  });
  it('a refusal keeps its own code; no internet, a server without the function and a broken answer are told apart', async () => {
    h.answers.push(ok({ error: 'JOINED' }), lost, { data: null, error: { message: 'no function', code: 'PGRST202' }, status: 404 }, broken, ok({ ok: true }));
    expect(await apiSendDeskPhoto('key-a', '/9j/abc')).toEqual({ ok: false, problem: 'JOINED' });
    expect(await apiSendDeskPhoto('key-a', '/9j/abc')).toEqual({ ok: false, problem: 'OFFLINE' });
    expect(await apiSendDeskPhoto('key-a', '/9j/abc')).toEqual({ ok: false, problem: 'NO_SERVER' });
    expect(await apiSendDeskPhoto('key-a', '/9j/abc')).toEqual({ ok: false, problem: 'OTHER' });
    expect(await apiSendDeskPhoto('key-a', '/9j/abc')).toEqual({ ok: false, problem: 'OTHER' });
  });
  it('negative: a failed send never writes the picture or her key in the log', async () => {
    const seen: unknown[] = [];
    const before = console.warn;
    console.warn = (...a: unknown[]) => void seen.push(...a);
    h.answers.push(lost);
    try {
      await apiSendDeskPhoto('key-secret', '/9j/PICTURE');
    } finally {
      console.warn = before;
    }
    expect(seen.length).toBeGreaterThan(0);
    expect(JSON.stringify(seen)).not.toMatch(/PICTURE|key-secret/);
  });
});

describe('the membership answer keeps the desk request (kept copy reads back the same)', () => {
  it('R-1135: photo true or false is kept too; anything else is left out', () => {
    for (const photo of [true, false]) {
      const a = membershipFromRow({ error: 'NOT_ON_ROSTER', gymName: 'G', deskAsk: { at: 5, photo } })!;
      expect(a).toEqual({ ok: false, problem: 'NOT_ON_ROSTER', gymName: 'G', deskAsk: { at: 5, photo } });
      expect(membershipFromRow(membershipToRow(a))).toEqual(a);
    }
    expect(membershipFromRow({ error: 'NOT_ON_ROSTER', gymName: 'G', deskAsk: { at: 5, photo: null } })).toEqual({ ok: false, problem: 'NOT_ON_ROSTER', gymName: 'G', deskAsk: { at: 5 } });
  });
  it('deskAsk and deskAskDeclined survive membershipToRow -> membershipFromRow', () => {
    const waiting = membershipFromRow({ error: 'NOT_ON_ROSTER', gymName: 'Crispy Curves', deskAsk: { at: 1766040000000 } })!;
    expect(waiting).toEqual({ ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Crispy Curves', deskAsk: { at: 1766040000000 } });
    expect(membershipFromRow(membershipToRow(waiting))).toEqual(waiting);
    const declined = membershipFromRow({ error: 'NOT_ON_ROSTER', gymName: 'Crispy Curves', deskAskDeclined: true, deskPhone: '+919820012345', deskWhatsApp: true })!;
    expect(declined).toEqual({ ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Crispy Curves', deskAskDeclined: true, desk: { phone: '+919820012345', whatsApp: true } });
    expect(membershipFromRow(membershipToRow(declined))).toEqual(declined);
  });
  it('negative: deskAsk on another problem is ignored', () => {
    expect(membershipFromRow({ error: 'NO_PHONE', gymName: 'G', deskAsk: { at: 1 } })).toEqual({ ok: false, problem: 'NO_PHONE', gymName: 'G' });
  });
});

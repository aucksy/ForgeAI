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

import { apiAskDesk, apiClaimPhone, apiDeskRead, apiNotOnList, apiRelink, apiRelinkRead } from '@/shop/gymApi';
import { classifyRpcError } from '@/shop/gym';
import { membershipFromRow, membershipToRow } from '@/shop/membership';

const ok = (data: unknown) => ({ data, error: null, status: 200 });
const lost = { data: null, error: { message: 'Failed to fetch' }, status: 0 };
/** The gym removed this member: the server no longer knows the key of this phone. */
const removed = { data: null, error: { message: 'BAD_KEY', code: 'P0001' }, status: 400 };
/** The server's own limit: its text holds "timeout", and classifyRpcError says 'offline' for it (many screens use that). */
const statementTimeout = { data: null, error: { message: 'canceling statement due to statement timeout', code: '57014' }, status: 500 };
/** The app's own limit: the call was stopped. */
const stopped = { data: null, error: { message: 'AbortError: Aborted' }, status: 0 };
const noFunction = { data: null, error: { message: 'Could not find the function', code: 'PGRST202' }, status: 404 };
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

describe('apiClaimPhone: the join is gone (F475)', () => {
  it('the gym does not know this phone any more: GONE', async () => {
    h.answers.push(removed);
    expect(await apiClaimPhone('key-a', 'proof-a')).toEqual({ ok: false, problem: 'GONE' });
  });
  it('negative: no signal, a slow gym, a missing function and any other error are never GONE', async () => {
    for (const a of [lost, statementTimeout, stopped]) {
      h.answers.push(a);
      expect(await apiClaimPhone('key-a', 'proof-a')).toEqual({ ok: false, problem: 'OFFLINE' });
    }
    for (const a of [noFunction, broken, ok(null)]) {
      h.answers.push(a);
      expect(await apiClaimPhone('key-a', 'proof-a')).toEqual({ ok: false, problem: 'OTHER' });
    }
    // R-1140: a refusal word that this app does not know is UNKNOWN (never tried again), and still not GONE.
    h.answers.push(ok({ error: 'BAD_KEY' }));
    expect(await apiClaimPhone('key-a', 'proof-a')).toEqual({ ok: false, problem: 'UNKNOWN' });
  });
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
  it('join-one-journey F475: the gym removed the join -> GONE', async () => {
    h.answers.push(removed);
    expect(await apiAskDesk('key-a')).toEqual({ ok: false, problem: 'GONE' });
  });
  it('join-one-journey F475: a slow server is not "offline"', async () => {
    h.answers.push(statementTimeout, stopped);
    for (let i = 0; i < 2; i++) expect(await apiAskDesk('key-a')).toEqual({ ok: false, problem: 'NO_ANSWER' });
  });
  it('negative: NO_GYM, a server error or an unreadable answer is OTHER (never "sent")', async () => {
    h.answers.push(ok({ error: 'NO_GYM' }), broken, ok({ ok: true }), ok(null));
    for (let i = 0; i < 4; i++) expect(await apiAskDesk('key-a')).toEqual({ ok: false, problem: 'OTHER' });
  });
});

describe('R-1341: apiNotOnList says the true reason', () => {
  const ask = (): Promise<unknown> => apiNotOnList('key-a', 'proof-a', true);
  it('no server was reached: OFFLINE', async () => {
    h.answers.push(lost);
    expect(await ask()).toEqual({ ok: false, problem: 'OFFLINE' });
  });
  it('a slow server is never "offline": NO_ANSWER', async () => {
    h.answers.push(statementTimeout, stopped);
    for (let i = 0; i < 2; i++) expect(await ask()).toEqual({ ok: false, problem: 'NO_ANSWER' });
  });
  it('the gym removed this join: GONE', async () => {
    h.answers.push(removed);
    expect(await ask()).toEqual({ ok: false, problem: 'GONE' });
  });
  it('the refusals stay, and each other fault is OTHER', async () => {
    h.answers.push(ok({ error: 'CLAIMABLE' }), ok({ error: 'BAD_PROOF' }), broken, ok(null));
    for (const problem of ['CLAIMABLE', 'BAD_PROOF', 'OTHER', 'OTHER']) expect(await ask()).toEqual({ ok: false, problem });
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
  it('negative: a membership answer that cannot be read is never "notSent" (no new "Ask" offered on a guess), and never "offline"', async () => {
    h.answers.push(ok({ ok: true, linked: false }), broken, ok({ ok: true, linked: false }), ok('?'));
    for (let i = 0; i < 2; i++) expect(await apiDeskRead('key-a')).toBe('noAnswer');
  });
  it("the owner's case F475: the gym removed the join: gone, with one call", async () => {
    h.answers.push(removed);
    expect(await apiDeskRead('key-a')).toBe('gone');
    expect(h.calls.map((c) => c.fn)).toEqual(['member_relink']);
  });
  it('the join is gone at the membership read -> gone', async () => {
    h.answers.push(ok({ ok: true, linked: false }), removed);
    expect(await apiDeskRead('key-a')).toBe('gone');
  });
  it('a server error, also "statement timeout": noAnswer, never "offline"', async () => {
    h.answers.push(broken, broken, statementTimeout, statementTimeout);
    for (let i = 0; i < 2; i++) expect(await apiDeskRead('key-a')).toBe('noAnswer');
    expect(h.calls.map((c) => c.fn)).toEqual(['member_relink', 'member_membership', 'member_relink', 'member_membership']);
  });
  it('a relink error that is not a time limit: the membership still answers, as now', async () => {
    h.answers.push(broken, ok(PLAN));
    expect(await apiDeskRead('key-a')).toBe('in');
  });
  it("the app's own time limit: noAnswer, with no second call", async () => {
    h.answers.push(stopped);
    expect(await apiDeskRead('key-a')).toBe('noAnswer');
    expect(h.calls).toHaveLength(1);
  });
});

describe('apiRelinkRead: the relink alone, with the true reason (under 18)', () => {
  it('each answer', async () => {
    h.answers.push(ok({ ok: true, linked: true }), ok({ ok: true, linked: false }), lost, stopped, statementTimeout, broken, removed, noFunction);
    const got: string[] = [];
    for (let i = 0; i < 8; i++) got.push(await apiRelinkRead('key-a'));
    expect(got).toEqual(['linked', 'notLinked', 'offline', 'noAnswer', 'noAnswer', 'noAnswer', 'gone', 'notLinked']);
  });
  it('still works: apiRelink says yes only for a linked number', async () => {
    h.answers.push(ok({ ok: true, linked: true }), ok({ ok: true, linked: false }), lost, removed);
    const got: boolean[] = [];
    for (let i = 0; i < 4; i++) got.push(await apiRelink('key-a'));
    expect(got).toEqual([true, false, false, false]);
  });
});

describe('still works: other gym screens keep their words (classifyRpcError)', () => {
  it('a server error whose text holds "timeout" is still kind offline there', () => {
    expect(classifyRpcError(statementTimeout.error, 500)).toEqual({ kind: 'offline' });
    expect(classifyRpcError(removed.error, 400)).toEqual({ kind: 'BAD_KEY' });
  });
});

describe('the membership answer keeps the desk request (kept copy reads back the same)', () => {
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

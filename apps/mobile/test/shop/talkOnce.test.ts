/**
 * R-946: a message to the gym sent again after a lost answer (or a second tap) carries the same once id, so the
 * server (0142) saves it once; after it goes through, the same words are a new message. A server without 0142
 * (PGRST202) gets the call again without the id.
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
        return h.answers.shift() ?? { data: null, error: { message: 'lost', code: '' }, status: 0 };
      },
    }),
  }),
}));

import { apiTalkSend, apiTalkSendTo } from '@/shop/gymApi';

const thread = { id: 't1', kind: 'question', createdAt: 1765274400000, messages: [{ id: 'm1', text: 'hello', at: 1765274400000 }] };
const ok = { data: { ok: true, thread }, error: null, status: 200 };
const lost = { data: null, error: { message: 'Failed to fetch' }, status: 0 };
const ID = /^[A-Za-z0-9]{16}-[0-9a-f]{8}$/;

beforeEach(() => {
  h.calls.length = 0;
  h.answers.length = 0;
});

describe('R-946 message to the gym is sent once', () => {
  it('a retry after a lost answer sends the same once id; the next message after success gets a new one', async () => {
    h.answers.push(lost, ok, ok);
    await apiTalkSend('key-a', 'question', false, 'Is the gym open on Sunday?');
    await apiTalkSend('key-a', 'question', false, 'Is the gym open on Sunday?');
    await apiTalkSend('key-a', 'question', false, 'Is the gym open on Sunday?');
    const ids = h.calls.map((c) => c.args.p_once);
    expect(ids[0]).toMatch(ID);
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).toMatch(ID);
    expect(ids[2]).not.toBe(ids[0]);
  });

  it('different words get a different id', async () => {
    h.answers.push(lost, lost);
    await apiTalkSend('key-b', 'question', false, 'one');
    await apiTalkSend('key-b', 'question', false, 'two');
    expect(h.calls[0].args.p_once).not.toBe(h.calls[1].args.p_once);
  });

  it('send-to carries the id too, and never the member key inside it', async () => {
    h.answers.push(lost, ok);
    await apiTalkSendTo('key-c', 'feedback', true, 'Thanks', 'trainer', 'staff-1');
    await apiTalkSendTo('key-c', 'feedback', true, 'Thanks', 'trainer', 'staff-1');
    expect(h.calls[0].fn).toBe('member_talk_send_to');
    expect(h.calls[0].args.p_once).toMatch(ID);
    expect(h.calls[1].args.p_once).toBe(h.calls[0].args.p_once);
    expect(String(h.calls[0].args.p_once)).not.toContain('key-c');
  });

  it('a server without 0142 gets the same call again without the id', async () => {
    h.answers.push({ data: null, error: { code: 'PGRST202', message: 'no function' }, status: 404 }, ok);
    const r = await apiTalkSend('key-d', 'question', false, 'hello');
    expect(r.ok).toBe(true);
    expect(h.calls).toHaveLength(2);
    expect(h.calls[0].args.p_once).toMatch(ID);
    expect('p_once' in h.calls[1].args).toBe(false);
  });
});

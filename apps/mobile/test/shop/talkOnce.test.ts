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

vi.mock('@/shop/gymStore', () => ({ useGymShop: { getState: () => ({ link: null }) } }));

import { UNLINKED_TEXT } from '@/shop/gym';
import { apiTalkSend, apiTalkSendTo } from '@/shop/gymApi';
import { TALK_WORDS } from '@/shop/gymTalk';
import { refreshTalkUnread, replyTalk, resetGymTalkForTests, sendTalk, sendTalkTo, useGymTalk } from '@/shop/gymTalkSync';
import type { GymLink } from '@/shop/types';

const thread = { id: 't1', kind: 'question', createdAt: 1765274400000, messages: [{ id: 'm1', text: 'hello', at: 1765274400000 }] };
const ok = { data: { ok: true, thread }, error: null, status: 200 };
const lost = { data: null, error: { message: 'Failed to fetch' }, status: 0 };
/** The app's own time limit cut the call off. */
const slow = { data: null, error: { message: 'AbortError: The operation was aborted' }, status: 0 };
const refused = (message: string) => ({ data: null, error: { message, code: 'P0001' }, status: 400 });
const linkOf = (memberKey: string): GymLink => ({ memberId: 'm1', memberKey }) as unknown as GymLink;
const ID = /^[A-Za-z0-9]{16}-[0-9a-f]{8}$/;

beforeEach(() => {
  h.calls.length = 0;
  h.answers.length = 0;
  resetGymTalkForTests();
});

describe('R-1145 the words match why a message was not confirmed', () => {
  it('no internet names the internet', async () => {
    h.answers.push(lost, lost);
    expect(await sendTalk(linkOf('w-1'), 'question', false, 'Hi')).toEqual({ ok: false, words: TALK_WORDS.failedOffline });
    expect(await sendTalkTo(linkOf('w-1'), 'question', false, 'Hi', 'owner', null)).toEqual({ ok: false, words: TALK_WORDS.failedOffline });
  });

  it('no answer in time says so, and the second try carries the same once id', async () => {
    h.answers.push(slow, ok);
    expect(await sendTalk(linkOf('w-2'), 'question', false, 'Hi')).toEqual({ ok: false, words: TALK_WORDS.failedNoAnswer });
    expect((await sendTalk(linkOf('w-2'), 'question', false, 'Hi')).ok).toBe(true);
    expect(h.calls[0].args.p_once).toMatch(ID);
    expect(h.calls[1].args.p_once).toBe(h.calls[0].args.p_once);
  });

  it('a removed member, a refusal that the app does not know, and a known one', async () => {
    h.answers.push(refused('BAD_KEY'), refused('NEW_WORD'), refused('TOO_MANY'));
    expect(await sendTalk(linkOf('w-3'), 'question', false, 'Hi')).toEqual({ ok: false, words: UNLINKED_TEXT });
    expect(await sendTalk(linkOf('w-3'), 'question', false, 'Hi')).toEqual({ ok: false, words: TALK_WORDS.failedUnsure });
    expect(await sendTalk(linkOf('w-3'), 'question', false, 'Hi')).toEqual({ ok: false, words: TALK_WORDS.errTooMany });
  });

  it('"Write back" with no clear answer: look first', async () => {
    h.answers.push(slow, refused('NEW_WORD'));
    expect(await replyTalk(linkOf('w-4'), 't1', 'Hi')).toEqual({ ok: false, words: TALK_WORDS.replyUnsure, look: true });
    expect(await replyTalk(linkOf('w-4'), 't1', 'Hi')).toEqual({ ok: false, words: TALK_WORDS.replyUnsure, look: true });
  });

  it('"Write back" with no internet: it may have left the phone, so look first, and the line names the internet', async () => {
    h.answers.push(lost);
    expect(await replyTalk(linkOf('w-7'), 't1', 'Hi')).toEqual({ ok: false, words: TALK_WORDS.replyOffline, look: true });
    expect(TALK_WORDS.replyOffline).toMatch(/could not confirm/);
    expect(TALK_WORDS.replyOffline).toMatch(/internet/);
    expect(TALK_WORDS.replyOffline).not.toMatch(/Could not send/);
  });

  it('"Write back" that the gym server refused: its own line, and no look', async () => {
    h.answers.push(refused('THREAD_FULL'), refused('BAD_KEY'));
    expect(await replyTalk(linkOf('w-5'), 't1', 'Hi')).toEqual({ ok: false, words: TALK_WORDS.full });
    expect(await replyTalk(linkOf('w-5'), 't1', 'Hi')).toEqual({ ok: false, words: UNLINKED_TEXT });
  });

  it('the unread count stays when it cannot be read', async () => {
    h.answers.push({ data: { ok: true, unread: 2 }, error: null, status: 200 }, lost, slow);
    for (let i = 0; i < 3; i++) {
      expect(await refreshTalkUnread(linkOf('w-6'), { force: true })).toBe('live');
      expect(useGymTalk.getState().unread).toBe(2);
    }
    expect(h.calls).toHaveLength(3);
  });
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

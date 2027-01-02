/** F687 (openspec app-first-messages, D3, D8): the calls of a message in the app: each answer is checked, and a send has three ends. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const call = vi.hoisted(() => vi.fn());
vi.mock('../../src/crm/shop/api', () => ({ call }));

import { listNotices, lookNotice, NOTICE_MAX, noticeKey, partsOfList, sendNotice } from '../../src/crm/shop/appNoticeApi';

const NO_FUNCTION = { code: 'PGRST202', message: 'Could not find the function public.desk_notice_send' };
const ids = (n: number) => Array.from({ length: n }, (_, i) => `m${i}`);
const FEES = { kind: 'fees', lang: 'en' } as const;

beforeEach(() => {
  call.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('the look', () => {
  const look = (people: readonly string[] = ['a', 'b']) => lookNotice('k', { ...FEES, people });

  it('gives the title, the safety stop and each person; an unknown state is left out', async () => {
    call.mockResolvedValue({
      ok: true, title: 'Your gym fee is due', full: false,
      people: [{ id: 'a', state: 'app', body: 'Hi Asha', got: 2 }, { id: 'b', state: 'later', payBy: '2027-01-09' }, { id: 'c', state: 'something new' }, { state: 'app' }, null],
    });
    expect(await look()).toEqual({
      end: 'ok',
      look: { ok: true, title: 'Your gym fee is due', full: false, people: [{ id: 'a', state: 'app', body: 'Hi Asha', got: 2 }, { id: 'b', state: 'later', payBy: '2027-01-09' }] },
    });
    expect(call).toHaveBeenCalledWith('desk_notice_look', { p_key: 'k', p_kind: 'fees', p_lang: 'en', p_people: ['a', 'b'] });
  });

  it('a long list goes in parts, and the parts come back as one; one full part makes it full', async () => {
    call.mockImplementation((_fn: string, a: { p_people: string[] }) => Promise.resolve({ ok: true, title: 'T', full: a.p_people.includes('m1500'), people: a.p_people.map((id) => ({ id, state: 'app', got: 0 })) }));
    const r = await look(ids(2_000));
    expect(call).toHaveBeenCalledTimes(2);
    expect(r.end === 'ok' && r.look.people.map((p) => p.id)).toEqual(ids(2_000));
    expect(r.end === 'ok' && r.look.full).toBe(true);
  });

  it('a server without 0242, and a trainer, are "old"; every other fault and an answer that is not readable is "failed"', async () => {
    for (const none of [NO_FUNCTION, new Error('NOT_ALLOWED')]) {
      call.mockRejectedValueOnce(none);
      expect(await look()).toEqual({ end: 'old' });
    }
    for (const bad of [null, [], { ok: false }, { ok: true, title: 'T' }]) {
      call.mockResolvedValueOnce(bad);
      expect(await look(), JSON.stringify(bad)).toEqual({ end: 'failed' });
    }
    call.mockRejectedValueOnce(new Error('timed out'));
    expect(await look()).toEqual({ end: 'failed' });
  });
});

describe('partsOfList', () => {
  it('at most 1,000 in a part, nobody lost, and never one person alone from a longer list', () => {
    expect(partsOfList([])).toEqual([]);
    expect(partsOfList(['a'])).toEqual([['a']]);
    for (const n of [2, 999, 1_000, 1_001, 1_999, 2_001, 2_500, 3_001]) {
      const parts = partsOfList(ids(n));
      expect(parts.flat(), String(n)).toEqual(ids(n));
      expect(Math.max(...parts.map((p) => p.length)), String(n)).toBeLessThanOrEqual(NOTICE_MAX);
      expect(Math.min(...parts.map((p) => p.length)), String(n)).toBeGreaterThan(1);
    }
  });
});

describe('the send', () => {
  const keyOf = (n: number) => (call.mock.calls[n][1] as { p_once: string }).p_once;
  const good = { ok: true, messageId: 'x1', sent: 2, notSent: [{ id: 'c', state: 'paid' }] };
  const send = (once = noticeKey(), text?: string) => sendNotice('k', { ...FEES, people: ['a', 'b', 'c'], once, text });

  it('sent: how many, and who did not get it', async () => {
    call.mockResolvedValue(good);
    expect(await send()).toEqual({ end: 'sent', sent: { ok: true, messageId: 'x1', sent: 2, notSent: [{ id: 'c', state: 'paid' }] } });
    expect(call).toHaveBeenCalledWith('desk_notice_send', { p_key: 'k', p_kind: 'fees', p_lang: 'en', p_people: ['a', 'b', 'c'], p_once: expect.stringMatching(/^[A-Za-z0-9_-]{8,64}$/), p_text: null });
  });

  it('nobody was left: sent 0, no message; the page looks again', async () => {
    call.mockResolvedValue({ ok: true, sent: 0, notSent: [{ id: 'a', state: 'told' }] });
    expect(await send()).toMatchObject({ end: 'sent', sent: { sent: 0, messageId: null } });
  });

  it('refused: the words of the panel; the safety stop says so', async () => {
    call.mockRejectedValueOnce({ code: 'P0001', message: 'TOO_MANY' });
    expect(await send()).toMatchObject({ end: 'refused', full: true });
    call.mockRejectedValueOnce({ code: 'P0001', message: 'SUSPENDED' });
    expect(await send()).toMatchObject({ end: 'refused', full: false, words: expect.stringContaining('MettleUp has paused this gym') });
    call.mockRejectedValueOnce(NO_FUNCTION);
    expect(await send()).toEqual({ end: 'old' });
  });

  it('no answer: no internet, too slow, a fault page on the way, an unreadable answer, or the first try still runs', async () => {
    for (const e of [new Error('timed out'), { message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' }, { message: '<html>502</html>' }, { code: 'P0001', message: 'STILL_SAVING' }]) {
      call.mockRejectedValueOnce(e);
      expect(await send(), JSON.stringify(e)).toEqual({ end: 'no_answer' });
    }
    call.mockResolvedValueOnce(null);
    expect(await send()).toEqual({ end: 'no_answer' });
  });

  it('after no answer the same key goes again, also with other words; after an answer a new one', async () => {
    const once = noticeKey();
    call.mockRejectedValueOnce(new Error('timed out')).mockResolvedValueOnce({ ...good, again: true }).mockRejectedValueOnce({ code: 'P0001', message: 'TOO_MANY' }).mockResolvedValue(good);
    await send(once);
    expect(await send(once, 'Other words')).toMatchObject({ end: 'sent', sent: { again: true } });
    await send(once);
    await send(once);
    expect(keyOf(1)).toBe(keyOf(0));
    expect(new Set([keyOf(1), keyOf(2), keyOf(3)]).size).toBe(3);
  });
});

describe('who was told in the past 3 days', () => {
  it('reads the rows; one that is not readable is left out', async () => {
    call.mockResolvedValue([{ memberId: 'a', kind: 'fees', at: 5, byName: ' Meena ' }, { memberId: 'b', kind: 'fees', at: 6, byName: null }, { memberId: 'c', kind: 'new', at: 7 }, { kind: 'fees', at: 8 }, null]);
    expect(await listNotices('k')).toEqual([{ memberId: 'a', kind: 'fees', at: 5, byName: 'Meena' }, { memberId: 'b', kind: 'fees', at: 6, byName: null }]);
    call.mockResolvedValue({ ok: true });
    expect(await listNotices('k')).toEqual([]);
  });
});

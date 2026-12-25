/** "Your questions" (R-319, R-1320): the list a person sees, from this browser and from the server. PURE parts. */
import { describe, expect, it } from 'vitest';

import {
  addQuestion,
  joinServerList,
  keysToAsk,
  mergeServer,
  mineItemsFrom,
  parseHistory,
  replyRows,
  serverItemsFrom,
  settleQuestion,
  type HelpQuestion,
} from '../../src/crm/logic/helpHistory';

const NOW = Date.parse('2026-12-25T10:00:00.000Z');
const at = (daysAgo: number) => new Date(NOW - daysAgo * 86_400_000).toISOString();
const secret = (n: number) => `secret-${n}-0123456789abcdefghij`;
const raw = (id: number, extra: Record<string, unknown> = {}) => ({ id, at: at(id), text: `Question ${id}`, answer: '', covered: 'none', helped: '', reply: '', replyAt: '', replies: [], ...extra });
const reply = (daysAgo: number, text = 'Our reply.') => ({ reply: text, replyAt: at(daysAgo), replies: [{ text, at: at(daysAgo) }] });
const items = (...list: unknown[]) => mineItemsFrom({ items: list });
const local = (id: number | null, extra: Partial<HelpQuestion> = {}): HelpQuestion => ({ ...addQuestion([], secret(id ?? 0), `Question ${id}`, NOW - (id ?? 0) * 86_400_000)[0], id, waiting: false, covered: 'none', ...extra });

describe('R-1320: the list of the server, checked', () => {
  it('a broken question is left out', () => {
    const good = raw(1);
    const broken = [null, raw(0), raw(1.5), raw(2, { id: '2' }), raw(3, { at: 'soon' }), raw(4, { text: ' ' }), raw(5, { text: 7 })];
    expect(items(good, ...broken).map((x) => x.id)).toEqual([1]);
    for (const no of [null, {}, { items: 'x' }, []]) expect(mineItemsFrom(no)).toEqual([]);
  });
});

describe('R-1320: joinServerList', () => {
  it('each question one time: the same secret, or the same id', () => {
    const list = joinServerList([local(1), local(2), local(null, { waiting: true, covered: '' })], items(raw(1, { key: secret(1) }), raw(2), raw(9, { key: secret(0), covered: '' })), NOW, []);
    expect(list.map((x) => [x.id, x.key, x.waiting])).toEqual([[9, secret(0), true], [1, secret(1), false], [2, secret(2), false]]);
  });

  it('a question sent again after a lost answer: the copy without a secret goes', () => {
    const list = joinServerList([local(3), { ...local(3), key: 'server-question-0000000003' }], items(raw(3, { key: secret(3) })), NOW, []);
    expect(list.map((x) => x.key)).toEqual([secret(3)]);
    expect(settleQuestion([local(null, { key: secret(3) }), { ...local(3), key: 'server-question-0000000003' }], secret(3), { id: 3, answer: '', ai: false }).map((x) => x.key)).toEqual([secret(3)]);
  });

  it('a question that this browser did not know gets a key that is never sent to the server', () => {
    const [q] = joinServerList([], items(raw(12, { answer: 'Go to Plans.', covered: 'no', helped: 'yes' })), NOW, []);
    expect(q).toMatchObject({ key: 'server-question-0000000012', at: Date.parse(at(12)), answer: 'Go to Plans.', ai: true, covered: 'no', rated: 'yes', waiting: false });
    expect(joinServerList([], items(raw(13, { answer: 'See the help page.' })), NOW, [])[0].ai).toBe(false);
    expect(keysToAsk([q, local(1)])).toEqual([secret(1)]);
    expect(parseHistory(JSON.stringify([q]))).toEqual([q]);
  });

  it('newest first, at most 30: a question on its way stays, an unread reply stays, and then the newest', () => {
    const server = (last: Record<string, unknown> = {}) => items(...Array.from({ length: 30 }, (_, i) => raw(i + 1, i === 29 ? last : {})));
    const ids = (list: HelpQuestion[]) => list.map((x) => x.id);
    // Asked long ago in this browser and with an id: it goes, it does not push out a newer one.
    expect(ids(joinServerList([local(40)], server(), NOW, []))).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    // Not returned, but newer than the server's oldest: it stays.
    expect(ids(joinServerList([local(2.5)], server(), NOW, []))).toContain(2.5);
    // On its way (no id yet): it stays, and the oldest one without an unread reply goes.
    const sending = joinServerList([local(null, { waiting: true, covered: '' })], server(reply(1)), NOW, []);
    expect([ids(sending)[0], sending.length, ids(sending).includes(30), ids(sending).includes(29)]).toEqual([null, 30, true, false]);
    // An unread reply that only this browser holds stays too.
    expect(ids(joinServerList([local(40, { ...reply(1), replySeen: false })], server(), NOW, []))).toContain(40);
  });

  it('a full list at the desk never hides what the same person asked on a phone since', () => {
    const desk = Array.from({ length: 30 }, (_, i) => local(i + 31));
    const list = joinServerList(desk, items(...Array.from({ length: 30 }, (_, i) => raw(i + 1, i === 2 ? reply(1) : {}))), NOW, []);
    expect(list.map((x) => x.id)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    expect(replyRows(list).map((x) => x.id)).toEqual([3]);
  });

  it('New or seen: read here before, or older than 14 days on a new device, is seen; the mark of this browser stays', () => {
    const seen = (list: HelpQuestion[]) => list.map((x) => x.replySeen);
    expect(seen(joinServerList([], items(raw(1, reply(1))), NOW, []))).toEqual([false]);
    expect(seen(joinServerList([], items(raw(1, reply(1))), NOW, [`1:${at(1)}`]))).toEqual([true]);
    expect(seen(joinServerList([], items(raw(20, reply(15))), NOW, []))).toEqual([true]);
    const had = local(1, { ...reply(2), replySeen: true, rated: 'no' });
    expect(joinServerList([had], items(raw(1, { ...reply(2), helped: 'yes' })), NOW, [])[0]).toMatchObject({ replySeen: true, rated: 'no' });
    // A second reply is New again.
    expect(seen(joinServerList([had], items(raw(1, reply(1, 'More.'))), NOW, []))).toEqual([false]);
  });
});

describe('R-1320: every reply under its question', () => {
  it('an older saved list keeps its one reply; the server list brings all', () => {
    const older: Partial<HelpQuestion> = local(1, { reply: 'One.', replyAt: at(2), replySeen: true });
    delete older.replies;
    const [q] = parseHistory(JSON.stringify([older]));
    expect(q.replies).toEqual([{ text: 'One.', at: at(2) }]);
    const both = [{ text: 'One.', at: at(2) }, { text: 'Two.', at: at(1) }];
    const [next] = mergeServer([q], serverItemsFrom({ items: [{ key: q.key, id: 1, answer: '', covered: 'none', reply: 'Two.', replyAt: at(1), replies: both }] }));
    expect(next).toMatchObject({ replies: both, reply: 'Two.', replySeen: false });
    // An older server sends one reply only.
    expect(mergeServer([local(1)], serverItemsFrom({ items: [{ key: secret(1), id: 1, reply: 'One.', replyAt: at(2) }] }))[0].replies).toEqual([{ text: 'One.', at: at(2) }]);
  });

  it('the bell: only unread replies, the newest reply first, at most 3', () => {
    const list = [local(1, reply(5)), local(2, reply(1)), local(3, { ...reply(0), replySeen: true }), local(4, reply(2)), local(5, reply(3)), local(6)];
    expect(replyRows(list).map((x) => x.id)).toEqual([2, 4, 5]);
  });
});

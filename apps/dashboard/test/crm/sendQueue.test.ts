/**
 * Messages & offers step 1 (22 Oct 2026): the WhatsApp "send to next" list — its order, who is left
 * out, and the memory of who was done (cleared when the message changes) — and the remembered
 * language.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  KEPT_WHEN_FULL,
  clearDone,
  groupOf,
  messageListKey,
  messageSignature,
  nextNotDone,
  queueList,
  readDone,
  readGroups,
  readLang,
  saveDone,
  saveGroup,
  saveLang,
  waitingKey,
  wordsListKey,
  type KeyValueStore,
} from '../../src/crm/logic/sendQueue';
import { sendNoted } from '../../src/crm/shop/sendNoted';
import type { MemberView } from '../../src/crm/types';

// The remembered lists read the clock. Only the date is set, so timers and promises run as always (TF-097).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-10-01T10:00:00+05:30') });
});
afterEach(() => {
  vi.useRealTimers();
});

function store(): KeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

const view = (id: string, fullName: string, phone: string) => ({ member: { id, fullName, phone } }) as MemberView;

describe('the order of the list', () => {
  const group = [
    view('3', 'rahul Sharma', '+919829011111'),
    view('1', 'Aarav Mehta', '+919829022222'),
    view('5', 'Neha Kapoor', '98290'), // not a full number
    view('2', 'Meera Iyer', '+919829033333'),
    view('4', 'Sunil Iyer', '+91 98290 33333'), // shares Meera's number (a family)
    view('6', 'Aarav Mehta', '+919829044444'), // same name, another person
  ];

  it('A to Z by name (any case), then by record; no full number left out; a shared number once', () => {
    const q = queueList(group);
    expect(q.people.map((v) => v.member.id)).toEqual(['1', '6', '2', '3']);
    expect(q.noPhone).toBe(1);
    expect(q.sharedPhone).toBe(1);
  });

  it('a personal message (own name and dates) goes to each member on a shared number (review fix)', () => {
    const q = queueList(group, false);
    expect(q.people.map((v) => v.member.id)).toEqual(['1', '6', '2', '3', '4']);
    expect(q.sharedPhone).toBe(0);
    expect(q.noPhone).toBe(1);
  });

  it('moves to the next one not done, and says when the list has run out', () => {
    const people = queueList(group).people; // 1, 6, 2, 3
    expect(nextNotDone(people, new Set(), 0)).toBe(0);
    expect(nextNotDone(people, new Set(['1', '6']), 0)).toBe(2);
    expect(nextNotDone(people, new Set(['2']), 2)).toBe(3);
    expect(nextNotDone(people, new Set(['3']), 3)).toBe(4); // past the end
    expect(nextNotDone(people, new Set(['1', '6', '2', '3']), 0)).toBe(4);
    expect(nextNotDone(people, new Set(), -3)).toBe(0);
  });
});

describe('remembering who was done', () => {
  const sig = messageSignature('*Gym closed on Sunday 8 Nov*\nThe gym is closed.\n– Iron Temple');

  it('is kept per gym for the same words', () => {
    const s = store();
    saveDone(s, 'gym_1', sig, ['1', '2']);
    expect([...readDone(s, 'gym_1', sig)]).toEqual(['1', '2']);
    expect(readDone(s, 'gym_2', sig).size).toBe(0);
  });

  it('starts again when the words change, and another message never wipes this one (review fix)', () => {
    const s = store();
    saveDone(s, 'gym_1', sig, ['1', '2'], 1000);
    const changed = messageSignature('*Gym closed on Sunday 8 Nov*\nThe gym is closed!\n– Iron Temple');
    expect(changed).not.toBe(sig);
    expect(readDone(s, 'gym_1', changed).size).toBe(0);
    // "Plan ending" half done, then a birthday wish: back on "Plan ending", the 2 done stay done.
    saveDone(s, 'gym_1', changed, ['3'], 2000);
    expect([...readDone(s, 'gym_1', sig)]).toEqual(['1', '2']);
    expect([...readDone(s, 'gym_1', changed)]).toEqual(['3']);
  });

  it('R-1253: keeps a message for 40 days; 25 personal lists of earlier days never push it out', () => {
    const s = store();
    const DAY = 24 * 60 * 60_000;
    const T0 = Date.parse('2026-10-01T10:00:00+05:30');
    const day = (i: number) => `personal:birthday:en:${new Date(T0 + i * DAY).toISOString().slice(0, 10)}`;
    saveDone(s, 'gym_1', 'msg:1', ['m1'], T0);
    for (let i = 0; i < 25; i += 1) saveDone(s, 'gym_1', day(i), [`p${i}`], T0 + i * DAY);
    expect([...readDone(s, 'gym_1', 'msg:1')]).toEqual(['m1']);
    expect(readDone(s, 'gym_1', day(23)).size).toBe(0);
    expect([...readDone(s, 'gym_1', day(24))]).toEqual(['p24']);
    saveDone(s, 'gym_1', 'msg:2', ['m2'], T0 + 41 * DAY);
    expect(readDone(s, 'gym_1', 'msg:1').size).toBe(0);
  });

  it('reads a list remembered by the first version (one list per gym)', () => {
    const s = store();
    s.map.set('forgeai.sendQueue.gym_1', JSON.stringify({ sig, done: ['7', 8, '9'] }));
    expect([...readDone(s, 'gym_1', sig)]).toEqual(['7', '9']);
    saveDone(s, 'gym_1', 'other', ['1'], 5);
    expect([...readDone(s, 'gym_1', sig)]).toEqual(['7', '9']);
  });

  it('"Start the list again" forgets only that message', () => {
    const s = store();
    saveDone(s, 'gym_1', sig, ['1'], 1);
    saveDone(s, 'gym_1', 'other', ['2'], 2);
    clearDone(s, 'gym_1', sig);
    expect(readDone(s, 'gym_1', sig).size).toBe(0);
    expect([...readDone(s, 'gym_1', 'other')]).toEqual(['2']);
  });

  it('damaged or blocked storage just starts the list again, with a warning in the console', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const s = store();
    s.map.set('forgeai.sendQueue.gym_1', '{not json');
    expect(readDone(s, 'gym_1', sig).size).toBe(0);
    const blocked: KeyValueStore = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(readDone(blocked, 'gym_1', sig).size).toBe(0);
    expect(() => saveDone(blocked, 'gym_1', sig, ['1'])).not.toThrow();
    expect(() => clearDone(blocked, 'gym_1', sig)).not.toThrow();
    expect(readDone(null, 'gym_1', sig).size).toBe(0);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('a signature is short and changes with any letter', () => {
    expect(messageSignature('a')).not.toBe(messageSignature('b'));
    expect(messageSignature('नमस्ते')).toBe(messageSignature('नमस्ते'));
    expect(messageSignature('x'.repeat(5000)).length).toBeLessThan(20);
  });
});

describe('the language of member messages', () => {
  it('is English until the owner picks another, then remembered per gym', () => {
    const s = store();
    expect(readLang(s, 'gym_1')).toBe('en');
    saveLang(s, 'gym_1', 'hi');
    expect(readLang(s, 'gym_1')).toBe('hi');
    expect(readLang(s, 'gym_2')).toBe('en');
    saveLang(s, 'gym_1', 'both');
    expect(readLang(s, 'gym_1')).toBe('both');
    s.map.set('forgeai.messageLang.gym_1', 'fr');
    expect(readLang(s, 'gym_1')).toBe('en');
    expect(readLang(null, 'gym_1')).toBe('en');
  });
});

describe('R-1253: the list of a message, and who had no app in a group message', () => {
  const DAY = 24 * 60 * 60_000;
  const T0 = Date.parse('2026-10-17T10:00:00+05:30');

  it('a message on the server has its own list; the same words on another day have another', () => {
    const words = { title: ' Gym closed ', body: 'Sunday.' };
    expect(messageListKey('a')).not.toBe(messageListKey('b'));
    expect(wordsListKey(words, '2026-10-17')).toBe(wordsListKey({ title: 'Gym closed', body: 'Sunday.' }, '2026-10-17'));
    expect(wordsListKey(words, '2026-10-17')).not.toBe(wordsListKey(words, '2026-10-24'));
  });

  it('is kept by message and by gym, also when nobody was without the app; null forgets it', () => {
    const s = store();
    saveGroup(s, 'gym_1', 'msg-1', ['m1', 'm2'], T0);
    saveGroup(s, 'gym_1', 'msg-2', [], T0);
    expect(readGroups(s, 'gym_1')).toEqual({ 'msg-1': { members: ['m1', 'm2'], at: T0 }, 'msg-2': { members: [], at: T0 } });
    expect(readGroups(s, 'gym_2')).toEqual({});
    expect(readGroups(null, 'gym_1')).toEqual({});
    saveGroup(s, 'gym_1', 'msg-1', null, T0);
    expect(Object.keys(readGroups(s, 'gym_1'))).toEqual(['msg-2']);
  });

  it('is there for 40 days, however many come after it', () => {
    const s = store();
    saveGroup(s, 'gym_1', 'first', ['m1'], T0);
    for (let i = 0; i < 25; i += 1) saveGroup(s, 'gym_1', `msg-${i}`, ['m2'], T0 + DAY);
    expect(readGroups(s, 'gym_1').first?.members).toEqual(['m1']);
    saveGroup(s, 'gym_1', 'late', ['m3'], T0 + 41 * DAY);
    expect(readGroups(s, 'gym_1').first).toBeUndefined();
  });

  it('a full storage keeps the newest ones', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const s = store();
    for (let i = 0; i < 30; i += 1) saveGroup(s, 'gym_1', `msg-${i}`, ['m1'], T0 + i);
    const small: KeyValueStore = { ...s, setItem: (k, v) => { if ((JSON.parse(v) as unknown[]).length > KEPT_WHEN_FULL) throw new Error('QuotaExceededError'); s.setItem(k, v); } };
    saveGroup(small, 'gym_1', 'new', ['m9'], T0 + 100);
    expect(Object.keys(readGroups(s, 'gym_1'))).toHaveLength(KEPT_WHEN_FULL);
    expect(readGroups(s, 'gym_1').new?.members).toEqual(['m9']);
    warn.mockRestore();
  });

  it('a broken note is no note', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const s = store();
    s.map.set('forgeai.messageGroup.gym_1', '{not json');
    expect(readGroups(s, 'gym_1')).toEqual({});
    warn.mockRestore();
  });
});

describe('R-1253: a send and what this browser remembers', () => {
  const NOW = Date.parse('2026-10-17T10:00:00+05:30');
  const note = { title: 'Gym closed', body: 'Sunday.', sendAt: null, members: ['m1'] };

  it('notes the group before the send, and under the message id after it', async () => {
    const s = store();
    await sendNoted('gym_1', note, async () => {
      expect(readGroups(s, 'gym_1')[waitingKey(note)]?.members).toEqual(['m1']);
      return { id: 'msg-1' };
    }, s, NOW);
    expect(readGroups(s, 'gym_1')).toEqual({ 'msg-1': { members: ['m1'], at: NOW } });
  });

  it('a lost answer keeps the note; a refusal leaves none', async () => {
    const s = store();
    await expect(sendNoted('gym_1', note, () => Promise.reject(new Error('Failed to fetch')), s, NOW)).rejects.toThrow('Failed to fetch');
    expect(groupOf(readGroups(s, 'gym_1'), { ...note, id: 'msg-1', createdAt: NOW + 3000 })).toEqual(['m1']);
    await expect(sendNoted('gym_1', note, () => Promise.reject({ message: 'TOO_MANY' }), s, NOW)).rejects.toEqual({ message: 'TOO_MANY' });
    expect(readGroups(s, 'gym_1')).toEqual({});
  });

  it('a message to everyone has no note; who got the words on WhatsApp before the send stays done', async () => {
    const s = store();
    saveDone(s, 'gym_1', wordsListKey(note, '2026-10-17'), ['m7'], NOW);
    await sendNoted('gym_1', { ...note, members: null }, async () => ({ id: 'msg-1' }), s, NOW);
    expect(readGroups(s, 'gym_1')).toEqual({});
    expect([...readDone(s, 'gym_1', messageListKey('msg-1'))]).toEqual(['m7']);
  });
});

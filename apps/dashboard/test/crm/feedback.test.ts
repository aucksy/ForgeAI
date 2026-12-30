/** More → Send feedback (launch H7): what is sent, and the words for each answer. */
import { describe, expect, it, vi } from 'vitest';

import {
  FEEDBACK_WORDS,
  feedbackAnswer,
  HELP_CHANGED_EVENT,
  forgetHelpCopy,
  helpScope,
  markHistorySeen,
  rateHelp,
  readHistory,
  refreshHistory,
  saveHistory,
  sendFeedback,
  senderId,
  syncHelp,
} from '../../src/crm/logic/feedback';
import { addQuestion, unseenReplies, type HelpQuestion } from '../../src/crm/logic/helpHistory';

function memStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

describe('Send feedback (admin app)', () => {
  it('sends the trimmed text as the admin app to the same site; without a sign-in key nothing about the gym', async () => {
    const f = fakeFetch(201, { ok: true });
    expect(await sendFeedback('  Receipt print is slow  ', 'more/feedback', f.fn)).toEqual({ ok: true });
    expect(f.calls[0].url).toBe('/api/help');
    expect(f.calls[0].body).toMatchObject({ source: 'admin', text: 'Receipt print is slow', screen: 'more/feedback' });
    expect(Object.keys(f.calls[0].body).sort()).toEqual(['app', 'device', 'once', 'replyKey', 'screen', 'sender', 'source', 'text']);
    expect(String(f.calls[0].body.replyKey)).toMatch(/^[A-Za-z0-9-]{20,80}$/);
  });

  it('T22: shows the help box answer; an older server without /api/help gets the plain box', async () => {
    const f = fakeFetch(201, { ok: true, id: 7, answer: 'Open Members, then Add member.', ai: true });
    expect(await sendFeedback('how add member', 'x', f.fn)).toEqual({ ok: true, reply: { id: 7, text: 'Open Members, then Add member.', ai: true } });
    const urls: string[] = [];
    const old = (async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify(url === '/api/help' ? { error: 'Not found' } : { ok: true }), { status: url === '/api/help' ? 404 : 201 });
    }) as unknown as typeof fetch;
    expect(await sendFeedback('hi', 'x', old)).toEqual({ ok: true });
    expect(urls).toEqual(['/api/help', '/api/feedback']);
  });

  it('T22: "Did this solve it?" sends the id, this browser id and the tap', async () => {
    const f = fakeFetch(200, { ok: true });
    expect(await rateHelp(7, 'no', f.fn)).toBe(true);
    expect(f.calls[0].url).toBe('/api/help/rate');
    expect(f.calls[0].body).toMatchObject({ id: 7, helped: 'no' });
    expect(String(f.calls[0].body.sender)).toMatch(/^[A-Za-z0-9-]{8,64}$/);
  });

  it('R-862: the help box says who writes the quick answer, and what it reads', () => {
    expect(FEEDBACK_WORDS.aiPrivacy).toMatch(/Claude/);
    expect(FEEDBACK_WORDS.aiPrivacy).toMatch(/Anthropic/);
    expect(FEEDBACK_WORDS.aiPrivacy).not.toMatch(/deleted|never stored|never kept/i);
  });

  it('an empty message is never sent', async () => {
    const f = fakeFetch(201, {});
    expect(await sendFeedback('   ', 'x', f.fn)).toEqual({ ok: false, words: FEEDBACK_WORDS.empty });
    expect(f.calls).toHaveLength(0);
  });

  it("the box's own plain words for a refusal; the offline words for anything else", async () => {
    expect(feedbackAnswer(429, { error: 'Too many messages today. Try again tomorrow.' }).ok).toBe(false);
    expect(await sendFeedback('hi', 'x', fakeFetch(503, { error: 'db' }).fn)).toEqual({ ok: false, words: FEEDBACK_WORDS.offline });
    const down = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    // R-946: no answer came back, so it may have been saved: the approved words (sending again is safe).
    expect(await sendFeedback('hi', 'x', down)).toEqual({ ok: false, words: FEEDBACK_WORDS.notConfirmed });
  });

  it('R-946: a retry after a lost answer keeps the once id and the reply secret; after success a new id', async () => {
    const store = memStore();
    const seen: Record<string, unknown>[] = [];
    let lose = true;
    const f = (async (_url: string, init: RequestInit) => {
      seen.push(JSON.parse(String(init.body)));
      if (lose) throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify({ ok: true, id: 4, answer: 'Open Members.', ai: true }), { status: 201 });
    }) as unknown as typeof fetch;
    expect(await sendFeedback('how to add a member, R-946', 'more/feedback', f, store)).toEqual({ ok: false, words: 'We could not confirm this was sent. Try again.' });
    lose = false;
    expect((await sendFeedback('how to add a member, R-946', 'more/feedback', f, store)).ok).toBe(true);
    expect(String(seen[0].once)).toMatch(/^[A-Za-z0-9]{16}-[0-9a-f]{8}$/);
    expect(seen[1].once).toBe(seen[0].once);
    expect(seen[1].replyKey).toBe(seen[0].replyKey);
    expect(readHistory(store)).toHaveLength(1);
    await sendFeedback('how to add a member, R-946', 'more/feedback', f, store);
    expect(seen[2].once).not.toBe(seen[0].once);
    expect(seen[2].replyKey).not.toBe(seen[0].replyKey);
    // Other words are another question: another id.
    await sendFeedback('another question, R-946', 'more/feedback', f, store);
    expect(String(seen[3].once).slice(0, 16)).not.toBe(String(seen[2].once).slice(0, 16));
  });

  it('R-946: the help box says the first try is still saving: its approved words are shown', async () => {
    const words = 'Still saving. Wait a moment, then check before sending again.';
    expect(await sendFeedback('still saving, R-946', 'x', fakeFetch(409, { error: words }).fn)).toEqual({ ok: false, words });
  });

  it('R-319: every question is kept in "Your questions" with its answer; a failed send is not', async () => {
    const store = memStore();
    const f = fakeFetch(201, { ok: true, id: 7, answer: 'Open Members, then Add member.', ai: true, covered: true });
    await sendFeedback('how add member', 'x', f.fn, store);
    const [q] = readHistory(store);
    expect(q).toMatchObject({ id: 7, text: 'how add member', waiting: false, answer: 'Open Members, then Add member.', covered: 'yes' });
    expect(q.key).toBe(f.calls[0].body.replyKey);
    await sendFeedback('second', 'x', fakeFetch(503, {}).fn, store);
    expect(readHistory(store)).toHaveLength(1);
  });

  it("R-319: the team's reply is fetched with this browser's id and the question's secret, New until seen", async () => {
    const store = memStore();
    await sendFeedback('can I export members?', 'x', fakeFetch(201, { ok: true, id: 9, answer: 'The team will reply.', ai: true, covered: false }).fn, store);
    const key = readHistory(store)[0].key;
    const f = fakeFetch(200, { items: [{ key, id: 9, answer: 'The team will reply.', covered: 'no', reply: 'Yes: More, then Export.', replyAt: '2026-11-04T10:00:00Z' }] });
    const list = await refreshHistory(f.fn, store);
    expect(f.calls[0].url).toBe('/api/help/replies');
    expect(f.calls[0].body).toEqual({ sender: expect.stringMatching(/^[A-Za-z0-9-]{8,64}$/), keys: [key] });
    expect(list[0]).toMatchObject({ reply: 'Yes: More, then Export.', replySeen: false });
    expect(markHistorySeen(key, store)[0].replySeen).toBe(true);
    // An older box without replies, or a failure: the list stays as it was.
    expect(await refreshHistory(fakeFetch(404, {}).fn, store)).toHaveLength(1);
    expect(await refreshHistory(fakeFetch(500, {}).fn, store)).toHaveLength(1);
  });
});

/** R-850 slice 1: a fake browser Storage (getItem, setItem, removeItem, key, length). */
class FakeStorage {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

/** One saved question with a valid secret (20+ characters). */
const q = (key: string, text: string): HelpQuestion[] => addQuestion([], `${key}-secret-0123456789abcdef`, text, 1);

describe('R-850 slice 1: help questions per gym and person on a shared computer', () => {
  it('the scope: gym and person; the owner key with no person is "owner"; no cloud gym is "local"', () => {
    const gym = { gymId: 'g1', ownerKey: 'k'.repeat(20), joinCode: 'ABC123', name: 'G', demo: false };
    expect(helpScope({ ...gym, person: null })).toBe('g1:owner');
    expect(helpScope({ ...gym, person: { staffId: 's1', name: 'A', phone: '9000000001', role: 'staff' } })).toBe('g1:s1');
    expect(helpScope(null)).toBe('local');
  });

  it('Two people on one desk computer: the owner writes, the staff person reads nothing', () => {
    const st = new FakeStorage();
    saveHistory(q('k1', 'How do I add a member?'), st, 'g1:owner');
    expect(readHistory(st, 'g1:s1')).toEqual([]);
    expect(readHistory(st, 'g1:owner').map((x) => x.text)).toEqual(['How do I add a member?']);
  });

  it('Two staff of one gym see only their own', () => {
    const st = new FakeStorage();
    saveHistory(q('k1', 'Staff one asks'), st, 'g1:s1');
    expect(readHistory(st, 'g1:s2')).toEqual([]);
    expect(senderId(st, 'g1:s1')).not.toBe(senderId(st, 'g1:s2'));
  });

  it('Another gym on the same browser sees none', () => {
    const st = new FakeStorage();
    saveHistory(q('k1', 'Gym one asks'), st, 'g1:owner');
    expect(readHistory(st, 'g2:owner')).toEqual([]);
  });

  it('Browser-only gym: "local" keeps its list across a new read', () => {
    const st = new FakeStorage();
    saveHistory(q('k1', 'Local gym asks'), st, 'local');
    expect(readHistory(st, 'local').map((x) => x.text)).toEqual(['Local gym asks']);
    expect(readHistory(st, 'local').map((x) => x.text)).toEqual(['Local gym asks']);
  });

  it('Branch switch: each branch has its own list; switching back shows the first again', () => {
    const st = new FakeStorage();
    saveHistory(q('k1', 'Branch one asks'), st, 'g1:owner');
    expect(readHistory(st, 'g3:owner')).toEqual([]);
    expect(readHistory(st, 'g1:owner').map((x) => x.text)).toEqual(['Branch one asks']);
  });

  it('Branch switch while a question is being sent: its result goes to the branch it was asked in', async () => {
    const st = new FakeStorage();
    const open = (gymId: string) =>
      st.setItem('forgeai.cloudGym.v1', JSON.stringify({ gymId, ownerKey: 'k'.repeat(24), joinCode: 'ABC123', name: 'G', demo: false, person: null }));
    vi.stubGlobal('localStorage', st);
    try {
      open('g1');
      expect(helpScope()).toBe('g1:owner');
      const switching = (async () => {
        open('g2');
        return new Response('{"ok":true}', { status: 201 });
      }) as unknown as typeof fetch;
      expect((await sendFeedback('Asked in branch one', 'more', switching, st)).ok).toBe(true);
      expect(readHistory(st, 'g1:owner').map((x) => [x.text, x.waiting])).toEqual([['Asked in branch one', false]]);
      expect(readHistory(st, 'g2:owner')).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('still works: own question and reply after reload (same scope, a fresh read)', () => {
    const st = new FakeStorage();
    const saved: HelpQuestion[] = [{ ...q('k1', 'Where is the receipt?')[0], waiting: false, answer: 'Open Payments.' }];
    saveHistory(saved, st, 'g1:owner');
    const again = readHistory(st, 'g1:owner');
    expect(again.map((x) => x.text)).toEqual(['Where is the receipt?']);
    expect(JSON.stringify(again)).toContain('Open Payments.');
  });

  it('Old browser-wide list: the exact old keys are removed on the first read and never shown', () => {
    const st = new FakeStorage();
    st.setItem('mettleup_help_questions', JSON.stringify(q('old', 'Someone else asked this')));
    st.setItem('mettleup_feedback_sender', 'old-sender-id-1234');
    expect(readHistory(st, 'g1:owner')).toEqual([]);
    expect(st.getItem('mettleup_help_questions')).toBeNull();
    expect(st.getItem('mettleup_feedback_sender')).toBeNull();
    st.setItem('mettleup_feedback_sender', 'old-sender-id-1234');
    expect(senderId(st, 'g1:owner')).not.toBe('old-sender-id-1234');
    expect(st.getItem('mettleup_feedback_sender')).toBeNull();
  });

  it('Sign out: forgetHelpCopy empties every help key in both stores and nothing else', () => {
    const local = new FakeStorage();
    const session = new FakeStorage();
    saveHistory(q('k1', 'Owner asks'), local, 'g1:owner');
    saveHistory(q('k2', 'Staff asks'), local, 'g1:s1');
    senderId(local, 'g1:owner');
    saveHistory(q('k3', 'Demo asks'), session, 'demo:owner');
    senderId(session, 'demo:owner');
    local.setItem('forgeai.cloudGym.v1', '{}');
    forgetHelpCopy([local, session]);
    expect([...local.m.keys()]).toEqual(['forgeai.cloudGym.v1']);
    expect([...session.m.keys()]).toEqual([]);
    expect(readHistory(local, 'g1:owner')).toEqual([]);
  });
});

// ------------------------------------------------------------------ R-1320: the questions follow the person

const KEY = 'session-key-0123456789abcdef';
const ME = `p-${'a'.repeat(40)}`;
const DAY_MS = 24 * 60 * 60 * 1000;
const iso = (ago: number) => new Date(Date.now() - ago).toISOString();
const secretOf = (n: number) => `secret-${n}-0123456789abcdefghij`;

/** One question as /api/help/mine sends it. */
function item(id: number, extra: Record<string, unknown> = {}) {
  return { id, at: iso(id * 60_000), text: `Question ${id}`, answer: '', covered: 'none', helped: '', reply: '', replyAt: '', replies: [], ...extra };
}
/** Our reply, `ago` ms old, in the three fields the server sends. */
function replied(ago: number, ...texts: string[]) {
  const replies = texts.map((text, i) => ({ text, at: iso(ago - i * 1000) }));
  const last = replies[replies.length - 1];
  return { reply: last.text, replyAt: last.at, replies };
}
/** This browser signed in to a gym as one person; `run` gets its storage. */
async function signedIn(run: (st: FakeStorage, scope: string) => Promise<void>, staffId = 's1') {
  const st = new FakeStorage();
  st.setItem('forgeai.cloudGym.v1', JSON.stringify({ gymId: 'g1', ownerKey: KEY, joinCode: 'IRON42', name: 'G', demo: false, online: true, person: { staffId, name: 'Test Desk', phone: '9000000001', role: 'staff' } }));
  vi.stubGlobal('localStorage', st);
  try {
    await run(st, `g1:${staffId}`);
  } finally {
    vi.unstubAllGlobals();
    forgetHelpCopy([st]);
  }
}
const signOut = (st: FakeStorage) => {
  forgetHelpCopy([st]);
  st.removeItem('forgeai.cloudGym.v1');
};

describe('R-1320: my questions on every device', () => {
  it('second device: an empty browser gets the question, the answer and the replies; the sign-in key goes in the header', async () => {
    await signedIn(async (st) => {
      const calls: { url: string; init: RequestInit }[] = [];
      const f = (async (url: string, init: RequestInit) => {
        calls.push({ url, init });
        return Response.json({ sender: ME, items: [item(7, { answer: 'Open Plans.', covered: 'yes', helped: 'no', ...replied(1000, 'First.', 'Second.') })] });
      }) as unknown as typeof fetch;
      const [got] = await syncHelp(KEY, f, st);
      expect(calls[0].url).toBe('/api/help/mine');
      expect((calls[0].init.headers as Record<string, string>)['X-Forge-Key']).toBe(KEY);
      expect(JSON.parse(String(calls[0].init.body))).toEqual({ sender: '', keys: [] });
      expect(got).toMatchObject({ id: 7, key: 'server-question-0000000007', text: 'Question 7', waiting: false, answer: 'Open Plans.', ai: true, rated: 'no', reply: 'Second.', replySeen: false });
      expect(got.replies.map((x) => x.text)).toEqual(['First.', 'Second.']);
      expect(readHistory(st)).toEqual([got]);
      // The person's number is this browser's number now: a new question belongs to the person at once.
      expect(senderId(st)).toBe(ME);
      // No made-up key is ever sent.
      const again = fakeFetch(200, { sender: ME, items: [] });
      await syncHelp(KEY, again.fn, st);
      expect(again.calls[0].body).toEqual({ sender: '', keys: [] });
      const replies = fakeFetch(200, { items: [] });
      await refreshHistory(replies.fn, st);
      expect(replies.calls).toHaveLength(0);
    });
  });

  it('gym without sign-in and the demo gym: no key, so nothing is asked and nothing changes', async () => {
    await signedIn(async (st) => {
      saveHistory(q('k1', 'Local'), st);
      const f = fakeFetch(200, { sender: ME, items: [] });
      expect((await syncHelp('', f.fn, st)).map((x) => x.text)).toEqual(['Local']);
      expect(f.calls).toHaveLength(0);
      // The server knows the gym as a demo: an empty number changes nothing at all.
      const before = JSON.stringify([...st.m]);
      expect(await syncHelp(KEY, fakeFetch(200, { sender: '', items: [] }).fn, st)).toHaveLength(1);
      expect(JSON.stringify([...st.m])).toBe(before);
    });
  });

  it('questions from before the update: the old number and the secrets go, the old number stays until every question came back', async () => {
    await signedIn(async (st, scope) => {
      const old = senderId(st);
      const mineList = [1, 2].map((n) => ({ ...addQuestion([], secretOf(n), `Before ${n}`, Date.now() - n * 60_000)[0], id: n, waiting: false }));
      saveHistory(mineList, st);
      const first = fakeFetch(200, { sender: ME, items: [item(1, { key: secretOf(1) })] });
      await syncHelp(KEY, first.fn, st);
      expect(first.calls[0].body).toEqual({ sender: old, keys: [secretOf(1), secretOf(2)] });
      expect(senderId(st)).toBe(ME);
      expect(st.getItem(`mettleup_feedback_sender_old:${scope}`)).toBe(old);
      expect(readHistory(st).map((x) => x.key)).toEqual([secretOf(1), secretOf(2)]);
      const second = fakeFetch(200, { sender: ME, items: [item(1, { key: secretOf(1) }), item(2, { key: secretOf(2) })] });
      await syncHelp(KEY, second.fn, st);
      expect(second.calls[0].body).toEqual({ sender: old, keys: [secretOf(1), secretOf(2)] });
      expect(st.getItem(`mettleup_feedback_sender_old:${scope}`)).toBeNull();
      const third = fakeFetch(200, { sender: ME, items: [] });
      await syncHelp(KEY, third.fn, st);
      expect(third.calls[0].body.sender).toBe('');
    });
  });

  it('a question on its way: no old number goes, the number stays, and the question shows one time and gets its answer', async () => {
    await signedIn(async (st) => {
      const old = senderId(st);
      saveHistory(addQuestion([], secretOf(1), 'On its way', Date.now()), st);
      const f = fakeFetch(200, { sender: ME, items: [item(5, { key: secretOf(1), text: 'On its way', covered: '' })] });
      const list = await syncHelp(KEY, f.fn, st);
      expect(f.calls[0].body).toEqual({ sender: '', keys: [secretOf(1)] });
      expect(list.map((x) => [x.key, x.id, x.waiting])).toEqual([[secretOf(1), 5, true]]);
      expect(senderId(st)).toBe(old);
      const done = await syncHelp(KEY, fakeFetch(200, { sender: ME, items: [item(5, { key: secretOf(1), text: 'On its way', answer: 'Here.', covered: 'yes' })] }).fn, st);
      expect(done.map((x) => [x.waiting, x.answer])).toEqual([[false, 'Here.']]);
    });
  });

  it('a question sent while the list is read for the first time: it stays, and it belongs to the person after the next look', async () => {
    await signedIn(async (st) => {
      const old = senderId(st);
      const during = (async () => {
        await sendFeedback('Sent meanwhile', 'more/feedback', fakeFetch(201, { ok: true, id: 9, answer: 'Yes.', ai: true, covered: true }).fn, st, KEY);
        return Response.json({ sender: ME, items: [] });
      }) as unknown as typeof fetch;
      const list = await syncHelp(KEY, during, st);
      expect(list.map((x) => x.text)).toEqual(['Sent meanwhile']);
      const next = fakeFetch(200, { sender: ME, items: [item(9, { key: list[0].key, text: 'Sent meanwhile' })] });
      await syncHelp(KEY, next.fn, st);
      expect(next.calls[0].body).toEqual({ sender: old, keys: [list[0].key] });
    });
  });

  it('the answer comes after "Sign out", or after another person signed in: nothing is written', async () => {
    for (const after of ['out', 'other', 'same person again']) {
      await signedIn(async (st) => {
        saveHistory(q('k1', 'Mine'), st);
        const gym = st.getItem('forgeai.cloudGym.v1') as string;
        const late = (async () => {
          signOut(st);
          if (after === 'other') st.setItem('forgeai.cloudGym.v1', gym.replace('"s1"', '"s2"'));
          if (after === 'same person again') st.setItem('forgeai.cloudGym.v1', gym);
          return Response.json({ sender: ME, items: [item(1)] });
        }) as unknown as typeof fetch;
        await syncHelp(KEY, late, st);
        expect([...st.m.keys()].filter((k) => k.startsWith('mettleup_')), after).toEqual([]);
      });
    }
  });

  it('the answer comes after a switch to another branch, with no sign-out: neither list is touched', async () => {
    await signedIn(async (st) => {
      saveHistory(q('k1', 'Mine'), st);
      const gym = st.getItem('forgeai.cloudGym.v1') as string;
      const late = (async () => {
        st.setItem('forgeai.cloudGym.v1', gym.replace('"g1"', '"g2"'));
        return Response.json({ sender: ME, items: [item(1)] });
      }) as unknown as typeof fetch;
      await syncHelp(KEY, late, st);
      expect(readHistory(st), 'the list of the other branch').toEqual([]);
      st.setItem('forgeai.cloudGym.v1', gym);
      expect(readHistory(st).map((x) => x.text)).toEqual(['Mine']);
    });
  });

  it('another branch is open than the key is for: nothing is asked', async () => {
    await signedIn(async (st) => {
      const f = fakeFetch(200, { sender: ME, items: [item(1)] });
      await syncHelp('the-key-of-the-other-branch-1', f.fn, st);
      expect(f.calls).toHaveLength(0);
    });
  });

  it('R-1323: the list of the person cannot be read: a reply to a question of this browser still comes; after 401 nothing is asked', async () => {
    await signedIn(async (st) => {
      senderId(st);
      saveHistory([{ ...q('k1', 'Mine')[0], key: secretOf(1), waiting: false, id: 5 }], st);
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const urls: string[] = [];
      const box = (status: number) =>
        (async (url: string) => {
          urls.push(url);
          return url === '/api/help/mine' ? Response.json({}, { status }) : Response.json({ items: [{ key: secretOf(1), id: 5, answer: '', ...replied(1000, 'Here it is.') }] });
        }) as unknown as typeof fetch;
      expect((await syncHelp(KEY, box(401), st))[0].reply).toBe('');
      expect(urls).toEqual(['/api/help/mine']);
      expect((await syncHelp(KEY, box(503), st))[0].reply).toBe('Here it is.');
      expect(urls.slice(1)).toEqual(['/api/help/mine', '/api/help/replies']);
      spy.mockRestore();
    });
  });

  it('R-1323: "Did this solve it?" names the old number of this browser too, while it is kept', async () => {
    await signedIn(async (st) => {
      const old = senderId(st);
      saveHistory([{ ...q('k1', 'Mine')[0], key: secretOf(1), waiting: false, id: 5 }], st);
      await syncHelp(KEY, fakeFetch(200, { sender: ME, items: [] }).fn, st);
      const f = fakeFetch(200, { ok: true });
      expect(await rateHelp(5, 'yes', f.fn)).toBe(true);
      expect(f.calls[0].body).toEqual({ id: 5, sender: ME, helped: 'yes', old });
    });
  });

  it('R-1323: the question moved a moment before the tap: the number is asked for, and the tap goes out once more', async () => {
    await signedIn(async (st) => {
      const old = senderId(st);
      saveHistory([{ ...q('k1', 'Mine')[0], key: secretOf(1), waiting: false, id: 5 }], st);
      const sent: string[] = [];
      const box = (async (url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body)) as { sender: string };
        sent.push(`${url} ${body.sender}`);
        if (url === '/api/help/mine') return Response.json({ sender: ME, items: [item(5, { key: secretOf(1), text: 'Mine' })] });
        return Response.json({}, { status: body.sender === ME ? 200 : 404 });
      }) as unknown as typeof fetch;
      expect(await rateHelp(5, 'yes', box)).toBe(true);
      expect(sent).toEqual([`/api/help/rate ${old}`, `/api/help/mine ${old}`, `/api/help/rate ${ME}`]);
      // Refused under the person's own number too: no third try.
      sent.length = 0;
      const no = (async (url: string) => (sent.push(url), url === '/api/help/mine' ? Response.json({ sender: ME, items: [] }) : Response.json({}, { status: 404 }))) as unknown as typeof fetch;
      expect(await rateHelp(5, 'yes', no)).toBe(false);
      expect(sent).toEqual(['/api/help/rate', '/api/help/mine']);
    });
  });

  it('R-1323: signed out while the replies are on their way: nothing is written', async () => {
    await signedIn(async (st, scope) => {
      senderId(st);
      saveHistory([{ ...q('k1', 'Mine')[0], key: secretOf(1), waiting: false, id: 5 }], st);
      const late = (async () => {
        signOut(st);
        return Response.json({ items: [{ key: secretOf(1), id: 5, answer: '', ...replied(1000, 'Late.') }] });
      }) as unknown as typeof fetch;
      await refreshHistory(late, st);
      expect([...st.m].filter(([k, v]) => k.includes(scope) || v.includes('Late.'))).toEqual([]);
    });
  });

  it('the server does not answer: the list and the numbers stay, and the log holds the status only', async () => {
    await signedIn(async (st) => {
      senderId(st);
      saveHistory(q('k1', 'Private words'), st);
      const before = JSON.stringify([...st.m]);
      const lines: string[] = [];
      const spy = vi.spyOn(console, 'warn').mockImplementation((...a) => void lines.push(a.map(String).join(' ')));
      const down = (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch;
      for (const f of [fakeFetch(503, { error: 'Try again in a minute.' }).fn, fakeFetch(401, {}).fn, down]) {
        expect((await syncHelp(KEY, f, st)).map((x) => x.text)).toEqual(['Private words']);
      }
      spy.mockRestore();
      expect(JSON.stringify([...st.m])).toBe(before);
      expect(lines).toHaveLength(4); // 503 is asked a second way (R-1323), 401 is not
      expect(lines[0]).toContain('503');
      expect(lines.join(' ')).not.toMatch(/Private|session-key|secret-/);
    });
  });

  it('read at the desk, signed out, signed in again there: the reply is not New; a reply that nobody read is', async () => {
    await signedIn(async (st) => {
      const gym = st.getItem('forgeai.cloudGym.v1') as string;
      const mine = { sender: ME, items: [item(1, replied(DAY_MS, 'Read this.'))] };
      expect(unseenReplies(await syncHelp(KEY, fakeFetch(200, mine).fn, st))).toBe(1);
      expect(markHistorySeen('another-question', st).map((x) => x.replySeen), 'only the reply that was on the screen').toEqual([false]);
      markHistorySeen(readHistory(st)[0].key, st);
      signOut(st);
      expect(st.getItem('mettleup_help_read')).toBe(JSON.stringify([`1:${mine.items[0].replyAt}`]));
      st.setItem('forgeai.cloudGym.v1', gym);
      const more = { sender: ME, items: [...mine.items, item(2, replied(DAY_MS, 'New one.'))] };
      const back = await syncHelp(KEY, fakeFetch(200, more).fn, st);
      expect(back.map((x) => [x.id, x.replySeen])).toEqual([[1, true], [2, false]]);
    });
  });

  it('a reply read before the update is not New after the next sign-in either', async () => {
    await signedIn(async (st) => {
      const gym = st.getItem('forgeai.cloudGym.v1') as string;
      const server = item(1, { key: secretOf(1), ...replied(DAY_MS, 'Read long ago.') });
      saveHistory([{ ...addQuestion([], secretOf(1), 'Old', Date.now())[0], id: 1, waiting: false, reply: server.reply, replyAt: server.replyAt, replies: server.replies, replySeen: true }], st);
      await syncHelp(KEY, fakeFetch(200, { sender: ME, items: [server] }).fn, st);
      signOut(st);
      st.setItem('forgeai.cloudGym.v1', gym);
      expect(unseenReplies(await syncHelp(KEY, fakeFetch(200, { sender: ME, items: [{ ...server, key: undefined }] }).fn, st))).toBe(0);
    });
  });

  it("with a sign-in key a question carries only the gym's code; a delete request carries nothing of the gym", async () => {
    await signedIn(async (st) => {
      const f = fakeFetch(201, { ok: true, id: 1 });
      await sendFeedback('With key', 'more/feedback', f.fn, st, KEY);
      await sendFeedback('Delete our gym', 'more/data', f.fn, st);
      expect(f.calls[0].body.gym).toBe('IRON42');
      expect(Object.keys(f.calls[0].body).sort()).toEqual(['app', 'device', 'gym', 'once', 'replyKey', 'screen', 'sender', 'source', 'text']);
      expect(f.calls[1].body).not.toHaveProperty('gym');
      expect(JSON.stringify(f.calls.map((c) => c.body))).not.toMatch(/session-key|Test Desk|9000000001|\bg1\b/);   // a whole word: a random key can hold "g1" (TF-580)
    });
  });

  it('"Send" again after a lost answer keeps the number of the first try, also when the number changed in between', async () => {
    await signedIn(async (st, scope) => {
      const old = senderId(st);
      const lost = (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch;
      expect((await sendFeedback('Asked twice', 'more/feedback', lost, st, KEY)).ok).toBe(false);
      await syncHelp(KEY, fakeFetch(200, { sender: ME, items: [] }).fn, st);
      expect(senderId(st)).toBe(ME);
      const f = fakeFetch(201, { ok: true, id: 3 });
      await sendFeedback('Asked twice', 'more/feedback', f.fn, st, KEY);
      expect(f.calls[0].body.sender).toBe(old);
      // The question lies under the old number: it stays known, so the next look moves the question to the person.
      expect(st.getItem(`mettleup_feedback_sender_old:${scope}`)).toBe(old);
    });
  });

  it('the page hears of a change only when the saved list really changed', async () => {
    const heard: string[] = [];
    vi.stubGlobal('window', { dispatchEvent: (e: Event) => heard.push(e.type) });
    try {
      const st = new FakeStorage();
      saveHistory(q('k1', 'One'), st, 'local');
      saveHistory(q('k1', 'One'), st, 'local');
      expect(heard).toEqual([HELP_CHANGED_EVENT]);
      expect(HELP_CHANGED_EVENT).toBe('forgeai:help-changed');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

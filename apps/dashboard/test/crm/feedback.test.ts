/** More → Send feedback (launch H7): what is sent, and the words for each answer. */
import { describe, expect, it, vi } from 'vitest';

import {
  FEEDBACK_WORDS,
  feedbackAnswer,
  forgetHelpCopy,
  helpScope,
  markHistorySeen,
  rateHelp,
  readHistory,
  refreshHistory,
  saveHistory,
  sendFeedback,
  senderId,
} from '../../src/crm/logic/feedback';
import { addQuestion, type HelpQuestion } from '../../src/crm/logic/helpHistory';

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
  it('sends the trimmed text as the admin app to the same site, nothing about the gym', async () => {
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
    expect(markHistorySeen(store)[0].replySeen).toBe(true);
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

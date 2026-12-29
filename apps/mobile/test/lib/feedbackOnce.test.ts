// R-946: a help question sent again before it went through (the answer was lost, or a second tap) carries the same
// once id and the same reply secret, so the help box saves it once and its answer stays readable on this phone.
// After it goes through, the same words are a new question.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ sent: [] as Record<string, unknown>[], lost: 0, connected: true }));

vi.mock('@/lib/fetchTimeout', () => ({
  fetchWithTimeout: async (_url: string, init: { body: string }) => {
    h.sent.push(JSON.parse(init.body) as Record<string, unknown>);
    if (h.lost > 0) {
      h.lost -= 1;
      throw new Error('Network request failed');
    }
    return new Response(JSON.stringify({ ok: true, id: 7, answer: 'Tap Workout, then Start.', ai: true }), { status: 201 });
  },
}));
vi.mock('@react-native-community/netinfo', () => ({ default: { fetch: async () => ({ isConnected: h.connected }) } }));
vi.mock('@/lib/helpHistoryStore', () => ({ useHelpHistory: { getState: () => ({ add: async () => undefined, settle: async () => undefined }) } }));
vi.mock('@/db', () => ({ getMeta: async () => 'install-12345678', setMeta: async () => undefined }));
vi.mock('@/db/writeQueue', () => ({ enqueueWrite: async (fn: () => Promise<void>) => fn() }));
vi.mock('@/shop/noticeAlertsRun', () => ({ gymPopupsLine: async () => '' }));
vi.mock('react-native', () => ({
  Platform: { OS: 'android', constants: { Model: 'Pixel 8', Brand: 'google', Release: '15' } },
  default: { getItem: async () => null },
}));

import { sendFeedback } from '@/lib/feedback';

const ID = /^[A-Za-z0-9]{16}-[0-9a-f]{8}$/;

beforeEach(() => {
  h.sent.length = 0;
  h.lost = 0;
  h.connected = true;
});

describe('R-946 help questions are saved once', () => {
  it('every try of one send (help box, then backup box) carries the same once id', async () => {
    h.lost = 1;
    const r = await sendFeedback('How do I start?', { screen: 'settings' });
    expect(r.ok).toBe(true);
    expect(h.sent).toHaveLength(2);
    expect(h.sent[0]!.once).toMatch(ID);
    expect(h.sent[1]!.once).toBe(h.sent[0]!.once);
  });

  it('sending the same words again after a lost answer keeps the id and the reply secret; after success a new one', async () => {
    h.lost = 2; // the help box and the backup box both give no answer
    const first = await sendFeedback('Where are my plans?', { screen: 'settings' });
    expect(first).toEqual({ ok: false, words: 'We could not confirm this was sent. Try again.' });
    const again = await sendFeedback('Where are my plans?', { screen: 'settings' });
    expect(again.ok).toBe(true);
    const next = await sendFeedback('Where are my plans?', { screen: 'settings' });
    expect(next.ok).toBe(true);
    const ids = h.sent.map((b) => b.once);
    expect(ids[2]).toBe(ids[0]);
    expect(h.sent[2]!.replyKey).toBe(h.sent[0]!.replyKey);
    expect(ids[3]).not.toBe(ids[0]);
    expect(h.sent[3]!.replyKey).not.toBe(h.sent[0]!.replyKey);
  });

  it('R-1145: with no internet the words name the internet, and the second send keeps its once id', async () => {
    h.lost = 2;
    h.connected = false;
    expect(await sendFeedback('Can I pause my plan?', { screen: 'settings' })).toEqual({
      ok: false,
      words: "Couldn't send. Check your internet and try again. Your message is still here.",
    });
    h.connected = true;
    expect((await sendFeedback('Can I pause my plan?', { screen: 'settings' })).ok).toBe(true);
    expect(h.sent[2]!.once).toBe(h.sent[0]!.once);
  });

  it('different words are a different question', async () => {
    await sendFeedback('One', {});
    await sendFeedback('Two', {});
    expect(h.sent[0]!.once).not.toBe(h.sent[1]!.once);
  });
});

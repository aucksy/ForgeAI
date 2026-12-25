/**
 * R-1136 (openspec/changes/alerts-and-changes-in-time): a message the member read is "seen" at the gym too. Read with
 * internet: at once. Read with no internet: at the next read of the messages that works, one time. The real gym actions
 * and the real message list; only the gym's server is a stand-in. Made-up data.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  store: new Map<string, string>(),
  /** Each time the gym was told what was seen: with which member key, and which messages. */
  told: [] as { key: string; ids: string[] }[],
  online: true,
  /** What the gym has as seen. */
  seenThere: new Set<string>(),
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => h.store.get(k) ?? null,
    setItem: async (k: string, v: string) => void h.store.set(k, v),
    removeItem: async (k: string) => void h.store.delete(k),
  },
  Platform: { OS: 'test', select: (o: Record<string, unknown>) => o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
}));
// The pop-ups of the messages: test/shop/noticeAlerts.test.ts.
vi.mock('@/shop/noticeAlertsRun', () => ({ afterInboxRefresh: async () => undefined }));
vi.mock('@/shop/gymApi', async () => {
  const { inboxFromRows } = await import('@/shop/inbox');
  const offline = { ok: false, error: { kind: 'offline', message: '' } };
  const row = (id: string, createdAt: string) => ({ id, kind: 'offer', title: `News ${id}`, body: '', createdAt, seen: h.seenThere.has(id) });
  return {
    apiMessages: async () => (h.online ? { ok: true, data: inboxFromRows([row('a', '2026-12-24T04:00:00Z'), row('b', '2026-12-24T05:00:00Z')]) } : offline),
    apiSawMessages: async (key: string, ids: string[]) => {
      h.told.push({ key, ids: [...ids] });
      if (!h.online) return offline;
      for (const id of ids) h.seenThere.add(id);
      return { ok: true, data: ids.length };
    },
  };
});

import { markInboxSeen, refreshInbox } from '@/shop/gymActions';
import { useGymShop } from '@/shop/gymStore';
import { unreadCount } from '@/shop/inbox';
import { useGymInbox } from '@/shop/inboxStore';
import type { GymLink } from '@/shop/types';

const LINK = { memberKey: 'key-1', memberId: 'm1', gymId: 'g1', gymName: 'QA UAT Gym', joinCode: 'ABC123', name: 'Asha', brand: null } as unknown as GymLink;
const unread = (): number => unreadCount(useGymInbox.getState().messages);

beforeEach(async () => {
  h.store.clear();
  h.told.length = 0;
  h.online = true;
  h.seenThere = new Set(['a']);
  useGymInbox.getState().clear();
  useGymShop.setState({ link: LINK });
  expect(await refreshInbox()).toBeNull();
  expect(unread()).toBe(1);
});

describe('"seen" reaches the gym', () => {
  it('read with no internet: the gym hears "seen" at the next read that works, one time', async () => {
    h.online = false;
    await markInboxSeen(['b']);
    // Tried, not taken: seen on this phone, not at the gym.
    expect([h.told.length, unread(), h.seenThere.has('b')]).toEqual([1, 0, false]);
    expect(useGymInbox.getState().unsent).toEqual(['b']);
    // A read that fails sends nothing and keeps the mark.
    expect(await refreshInbox()).toContain('No internet');
    expect([h.told.length, useGymInbox.getState().unsent]).toEqual([1, ['b']]);

    h.online = true;
    h.told.length = 0;
    expect(await refreshInbox()).toBeNull();
    expect(h.told).toEqual([{ key: 'key-1', ids: ['b'] }]);
    expect([h.seenThere.has('b'), unread(), useGymInbox.getState().unsent]).toEqual([true, 0, []]);
    await refreshInbox();
    expect(h.told).toHaveLength(1);
  });

  it("read with internet: the gym hears \"seen\" at once, with this member's key and these messages", async () => {
    await markInboxSeen(['b']);
    expect(h.told).toEqual([{ key: 'key-1', ids: ['b'] }]);
    expect([h.seenThere.has('b'), unread(), useGymInbox.getState().unsent]).toEqual([true, 0, []]);
    await refreshInbox();
    expect(h.told).toHaveLength(1);
  });

  it('negative: nothing read, or in no gym: the gym hears nothing', async () => {
    await markInboxSeen([]);
    useGymShop.setState({ link: null });
    await markInboxSeen(['b']);
    expect(h.told).toEqual([]);
  });
});

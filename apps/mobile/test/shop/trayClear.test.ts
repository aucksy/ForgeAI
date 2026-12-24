/**
 * R-1136 (D7): a gym message that the member READ in the app takes its pop-up out of the phone's list. Only that one:
 * an unread message, a reply that lands during the read, and the rest and workout notifications stay.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

import { clearReadPopups, readPopupIds, setTrayForTest, shownPopupIds } from '@/shop/trayClear';

const SRC = join(__dirname, '..', '..', 'src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8').replace(/\r\n/g, '\n');

let list: string[] = [];
let refuse: string[] = [];
const tray = {
  getPresentedNotificationsAsync: async () => list.map((identifier) => ({ request: { identifier } })),
  dismissNotificationAsync: async (id: string): Promise<void> => {
    if (refuse.includes(id)) throw new Error('refused');
    list = list.filter((x) => x !== id);
  },
};

const REST = ['forgeai-rest-end', 'forgeai-hold-end', 'forgeai-workout-ongoing'];

beforeEach(() => {
  list = [];
  refuse = [];
  setTrayForTest(tray);
});

describe('which pop-ups a read takes away', () => {
  it('news a and b shown, a read: only a goes', () => {
    expect(readPopupIds('news', ['a'], ['gym-notice-a', 'gym-notice-b', ...REST])).toEqual(['gym-notice-a']);
  });

  it('the one pop-up for many new messages goes with the read, and stays when nothing was read', () => {
    expect(readPopupIds('news', ['a', 'b', 'c', 'd'], ['gym-notices-many', ...REST])).toEqual(['gym-notices-many']);
    expect(readPopupIds('news', [], ['gym-notices-many', 'gym-notice-b'])).toEqual([]);
  });

  it('a trainer\'s reply goes by its id, and no gym reply with it', () => {
    expect(readPopupIds('trainer', ['q1'], ['trainer-reply-q1', 'trainer-reply-q2', 'gym-talk-reply-m1', ...REST])).toEqual(['trainer-reply-q1']);
  });

  it('both gym reply ids go, and nothing else of the gym', () => {
    const shown = ['gym-talk-reply-m1', 'gym-gym_reply-77', 'gym-notice-a', 'gym-workout_plan-5', 'gym-offer-3', 'trainer-reply-q1', ...REST];
    expect(readPopupIds('gym', [], shown)).toEqual(['gym-talk-reply-m1', 'gym-gym_reply-77']);
  });

  it('an id that was not in the list before the read is not named', () => {
    expect(readPopupIds('news', ['a'], [])).toEqual([]);
    expect(readPopupIds('trainer', ['q1'], ['gym-notice-q1'])).toEqual([]);
  });
});

describe('the phone\'s list', () => {
  it('a reply that lands during the read keeps its pop-up', async () => {
    list = ['gym-gym_reply-1', ...REST];
    const before = await shownPopupIds();
    list.push('gym-gym_reply-2');
    await clearReadPopups('gym', [], before);
    expect(list).toEqual([...REST, 'gym-gym_reply-2']);
  });

  it('a refused call throws nothing, writes a line, and the others still go', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    list = ['gym-notice-a', 'gym-notice-b'];
    refuse = ['gym-notice-a'];
    await clearReadPopups('news', ['a', 'b'], await shownPopupIds());
    expect(list).toEqual(['gym-notice-a']);
    setTrayForTest({ ...tray, getPresentedNotificationsAsync: async () => Promise.reject(new Error('no list')) });
    expect(await shownPopupIds()).toEqual([]);
    expect(warn.mock.calls.map((c) => String(c[0]).startsWith('[ForgeErr] pop-ups:'))).toEqual([true, true]);
    warn.mockRestore();
  });

  it('a phone without the notifications part: nothing, and no throw', async () => {
    setTrayForTest(null);
    expect(await shownPopupIds()).toEqual([]);
    await clearReadPopups('news', ['a'], ['gym-notice-a']);
  });
});

describe('who may take a pop-up away (the source)', () => {
  it('Message your gym reads the phone\'s list BEFORE it asks the gym, and clears only what the gym answered', () => {
    const src = read('shop/GymTalkScreen.tsx');
    const body = src.slice(src.indexOf('const fetchAll = useCallback('), src.indexOf('const pickKind ='));
    const shownAt = body.indexOf('const shown = await shownPopupIds()');
    expect(shownAt).toBeGreaterThan(0);
    expect(shownAt).toBeLessThan(body.indexOf('Promise.all('));
    expect(body).toMatch(/if \(talk\) void clearReadPopups\('gym', \[\], shown\)/);
    expect(body).toMatch(/if \(ask\) void clearReadPopups\('trainer', ask\.list\.filter\(\(q\) => q\.answeredAt\)\.map\(\(q\) => q\.id\), shown\)/);
    // The member left the page, or the app, before the gym answered: nothing was read.
    expect(body).toMatch(/if \(onPage\.current && AppState\.currentState === 'active'\) \{/);
  });

  it('Messages marks and clears only what is on the screen in front of the member', () => {
    const src = read('shop/InboxScreen.tsx');
    expect(src).toMatch(/if \(!unseen \|\| !focused \|\| !front\) return;/);
    expect(src).toMatch(/void markInboxSeen\(ids\);\n\s+void shownPopupIds\(\)\.then\(\(shown\) => clearReadPopups\('news', ids, shown\)\);/);
  });

  it('the background jobs never take one away', () => {
    for (const f of ['shop/noticeAlertsRun.ts', 'shop/askReplySync.ts', 'shop/talkReplyAlerts.ts', 'shop/noticeTask.ts']) {
      expect(read(f), f).not.toContain('trayClear');
    }
  });
});

/** R-1402 (openspec gym-feed, 1.16): the Gym feed of the demo gym, read through the page's own calls. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEMO_FEED } from '../../src/crm/demo/demoFeed';
import { makeDemoServer } from '../../src/crm/demo/demoServer';
import { buildShowcase } from '../../src/crm/demo/showcase';
import type { DateISO } from '../../src/crm/logic/dates';
import type { FeedAnswer } from '../../src/crm/logic/feedPanel';
import { answerReport, getFeed, showPost, stopMember, switchFeed } from '../../src/crm/shop/feedApi';
import { lockForDemo } from '../../src/lib/demoLock';
import { serveDemo } from '../../src/lib/demoServerSlot';

const TODAY = '2026-11-14' as DateISO;
const KEY = 'demo-session-key-owner-0001';
const net = vi.fn();
const feed = async (): Promise<FeedAnswer> => {
  const f = await getFeed(KEY);
  if (typeof f === 'string') throw new Error(f);
  return f;
};

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-14T10:00:00+05:30'));
  lockForDemo();
  vi.stubGlobal('fetch', net);
});
beforeEach(() => serveDemo(makeDemoServer(buildShowcase(TODAY), TODAY, () => new Date(2026, 10, 14, 10, 0).getTime())));
afterAll(() => {
  serveDemo(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the demo gym', () => {
  it('14 members share, 24 workouts of the 12 days before, one report, one removed; nothing after the demo day', async () => {
    const f = await feed();
    expect([f.on, f.canStop, f.sharing, f.reports.length, f.removed.length, f.stopped.length]).toEqual([true, true, DEMO_FEED.people, 1, 1, 0]);
    expect(f.posts.length + f.removed.length).toBe(DEMO_FEED.posts);
    const days = [...f.posts, ...f.removed].map((p) => p.day);
    expect([days.every((d) => d < TODAY), days.every((d) => d >= '2026-11-02')]).toEqual([true, true]);
    expect(new Set([...f.posts, ...f.removed].map((p) => p.roster)).size).toBe(DEMO_FEED.people);
    expect(f.members).toBeGreaterThan(f.sharing);
    expect(f.posts.map((p) => p.id)).toEqual([...f.posts.map((p) => p.id)].sort((a, b) => b - a));
  });

  it('remove, put back, answer the report, stop, allow and switch change the page', async () => {
    const before = await feed();
    const id = before.posts[0]!.id;
    expect(await showPost(KEY, id, false)).toBe(true);
    expect((await feed()).removed.map((p) => p.id)).toContain(id);
    expect(await showPost(KEY, id, true)).toBe(true);
    expect((await feed()).posts[0]!.id).toBe(id);
    expect(await answerReport(KEY, before.reports[0]!.id, true)).toBe(true);
    const after = await feed();
    expect([after.reports.length, after.removed.length]).toEqual([0, 2]);
    expect(await answerReport(KEY, before.reports[0]!.id, true), 'answered already').toBe(false);
    const who = after.posts[0]!;
    expect(await stopMember(KEY, who, true, 'Rude words')).toHaveLength(1);
    expect((await feed()).posts.some((p) => p.roster === who.roster)).toBe(false);
    expect(await stopMember(KEY, who, false, null)).toEqual([]);
    await switchFeed(KEY, false);
    expect(await feed()).toMatchObject({ on: false, offAt: TODAY, posts: [] });
    await switchFeed(KEY, true);
    expect((await feed()).posts.length).toBe(after.posts.length);
  });

  it('nothing goes to the internet', () => expect(net).not.toHaveBeenCalled());
});

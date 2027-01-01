// F685 (R-1212): the Hindi help videos about the panel's pages (logic/pageVideos.ts). The button and the lists: e2e/page-videos-uat.spec.mjs.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { PAGE_VIDEO_GROUPS, allVideosFor, checkPageVideos, lengthWords, pageKey, pageVideosFrom, videosFor, type PageVideo } from '../../src/crm/logic/pageVideos';
import { ADMIN_NEWS } from '../../src/crm/logic/whatsNew';

const v = (key: string, pages: string[], owner = false): PageVideo => ({
  key, pages, owner, hindi: 'हिंदी', line: `Line ${key}`, hinglish: `Line ${key} Hinglish`, secs: 60, url: `https://youtu.be/MadeUp_${key}`,
});
const keys = (list: readonly PageVideo[]) => list.map((x) => x.key);

afterEach(() => vi.restoreAllMocks());

describe('the page an address opens', () => {
  it.each([
    ['/', '/'],
    ['/request/8f1c', '/'],
    ['/members', '/members'],
    ['/members/new', '/members'],
    ['/members/f/expired', '/members'],
    ['/members/find/Ravi', '/members'],
    ['/members/app', '/members/app'],
    ['/members/app/find/Ravi', '/members/app'],
    ['/members/import', '/members/import'],
    ['/members/8f1c-22', '/members/:id'],
    ['/money', '/money'],
    ['/money/dues', '/money'],
    ['/money/paid/2027-01-01/Ravi', '/money'],
    ['/attendance', '/attendance'],
    ['/attendance/risk', '/attendance'],
    ['/attendance/qr', '/attendance/qr'],
    ['/enquiries', '/enquiries'],
    ['/enquiries/new', '/enquiries'],
    ['/enquiries/find/Ravi', '/enquiries'],
    ['/messages', '/messages'],
    ['/messages/festival', '/messages'],
    ['/messages/reminders', '/messages/reminders'],
    ['/messages/offer', '/messages/offer'],
    ['/settings', '/settings'],
    ['/settings/app', '/settings'],
    ['/settings/data', '/settings'],
    ['/settings/branding', '/settings/branding'],
    ['/setup/online', '/setup'],
    ['/member-messages/complaint', '/member-messages'],
    ['/trainers/8f1c', '/trainers'],
    ['/plans', '/plans'],
  ])('%s -> %s', (address, page) => expect(pageKey(address)).toBe(page));
});

describe('who sees which video', () => {
  const list = [v('add', ['/members']), v('fix', ['/members/:id', '/members'], true), v('plans', ['/plans'], true), v('spend', ['/expenses'])];

  it('the owner: every video of the page, in the order of the list', () => {
    expect(keys(videosFor('/members', 'owner', list))).toEqual(['add', 'fix']);
    expect(keys(videosFor('/members/8f1c', 'owner', list))).toEqual(['fix']);
    expect(keys(videosFor('/shop', 'owner', list))).toEqual([]);
  });

  it('the front desk: never work of the owner, and nothing on a page it cannot open', () => {
    expect(keys(videosFor('/members', 'staff', list))).toEqual(['add']);
    expect(keys(videosFor('/plans', 'staff', list))).toEqual([]);
    expect(keys(videosFor('/expenses', 'staff', list))).toEqual([]);
  });

  it('all videos: each one once, under the name of its first page; an unknown page is "More"', () => {
    const all = [...list, v('import', ['/members/import', '/members']), v('later', ['/new-page'])];
    const names = (role: 'owner' | 'staff') => allVideosFor(role, all).map((g) => [g.name, keys(g.videos)]);
    expect(names('owner')).toEqual([['Members', ['add', 'import']], ['One member’s page', ['fix']], ['Plans', ['plans']], ['Expenses', ['spend']], ['More', ['later']]]);
    expect(names('staff')).toEqual([['Members', ['add', 'import']], ['More', ['later']]]);
    expect(allVideosFor('owner', [])).toEqual([]);
  });
});

describe('reading the answer', () => {
  it('a bad entry is left out, the others stay', () => {
    const good = v('a', ['/members']);
    const bad = [null, 'x', {}, { ...good, url: '' }, { ...good, url: 'https://evil.example/x' }, { ...good, hindi: ' ' }, { ...good, line: undefined }, { ...good, pages: [] }, { ...good, pages: 'members' }, { ...good, pages: ['members'] }];
    expect(pageVideosFrom({ videos: [...bad, good] })).toEqual([good]);
  });

  it('no Hinglish line: the English one; no length: no length', () => {
    const [got] = pageVideosFrom({ videos: [{ ...v('a', ['/']), hinglish: '', secs: 'long' }] }) ?? [];
    expect([got?.hinglish, got?.secs]).toEqual(['Line a', 0]);
  });

  it('something that is not the list is no answer', () => {
    for (const raw of [null, undefined, 'text', 3, [], {}, { videos: 'x' }]) expect(pageVideosFrom(raw)).toBeNull();
    expect(pageVideosFrom({ videos: [] })).toEqual([]);
  });

  it('the length as people read it', () => {
    expect([153, 60, 59, 605, 0, -4].map(lengthWords)).toEqual(['2:33', '1:00', '0:59', '10:05', '', '']);
  });
});

describe('asking', () => {
  it('never throws: an error, a page in place of JSON, no internet', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const say = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch;
    await checkPageVideos(say('{"error":"no"}', 500));
    await checkPageVideos(say('<!doctype html><title>MettleUp</title>'));
    await checkPageVideos(say('{"error":"no"}'));
    await checkPageVideos((async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch);
    expect(info).toHaveBeenCalledTimes(4);
  });

  it('two that ask at the same time make one call', async () => {
    const calls: unknown[] = [];
    const fn = (async (url: unknown) => { calls.push(url); return new Response('{"videos":[]}'); }) as unknown as typeof fetch;
    await Promise.all([checkPageVideos(fn), checkPageVideos(fn)]);
    expect(calls).toEqual(['/api/panel-videos']);
  });
});

describe('the real list of the server (deploy/panel/panelVideos.js)', () => {
  type Real = { PANEL_VIDEOS: PageVideo[]; panelVideosNow: () => PageVideo[] };
  const path = '../../../../deploy/panel/panelVideos.js';
  const real = async () => (await import(/* @vite-ignore */ path)) as Real;

  it('the panel can read every entry that has a link, and nothing is lost', async () => {
    const { panelVideosNow } = await real();
    expect(pageVideosFrom(JSON.parse(JSON.stringify({ videos: panelVideosNow() })))).toEqual(panelVideosNow());
  });

  it('every page in it is a page of its own here, and its first page has a name', async () => {
    const { PANEL_VIDEOS } = await real();
    for (const video of PANEL_VIDEOS) for (const page of video.pages) expect(pageKey(page.replace(':id', '8f1c')), `${video.key} ${page}`).toBe(page);
    expect(allVideosFor('owner', PANEL_VIDEOS).map((g) => g.name)).not.toContain('More');
    expect(allVideosFor('owner', PANEL_VIDEOS).flatMap((g) => g.videos)).toHaveLength(PANEL_VIDEOS.length);
  });

  it('every page name has its Hinglish', () => {
    expect(PAGE_VIDEO_GROUPS.filter((name) => !(name in HINGLISH))).toEqual([]);
  });

  it('What’s new tells of them, and its button opens a page that has a video', async () => {
    const { panelVideosNow } = await real();
    const line = ADMIN_NEWS.flatMap((e) => e.lines).find((l) => l.text.includes('many pages now have a short Hindi help video'));
    expect(line?.feature).toBe(true);
    expect(videosFor(line?.go?.path ?? '', 'owner', panelVideosNow()).length).toBeGreaterThan(0);
  });
});

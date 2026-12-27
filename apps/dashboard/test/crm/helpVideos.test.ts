/** R-1212: the two Hindi help videos on "Help and feedback": which links show, and the WhatsApp message. */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { HELP_VIDEOS_URL, helpVideosFrom, loadHelpVideos, videoShareHref } from '../../src/crm/logic/helpVideos';
import { ADMIN_NEWS, ADMIN_NEWS_PENDING } from '../../src/crm/logic/whatsNew';

const JOIN = 'https://youtu.be/AbCdEfGhIjK';
const WORKOUT = 'https://www.youtube.com/watch?v=LmNoPqRsTuV';
const answer = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch;

afterEach(() => vi.restoreAllMocks());

describe('the videos that show', () => {
  it('both links: joining first, then the first workout, also when the answer has them the other way', () => {
    const rows = helpVideosFrom({ workout: WORKOUT, join: JOIN });
    expect(rows.map((v) => [v.key, v.url])).toEqual([['join', JOIN], ['workout', WORKOUT]]);
  });

  it('one link gives one row', () => {
    expect(helpVideosFrom({ join: '', workout: WORKOUT }).map((v) => v.key)).toEqual(['workout']);
    expect(helpVideosFrom({ join: JOIN }).map((v) => v.key)).toEqual(['join']);
  });

  it('a link that is not a safe YouTube link, or no text at all, gives no row', () => {
    for (const bad of ['', 'http://youtu.be/AbCdEfGhIjK', 'https://example.com/v', 'https://youtube.com.example.com/watch?v=a', 'javascript:alert(1)', 7, null, {}, ['x']]) {
      expect(helpVideosFrom({ join: bad, workout: bad }), String(bad)).toEqual([]);
    }
    for (const body of [null, undefined, 'text', 3, [], [JOIN]]) expect(helpVideosFrom(body)).toEqual([]);
  });

  it('the small lines have their Hinglish', () => {
    for (const v of helpVideosFrom({ join: JOIN, workout: WORKOUT })) expect(HINGLISH[v.line], v.line).toBeTruthy();
  });
});

describe('asking for the links', () => {
  it('asks the panel’s own site and sends nothing', async () => {
    const calls: unknown[][] = [];
    const fn = (async (...a: unknown[]) => {
      calls.push(a);
      return new Response(JSON.stringify({ join: JOIN, workout: '' }));
    }) as unknown as typeof fetch;
    expect((await loadHelpVideos(fn))?.map((v) => v.key)).toEqual(['join']);
    expect(calls).toEqual([[HELP_VIDEOS_URL]]);
  });

  it('an answer with no video is [], no answer is null and never throws', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await loadHelpVideos(answer('{"join":"","workout":""}'))).toEqual([]);
    expect(await loadHelpVideos(answer('{"error":"not found"}', 404))).toBeNull();
    expect(await loadHelpVideos(answer('<!doctype html><title>MettleUp</title>'))).toBeNull();
    expect(await loadHelpVideos((async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch)).toBeNull();
  });
});

describe('the WhatsApp link', () => {
  it('holds the Hindi message, then the link on its own line, and picks nobody', () => {
    for (const v of helpVideosFrom({ join: JOIN, workout: WORKOUT })) {
      const href = new URL(videoShareHref(v));
      expect(href.origin + href.pathname).toBe('https://wa.me/');
      expect(href.searchParams.get('text')).toBe(`${v.message}\n${v.url}`);
      expect(v.message).toMatch(/[\u0900-\u097F]/);
    }
  });
});

/** The news line goes out in the same commit as the first link, and never before it (tasks 4.1). */
it('What’s new tells of the videos when a link is set, and only then', async () => {
  const path = '../../../../deploy/panel/helpVideos.js';
  const { videosNow } = (await import(/* @vite-ignore */ path)) as { videosNow: () => Record<string, string> };
  const set = Object.values(videosNow()).some(Boolean);
  const told = ADMIN_NEWS.some((e) => e.lines.some((l) => l.text.includes('short Hindi videos for new members')));
  const waits = ADMIN_NEWS_PENDING.some((e) => e.id === 'pending-hindi-videos');
  expect({ told, waits }).toEqual({ told: set, waits: !set });
});

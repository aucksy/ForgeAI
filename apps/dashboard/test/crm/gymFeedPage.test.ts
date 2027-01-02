/**
 * R-1402 (openspec gym-feed, 1.14): which parts of the page "Gym feed" stand there for whom. The taps, the questions and
 * "Cancel" are tested in the real page: e2e/gym-feed-uat.spec.mjs.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({ out: false }));
vi.mock('../../src/crm/logic/feedPanel', async (original) => {
  const real = await original<Record<string, unknown>>();
  return Object.defineProperty({ ...real }, 'FEED_APP_OUT', { enumerable: true, get: () => app.out });
});

import { feedFrom, inviteMessage } from '../../src/crm/logic/feedPanel';
import { FeedPage } from '../../src/crm/ui/screens/GymFeed';

const who = { gym: 'g1', roster: 'm1', name: 'Ravi K', branch: null };
const post = { ...who, id: 2, person: 1, day: '2026-12-30', workout: 'Push day', min: 65, kg: 4250, likes: 3 };
const report = { ...who, id: 7, kind: 'post', reason: 'rude', copy: { workout: 'Push day', ex: [] }, photo: null, on: '2026-12-31', state: 'open', decision: null };
const full = {
  canStop: true, on: true, offAt: null, sharing: 14, members: 120, reports: [report], posts: [post], more: true,
  removed: [{ ...post, id: 9, on: '2026-12-31', by: 'gym', who: 'Sunita' }], photos: [],
  stopped: [{ ...who, roster: 'm2', name: 'Asha M', reason: 'Rude words', by: 'gym', who: 'Ramesh', on: '2026-12-31' }],
};
const page = (answer: object, off = false) => {
  const feed = feedFrom({ ...full, ...answer });
  if (!feed) throw new Error('the answer is not readable');
  const html = renderToStaticMarkup(createElement(FeedPage, { ownerKey: 'k', feed, off, read: async () => true, flash: () => {} }));
  return { html, has: (id: string) => html.includes(`data-testid="${id}"`), buttons: html.match(/<button[^>]*>/g) ?? [] };
};
afterEach(() => {
  app.out = false;
});

describe('the page "Gym feed"', () => {
  it('the owner sees all six parts, the open reports first', () => {
    const p = page({});
    for (const id of ['feed-sharing', 'feed-switch', 'feed-reports', 'feed-posts', 'feed-removed', 'feed-stopped', 'report-stop', 'feed-more']) expect(p.has(id), id).toBe(true);
    expect(p.html.indexOf('feed-reports')).toBeLessThan(p.html.indexOf('feed-sharing'));
    expect(p.html.indexOf('feed-sharing')).toBeLessThan(p.html.indexOf('feed-posts'));
    const calm = page({ reports: [{ ...report, state: 'hq', decision: 'kept' }] }).html;
    expect(calm.indexOf('feed-sharing')).toBeLessThan(calm.indexOf('feed-reports'));
  });

  it('the desk can answer, remove and put back, and has no switch and no "Stop this member"', () => {
    const p = page({ canStop: false, stopped: [] });
    for (const id of ['report-remove', 'report-keep', 'post-menu', 'post-back']) expect(p.has(id), id).toBe(true);
    for (const id of ['feed-switch', 'feed-stopped', 'report-stop', 'member-allow']) expect(p.has(id), id).toBe(false);
    expect(p.html).not.toContain('Stop this member');
  });

  it('what MettleUp decided has no button for the gym', () => {
    const p = page({ posts: [], reports: [{ ...report, state: 'hq', decision: 'removed' }], removed: [{ ...post, by: 'hq' }], stopped: [{ ...who, by: 'hq', reason: 'x' }] });
    expect(p.html).toContain('Decided by MettleUp: removed');
    expect(p.has('report-by')).toBe(false);
    expect(p.html).toContain('Removed by MettleUp');
    expect(p.html).toContain('Stopped by MettleUp');
    for (const id of ['report-remove', 'report-keep', 'post-back', 'member-allow']) expect(p.has(id), id).toBe(false);
  });

  it('a reported photo stands there large enough to judge; a reported workout has none', () => {
    expect(page({ reports: [{ ...report, kind: 'person', reason: 'photo', photo: '/9j/AAAA' }] }).has('report-photo')).toBe(true);
    expect(page({ reports: [{ ...report, photo: '/9j/AAAA' }] }).has('report-photo')).toBe(false);
  });

  it('without internet every button and the switch are off', () => {
    const p = page({}, true);
    expect(p.buttons.length).toBeGreaterThan(5);
    for (const b of p.buttons) expect(b).toContain('disabled');
    expect(p.html).toMatch(/<input[^>]*disabled/);
    for (const b of page({}).buttons) expect(b).not.toContain('disabled=""');
  });

  it('nobody shares: before the app is out the page says so; after it there is a message to copy', () => {
    const empty = { sharing: 0, posts: [], reports: [], removed: [], stopped: [], more: false };
    expect(page(empty).html).toContain('Members can turn it on with the next app version: Gym, then Feed.');
    expect(page(empty).has('feed-copy')).toBe(false);
    app.out = true;
    expect(page(empty).has('feed-copy')).toBe(true);
    expect(page(empty).html).toContain('Members turn it on in the MettleUp app: Gym, then Feed.');
    expect(page(empty).html).not.toContain('next app version');
    expect(inviteMessage()).toBe('Hi everyone! Our gym has a feed in the MettleUp app now. Turn it on under Gym, then Feed, and we can see each other’s workouts. Only members of our gym can see it.');
  });

  it('somebody shares and no workout is there yet: no "No member shares yet"', () => {
    const p = page({ sharing: 2, posts: [], more: false });
    expect(p.html).toContain('No workouts yet');
    expect(p.html).not.toContain('No member shares yet');
  });

  it('off: only the owner can turn it on again; closed by MettleUp: nobody here', () => {
    const off = { on: false, offAt: '2026-12-15', posts: [], reports: [], removed: [], more: false };
    expect(page(off).has('feed-turn-on')).toBe(true);
    expect(page(off).html).toContain('Turn it on before that day, and all posts come back.');
    expect(page(off).html).not.toContain('>Workouts<');
    const desk = page({ ...off, canStop: false, stopped: [] });
    expect(desk.has('feed-turn-on')).toBe(false);
    expect(desk.html).toContain('Only the owner can turn it on again.');
    const closed = page({ ...off, offAt: null });
    expect(closed.has('feed-turn-on')).toBe(false);
    expect(closed.html).toContain('MettleUp has closed the Gym feed for all gyms for now.');
  });
});

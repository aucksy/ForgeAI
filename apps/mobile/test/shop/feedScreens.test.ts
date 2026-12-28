/**
 * F153 Gym feed, task 2.3: every state of design D2.5 drawn for real (test/helpers/draw.ts) with the made-up answers of
 * feedQaSample.ts: its words and its buttons, and no word that must never be there. The body drawing and the photos are
 * stand-ins. (A .ts file: vitest.config.ts runs only those.)
 */
import { createElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

async function phonePart(): Promise<Record<string, unknown>> {
  const { createElement: el } = await import('react');
  const { nativePart } = await import('../helpers/draw');
  type List = { data: { key: string }[]; renderItem: (x: { item: unknown }) => unknown; ListHeaderComponent?: unknown; ListFooterComponent?: unknown };
  return nativePart({
    FlatList: (p: List) => el('View', null, p.ListHeaderComponent as never, ...p.data.map((d) => el('View', { key: d.key } as object, p.renderItem({ item: d }) as never)), p.ListFooterComponent as never),
    RefreshControl: () => null,
    Image: (p: { source: { uri: string }; onError: () => void }) => el('Image', { testID: `photo:${p.source.uri}`, onPress: p.onError } as object),
  });
}
vi.mock('react-native', () => phonePart());
// The same part: vitest.config.ts sends both names to one stand-in file (TF-192).
vi.mock('expo-image', () => phonePart());
vi.mock('@/lib/haptics', () => ({ tap: () => undefined }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/components/ui/InlineError', async () => {
  const { createElement: el } = await import('react');
  return { InlineError: (p: { message: string | null }) => (p.message ? el('Text', null, p.message) : null) };
});
vi.mock('@/tracker/components/BodyMap', async () => {
  const { createElement: el } = await import('react');
  // The word "figure" shows where the drawing stands between the words of the page.
  return { BodyMap: (p: { side?: string; levels: Map<string, number> }) => el('View', { testID: `body-${p.side ?? 'both'}-${p.levels.size}` } as object, el('Text', null, 'figure')) };
});
vi.mock('@/components/ui', async () => {
  const { createElement: el } = await import('react');
  const { kitPart } = await import('../helpers/draw');
  return {
    ...kitPart(),
    Skeleton: () => el('View', { testID: 'skeleton' } as object),
    SheetRow: (p: { label: string; onPress: () => void }) => el('Pressable', { onPress: p.onPress, accessibilityLabel: p.label } as object, el('Text', null, p.label)),
  };
});

import { likedByMe } from '@/shop/feed/feedAnswer';
import { litLevels, postSide } from '@/shop/feed/feedBody';
import { FeedFace } from '@/shop/feed/FeedFace';
import { FeedFinishLine } from '@/shop/feed/FeedFinishLine';
import { FeedLikersSheet } from '@/shop/feed/FeedLikersSheet';
import { feedTab, findPost } from '@/shop/feed/feedNow';
import { FeedPart, type FeedPartActions, type FeedView } from '@/shop/feed/FeedPart';
import { FeedPost, type FeedAround } from '@/shop/feed/FeedPost';
import { FeedPostMenu } from '@/shop/feed/FeedPostMenu';
import { FeedProfile } from '@/shop/feed/FeedProfile';
import { feedSample } from '@/shop/feed/feedQaSample';
import { FeedReportSheet } from '@/shop/feed/FeedReportSheet';
import { postsOf, profileWeeks } from '@/shop/feed/feedAnswer';
import { readMuscles } from '@/shop/feed/feedText';
import type { FeedList } from '@/shop/feed/feedTypes';

import { draw, phone, type Drawn } from '../helpers/draw';

const TODAY = '2026-12-28';
const NOW = Date.parse('2026-12-28T18:40:00+05:30');
const did: string[] = [];
const act = Object.fromEntries(
  ['person', 'open', 'like', 'likers', 'menu', 'closed', 'yes', 'notNow', 'terms', 'me', 'tell', 'gotIt', 'tryAgain', 'older'].map((k) => [k, (x: unknown) => void did.push(`${k} ${typeof x === 'object' && x ? (x as { id: number }).id : String(x)}`)]),
) as unknown as FeedPartActions;

const sample = (name: string) => feedSample(name, TODAY, NOW)!;
function around(name = 'five', more: Partial<FeedAround> = {}): FeedAround {
  const s = sample(name);
  const five = sample('five').view as { list: FeedList };
  return { me: s.me!, people: five.list.people, branches: 1, units: 'metric', figure: 'male', now: NOW, faceOf: (p) => s.faces[String(p)] ?? null, ...more };
}
const part = (view: FeedView, a = around()): Drawn => draw(createElement(FeedPart, { view, around: a, act, top: null, pulling: false, onPull: () => void did.push('pull') }));
const shown = (name: string): Drawn => part(sample(name).view!, around(name));
const all = (p: Drawn): string => p.words().join('|');

beforeEach(() => {
  did.length = 0;
  phone.reset();
});

describe('the feed with posts', () => {
  it('posts stand under their day, with their own numbers, and no word that must never be there', () => {
    const p = shown('five');
    const t = all(p);
    expect(t).toContain('12 people share');
    expect(t.indexOf('Monday, 28 December')).toBeLessThan(t.indexOf('Push 1'));
    expect(t.indexOf('Push 1')).toBeLessThan(t.indexOf('Sunday, 27 December'));
    expect(t).toContain('See all 12 exercises');
    expect(t).toContain('You have seen the workouts of the past 90 days.');
    expect(t).not.toMatch(/volume|session|leaderboard|\bToday\b|\bLast\b/i);
  });

  it('the number on a post is the sum of its sets', () => {
    // Hand-made: 200+240+480+390+390+450 bench, 200+180+180 incline, 280+245+210 press, 300+275+247.5 pushdown.
    expect(all(shown('five'))).toContain('4,268');
  });

  it('an own post has no like button and says from when gym mates see it; a post of a mate has one', () => {
    const own = draw(createElement(FeedPost, { post: findPost(sample('five'), 11)!, around: around(), act }));
    expect(own.has('feed-like')).toBe(false);
    expect(all(own)).toMatch(/Gym mates see this from /);
    const mate = draw(createElement(FeedPost, { post: findPost(sample('five'), 12)!, around: around(), act }));
    expect(mate.has('feed-like')).toBe(true);
    expect(all(mate)).toContain('Liked by Rahul S. and 2 others');
  });

  it('a tap goes to the person, the opened post, the menu, the likers and the like', async () => {
    const p = draw(createElement(FeedPost, { post: findPost(sample('five'), 12)!, around: around(), act }));
    for (const id of ['feed-post-person', 'feed-post-open', 'feed-more', 'feed-post-likers', 'feed-like']) await p.tap(id);
    expect(did).toEqual(['person 2', 'open 12', 'menu 12', 'likers 12', 'like 12']);
  });

  it('a post that the member likes says "Liked"', () => {
    const post = findPost(sample('five'), 13)!;
    expect(likedByMe(post, { person: 1 })).toBe(true);
    expect(draw(createElement(FeedPost, { post, around: around(), act })).words()).toContain('Liked');
  });

  it('pounds: "Lb lifted"', () => {
    const t = all(part(sample('five').view!, around('five', { units: 'imperial' })));
    expect(t).toContain('Lb lifted');
    expect(t).not.toContain('Kg lifted');
  });

  it('two branches: the branch stands under the name; one branch: it does not', () => {
    const post = findPost(sample('five'), 12)!;
    const people = { '2': { person: 2, name: 'Asha R.', branch: 'Whitefield', photoV: null, since: null } };
    expect(draw(createElement(FeedPost, { post, act, around: around('five', { people, branches: 2 }) })).words()).toContain('Whitefield');
    expect(draw(createElement(FeedPost, { post, act, around: around('five', { people }) })).words()).not.toContain('Whitefield');
  });

  it('the opened post: every set, with "Warm-up" and "Drop set", and both sides of the body', () => {
    const p = draw(createElement(FeedPost, { post: findPost(sample('five'), 12)!, around: around(), act, open: true }));
    const w = p.words();
    expect(w).toContain('Triceps Pushdown (Cable)');
    expect(w.filter((x) => x === 'Warm-up')).toHaveLength(2);
    expect(w).toContain('Drop set');
    expect(w).toContain('Monday, 28 December');
    expect(w).toContain('27.5 kg × 10');
    expect(p.has('body-both-4')).toBe(true);
  });

  it('the opened post: who liked it and the like button stand under the numbers, over the figures', () => {
    const w = draw(createElement(FeedPost, { post: findPost(sample('five'), 12)!, around: around(), act, open: true })).words();
    const at = ['Records', 'Liked by Rahul S. and 2 others', 'Like', 'figure', 'Bench Press (Barbell)'].map((x) => w.indexOf(x));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(w.filter((x) => x === 'Like')).toHaveLength(1);
  });

  it('the own post that gym mates do not see yet is a short row; when its time is reached it is a full post', async () => {
    const post = findPost(sample('five'), 11)!;
    const row = draw(createElement(FeedPost, { post, around: around(), act }));
    expect(row.words()).toHaveLength(2);
    expect(row.words()[0]).toBe('Pull 1');
    expect(row.words()[1]).toMatch(/^Gym mates see this from /);
    await row.tap('feed-post-open');
    await row.tap('feed-more');
    expect(did).toEqual(['open 11', 'menu 11']);
    const opened = draw(createElement(FeedPost, { post, around: around(), act, open: true })).words();
    expect(opened).toEqual(expect.arrayContaining(['58 min', 'Kg lifted', 'Hammer Curl (Dumbbell)']));
    expect(opened.join('|')).toMatch(/Gym mates see this from /);
    const later = draw(createElement(FeedPost, { post, around: around('five', { now: NOW + 24 * 3600_000 }), act })).words();
    expect(later).toEqual(expect.arrayContaining(['Kabir D.', 'Pull 1', '58 min', 'Kg lifted', 'Pull Up', 'See all 4 exercises']));
    expect(later.join('|')).not.toMatch(/Gym mates see this from /);
  });

  it('the button "My page" over the posts, one touch area with the own face', async () => {
    const p = shown('five');
    expect(p.words()).toContain('My page');
    expect(p.byId('feed-me').accessibilityLabel).toBe('My page');
    await p.tap('feed-me');
    expect(did).toEqual(['me undefined']);
  });

  it('the picture shows the side with more of the trained muscles', () => {
    const side = (m: string) => postSide(litLevels(readMuscles(m)), 'male');
    expect(side('chest:2,front_delts:2,triceps:1')).toBe('front');
    expect(side('lats:2,upper_back:2,biceps:1')).toBe('back');
    expect(side('')).toBe('front');
  });
});

describe('the photo', () => {
  it('no photo: the initials; a photo that does not load: the initials too', async () => {
    expect(draw(createElement(FeedFace, { name: 'Asha R.', uri: null })).words()).toEqual(['AR']);
    const p = draw(createElement(FeedFace, { name: 'Asha R.', uri: 'x' }));
    expect(p.words()).toEqual([]);
    await p.tap('photo:x');
    expect(p.words()).toEqual(['AR']);
  });
});

describe('the first page', () => {
  it('the own newest workout as gym mates see it, nothing to tap in it, and both buttons', async () => {
    const p = shown('first');
    const t = all(p);
    for (const s of ['See what your gym mates train', '12 people at Iron House share their workouts.', 'This is how gym mates see you', 'Kabir D.', 'Pull 1', 'They never see:', 'Wrong name? The front desk can change it.', 'Terms']) expect(t).toContain(s);
    expect(t).not.toMatch(/Gym mates see this from/);
    // The short card: the numbers and the figure, no exercise.
    for (const s of ['58 min', 'Time', 'Kg lifted', 'Records', 'figure']) expect(p.words()).toContain(s);
    expect(t).not.toMatch(/Pull Up|Seated Cable Row|\d sets|See all/);
    expect(p.byId('feed-post-short').accessibilityLabel).toBe('Kabir D., Pull 1, Time 58 min, Kg lifted 2,806, Records 1');
    expect(p.has('feed-like') || p.has('feed-more')).toBe(false);
    await p.tap('feed-first-yes');
    await p.tap('feed-first-not-now');
    expect(did).toEqual(['yes true', 'notNow undefined']);
  });

  it('no workout in the past 7 days: the name and what comes next', () => {
    const t = all(shown('first-none'));
    expect(t).toContain('Your next workout will be your first post.');
    expect(t).not.toContain('Pull 1');
  });

  it('"Show my photo" off: the preview shows the initials at once, and the photo does not go', async () => {
    const p = shown('first');
    expect(all(p)).not.toContain('KD');
    (p.byId('feed-first-photo').onValueChange as (v: boolean) => void)(false);
    await p.settle();
    expect(all(p)).toContain('KD');
    await p.tap('feed-first-yes');
    expect(did).toEqual(['yes false']);
  });

  it('no profile photo: no switch, and no photo goes; a fault keeps the page and says it', async () => {
    const off = sample('first').view as Extract<FeedView, { kind: 'off' }>;
    const p = part({ ...off, photo: null, failed: true });
    expect(p.has('feed-first-photo')).toBe(false);
    expect(all(p)).toContain("We couldn't turn it on. Please try again.");
    await p.tap('feed-first-yes');
    expect(did).toEqual(['yes false']);
  });
});

describe('the other states', () => {
  it.each([
    ['verify', 'Verify your gym membership to open the feed', ['Verify with WhatsApp'], ['verify']],
    ['not_on_list', "Your gym's list does not have your number", ['Verify another number', 'Ask the front desk'], ['verifyOther', 'desk']],
    ['shared', 'Another person at your gym has the same number', ['Ask the front desk'], ['desk']],
    ['minor', 'The Gym feed is for members of 18 or older', ['Ask the front desk'], ['desk']],
    ['no_plan', 'The feed opens when your plan starts', ['Ask the front desk'], ['desk']],
    ['ended', 'Your plan ended', ['Renew my plan'], ['renew']],
    ['stopped', 'Your gym has stopped your posts', ['Ask the front desk', 'Write to MettleUp'], ['desk', 'help']],
    ['hold', "Your gym's feed is resting right now", ['Turn the Gym feed off'], ['off']],
  ])('%s: its words and its buttons', async (state, title, labels, actions) => {
    const p = shown(state);
    expect(p.words()).toContain(title);
    for (const l of labels) await p.tap(l);
    expect(did).toEqual(actions.map((a) => `closed ${a}`));
    expect(all(p)).not.toContain('Asha R.');
  });

  it('nobody else shares: "You are the first", the own post under it, and a way to tell a mate', async () => {
    const p = shown('empty');
    const t = all(p);
    expect(t).toContain('You are the first at Iron House');
    expect(t).toContain('Gym mates see your workouts when they join in.');
    expect(t).toContain('Pull 1');
    await p.tap('feed-tell');
    expect(did).toEqual(['tell undefined']);
  });

  it('one post only', () => {
    const on = sample('five').view as Extract<FeedView, { kind: 'on' }>;
    const t = all(part({ ...on, list: { ...on.list, posts: on.list.posts.slice(1, 2) } }));
    expect(t).toContain('New workouts show here by themselves.');
    expect(t).not.toContain('past 90 days');
  });

  it('first load, no internet with and without posts, and a fault', async () => {
    expect(shown('loading').has('skeleton')).toBe(true);
    const on = sample('five').view as Extract<FeedView, { kind: 'on' }>;
    const kept = all(part({ ...on, offlineAt: NOW }));
    expect(kept).toMatch(/No internet\. As of 28 Dec, /);
    expect(kept).toContain('Push 1');
    expect(all(shown('offline'))).toContain("You need internet to see your gym's feed.");
    const p = shown('failed');
    expect(all(p)).toContain("Couldn't load your gym's feed.");
    await p.tap('Try again');
    expect(did).toEqual(['tryAgain undefined']);
  });

  it('a removed post: which one, who removed it, "Got it"', async () => {
    const on = sample('five').view as Extract<FeedView, { kind: 'on' }>;
    const p = part({ ...on, notices: [{ by: 'gym', name: 'Push 1', day: TODAY }] });
    expect(all(p)).toContain('Your gym removed this workout from the feed. It is still in your own app.');
    await p.tap('feed-got-it');
    expect(did).toEqual(['gotIt 0']);
  });

  it('the tab: none without a feed and for a gym that switched it off, first for a member who shares', () => {
    expect(feedTab(null)).toBe('none');
    expect(feedTab({ kind: 'closed', state: 'gym_off', wasOn: true })).toBe('none');
    expect(feedTab(sample('verify').view)).toBe('tab');
    expect(feedTab(sample('five').view)).toBe('on');
  });
});

describe('the sheets', () => {
  it('likers: the names, a tap opens one', async () => {
    const p = draw(createElement(FeedLikersSheet, { post: findPost(sample('five'), 13), around: around(), onPerson: (n: number) => void did.push(`p${n}`), onClose: () => undefined }));
    expect(p.words()).toEqual(expect.arrayContaining(['Liked by', 'Asha R.', 'Kabir D.']));
    await p.tap('Asha R.');
    expect(did).toEqual(['p2']);
  });

  it('report: a tap on a reason sends it one time, then the thanks and "Block <name> too"', async () => {
    const p = draw(createElement(FeedReportSheet, { about: 'post', name: 'Asha R.', onSend: (r: string) => void did.push(r), onBlock: () => void did.push('block'), onClose: () => void did.push('close') }));
    expect(p.words()).toContain('What is wrong with this post?');
    await p.tap('The photo is not okay');
    expect(all(p)).toContain('within 24 hours');
    expect(p.words()).not.toContain('Something else');
    await p.tap('Block Asha R. too');
    expect(did).toEqual(['photo', 'block']);
  });

  it('menu: a mate can be reported and blocked, the own post can be hidden', () => {
    const menu = (about: 'post' | 'own' | 'person') => draw(createElement(FeedPostMenu, { about, name: 'Asha R.', onPick: () => undefined, onClose: () => undefined })).words();
    expect(menu('post')).toEqual(['Asha R.', 'Report this post', 'Block Asha R.', 'Write to MettleUp']);
    expect(menu('person')).toContain('Report this person');
    expect(menu('own')).toEqual(['Asha R.', 'Open my workout', 'Hide from the Gym feed']);
  });
});

describe('the profile and the finished workout', () => {
  const profile = (id: number): string => {
    const a = sample('five').persons[String(id)]!;
    if (a.state !== 'on') throw new Error('closed');
    const weeks = profileWeeks(a.weeks ?? [], a.person.since, TODAY);
    const t = all(draw(createElement(FeedProfile, { name: a.person.name, branch: null, line: a.person.line, uri: null, weeks, posts: postsOf([], a), around: around(), act })));
    expect(t).toContain(`${weeks.workouts}|Workouts in 12 weeks`);
    return t;
  };
  it('12 weeks: no "Shares since"; 2 weeks: the rest is "Not shared yet"', () => {
    const long = profile(2);
    expect(long).not.toMatch(/Shares since|Not shared yet/);
    const short = profile(3);
    expect(short).toContain('Shares since 21 Dec');
    expect(short).toContain('Not shared yet');
    expect(short).toMatch(/Longest week: /);
  });

  it('the finished workout: when mates see it, and "Keep this workout to myself"', async () => {
    const line = (kept: boolean) => draw(createElement(FeedFinishLine, { showAt: '2026-12-28T22:00', now: NOW, kept, onKeep: () => void did.push('keep'), onShare: () => void did.push('share') }));
    const p = line(false);
    expect(all(p)).toMatch(/Your gym mates will see this workout from /);
    await p.tap('feed-finish-keep');
    expect(all(line(true))).toBe('This workout is only yours.|Share it with my gym mates');
    expect(did).toEqual(['keep']);
  });
});

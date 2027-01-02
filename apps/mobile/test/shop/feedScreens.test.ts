/**
 * F153 Gym feed, task 2.3: every state of design D2.5 drawn for real (test/helpers/draw.ts) with the made-up answers of
 * feedQaSample.ts: its words and its buttons, and no word that must never be there. The body drawing, the line of the
 * graph and the pictures are stand-ins; the parts of Profile and of a saved workout are the real ones. (A .ts file: vitest.config.ts runs only those.)
 */
import { readFileSync } from 'node:fs';

import { createElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

async function phonePart(): Promise<Record<string, unknown>> {
  const { createElement: el } = await import('react');
  const { nativePart } = await import('../helpers/draw');
  type List = { data: unknown[]; keyExtractor: (x: unknown) => string; renderItem: (x: { item: unknown }) => unknown; ListHeaderComponent?: unknown; ListFooterComponent?: unknown };
  return nativePart({
    FlatList: (p: List) => el('View', null, p.ListHeaderComponent as never, ...p.data.map((d) => el('View', { key: p.keyExtractor(d) } as object, p.renderItem({ item: d }) as never)), p.ListFooterComponent as never),
    RefreshControl: () => null,
    useWindowDimensions: () => ({ width: 360, height: 800, scale: 3, fontScale: 1 }),
    useRouter: () => ({ push: () => undefined, navigate: () => undefined }),
    Image: (p: { source: { uri: string }; onError: () => void }) => el('Image', { testID: `photo:${p.source.uri}`, onPress: p.onError } as object),
  });
}
vi.mock('react-native', () => phonePart());
// The same part: vitest.config.ts sends these names to one stand-in file (TF-192).
vi.mock('expo-image', () => phonePart());
vi.mock('expo-router', () => phonePart());
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/tracker/components/TrackerSheet', () => ({ TrackerSheet: () => null, SheetRow: () => null }));
vi.mock('@/tracker/components/ExerciseThumb', async () => {
  const { createElement: el } = await import('react');
  return { ExerciseThumb: (p: { catalogKey: string | null }) => el('View', { testID: `thumb:${p.catalogKey}` } as object) };
});
vi.mock('@/tracker/components/DateLineChart', async () => {
  const { createElement: el } = await import('react');
  return { DATE_CHART_PAD: 0, DateLineChart: () => el('View', { testID: 'line-graph' } as object) };
});
vi.mock('@/tracker/services/historyFeed', () => ({ getWorkoutIdsBetween: async () => [] }));
vi.mock('@/components/charts', () => ({ HBarList: () => null }));
vi.mock('@/components/LookBadge', () => ({ Badge: () => null }));
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text', useWholeWordsRow: () => ({ factor: 1, onWordSplit: () => undefined }) }));
vi.mock('@/components/settings/SettingRow', async () => {
  const { createElement: el } = await import('react');
  return {
    SettingRow: (p: { title: string; caption?: string }) => el('View', null, el('Text', null, p.title), p.caption ? el('Text', null, p.caption) : null),
    ToggleRow: (p: { title: string; caption?: string; value: boolean; locked?: boolean; onChange: (v: boolean) => void }) =>
      el('Pressable', { accessibilityLabel: p.title, testID: `switch:${p.title}`, accessibilityState: { checked: p.value, disabled: p.locked === true }, onPress: () => (p.locked ? undefined : p.onChange(!p.value)) } as object, el('Text', null, p.title), p.caption ? el('Text', null, p.caption) : null),
  };
});
vi.mock('@/lib/useUnits', () => ({ useUnits: () => 'metric' }));
vi.mock('@/lib/haptics', () => ({ tap: () => undefined }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/components/ui/PageFill', () => ({ usePageFill: () => ({ onScroll: () => undefined, scrollEventThrottle: 16 }) }));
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
    GlassCard: (p: { children?: unknown }) => el('View', null, p.children as never),
    Chip: (p: { label: string; onPress: () => void }) => el('Pressable', { onPress: p.onPress, accessibilityLabel: p.label } as object, el('Text', null, p.label)),
    Skeleton: () => el('View', { testID: 'skeleton' } as object),
    Icon: (p: { name: string; filled?: boolean }) => el('View', { testID: `icon-${p.name}${p.filled ? '-on' : ''}` } as object),
    SheetRow: (p: { label: string; onPress: () => void }) => el('Pressable', { onPress: p.onPress, accessibilityLabel: p.label } as object, el('Text', null, p.label)),
  };
});

import { likedByMe, postsOf, sumFrom } from '@/shop/feed/feedAnswer';
import { PRIVACY_URL, TERMS_URL } from '@/shop/joinTerms';
import { litLevels, postSide } from '@/shop/feed/feedBody';
import { FeedFace } from '@/shop/feed/FeedFace';
import { FeedFinishLine } from '@/shop/feed/FeedFinishLine';
import { FeedLikersSheet } from '@/shop/feed/FeedLikersSheet';
import { postFacts } from '@/shop/feed/feedLook';
import { feedTab, findPost } from '@/shop/feed/feedNow';
import { FeedPart, type FeedPartActions, type FeedPartProps, type FeedView } from '@/shop/feed/FeedPart';
import { FeedPost, type FeedAround } from '@/shop/feed/FeedPost';
import { FeedPostMenu } from '@/shop/feed/FeedPostMenu';
import { FeedProfile } from '@/shop/feed/FeedProfile';
import { feedSample } from '@/shop/feed/feedQaSample';
import { FeedReportSheet } from '@/shop/feed/FeedReportSheet';
import { FeedSettings, hasShareRows, ShareRows } from '@/shop/feed/FeedSettings';
import { readBody, readMuscles } from '@/shop/feed/feedText';
import type { FeedList } from '@/shop/feed/feedTypes';
import { FeedWorkout } from '@/shop/feed/FeedWorkout';
import { RankingPage, type RankingView } from '@/shop/feed/RankingPage';
import { FeedCardView } from '@/tracker/components/profile/FeedCard';
import { StatsRow } from '@/tracker/components/StatsRow';

import { draw, phone, type Drawn } from '../helpers/draw';

const TODAY = '2026-12-28';
const NOW = Date.parse('2026-12-28T18:40:00+05:30');
const did: string[] = [];
const act = Object.fromEntries(
  ['person', 'open', 'like', 'likers', 'menu', 'closed', 'yes', 'terms', 'tell', 'gotIt', 'tryAgain', 'older', 'ranking'].map((k) => [k, (x: unknown) => void did.push(`${k} ${typeof x === 'object' && x ? (x as { id: number }).id : String(x)}`)]),
) as unknown as FeedPartActions;

const sample = (name: string) => feedSample(name, TODAY, NOW)!;
function around(name = 'five', more: Partial<FeedAround> = {}): FeedAround {
  const s = sample(name);
  const five = sample('five').view as { list: FeedList };
  return { me: s.me!, people: five.list.people, branches: 1, units: 'metric', figure: 'male', now: NOW, faceOf: (p) => s.faces[String(p)] ?? null, ...more };
}
const HEAD = createElement('View' as never, { testID: 'head' } as never);
const part = (view: FeedView, a = around(), ranking: FeedPartProps['ranking'] = { rank: undefined }): Drawn =>
  draw(createElement(FeedPart, { view, around: a, act, frame: { head: HEAD, tabs: null }, ranking, pulling: false, onPull: () => void did.push('pull') }));
const shown = (name: string): Drawn => part(sample(name).view!, around(name), { rank: sample(name).rank });
const all = (p: Drawn): string => p.words().join('|');

beforeEach(() => {
  did.length = 0;
  phone.reset();
});

describe('the feed with posts', () => {
  it('the cards start at once: no count, no day headings, no end line, and no word that must never be there', () => {
    const p = shown('five');
    const t = all(p);
    // The ranking is one row over the cards (owner, 31 Dec 2026).
    expect(p.words().slice(1, 3)).toEqual(['Asha R.', 'Monday, 28 Dec 2026']);
    expect(t.indexOf('Push 1')).toBeLessThan(t.indexOf('Arjun M.'));
    expect(t).toContain('See 9 more exercises');
    expect(t).not.toContain('See all');
    expect(t).not.toMatch(/people share|My page|past 90 days/);
    expect(t).not.toMatch(/volume|session|leaderboard|\bToday\b|\bLast\b/i);
  });

  it('the number on a post is the sum of its sets, two dumbbells counted two times', () => {
    // Hand-made: 480+390+390+450 bench, (200+180+180) x 2 incline, 280+245+210 press, 300+275+247.5 pushdown.
    expect(all(shown('five'))).toContain('4,388');
  });

  /** The looks and the words of the texts that a part draws itself, and the numbers it gives to the shared row, in order. */
  const looks = (node: unknown): string[] => {
    if (Array.isArray(node)) return node.flatMap(looks);
    const e = node as { type?: unknown; props?: { style?: { fontFamily?: string; fontSize?: number; color?: string }; stats?: { label: string; value: string }[]; children?: unknown } } | null;
    if (!e?.props) return [];
    if (e.type === StatsRow) return [`numbers ${e.props.stats!.map((x) => `${x.label} ${x.value}`).join(', ')}`];
    if (typeof e.props.children === 'string') return [[e.props.children, e.props.style?.fontFamily, e.props.style?.fontSize, e.props.style?.color].join(' ')];
    return looks(e.props.children);
  };

  it("the workout on a post has the words, sizes and colours of the app's own workout card (owner, 2 Jan 2027)", () => {
    for (const more of [{}, { minutes: 118, kg: 123456, records: 1 }, { kg: 0, records: 0 }]) {
      const post = { ...findPost(sample('five'), 12)!, ...more };
      const facts = postFacts(post, readBody(post.body), 'metric');
      const own = draw(createElement(FeedCardView, { facts, thumbs: new Map(), name: 'Asha R.', photoUri: null, face: null, onOpen: () => undefined, buttons: null, buttonCount: 1 }));
      const card = looks(own.byId('feed-card-open').children).filter((x) => !/^(Asha R\.|Monday, 28 Dec 2026) /.test(x));
      expect(card.length).toBe(6);
      const feed = draw(createElement(FeedPost, { post, around: around(), act }));
      expect(looks(feed.byId('feed-post-open').children)).toEqual(card);
      // The example on the first page: the same name and the same numbers.
      const short = draw(createElement(FeedPost, { post, around: around() }));
      expect(looks(short.byId('feed-post-short').children).slice(-2)).toEqual(card.slice(0, 2));
    }
  });

  it('nothing lifted: the reps, as on the own card', () => {
    const post = { ...findPost(sample('five'), 12)!, kg: 0, records: 0 };
    const w = draw(createElement(FeedPost, { post, around: around(), act })).words();
    expect(w).toContain('Reps');
    expect(w.join('|')).not.toMatch(/kg lifted|Record/);
  });

  it('an own post is a full card from the first second; the time stands in place of the date until mates see it', () => {
    const post = findPost(sample('five'), 11)!;
    const own = draw(createElement(FeedPost, { post, around: around(), act }));
    expect(own.has('feed-like')).toBe(false);
    expect(own.words()).toEqual(expect.arrayContaining(['Arjun M.', 'Pull 1', '58 min', 'Total kg lifted', '3 sets Pull-Up', 'See 1 more exercise']));
    expect(own.words()[1]).toMatch(/^Gym mates see it (at|tomorrow at) /);
    expect(all(own)).not.toContain('Monday, 28 Dec 2026');
    const later = draw(createElement(FeedPost, { post, around: around('five', { now: NOW + 24 * 3600_000 }), act }));
    expect(later.words()[1]).toBe('Monday, 28 Dec 2026');
    const mate = draw(createElement(FeedPost, { post: findPost(sample('five'), 12)!, around: around(), act }));
    expect(mate.has('feed-like')).toBe(true);
    expect(all(mate)).toContain('Liked by Rahul S. and 2 others');
  });

  it('a tap goes to the person, the opened post, the menu, the likers and the like', async () => {
    const p = draw(createElement(FeedPost, { post: findPost(sample('five'), 12)!, around: around(), act }));
    for (const id of ['feed-post-person', 'feed-post-open', 'feed-more', 'feed-post-likers', 'feed-like']) await p.tap(id);
    expect(did).toEqual(['person 2', 'open 12', 'menu 12', 'likers 12', 'like 12']);
  });

  it('Like is a thumbs up, never a heart: filled when the member likes the post (owner, 28 Dec 2026)', () => {
    const post = findPost(sample('five'), 13)!;
    expect(likedByMe(post, { person: 1 })).toBe(true);
    const mine = draw(createElement(FeedPost, { post, around: around(), act }));
    expect(mine.words()).toContain('Liked by you and Asha R.');
    expect([mine.has('icon-thumbs-up-on'), mine.has('icon-thumbs-up')]).toEqual([true, false]);
    const other = draw(createElement(FeedPost, { post: findPost(sample('five'), 12)!, around: around(), act }));
    expect([other.has('icon-thumbs-up-on'), other.has('icon-thumbs-up'), other.has('icon-heart')]).toEqual([false, true, false]);
    expect(other.words()).not.toContain('Like');
  });

  it('the word "Like" stands beside the thumbs up only while nobody likes the post', () => {
    const post = { ...findPost(sample('five'), 12)!, likes: 0, likers: [] };
    const p = draw(createElement(FeedPost, { post, around: around(), act }));
    expect(p.words().at(-1)).toBe('Like');
    expect([p.has('feed-like'), p.has('feed-post-likers')]).toEqual([true, false]);
  });

  it('pounds: "Total lb lifted"', () => {
    const t = all(part(sample('five').view!, around('five', { units: 'imperial' })));
    expect(t).toContain('Total lb lifted');
    expect(t).not.toMatch(/kg lifted/i);
  });

  it('two branches: the branch stands before the date; one branch: it does not', () => {
    const post = findPost(sample('five'), 12)!;
    const people = { '2': { person: 2, name: 'Asha R.', branch: 'Whitefield', photoV: null } };
    expect(draw(createElement(FeedPost, { post, act, around: around('five', { people, branches: 2 }) })).words()).toContain('Whitefield · Monday, 28 Dec 2026');
    expect(all(draw(createElement(FeedPost, { post, act, around: around('five', { people }) })))).not.toContain('Whitefield');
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

const SWITCH = 'Share my workouts with gym mates';

describe('the switch (owner, 31 Dec 2026: "a simple toggle and a concise plain English summary")', () => {
  it('off: only the switch, its line, how many share and one closed row; no name and no place of anybody', async () => {
    const p = shown('first');
    expect(p.words()).toEqual([SWITCH, 'They see your name, photo, profile and workouts. You see theirs.', '11 people at Iron House share their workouts.', 'By turning this on, you agree to our Terms and Privacy notice.', 'What gym mates see about you']);
    expect(p.byId('share-details').accessibilityState).toEqual({ expanded: false });
    expect(p.has('feed-ranking')).toBe(false);
    await p.tap(SWITCH);
    expect(did).toEqual(['yes true']);
  });

  it('off: the yes to the papers stands at the switch, and each paper opens', async () => {
    const p = shown('first');
    expect(p.has('share-agree')).toBe(true);
    await p.tap('share-terms');
    await p.tap('share-privacy');
    expect(phone.opened).toEqual([TERMS_URL, PRIVACY_URL]);
    expect(did).toEqual([]);
  });

  it('open: the own newest workout first, nothing to tap in it, then what they see and never see', async () => {
    const p = shown('first');
    await p.tap('share-details');
    const t = all(p);
    for (const s of ['Arjun M.', 'Pull 1', 'the totals and chart of your Profile', 'They never see:', "Your gym's ranking also shows", 'Turn it off at any time in Settings.', 'Wrong name? The front desk can change it.', '58 min', 'figure']) expect(t).toContain(s);
    expect(t).not.toMatch(/Gym mates see it|Pull-Up|Seated Cable Row|\d sets|more exercise/);
    expect(p.byId('feed-post-short').accessibilityLabel).toBe('Arjun M., Pull 1, Time 58 min, Total kg lifted 3,072, Record 1');
    expect(p.has('feed-like') || p.has('feed-more')).toBe(false);
    await p.tap('share-details');
    expect(p.has('feed-post-short')).toBe(false);
  });

  it('a gym without the ranking pack: the details do not name a ranking', async () => {
    const p = part(sample('first').view!, around('first'), null);
    await p.tap('share-details');
    expect(all(p)).not.toMatch(/ranking/i);
  });

  it('no workout in the past 7 days: the name and what comes next', async () => {
    const p = shown('first-none');
    await p.tap('share-details');
    expect(all(p)).toContain('Your next workout will be your first post.');
    expect(all(p)).not.toContain('Pull 1');
  });

  it('"Show my photo" off: the example and the line say so at once, and the photo does not go', async () => {
    const p = shown('first');
    await p.tap('share-details');
    expect(all(p)).not.toContain('KD');
    expect(p.has('share-photo')).toBe(true);
    expect(all(p)).toContain('They see your name, photo, profile and workouts.');
    await p.tap('Show my photo');
    expect(all(p)).toContain('They see your name, profile and workouts.');
    expect(all(p)).toContain('AM');
    expect(all(p)).toMatch(/They see:\|? your name and bio/);
    await p.tap(SWITCH);
    expect(did).toEqual(['yes false']);
  });

  it('no profile photo: no switch for it; one that is added later may show', async () => {
    const off = sample('first').view as Extract<FeedView, { kind: 'off' }>;
    const p = part({ ...off, photo: null });
    await p.tap('share-details');
    expect(all(p)).not.toContain('Show my photo');
    await p.tap(SWITCH);
    expect(did).toEqual(['yes true']);
  });

  it('while the server works it stands on and cannot be tapped; a fault puts it back and says it', async () => {
    const off = sample('first').view as Extract<FeedView, { kind: 'off' }>;
    const busy = part({ ...off, busy: true });
    expect(busy.byId('switch:' + SWITCH).accessibilityState).toEqual({ checked: true, disabled: true });
    const p = part({ ...off, failed: true });
    expect(p.byId('switch:' + SWITCH).accessibilityState).toEqual({ checked: false, disabled: false });
    expect(all(p)).toContain("We couldn't turn it on. Please try again.");
  });
});

describe('the ranking inside Feed (F241)', () => {
  it('one row over the posts with the own place; a tap opens the page', async () => {
    const p = shown('five');
    // "3rd of 12" stays together when large text needs a second line; a screen reader hears plain spaces.
    expect(p.words()[0]).toBe('Ranking: you are 3rd\u00a0of\u00a012');
    expect(p.byId('feed-ranking').accessibilityLabel).toBe('Ranking: you are 3rd of 12');
    await p.tap('feed-ranking');
    expect(did).toEqual(['ranking undefined']);
  });

  it('no row without the ranking pack, and none on a closed page', () => {
    expect(part(sample('five').view!, around(), null).has('feed-ranking')).toBe(false);
    expect(shown('not_on_list').has('feed-ranking')).toBe(false);
  });

  const page = (view: RankingView, own: Partial<Parameters<typeof RankingPage>[0]> = {}): Drawn =>
    draw(createElement(RankingPage, { view, units: 'metric', faceOf: () => null, onPerson: (n: number) => void did.push(`person ${n}`), onTell: () => void did.push('tell'), onTryAgain: () => void did.push('again'), ...own }));
  const onPage = (name: string): RankingView => ({ kind: 'on', ranking: sample(name).ranking!, offlineAt: null });

  it('ten rows, equal numbers each with a place of its own, and the three times', async () => {
    const p = page(onPage('five'));
    const t = all(p);
    expect(p.has('ranking-row')).toBe(true);
    expect(t).toMatch(/Vikram T\..*27.*Meera J\..*25.*You.*23.*Priya N\..*23.*Karan B\..*23.*Asha R\./);
    // The tab says "Workouts", so the row has the number alone and a name is not cut at large text; a screen reader hears both.
    expect(t).not.toMatch(/\d workouts/);
    expect(p.byId('ranking-row').accessibilityLabel).toBe('1st, Vikram T., 27 workouts');
    expect(t).not.toContain('Divya L.');
    expect(t).toContain('12 people at Iron House share their workouts.');
    expect(t).toContain('Gym mates see new workouts at 10:00 am, 3:00 pm and 10:00 pm.');
    await p.tap('Kg lifted');
    // 250,260 or 2,50,260: the phone's own way to write a number.
    expect(all(p)).toMatch(/2,?50,260(?! kg)/);
    expect(p.byId('ranking-row').accessibilityLabel).toMatch(/^1st, Vikram T\., [\d,]+ kg$/);
    // The line over the list never ends with a "0." alone.
    expect(all(p)).toContain('dips count\u00a00.');
  });

  it('the own place stands under the ten when it is not one of them', () => {
    expect(all(page(onPage('rank14')))).toContain('You: 14th');
    expect(all(page(onPage('five')))).not.toContain('You: ');
  });

  it('alone: "You are the first"; five share and nobody has a number yet: when they show', async () => {
    const alone = page(onPage('empty'));
    expect(all(alone)).toContain('You are the first at Iron House');
    await alone.tap('ranking-tell');
    expect(did).toEqual(['tell']);
    const r = sample('empty').ranking!;
    expect(all(page({ kind: 'on', ranking: { ...r, count: 5 }, offlineAt: null }))).toContain('Gym mates show here after their next workout.');
  });

  it('switch off or closed: only the own numbers, no name and no place of another person', () => {
    const t = all(page({ kind: 'own', own: { w: 6, kg: 18_400 } }));
    expect(t).toContain('Your past 30 days: 6 workouts, 18,400 kg.');
    expect(t).not.toMatch(/Asha|1st|2nd|3rd/);
    // Never a false "0 workouts" while the phone reads them.
    expect(all(page({ kind: 'own', own: null }))).toBe('');
  });

  it('no internet and a fault: its words, and "Try again"', async () => {
    expect(all(page({ kind: 'offline' }))).toContain('You need internet to see the ranking.');
    const p = page({ kind: 'failed' });
    expect(all(p)).toContain("Couldn't load the ranking.");
    await p.tap('Try again');
    expect(did).toEqual(['again']);
  });
});

describe('the other states', () => {
  it.each([
    ['verify', 'Verify your gym membership to see your gym mates', ['Verify with WhatsApp'], ['verify']],
    ['not_on_list', "Your gym's list does not have your number", ['Verify another number', 'Ask the front desk'], ['verifyOther', 'desk']],
    ['shared', 'Another person at your gym has the same number', ['Ask the front desk'], ['desk']],
    ['minor', 'Feed is for members aged 18 or older', ['Ask the front desk'], ['desk']],
    ['no_plan', 'Feed opens for you when your plan starts', ['Ask the front desk'], ['desk']],
    ['ended', 'Your plan ended', ['Renew my plan'], ['renew']],
    ['stopped', 'Your gym has stopped your posts', ['Ask the front desk', 'Write to MettleUp'], ['desk', 'help']],
    ['hold', 'Sharing at your gym is paused right now', ['Stop sharing'], ['off']],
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
    expect(t).toContain('Pull 1');
    await p.tap('feed-tell');
    expect(did).toEqual(['tell undefined']);
  });

  it('others share, but none of their posts shows yet: when new ones come, also under the own waiting post, and never "You are the first"', () => {
    const on = sample('five').view as Extract<FeedView, { kind: 'on' }>;
    expect(part({ ...on, list: { ...on.list, posts: [] } }, around(), null).words()).toEqual(['New workouts show here at 10:00 am, 3:00 pm and 10:00 pm.']);
    const mine = part({ ...on, list: { ...on.list, posts: on.list.posts.filter((p) => p.person === on.list.me.person) } }, around(), null).words();
    expect(mine[0]).toBe('Arjun M.');
    expect(mine.at(-1)).toBe('New workouts show here at 10:00 am, 3:00 pm and 10:00 pm.');
    expect(mine.join('|')).not.toContain('You are the first');
    // A post of a gym mate shows: no line of words around it.
    expect(all(shown('five'))).not.toContain('New workouts show here');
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
    expect(p.words()).toEqual(expect.arrayContaining(['Liked by', 'Asha R.', 'Arjun M.']));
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

  it('report: each reason is one that the server takes (0239, member_feed_report)', async () => {
    const taken = /reason in \(([^)]*)\)/.exec(readFileSync('../../supabase/migrations/0239_gym_feed.sql', 'utf8'))![1].match(/\w+/g);
    for (const label of ['Rude or sexual', 'The photo is not okay', 'Pretends to be someone else', 'Something else']) {
      const p = draw(createElement(FeedReportSheet, { about: 'person', name: 'Asha R.', onSend: (r: string) => void did.push(r), onBlock: () => undefined, onClose: () => undefined }));
      await p.tap(label);
    }
    expect(did).toEqual(taken);
  });

  it('menu: a mate can be reported and blocked, the own post can be hidden', () => {
    const menu = (about: 'post' | 'own' | 'person') => draw(createElement(FeedPostMenu, { about, name: 'Asha R.', onPick: () => undefined, onClose: () => undefined })).words();
    expect(menu('post')).toEqual(['Asha R.', 'Report this post', 'Block Asha R.', 'Write to MettleUp']);
    expect(menu('person')).toContain('Report this person');
    expect(menu('own')).toEqual(['Asha R.', 'Hide from the Gym feed', 'Open my workout', 'Gym feed settings']);
  });
});

describe("a gym mate's page is the app's own Profile page", () => {
  const page = (id: number, more: object = {}): Drawn => {
    const a = sample('five').persons[String(id)]!;
    if (a.state !== 'on') throw new Error('closed');
    return draw(createElement(FeedProfile, { name: a.person.name, bio: a.person.line, uri: null, sum: a.sum, months: a.months, posts: postsOf([], a), today: TODAY, around: around(), act, ...more }));
  };

  it('the numbers, the line graph without ways to workouts, the months and the cards', async () => {
    const p = page(2);
    const w = p.words();
    for (const s of ['Workouts', '214', 'Streak', '11', 'Records', '96', 'Last 3 months', 'December 2026', 'Push 1', '3 sets Overhead Press', 'See 1 more exercise', 'Liked by Rahul S. and 2 others']) expect(w.join('|')).toContain(s);
    expect(p.has('line-graph')).toBe(true);
    expect(p.has('history-chart-card-range-change')).toBe(false);
    // The same round picture as in Feed and in the ranking: at the top, and on each of the cards (try-out 53004405123: "R" here, "RD" there).
    expect(w.filter((x) => x === 'AR').length).toBe(1 + w.filter((x) => x === 'Asha R.').length - 1);
    expect(w).not.toContain('A');
    expect(w.join('|')).not.toMatch(/See these workouts|Shares since|Not shared|Today's goal/);
    const one = page(2, { posts: [findPost(sample('five'), 12)!] });
    for (const id of ['feed-more', 'feed-like', 'feed-card-open']) await one.tap(id);
    expect(did).toEqual(['menu 12', 'like 12', 'open 12']);
  });

  it('the made-up numbers agree: the month counts every workout, also those that are not loaded', () => {
    const a = sample('five').persons['2']!;
    if (a.state !== 'on') throw new Error('closed');
    const s = sumFrom(a.sum, TODAY)!;
    expect(s.streak).toBe(11);
    expect(s.bars.reduce((n, b) => n + b.workouts, 0)).toBe(Object.values(a.months).reduce((n, x) => n + x, 0));
    expect(a.posts).toHaveLength(12);
    expect(page(2).words()).toContain(`${a.months['2026-12']} workouts`);
  });

  it('no numbers from their phone yet: no row of zeros and no graph; no workouts: it says so', () => {
    const some = page(2, { sum: null });
    expect(some.words()).not.toContain('Streak');
    expect(some.has('line-graph')).toBe(false);
    expect(all(some)).not.toContain('New workouts will show here.');
    // F680: body weight is private, so it is not in the number of a gym mate. Said one time, over the workouts.
    expect(all(some).split('Total kg lifted does not count body weight.')).toHaveLength(2);
    expect(all(page(2, { sum: null, posts: [], months: {} }))).toContain('New workouts will show here.');
  });
});

describe("a gym mate's workout is the app's saved workout page", () => {
  const workout = (id: number, ids: [string, string][] = []): Drawn =>
    draw(createElement(FeedWorkout, { post: findPost(sample('five'), id)!, around: around(), act, exerciseIds: new Map(ids), onExercise: (x: string) => void did.push(`exercise ${x}`) }));

  it('name, day, person, numbers with the label over them, likes, then the sets; no figure', () => {
    const w = workout(12).words();
    const at = ['Push 1', 'Monday, 28 Dec 2026', 'Asha R.', 'Time', '52 min', 'Liked by Rahul S. and 2 others', 'Barbell Bench Press', 'Triceps Pushdown'].map((x) => w.indexOf(x));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(w).toEqual(expect.arrayContaining(['Sets', 'W', 'D']));
    expect(w).not.toContain('figure');
  });

  it('an exercise that the reader has opens; one that they do not have is not a button', async () => {
    const p = workout(12, [['barbell_bench_press', 'e1']]);
    await p.tap('Barbell Bench Press. Open the exercise');
    await p.tap('feed-post-person');
    expect(did).toEqual(['exercise e1', 'person 2']);
    expect(p.words()).toContain('Overhead Press');
    await expect(p.tap('Overhead Press')).rejects.toThrow();
  });

  it('the own one says when gym mates see it, and has no like button', () => {
    const p = workout(11);
    expect(all(p)).toMatch(/Gym mates see it (at|tomorrow at) /);
    expect(p.has('feed-like')).toBe(false);
  });
});

describe('never a look-alike of a page that the app has (owner, 28 Dec 2026)', () => {
  const imports = (file: string): string => {
    const src = readFileSync(new URL(`../../src/shop/feed/${file}`, import.meta.url), 'utf8');
    return [...src.matchAll(/import \{([^}]*)\} from '@\/tracker\/components\//g)].map((m) => m[1]).join(',');
  };
  it.each([
    ['FeedPost.tsx', ['StatsRow', 'TopButton']],
    ['FeedProfile.tsx', ['ProfileHead', 'HistoryChartCard', 'MonthHeading', 'FeedCardView']],
    ['FeedWorkout.tsx', ['WorkoutHead', 'WorkoutStats', 'ExerciseSetsCard']],
  ])('%s takes the shared parts', (file, parts) => {
    const from = imports(file);
    for (const p of parts) expect(from, p).toMatch(new RegExp(`\\b${p}\\b`));
  });
});

describe('the picture of the muscles (F694)', () => {
  // Its own label says "the muscles you trained", which is wrong on a gym mate's post. No screen reader gets it: it is hidden.
  it.each(['FeedPost.tsx', 'FeedClosed.tsx'])('%s: hidden from a screen reader', (file) => {
    const src = readFileSync(new URL(`../../src/shop/feed/${file}`, import.meta.url), 'utf8');
    const drawn = src.match(/<BodyMap /g) ?? [];
    const hidden = src.match(/<View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"[^\n]*>\s*<BodyMap /g) ?? [];
    expect(drawn.length).toBe(1);
    expect(hidden.length).toBe(1);
  });
});

describe('the settings and the finished workout', () => {
  it('the switch asks before it stops; blocked people open', async () => {
    const p = draw(createElement(FeedSettings, { me: { photoV: 1, likesPush: false }, onOff: () => void did.push('off'), onPhoto: (v: boolean) => void did.push(`photo ${v}`), onLikes: (v: boolean) => void did.push(`likes ${v}`), onBlocked: () => void did.push('blocked'), onWrite: () => void did.push('write') }));
    expect(p.has('feed-settings')).toBe(true);
    expect(p.words()).toEqual([SWITCH, 'They see your name, photo, profile and workouts. You see theirs.', 'Show my photo', 'Tell me about likes', 'Blocked people', 'Write to MettleUp']);
    for (const x of ['feed-settings-blocked', 'feed-settings-write', 'Show my photo', 'Tell me about likes', SWITCH]) await p.tap(x);
    expect(did).toEqual(['blocked', 'write', 'photo false', 'likes true']);
    expect(p.words()).toContain('Stop sharing?');
    await p.tap('Stop sharing');
    expect(did[4]).toBe('off');
    expect(p.words()).not.toContain('Stop sharing?');
  });

  const rows = (name: string): Drawn =>
    draw(createElement(ShareRows, { view: sample(name).view, onYes: (photo: boolean) => void did.push(`yes ${photo}`), onOff: () => void did.push('off'), onFeed: () => void did.push('feed'), onSettings: () => void did.push('settings') }));

  it('"What my gym can see": the same switch, the same question, and the way to the settings while it is on', async () => {
    const on = rows('five');
    expect(on.words()).toEqual([SWITCH, 'They see your name, photo, profile and workouts. You see theirs.', 'Gym feed settings', 'Your photo, likes and blocked people']);
    await on.tap('feed-settings-open');
    await on.tap(SWITCH);
    expect(did).toEqual(['settings']);
    await on.tap('Stop sharing');
    expect(did).toEqual(['settings', 'off']);
    const off = rows('first');
    expect(off.has('feed-settings-open')).toBe(false);
    await off.tap(SWITCH);
    expect(did[2]).toBe('yes true');
  });

  it('a photo that was switched off before stays off: the line does not name it, and it does not go', async () => {
    const view = { ...sample('first').view!, show: false } as FeedView;
    const p = draw(createElement(ShareRows, { view, onYes: (photo: boolean) => void did.push(`yes ${photo}`), onOff: () => undefined, onFeed: () => undefined, onSettings: () => undefined }));
    expect(all(p)).toContain('They see your name, profile and workouts.');
    await p.tap(SWITCH);
    const card = part(view, around('first'));
    expect(all(card)).toContain('They see your name, profile and workouts.');
    await card.tap(SWITCH);
    expect(did).toEqual(['yes false', 'yes false']);
  });

  it('"What my gym can see": a closed Feed says why and opens it; no feed, no answer = no row', async () => {
    const p = rows('not_on_list');
    expect(p.words()).toEqual([SWITCH, "Your gym's list does not have your number"]);
    await p.tap('share-closed');
    expect(did).toEqual(['feed']);
    expect([null, { kind: 'loading' }, { kind: 'failed' }, { kind: 'closed', state: 'gym_off', wasOn: true }, { kind: 'closed', state: 'minor', wasOn: true }].map((v) => hasShareRows(v as FeedView | null))).toEqual([false, false, false, false, false]);
  });

  it('the finished workout: when it is in the feed, and "Hide"; then "Only you see this workout"', async () => {
    const line = (hidden: boolean) => draw(createElement(FeedFinishLine, { showAt: '2026-12-28T22:00', now: NOW, hidden, onHide: () => void did.push('hide'), onShare: () => void did.push('share') }));
    const p = line(false);
    expect(all(p)).toMatch(/^In the Gym feed (at|tomorrow at) .*\|Hide$/);
    await p.tap('feed-finish-hide');
    const kept = line(true);
    expect(all(kept)).toBe('Only you see this workout|Share it');
    await kept.tap('feed-finish-hide');
    expect(did).toEqual(['hide', 'share']);
  });
});

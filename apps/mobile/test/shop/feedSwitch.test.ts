/**
 * F153, F241 Gym feed, task 2.10: the one switch at its four places (the card in Feed, the page "Ranking", "Gym feed settings",
 * "What my gym can see") with the real store and a pretend server. All four are open at the same time and must say the same.
 * Serves "turning it on", "turning it on fails", "not now", "the switch in Settings", "turned off again", "turned off without
 * internet", "off and on again", "terms before the first post", "new terms are waiting", "new phone".
 */
import { createElement as el } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

type Args = Record<string, unknown>;
interface Work { id: string; day: string; at: number; source?: string; sets?: boolean }
const h = vi.hoisted(() => ({
  calls: [] as { fn: string; args: Record<string, unknown> }[],
  net: 'on' as 'on' | 'offline',
  /** An answer in place of the server's own; a promise holds it back. */
  over: {} as Record<string, (() => unknown) | undefined>,
  shares: false,
  others: 11,
  works: [] as { id: string; day: string; at: number; source?: string; sets?: boolean }[],
  pack: true,
  bio: null as string | null,
  /** What the check of the terms does. */
  check: async (): Promise<void> => undefined,
  up: false,
}));
vi.mock('react-native', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('expo-image', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('expo-router', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('expo-file-system/legacy', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('@react-native-async-storage/async-storage', async () => (await import('../helpers/feedParts')).feedPhonePart());
const ME = 7;
const on = () => ({
  state: 'on', now: '2026-12-28T13:10:00Z', gym: 'Iron House', branches: 1, count: h.others + 1, me: { person: ME, name: 'Arjun M.' },
  people: [[ME, 'Arjun M.', null, null], [2, 'Asha R.', null, null]], list: [], posts: [], photos: [], morePhotos: false, more: false, notice: [], rank: [2, 2],
});
const list = { top: [[1, 2, 9], [2, ME, 6]], me: [2, 6], of: 2 };
function server(fn: string): unknown {
  if (fn === 'member_feed_on') h.shares = true;
  if (fn === 'member_feed_off') { h.shares = false; return {}; }
  if (!h.shares) return { state: 'off', gym: 'Iron House', count: h.others, name: 'Arjun M.', branch: null };
  return fn === 'member_ranking' ? { ...on(), person: ME, workouts: list, kg: list } : on();
}
vi.mock('@/shop/gymApi', () => ({
  GYM_READ_MS: 1,
  GYM_WRITE_MS: 1,
  gymCall: async (fn: string, args: Record<string, unknown>) => {
    h.calls.push({ fn, args });
    if (h.net === 'offline') return { ok: false, error: { kind: 'offline' } };
    const over = h.over[fn];
    return over ? over() : { ok: true, data: server(fn) };
  },
}));
vi.mock('@forgeai/theme', async (real) => ({ ...(await real<object>()), hasFeature: () => h.pack }));
vi.mock('@/db', () => ({
  getMeta: async () => null,
  setMeta: async () => undefined,
  getDb: () => ({
    getAllAsync: async (sql: string, p: string[] = []) => {
      const rows = [...h.works].sort((a, b) => b.at - a.at).filter((w) => !sql.includes('date_iso >=') || (w.day >= p[0]! && w.day <= p[1]! && w.source !== 'seed'));
      return rows.map((w) => ({ id: w.id, date_iso: w.day }));
    },
    getFirstAsync: async (_sql: string, [id]: string[]) => {
      const w = h.works.find((x) => x.id === id);
      return w ? { started_at: w.at, source: w.source ?? 'manual', date_iso: w.day, newest: 1 } : null;
    },
  }),
}));
vi.mock('@/tracker/db/importKeys', () => ({ originalStarts: async () => [] }));
vi.mock('@/tracker/services/finishSummary', () => ({
  // A workout of the phone gets its name here; a post brings its own name (the app's shared card asks this too).
  sessionTitle: (s: { id?: string; title?: string }) => (s.id ? `Workout ${s.id}` : s.title),
  getSessionSummary: async (id: string) => {
    const w = h.works.find((x) => x.id === id);
    const sets = w?.sets === false ? [] : [{ id: 's1', weightKg: 60, reps: 8, isWarmup: false }];
    return w ? { durationSec: 2700, setMeta: {}, session: { id, dateISO: w.day, startedAt: w.at, endedAt: w.at, exercises: [{ exercise: { id: 'x', name: 'Bench Press' }, sets }] } } : null;
  },
}));
vi.mock('@/tracker/services/recordsService', () => ({ getRecordEvents: async () => [] }));
vi.mock('@/tracker/services/volumeService', () => ({ getLiftedTotalsBetween: async () => [], getSessionTotalsBetween: async () => [] }));
vi.mock('@/tracker/db/exerciseInfo', () => ({
  getExerciseIdsByCatalogKey: async () => new Map(),
  getTrackerExercisesByIds: async () => new Map([['x', { catalogKey: 'barbell_bench_press', logType: 'weight_reps', loadMode: 'external', muscles: { primary: ['chest'], secondary: [] } }]]),
}));
vi.mock('@/tracker/db/profileExtras', () => ({ getProfileExtras: async () => ({ photoUri: 'own.jpg', bio: h.bio, link: null }) }));
vi.mock('@/shop/termsTickRun', () => ({ recheckTermsOnReturn: () => h.check() }));
vi.mock('@/shop/termsFirst', () => ({ termsPageUp: () => h.up }));
vi.mock('@/shop/gymJob', async () => ({ beginGymJob: () => async () => undefined, GymJobStopped: (await import('@/shop/gymJobStopped')).GymJobStopped }));
vi.mock('@/shop/GymOnly', () => ({ GymOnly: (p: { children: unknown }) => p.children }));
vi.mock('@/shop/ShopParts', () => ({ leave: () => undefined }));
vi.mock('@/shop/shopSource', () => ({ useGymHydrated: () => true }));
vi.mock('@/shop/machineBusySync', () => ({ syncMachines: async () => null }));
vi.mock('@/shop/trainerSync', () => ({ readTrainerStatus: async () => null, readAskChoices: async () => null }));
vi.mock('@/shop/askAccessRead', () => ({ readAskAccess: async () => null }));
vi.mock('@/tracker/phone/phonePrefs', () => ({ usePhonePrefs: (f: (s: object) => unknown) => f({}) }));
vi.mock('@/shop/feed/rankingOwn', () => ({ readOwnNumbers: async () => ({ w: 6, kg: 18_400 }) }));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => false }));
vi.mock('@/shop/feed/FeedSheets', () => ({ useFeedSheets: () => ({ likers: () => undefined, menu: () => undefined, menuPerson: () => undefined, node: null }) }));
vi.mock('@/shop/feed/FeedProfile', () => ({ FeedProfile: () => null }));
vi.mock('@/shop/feed/FeedWorkout', () => ({ FeedWorkout: () => null }));
vi.mock('@/tracker/components/profile/FeedCard', () => ({ TopButton: () => null }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({ useTrackerPrefs: (f: (s: object) => unknown) => f({ bodyFigure: 'male' }) }));
vi.mock('@/lib/useUnits', () => ({ useUnits: () => 'metric' }));
vi.mock('@/lib/haptics', () => ({ tap: () => undefined }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/components/ui/PageFill', () => ({ usePageFill: () => ({ onScroll: () => undefined, scrollEventThrottle: 16 }) }));
vi.mock('@/components/ui/InlineError', async () => (await import('../helpers/feedParts')).inlineError);
// The switch says its place in words, so that a test can read it.
vi.mock('@/components/settings/SettingRow', async () => {
  const { settingRows } = await import('../helpers/feedParts');
  const { createElement } = await import('react');
  return {
    ...settingRows,
    ToggleRow: (p: { title: string; value: boolean; locked?: boolean; onChange: (v: boolean) => void }) =>
      createElement('Pressable', { testID: `switch:${p.title}`, onPress: () => (p.locked ? undefined : p.onChange(!p.value)) } as object, createElement('Text', null, `${p.title}=${p.value ? 'on' : 'off'}${p.locked ? ' busy' : ''}`)),
  };
});
vi.mock('@/components/settings/SettingsPage', () => ({ SettingsPage: (p: { children: unknown }) => p.children }));
vi.mock('@/tracker/components/BodyMap', () => ({ BodyMap: () => null }));
vi.mock('@/tracker/components/ExerciseThumb', () => ({ ExerciseThumb: () => null }));
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/tracker/components/TrackerSheet', () => ({ TrackerSheet: () => null, SheetRow: () => null }));
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text', useWholeWordsRow: () => ({ factor: 1, onWordSplit: () => undefined }) }));
vi.mock('@/components/ui', async () => {
  const kit = (await import('../helpers/feedParts')).feedKit();
  const { createElement } = await import('react');
  // "Stop sharing" is also a button of a closed page: the yes of the question has a name of its own here.
  const ConfirmSheet = (p: { visible: boolean; title: string; body: string; confirmLabel: string; onConfirm: () => void }) =>
    p.visible ? createElement('View', null, createElement('Text', null, p.title), createElement('Text', null, p.body), createElement('Pressable', { testID: 'confirm', onPress: p.onConfirm } as object, createElement('Text', null, p.confirmLabel))) : null;
  return { ...kit, ConfirmSheet };
});

import GymSeesPage from '@/app/settings/gym-sees';
import { feedVisited, showFeed } from '@/shop/feed/feedLive';
import { useFeedNow } from '@/shop/feed/feedNow';
import { FeedRankingPage, FeedSettingsPage } from '@/shop/feed/FeedPages';
import { forgetFeed, useFeedStore } from '@/shop/feed/feedStore';
import { feedSync, readOwnHistory, readOwnWorkout } from '@/shop/feed/feedSync';
import { FeedTab } from '@/shop/feed/FeedTab';
import { FEED_WORDS } from '@/shop/feed/feedWords';
import { useGymShop } from '@/shop/gymStore';
import { FEED_TERMS_VERSION } from '@/shop/joinTerms';
import { setTermsPaused, setUnder18Hold } from '@/shop/termsReask';

import { draw, phone, type Drawn } from '../helpers/draw';
import { went } from '../helpers/feedParts';

const NOW = Date.parse('2026-12-28T18:40:00+05:30');
const SHARE = `switch:${FEED_WORDS.share.title}`;
const S = () => useFeedStore.getState();
const sent = (fn: string): Args[] => h.calls.filter((c) => c.fn === fn).map((c) => c.args);
const work = (id: string, day: string, more: Partial<Work> = {}): Work => ({ id, day, at: Date.parse(`${day}T09:00:00+05:30`) + 123, ...more });

const PLACES = ['feed', 'ranking', 'settings', 'gym sees'] as const;
type Place = (typeof PLACES)[number];
let open: Partial<Record<Place, Drawn>> = {};
const page = (p: Place) =>
  p === 'feed' ? el(FeedTab, { frame: { head: el('View' as never), tabs: null }, pulling: false, onPull: () => undefined }) : el(p === 'ranking' ? FeedRankingPage : p === 'settings' ? FeedSettingsPage : GymSeesPage);
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) {
    // A part that the app loads at its use takes real time: without this wait a test would look too early.
    await vi.dynamicImportSettled();
    for (const d of Object.values(open)) await d.settle();
  }
}
async function show(...places: Place[]): Promise<void> {
  for (const p of places) open[p] = draw(page(p));
  await settle();
}
async function close(): Promise<void> {
  Object.values(open).forEach((d) => d.unmount());
  open = {};
  await vi.advanceTimersByTimeAsync(0);
}
const text = (p: Place): string => open[p]!.words().join('|').replace(/\u00a0/g, ' ');
/** What a place says about the switch. Feed and the ranking have no switch while it is on: the posts and the lists are there. */
function says(p: Place): string {
  const t = text(p);
  if (t.includes(FEED_WORDS.off.waiting)) return 'waits';
  const at = /Share my workouts with gym mates=(on busy|on|off)/.exec(t)?.[1];
  if (at) return at + (t.includes(FEED_WORDS.share.failed) ? ' failed' : '');
  return (p === 'feed' && t.includes('Ranking: you are')) || (p === 'ranking' && t.includes('Asha R.')) || (p === 'feed' && !h.pack) ? 'on' : t;
}
const all = (): string[] => PLACES.map(says);
const same = (x: string): string[] => PLACES.map(() => x);
async function tap(p: Place, id: string): Promise<void> {
  await open[p]!.tap(id);
  await settle();
}
/** The answer of `fn` waits until the test lets it go. */
function hold(fn: string): (answer?: unknown) => Promise<void> {
  let go: (v: unknown) => void = () => undefined;
  h.over[fn] = () => new Promise((resolve) => { go = resolve; });
  return async (answer) => {
    h.over[fn] = undefined;
    go(answer ?? { ok: true, data: server(fn) });
    await settle();
  };
}
let gymNo = 0;

// The parts that load at their first use: a tap in a test must not wait for them.
beforeAll(async () => {
  await Promise.all([readOwnWorkout('none'), readOwnHistory('2026-12-28'), import('@/tracker/db/profileExtras'), import('@/shop/termsTickRun'), import('@/shop/termsFirst'), import('@/onboarding/db/dataActions')]);
});
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: NOW });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  phone.reset();
  went.length = 0;
  gymNo += 1;
  Object.assign(h, { calls: [], net: 'on', over: {}, shares: false, others: 11, works: [work('a', '2026-12-27')], pack: true, bio: null, check: async () => undefined, up: false });
  setUnder18Hold(false);
  setTermsPaused(false);
  await forgetFeed();
  useGymShop.setState({ link: { memberKey: `k${gymNo}`, memberId: 'm1', gymId: `g${gymNo}`, gymName: 'Iron House', joinCode: 'ABC123', name: 'Arjun', brand: null } as never });
  await showFeed();
});
afterEach(async () => {
  await close();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the switch goes on', () => {
  it.each(PLACES)('from "%s": all four work, then all four are on, only after the yes of the server', async (from) => {
    await show('feed');
    await show('ranking', 'settings', 'gym sees');
    expect(all()).toEqual(same('off'));
    expect(text('feed')).toContain('11 people at Iron House share their workouts.');
    const yes = hold('member_feed_on');
    await tap(from, SHARE);
    expect(all()).toEqual(same('on busy'));
    expect(S().on).toBe(false);
    // A second tap while it works does nothing.
    await tap(from, SHARE);
    await yes();
    expect(all()).toEqual(same('on'));
    expect(sent('member_feed_on')).toHaveLength(1);
  });

  it('sends the version of the terms, the bio, no photo, and the workout of the preview', async () => {
    h.bio = 'Early bird';
    await show('feed');
    await tap('feed', 'share-details');
    expect(text('feed')).toMatch(/Arjun M\..*Workout a/);
    await tap('feed', SHARE);
    expect(sent('member_feed_on')[0]!.p_me).toMatchObject({ terms: FEED_TERMS_VERSION, line: 'Early bird', photo: null, post: { id: 'a', day: '2026-12-27' } });
  });

  it('the ranking page alone: the lists load by themselves', async () => {
    await show('feed');
    await close();
    await show('ranking');
    await tap('ranking', SHARE);
    expect(sent('member_ranking')).toHaveLength(1);
    expect(says('ranking')).toBe('on');
  });

  it('a question from before that says "off" after the yes changes nothing', async () => {
    await show('feed');
    const late = hold('member_feed');
    await tap('feed', 'pull');
    const first = tap('feed', SHARE);
    await first;
    await late({ ok: true, data: { state: 'off', gym: 'Iron House', count: 11, name: 'Arjun M.', branch: null } });
    expect(says('feed')).toBe('on');
    expect(S().on).toBe(true);
  });
});

describe('the workout of the preview', () => {
  const preview = async (): Promise<string | undefined> => {
    await show('feed');
    await tap('feed', 'share-details');
    return /Workout \w+/.exec(text('feed'))?.[0];
  };
  it('the newest one; never an imported one, sample data, one without a set or one kept private', async () => {
    h.works = [work('old', '2026-12-22'), work('good', '2026-12-24'), work('hidden', '2026-12-25'), work('empty', '2026-12-26', { sets: false }), work('seed', '2026-12-27', { source: 'seed' }), work('file', '2026-12-28', { at: NOW })];
    useFeedStore.setState({ kept: ['hidden'] });
    expect(await preview()).toBe('Workout good');
  });
  it('none in the past 7 days: "Your next workout will be your first post.", and nothing is posted', async () => {
    h.works = [work('old', '2026-12-20')];
    expect(await preview()).toBeUndefined();
    expect(text('feed')).toContain(FEED_WORDS.share.noWorkout);
    await tap('feed', SHARE);
    expect((sent('member_feed_on')[0]!.p_me as Args).post).toBeNull();
  });
});

describe('it does not go on', () => {
  it.each([
    ['no internet', { ok: false, error: { kind: 'offline' } }],
    ['no answer', { ok: false, error: { kind: 'timeout' } }],
    ['the server refuses', { ok: false, error: { kind: 'refused' }, message: 'CLOSED' }],
  ])('%s: all four say so and stay off; a second try asks the server afresh', async (_name, answer) => {
    await show('feed');
    await show('ranking', 'settings', 'gym sees');
    h.over.member_feed_on = () => answer;
    await tap('gym sees', SHARE);
    expect(all()).toEqual(same('off failed'));
    expect([S().on, S().outbox]).toEqual([false, []]);
    h.over = {};
    await tap('feed', SHARE);
    expect(sent('member_feed_on')).toHaveLength(2);
    expect(all()).toEqual(same('on'));
  });

  it('the yes was lost on its way back: the next answer of the server says "on", and so do we', async () => {
    await show('feed');
    h.over.member_feed_on = () => { h.shares = true; return { ok: false, error: { kind: 'timeout' } }; };
    await tap('feed', SHARE);
    expect(says('feed')).toBe('on');
  });

  it('the plan ended meanwhile: the page of that state stands there', async () => {
    await show('feed');
    h.over.member_feed_on = () => ({ ok: false, error: { kind: 'refused' }, message: 'CLOSED' });
    h.over.member_feed = () => ({ ok: true, data: { state: 'ended', gym: 'Iron House' } });
    await tap('feed', SHARE);
    expect(text('feed')).toContain('Your plan ended');
  });

  it('left without a tap: nothing is sent, the dot goes, and the same switch stands there next time', async () => {
    await show('feed');
    feedVisited();
    await close();
    expect(h.calls.map((c) => c.fn)).toEqual(['member_feed']);
    expect(useFeedNow.getState().visited).toBe(true);
    await show('feed');
    expect(says('feed')).toBe('off');
  });
});

describe('new terms wait', () => {
  it('their page comes first and nothing is sent; after the yes the switch works', async () => {
    await show('feed');
    await show('ranking', 'settings', 'gym sees');
    setTermsPaused(true);
    h.check = async () => { went.push('/terms-changed'); h.up = true; };
    await tap('feed', SHARE);
    expect(went).toEqual(['/terms-changed']);
    expect(all()).toEqual(same('off'));
    expect(sent('member_feed_on')).toHaveLength(0);
    setTermsPaused(false);
    await tap('feed', SHARE);
    expect(all()).toEqual(same('on'));
  });

  it('the check at the start of the app was only not finished: the switch goes on without a page', async () => {
    await show('feed');
    setTermsPaused(true);
    h.check = async () => setTermsPaused(false);
    await tap('feed', SHARE);
    expect(says('feed')).toBe('on');
  });

  it('the sender refuses too', async () => {
    await show('feed');
    setTermsPaused(true);
    expect(await feedSync.turnOn({ terms: FEED_TERMS_VERSION, photo: null, line: null, post: 'a', show: true })).toBe('failed');
    expect(sent('member_feed_on')).toHaveLength(0);
  });
});

describe('the switch goes off', () => {
  const start = async (...more: Place[]): Promise<void> => {
    h.shares = true;
    await show('feed');
    await show(...more);
  };

  it.each(['settings', 'gym sees'] as const)('from "%s": it asks first; then all four are off with the count of the others and the name', async (from) => {
    await start('ranking', 'settings', 'gym sees');
    expect(all()).toEqual(same('on'));
    await tap(from, SHARE);
    expect(text(from)).toContain(FEED_WORDS.off.body);
    expect(sent('member_feed_off')).toHaveLength(0);
    const answer = hold('member_feed_off');
    await tap(from, 'confirm');
    // At once here, before the server answered, and never "Be the first".
    expect(all()).toEqual(same('off'));
    expect(text('feed')).toContain('11 people at Iron House share their workouts.');
    await tap('feed', 'share-details');
    expect(text('feed')).toContain('Arjun M.');
    h.others = 9;
    await answer();
    expect(text('feed')).toContain('9 people at Iron House share their workouts.');
    expect([S().on, S().list, S().offWaiting]).toEqual([false, null, false]);
  });

  it('a gym without the ranking in its pack: the question does not name the ranking', async () => {
    h.pack = false;
    await start('settings', 'gym sees');
    for (const p of ['settings', 'gym sees'] as const) {
      await tap(p, SHARE);
      expect(text(p)).toContain("You will no longer see your gym mates' workouts.");
      expect(text(p)).not.toContain('or the ranking');
    }
  });

  it('without internet: the words stand in place of the switch until "Got it"', async () => {
    await start('ranking', 'settings', 'gym sees');
    h.net = 'offline';
    await tap('settings', SHARE);
    await tap('settings', 'confirm');
    expect(all()).toEqual(same('waits'));
    expect(open.ranking!.has('share-off-waiting')).toBe(true);
    await tap('ranking', 'share-off-got-it');
    expect(all()).toEqual(same('off'));
    expect(S().offWaiting).toBe(true);
    // "Got it" stays read when Feed asks again without internet.
    await tap('feed', 'pull');
    expect(says('feed')).toBe('off');
  });

  it('without internet: the words go when the phone was online, and the server has heard it', async () => {
    await start('settings');
    h.net = 'offline';
    await tap('settings', SHARE);
    await tap('settings', 'confirm');
    expect(says('feed')).toBe('waits');
    h.net = 'on';
    await feedSync.wake();
    await settle();
    expect(h.shares).toBe(false);
    expect(says('feed')).toBe('off');
  });

  it('sharing is paused at the gym: "Stop sharing" asks, and then tells the server', async () => {
    await start();
    h.over.member_feed = () => ({ ok: true, data: { state: 'hold', gym: 'Iron House' } });
    await tap('feed', 'pull');
    await tap('feed', 'Stop sharing');
    expect(text('feed')).toContain(FEED_WORDS.off.title);
    expect(sent('member_feed_off')).toHaveLength(0);
    await tap('feed', 'confirm');
    expect(sent('member_feed_off')).toHaveLength(1);
  });

  it('off and on again: only the workout of the preview goes, and a hidden one stays hidden', async () => {
    h.works = [work('a', '2026-12-27'), work('b', '2026-12-28')];
    await start('settings');
    useFeedStore.setState({ kept: ['b'] });
    await tap('settings', SHARE);
    await tap('settings', 'confirm');
    await tap('settings', SHARE);
    expect(sent('member_feed_on').map((a) => ((a.p_me as Args).post as Args).id)).toEqual(['a']);
    expect(S().kept).toEqual(['b']);
    expect([says('feed'), says('settings')]).toEqual(['on', 'on']);
  });
});

it('a new phone: the server says that the member shares, so all four are on and nothing is posted', async () => {
  h.shares = true;
  expect(S().on).toBeNull();
  await show('feed');
  await show('ranking', 'settings', 'gym sees');
  expect(all()).toEqual(same('on'));
  expect(sent('member_feed_on')).toHaveLength(0);
});

describe('"What my gym can see" on a phone that never opened Feed', () => {
  it('asks the server one time: no row until the answer, then the switch', async () => {
    const answer = hold('member_feed');
    await show('gym sees');
    expect(text('gym sees')).not.toContain(FEED_WORDS.share.title);
    await answer();
    expect(says('gym sees')).toBe('off');
    await close();
    await show('gym sees');
    expect(sent('member_feed')).toHaveLength(1);
  });

  it('without internet there is no row', async () => {
    h.net = 'offline';
    await show('gym sees');
    expect(sent('member_feed')).toHaveLength(1);
    expect(text('gym sees')).not.toContain(FEED_WORDS.share.title);
  });
});

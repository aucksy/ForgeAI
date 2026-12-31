/**
 * F153 Gym feed, task 2.11: the photo and the bio of Profile in the feed, "Show my photo" and "Tell me about likes", with the real
 * store, the real pages and a pretend server that keeps the rules of `member_feed_me`. Serves "photo changed", "photo switched
 * off", "still works: my own profile photo".
 */
import { createElement as el } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  calls: [] as { fn: string; me: Record<string, unknown> }[],
  net: 'on' as 'on' | 'offline',
  /** The answer to the next `member_feed_me` in place of the server's own; a promise holds it back. */
  over: null as null | (() => unknown),
  state: 'off' as 'on' | 'off' | 'plan_over',
  me: { photoV: null as number | null, line: null as string | null, likesPush: true, photo: null as string | null },
  own: { photoUri: null as string | null, bio: null as string | null, link: null as string | null },
  /** Size of the photo, and the picture that a save with this quality makes. */
  size: [400, 300] as [number, number],
  jpeg: (_q: number): string => '',
  made: [] as unknown[],
  held: 0,
  broken: false,
}));
/** The phone: one part for all its native files, as the settings of the tests give one file. */
const native = vi.hoisted(() => async () => {
  const image = (width: number, height: number) => {
    h.held += 1;
    return { width, height, release: () => void (h.held -= 1), saveAsync: async (o: { compress: number }) => ({ uri: `cache/${o.compress}.jpg`, base64: h.jpeg(o.compress) }) };
  };
  const manipulate = (source: unknown) => {
    if (h.broken) throw new Error('no picture');
    h.held += 1;
    let [w, t] = typeof source === 'string' ? h.size : [0, 0];
    const editor = {
      crop: (r: unknown) => (h.made.push(r), editor),
      resize: (r: { width: number; height: number }) => (h.made.push(r), ([w, t] = [r.width, r.height]), editor),
      renderAsync: async () => image(w, t),
      release: () => void (h.held -= 1),
    };
    return editor;
  };
  return (await import('../helpers/feedParts')).feedPhonePart({
    useNavigation: () => ({ addListener: () => () => undefined }),
    documentDirectory: 'doc/',
    deleteAsync: async (uri: string) => void (/^cache.0/.test(uri) && h.made.push(`gone ${uri}`)),
    ImageManipulator: { manipulate },
  });
});
vi.mock('react-native', native);
vi.mock('expo-image', native);
vi.mock('expo-router', native);
vi.mock('expo-file-system/legacy', native);
vi.mock('@react-native-async-storage/async-storage', native);
vi.mock('expo-image-manipulator', native);
const no = (message: string) => ({ ok: false, error: { kind: 'server', answered: true }, message });
function server(fn: string, p: Record<string, unknown>): unknown {
  const { photo: _photo, ...me } = h.me;
  const now = { state: 'on', now: '2026-12-28T13:10:00Z', gym: 'Iron House', branches: 1, count: 12, me: { person: 7, name: 'Arjun M.', branch: null, ...me }, people: [], list: [], posts: [], photos: [], morePhotos: false, more: false, notice: [], rank: null };
  const off = { state: 'off', gym: 'Iron House', count: 11, name: 'Arjun M.', branch: null };
  if (fn === 'member_feed_off') h.state = 'off';
  if (fn === 'member_feed_on' || fn === 'member_feed_me') {
    if (typeof p.photo === 'string' && (atob(p.photo).length > 12_288 || !atob(p.photo).startsWith('\xff\xd8\xff'))) return no('PHOTO');
    if (typeof p.line === 'string' && p.line.includes('rude')) return no('LINE');
    if (fn === 'member_feed_on') h.state = 'on';
    if (h.state === 'off' || (h.state !== 'on' && (p.photo != null || p.line != null))) return no('CLOSED');
    if ('photo' in p) Object.assign(h.me, { photo: p.photo, photoV: p.photo == null ? null : (h.me.photoV ?? 0) + 1 });
    if ('line' in p) h.me.line = p.line as string | null;
    if ('likesPush' in p) h.me.likesPush = p.likesPush as boolean;
    const { photo: _p, ...next } = h.me;
    if (fn === 'member_feed_me') return { ok: true, data: { me: { ...now.me, ...next } } };
    return { ok: true, data: { ...now, me: { ...now.me, ...next } } };
  }
  return { ok: true, data: h.state === 'on' ? now : h.state === 'off' ? off : { state: h.state, gym: 'Iron House' } };
}
vi.mock('@/shop/gymApi', () => ({
  GYM_READ_MS: 1,
  GYM_WRITE_MS: 1,
  gymCall: async (fn: string, args: { p_me?: Record<string, unknown> }) => {
    h.calls.push({ fn, me: args.p_me ?? {} });
    if (h.net === 'offline') return { ok: false, error: { kind: 'offline' } };
    const { over } = h;
    if (fn === 'member_feed_me' && over) {
      h.over = null;
      return (await over()) ?? server(fn, args.p_me ?? {});
    }
    return server(fn, args.p_me ?? {});
  },
}));
vi.mock('@forgeai/theme', async (real) => ({ ...(await real<object>()), hasFeature: () => true }));
// The row of Profile, read and written by the app's own code.
vi.mock('@/db', () => ({
  getMeta: async () => null,
  setMeta: async () => undefined,
  getDb: () => ({
    getAllAsync: async () => [],
    getFirstAsync: async (sql: string) => (sql.includes('FROM user_profile') ? { photo_uri: h.own.photoUri, bio: h.own.bio, link: h.own.link } : null),
    runAsync: async (sql: string, [bio]: (string | null)[]) => {
      if (sql !== 'UPDATE user_profile SET bio = ?') throw new Error(`not known here: ${sql}`);
      h.own.bio = bio ?? null;
    },
  }),
}));
vi.mock('@/db/writeQueue', () => ({ enqueueWrite: (f: () => unknown) => f() }));
vi.mock('@/tracker/db/importKeys', () => ({ originalStarts: async () => [] }));
vi.mock('@/tracker/services/recordsService', () => ({ getRecordEvents: async () => [] }));
vi.mock('@/tracker/services/volumeService', () => ({ getLiftedTotalsBetween: async () => [], getSessionTotalsBetween: async () => [] }));
vi.mock('@/tracker/services/profilePhoto', async (real) => ({
  ...(await real<object>()),
  keepPendingProfilePhoto: async () => null,
  pickProfilePhoto: async () => (h.own.photoUri = 'doc/profile-photo/new.jpg'),
  removeProfilePhoto: async () => void (h.own.photoUri = null),
}));
vi.mock('@/shop/gymJob', async () => ({ beginGymJob: () => async () => undefined, GymJobStopped: (await import('@/shop/gymJobStopped')).GymJobStopped }));
vi.mock('@/shop/GymOnly', () => ({ GymOnly: (p: { children: unknown }) => p.children }));
vi.mock('@/shop/ShopParts', () => ({ leave: () => undefined }));
vi.mock('@/shop/shopSource', () => ({ useGymHydrated: () => true }));
vi.mock('@/shop/feed/rankingOwn', () => ({ readOwnNumbers: async () => null }));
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
vi.mock('@/components/ui/confirmStore', () => ({ askConfirm: async () => false }));
vi.mock('@/components/settings/SettingRow', async () => (await import('../helpers/feedParts')).settingRows);
vi.mock('@/components/settings/SettingsPage', () => ({ SettingsPage: (p: { children: unknown }) => p.children }));
vi.mock('@/tracker/components/BodyMap', () => ({ BodyMap: () => null }));
vi.mock('@/tracker/components/ExerciseThumb', () => ({ ExerciseThumb: () => null }));
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/tracker/components/TrackerSheet', async () => {
  const { createElement } = await import('react');
  return {
    TrackerSheet: (p: { visible: boolean; children: unknown }) => (p.visible ? p.children : null),
    SheetRow: (p: { label: string; onPress: () => void }) => createElement('Pressable', { testID: p.label, onPress: p.onPress } as object),
  };
});
vi.mock('@/components/WholeWordsText', () => ({ WholeWordsText: 'Text', useWholeWordsRow: () => ({ factor: 1, onWordSplit: () => undefined }) }));
vi.mock('@/components/ui', async () => ({ ...(await import('../helpers/feedParts')).feedKit(), LoadError: () => null, askConfirm: async () => false }));
// Of "Your profile": the parts that are not the photo or the bio.
vi.mock('@/components/ui/useAnnounce', () => ({ useAnnounce: () => undefined }));
vi.mock('@/components/settings/ProfileCard', () => ({ ProfileCard: () => null, tellProfileChangeLost: () => undefined }));
vi.mock('@/db/queuedWrites', () => ({ updateProfile: async () => undefined }));
vi.mock('@/db/repos/userRepo', () => ({ getProfile: async () => ({ name: 'Arjun' }) }));
vi.mock('@/lib/qaFault', () => ({ qaRead: (_: string, f: () => unknown) => f() }));
vi.mock('@/lib/feedbackButtonStore', () => ({ useFeedbackButton: () => null }));
vi.mock('@/lib/retryRead', () => ({ quietRetryLog: () => () => undefined, readWithRetry: (f: () => unknown) => f() }));
vi.mock('@/lib/useRereadWhenFailed', () => ({ useRereadWhenFailed: () => undefined }));
vi.mock('@/lib/reportCaught', () => ({ isNoProfileYet: () => false, reportCaught: (_: string, e: unknown) => { throw e; } }));
vi.mock('@/lib/tell', () => ({ tell: async () => undefined }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: () => null }));
vi.mock('@/tracker/components/profile/Avatar', () => ({ Avatar: () => null }));

import EditProfile from '@/app/edit-profile';
import { FeedSettingsPage } from '@/shop/feed/FeedPages';
import { showFeed } from '@/shop/feed/feedLive';
import { forgetFeed, useFeedStore } from '@/shop/feed/feedStore';
import { feedSync } from '@/shop/feed/feedSync';
import { FeedTab } from '@/shop/feed/FeedTab';
import { FEED_WORDS } from '@/shop/feed/feedWords';
import { useGymShop } from '@/shop/gymStore';
import { setTermsPaused, setUnder18Hold } from '@/shop/termsReask';
import { bareJpeg, FEED_PHOTO_MAX_BYTES } from '@/tracker/services/feedPhoto';
import { smallProfilePhoto } from '@/tracker/services/profilePhoto';

import { draw, phone, type Drawn } from '../helpers/draw';

const W = FEED_WORDS.settings;
const S = () => useFeedStore.getState();
const PHOTO = `switch:${W.showPhoto}`;
const LIKES = `switch:${W.likes}`;
/** What went with `member_feed_me`. */
const told = () => h.calls.filter((c) => c.fn === 'member_feed_me').map((c) => c.me);
const part = (kind: number, body: string) => `\xff${String.fromCharCode(kind, (body.length + 2) >> 8, (body.length + 2) & 255)}${body}`;
const PLACE = 'Exif\0\0GPSLatitude 19.0760';
/** A JPEG of `n` bytes of picture, as a phone could write it: with the place in it. */
const jpeg = (n: number): string => btoa(`\xff\xd8${part(0xe0, 'JFIF\0')}${part(0xe1, PLACE)}${part(0xfe, 'made by a phone')}${part(0xdb, 'table')}${part(0xda, 'scan')}${'p'.repeat(n)}\xff\xd9`);
const SMALL = bareJpeg(jpeg(3000))!;

let open: Drawn[] = [];
let gymNo = 0;
async function settle(ms = 0): Promise<void> {
  if (ms) await vi.advanceTimersByTimeAsync(ms);
  for (let i = 0; i < 5; i += 1) {
    await vi.dynamicImportSettled();
    for (const d of open) await d.settle();
  }
}
async function show(page: Parameters<typeof draw>[0]): Promise<Drawn> {
  const d = draw(page);
  open.push(d);
  await settle();
  return d;
}
const settings = () => show(el(FeedSettingsPage));
const profile = () => show(el(EditProfile));
const isOn = (d: Drawn, id: string) => (d.byId(id).accessibilityState as { checked: boolean }).checked;
/** The member shares; `with`: what the server has. */
async function shares(has: Partial<typeof h.me> = {}): Promise<void> {
  h.state = 'on';
  Object.assign(h.me, has);
  const { askFeed } = await import('@/shop/feed/feedLive');
  await askFeed(true);
  h.calls = [];
}

beforeAll(async () => {
  await Promise.all([import('@/tracker/db/profileExtras'), import('@/onboarding/db/dataActions'), import('@/shop/feed/feedSync')]);
});
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: Date.parse('2026-12-28T18:40:00+05:30') });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  phone.reset();
  gymNo += 1;
  Object.assign(h, { calls: [], net: 'on', over: null, state: 'off', me: { photoV: null, line: null, likesPush: true, photo: null }, own: { photoUri: null, bio: null, link: null }, size: [400, 300], jpeg: () => jpeg(3000), made: [], held: 0, broken: false });
  setUnder18Hold(false);
  setTermsPaused(false);
  await forgetFeed();
  useGymShop.setState({ link: { memberKey: `k${gymNo}`, memberId: 'm1', gymId: `g${gymNo}`, gymName: 'Iron House', joinCode: 'ABC123', name: 'Arjun', brand: null } as never });
  await showFeed();
});
afterEach(async () => {
  open.forEach((d) => d.unmount());
  open = [];
  await vi.advanceTimersByTimeAsync(0);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the small picture', () => {
  it('is the square in the middle, 160 x 160, at 0.7, and leaves nothing behind', async () => {
    expect(await smallProfilePhoto('own.jpg')).toBe(SMALL);
    expect(h.made).toEqual([{ originX: 50, originY: 0, width: 300, height: 300 }, { width: 160, height: 160 }, 'gone cache/0.7.jpg']);
    expect(h.held).toBe(0);
  });
  it('over 12,288 bytes: again with 0.5; still over: none', async () => {
    h.jpeg = (q) => jpeg(q === 0.5 ? 9000 : 13_000);
    const p = await smallProfilePhoto('own.jpg');
    expect(p).toBe(bareJpeg(jpeg(9000)));
    expect(atob(p!).length).toBeLessThanOrEqual(FEED_PHOTO_MAX_BYTES);
    h.jpeg = () => jpeg(13_000);
    expect(await smallProfilePhoto('own.jpg')).toBeNull();
    expect(h.held).toBe(0);
  });
  it('carries no place, no comment and nothing behind its end', () => {
    expect(atob(jpeg(10))).toContain('GPSLatitude');
    const bare = atob(bareJpeg(btoa(`${atob(jpeg(10))}GPS again`))!);
    expect(bare).not.toMatch(/GPS|Exif|phone/);
    expect(bare).toBe(`\xff\xd8${part(0xe0, 'JFIF\0')}${part(0xdb, 'table')}${part(0xda, 'scan')}pppppppppp\xff\xd9`);
  });
  it('a photo that cannot be read, or no JPEG: none', async () => {
    h.broken = true;
    expect(await smallProfilePhoto('own.jpg')).toBeNull();
    expect(bareJpeg(btoa('\x89PNG and more'))).toBeNull();
    expect(bareJpeg('?')).toBeNull();
  });
});

describe('"Your profile"', () => {
  it('feed off: a new photo and a new bio stay on the phone, and no line about gym mates stands there', async () => {
    const d = await profile();
    expect(d.text()).not.toContain(W.profileLine);
    await d.tap('edit-profile-set-photo-menu');
    void d.tap('Choose from gallery');
    await settle(300);
    await d.type('Bio, up to 150 characters', 'Early bird');
    await settle(10_000);
    expect(h.own).toMatchObject({ photoUri: 'doc/profile-photo/new.jpg', bio: 'Early bird' });
    await feedSync.wake();
    expect(h.calls.filter((c) => c.fn !== 'member_feed')).toEqual([]);
    expect(h.made).toEqual([]);
  });
  it('feed on: a new photo goes in one call, and so does a new bio; a removed photo goes too', async () => {
    await shares({ photoV: 1 });
    const d = await profile();
    expect(d.text()).toContain(W.profileLine);
    await d.tap('edit-profile-set-photo-menu');
    void d.tap('Choose from gallery');
    await settle(300);
    await settle(2500);
    expect(told()).toEqual([{ photo: SMALL }]);
    await d.type('Bio, up to 150 characters', 'Early bird');
    await settle(5000);
    expect(told().slice(1)).toEqual([{ line: 'Early bird' }]);
    await d.tap('edit-profile-set-photo-menu');
    void d.tap('Remove photo');
    await settle(300);
    await settle(2500);
    expect(told().slice(2)).toEqual([{ photo: null }]);
    // "Show my photo" stays on, so the next photo goes again.
    expect(isOn(await settings(), PHOTO)).toBe(true);
  });
  it('a refused bio: the rest is saved, the feed has no bio, and the line asks to change it', async () => {
    await shares({ photoV: 1, line: 'Old line' });
    h.own.photoUri = 'own.jpg';
    const d = await profile();
    void feedSync.profileChanged('photo');
    await d.type('Bio, up to 150 characters', 'a rude bio');
    await settle(5000);
    expect(h.me).toMatchObject({ line: null, photo: SMALL });
    expect(h.own.bio).toBe('a rude bio');
    expect(d.text()).toContain(W.lineRefused);
    expect(d.text()).not.toContain(W.profileLine);
    await d.type('Bio, up to 150 characters', 'a kind bio');
    await settle(5000);
    expect(h.me.line).toBe('a kind bio');
    expect(d.text()).toContain(W.profileLine);
  });
});

describe('without internet', () => {
  it('the change waits, only as "changed", and goes at the next return to the app with the newest photo', async () => {
    await shares({ photoV: 1 });
    h.own.photoUri = 'own.jpg';
    h.net = 'offline';
    await feedSync.profileChanged('photo');
    await settle(2500);
    expect(S().self.photo).toBeGreaterThan(0);
    expect(JSON.stringify(S())).not.toContain(SMALL);
    h.net = 'on';
    h.calls = [];
    h.jpeg = () => jpeg(500);
    await feedSync.wake();
    expect(told()).toEqual([{ photo: bareJpeg(jpeg(500)) }]);
    await feedSync.wake();
    expect(told()).toHaveLength(1);
  });
  it('"Show my photo" off moves at once, waits, and goes as "no photo"', async () => {
    await shares({ photoV: 1 });
    h.net = 'offline';
    const d = await settings();
    await d.tap(PHOTO);
    await settle();
    expect(isOn(d, PHOTO)).toBe(false);
    expect(d.text()).not.toContain(W.failed);
    h.net = 'on';
    h.calls = [];
    await feedSync.wake();
    expect(told()).toEqual([{ photo: null }]);
    expect(h.me.photo).toBeNull();
  });
});

describe('the two switches', () => {
  it('"Show my photo" off: the server gets "no photo" at once, and a newer photo does not go; on: it goes', async () => {
    await shares({ photoV: 1 });
    h.own.photoUri = 'own.jpg';
    const d = await settings();
    await d.tap(PHOTO);
    await settle();
    expect(told()).toEqual([{ photo: null }]);
    expect(isOn(d, PHOTO)).toBe(false);
    await feedSync.profileChanged('photo');
    await settle(5000);
    await feedSync.wake();
    expect(told()).toHaveLength(1);
    await d.tap(PHOTO);
    await settle();
    expect(told().slice(1)).toEqual([{ photo: SMALL }]);
    expect(isOn(d, PHOTO)).toBe(true);
  });
  it('off during the call of a new photo: the server ends without one', async () => {
    await shares({ photoV: 1 });
    h.own.photoUri = 'own.jpg';
    const d = await settings();
    let go: () => void = () => undefined;
    h.over = () => new Promise<void>((resolve) => { go = resolve; });
    await feedSync.profileChanged('photo');
    await settle(2500);
    void d.tap(PHOTO);
    await settle();
    go();
    await settle();
    expect(told()).toEqual([{ photo: SMALL }, { photo: null }]);
    expect(h.me.photo).toBeNull();
    expect(isOn(d, PHOTO)).toBe(false);
  });
  it('"Tell me about likes" goes to the server', async () => {
    await shares();
    const d = await settings();
    await d.tap(LIKES);
    await settle();
    expect(told()).toEqual([{ likesPush: false }]);
    expect(isOn(d, LIKES)).toBe(false);
  });
  it.each([PHOTO, LIKES])('the server says no: %s goes back and the card says so', async (id) => {
    await shares({ photoV: 1 });
    const d = await settings();
    h.over = () => no('INVALID');
    await d.tap(id);
    await settle();
    expect(isOn(d, id)).toBe(true);
    expect(d.text()).toContain(W.failed);
    await feedSync.wake();
    expect(told()).toHaveLength(1);
    await d.tap(id);
    await settle();
    expect(isOn(d, id)).toBe(false);
    expect(d.text()).not.toContain(W.failed);
  });
  it('new terms wait: a photo stays here, and "no photo" goes all the same', async () => {
    await shares({ photoV: 1 });
    h.own.photoUri = 'own.jpg';
    setTermsPaused(true);
    await feedSync.profileChanged('photo');
    await settle(5000);
    expect(told()).toEqual([]);
    const d = await settings();
    await d.tap(PHOTO);
    await settle();
    expect(told()).toEqual([{ photo: null }]);
  });
});

describe('the switch of the feed goes on', () => {
  const card = () => show(el(FeedTab, { frame: { head: el('View' as never), tabs: null }, pulling: false, onPull: () => undefined }));
  const on = () => h.calls.filter((c) => c.fn === 'member_feed_on').map((c) => c.me.photo);
  it('with the photo, as "Show my photo" of the card is on at the start', async () => {
    h.own.photoUri = 'own.jpg';
    const { askFeed } = await import('@/shop/feed/feedLive');
    await askFeed(true);
    const d = await card();
    await d.tap('share-details');
    expect(isOn(d, `switch:${FEED_WORDS.share.showPhoto}`)).toBe(true);
    await d.tap(`switch:${FEED_WORDS.share.title}`);
    await settle();
    expect(on()).toEqual([SMALL]);
  });
  it('"Show my photo" of the card off: no photo goes, then and later, also not when the feed goes on at another place', async () => {
    h.own.photoUri = 'own.jpg';
    const { askFeed } = await import('@/shop/feed/feedLive');
    await askFeed(true);
    const d = await card();
    await d.tap('share-details');
    await d.tap(`switch:${FEED_WORDS.share.showPhoto}`);
    await d.tap(`switch:${FEED_WORDS.share.title}`);
    await settle();
    expect(on()).toEqual([null]);
    await feedSync.profileChanged('photo');
    await settle(5000);
    expect(told()).toEqual([]);
    const { turnFeedOff, turnFeedOn } = await import('@/shop/feed/feedSwitch');
    await turnFeedOff();
    await turnFeedOn();
    expect(on()).toEqual([null, null]);
  });
  it('no photo: no switch for it; a photo that is added later goes', async () => {
    const { askFeed } = await import('@/shop/feed/feedLive');
    await askFeed(true);
    const d = await card();
    await d.tap('share-details');
    expect(d.has('share-photo')).toBe(false);
    await d.tap(`switch:${FEED_WORDS.share.title}`);
    await settle();
    h.own.photoUri = 'own.jpg';
    await feedSync.profileChanged('photo');
    await settle(2500);
    expect(told()).toEqual([{ photo: SMALL }]);
  });
  it('a refused bio does not stop it, and "Your profile" asks to change the bio', async () => {
    h.own.bio = 'a rude bio';
    const { askFeed } = await import('@/shop/feed/feedLive');
    await askFeed(true);
    const d = await card();
    await d.tap(`switch:${FEED_WORDS.share.title}`);
    await settle();
    expect(S().on).toBe(true);
    expect((await profile()).text()).toContain(W.lineRefused);
  });
});

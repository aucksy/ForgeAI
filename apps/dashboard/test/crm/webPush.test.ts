/** R-506 phase 3: alerts with the admin app closed (logic/webPush.ts) and the service worker's push handlers (public/sw.js). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TAPS_LOCK } from '../../src/crm/ui/alertTaps';

import {
  DEFAULT_ALERT_SETTINGS,
  PUSH_WORDS,
  TEST_WAIT_MS,
  TEST_WORDS,
  TIME_CHOICES,
  alertSettingsFrom,
  clockLabel,
  sendTestFrom,
  testAlertFrom,
  testAlertState,
  testBoxVisible,
  testPollMs,
  testWords,
  keyBytes,
  pushSupport,
  restLine,
  settingLine,
  showAlertsOffer,
  subscriptionParts,
  timeLabel,
} from '../../src/crm/logic/webPush';

describe('alerts with the admin app closed: the words and checks', () => {
  it('reads the gym choice, refusing anything else', () => {
    expect(alertSettingsFrom({ ok: true, mode: 'weekly', minute: 1200, weekday: 5, canEdit: true })).toEqual({ mode: 'weekly', minute: 1200, weekday: 5, canEdit: true });
    expect(alertSettingsFrom({ ok: true, mode: 'daily', minute: 660, weekday: 1 })?.canEdit).toBe(false);
    // R-1200 (0197): the number of phones and computers that get the gym's alerts, only when it is a whole number.
    const old = { mode: 'daily', minute: 660, weekday: 1, canEdit: false };
    for (const devices of [0, 3]) expect(alertSettingsFrom({ ok: true, ...old, devices })).toEqual({ ...old, devices });
    for (const devices of [-1, 1.5, '2', null, undefined]) {
      const s = alertSettingsFrom({ ok: true, ...old, devices });
      expect(s).toEqual(old);
      expect(Object.keys(s ?? {})).not.toContain('devices');
    }
    expect(alertSettingsFrom({ ok: true, ...old })).toEqual(old);
    expect(alertSettingsFrom({ ok: true, mode: 'hourly', minute: 660, weekday: 1 })).toBeNull();
    expect(alertSettingsFrom({ ok: true, mode: 'daily', minute: 1440, weekday: 1 })).toBeNull();
    expect(alertSettingsFrom({ ok: false })).toBeNull();
    expect(alertSettingsFrom([])).toBeNull();
  });

  it('says the time and the choice the Indian way', () => {
    expect(timeLabel(660)).toBe('11:00 am');
    expect(timeLabel(0)).toBe('12:00 am');
    expect(timeLabel(720)).toBe('12:00 pm');
    expect(timeLabel(1290)).toBe('9:30 pm');
    expect(TIME_CHOICES).toHaveLength(48);
    expect(settingLine({ mode: 'instant', minute: 660, weekday: 1 })).toBe('Instantly');
    expect(settingLine({ mode: 'daily', minute: 660, weekday: 1 })).toBe('Daily at 11:00 am');
    expect(settingLine({ mode: 'weekly', minute: 1200, weekday: 0 })).toBe('Weekly on Sunday at 8:00 pm');
    expect(restLine({ mode: 'daily', minute: 660, weekday: 1 })).toBe('Your gym gets everything else together, every day at 11:00 am.');
    expect(restLine({ mode: 'weekly', minute: 660, weekday: 1 })).toBe('Your gym gets everything else together, every Monday at 11:00 am.');
    expect(restLine({ mode: 'instant', minute: 660, weekday: 1 })).toBe('Your gym gets everything else at once too.');
  });

  it('keeps only a real subscription; the key becomes 65 bytes', () => {
    const keys = { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) };
    expect(subscriptionParts({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys })).toEqual({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', ...keys });
    expect(subscriptionParts({ endpoint: 'http://fcm.googleapis.com/x', keys })).toBeNull();
    expect(subscriptionParts({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'x', auth: 'y' } })).toBeNull();
    expect(subscriptionParts(null)).toBeNull();
    expect(keyBytes('B'.repeat(86) + 'A')).toHaveLength(65);
  });

  it('an iPhone needs the Home Screen app first; the offer shows once, only where it can work', () => {
    const all = { serviceWorker: true, pushManager: true, notification: true, apple: false, standalone: false };
    expect(pushSupport(all)).toBe('yes');
    expect(pushSupport({ ...all, apple: true })).toBe('iphone-install');
    expect(pushSupport({ ...all, apple: true, standalone: true })).toBe('yes');
    expect(pushSupport({ ...all, pushManager: false })).toBe('no');
    const offer = { support: 'yes' as const, permission: 'default', on: false, dismissed: false, ready: true };
    expect(showAlertsOffer(offer)).toBe(true);
    expect(showAlertsOffer({ ...offer, dismissed: true })).toBe(false);
    expect(showAlertsOffer({ ...offer, permission: 'granted' })).toBe(false);
    expect(showAlertsOffer({ ...offer, permission: 'denied' })).toBe(false);
    expect(showAlertsOffer({ ...offer, on: true })).toBe(false);
    expect(showAlertsOffer({ ...offer, ready: false })).toBe(false);
    expect(showAlertsOffer({ ...offer, support: 'iphone-install' })).toBe(false);
  });

  it('F658: how often the gym hears that a member stopped coming; an older gym server says nothing, so no choice shows', () => {
    const row = { ok: true, mode: 'daily', minute: 660, weekday: 1, canEdit: true };
    expect(alertSettingsFrom({ ...row, stopped: 'weekly' })?.stopped).toBe('weekly');
    expect(alertSettingsFrom({ ...row, stopped: 'off' })?.stopped).toBe('off');
    expect(alertSettingsFrom(row)).toEqual({ mode: 'daily', minute: 660, weekday: 1, canEdit: true });
    expect(alertSettingsFrom({ ...row, stopped: 'hourly' })).toEqual({ mode: 'daily', minute: 660, weekday: 1, canEdit: true });
  });

  it('fresh eyes: what comes at once, in plain words; the desk is never told complaints come to it', () => {
    for (const w of [PUSH_WORDS.urgentOwner, PUSH_WORDS.urgentStaff]) {
      expect(w).not.toMatch(/check-in numbers|3 days or less/i);
      expect(w).toMatch(/new shop orders/);
      // F482: a person who joins in the app comes at once, so nothing says they wait for the summary.
      expect(w).toMatch(/anyone who joins in the/);
    }
    expect(PUSH_WORDS.rest).toBe('The rest (questions, messages, feedback, online payments, workout reports):');
    expect(PUSH_WORDS.urgentOwner).toBe('These never wait for the summary: complaints, new shop orders, a member at the check-in poster, anyone who joins in the app, a friend who wants to join, and a pause or renew request when the plan is about to end.');
    expect(PUSH_WORDS.urgentStaff).not.toMatch(/summary: complaints/i);
    expect(PUSH_WORDS.urgentStaff).toBe('These never wait for the summary: new shop orders, a member at the check-in poster, anyone who joins in the app, a friend who wants to join, a pause or renew request if the plan ends soon, and "Gym admin" complaints.');
    // Everything else is gathered once a day by default (R-506), not once a week.
    expect(DEFAULT_ALERT_SETTINGS.mode).toBe('daily');
  });

  it('plain words', () => {
    for (const w of Object.values(PUSH_WORDS)) {
      expect(w).not.toMatch(/\b(volume|PR|session|push|VAPID|subscription|service worker)\b/i);
      expect(w.length).toBeLessThanOrEqual(220);
    }
  });
});

// ---------------------------------------------------------------- the service worker, run with a stand-in browser
type Listener = (e: Record<string, unknown>) => void;

/** One open window of the stand-in browser. */
interface FakeWindow {
  url: string;
  focused?: boolean;
  visibilityState?: 'visible' | 'hidden';
  messages?: unknown[];
  /** R-1189: `now` answers the worker's question; `late` takes it only when it is in front; `never` is an old page. */
  answers?: 'now' | 'late' | 'never';
  /** R-1189: what the browser does with navigate(). */
  navigates?: 'works' | 'throws' | 'null' | 'hangs';
  /** The page that this window shows (by its address, or by the message it took). */
  shows?: string;
  /** R-1189: this page holds the lock of its version (alertTaps.ts TAPS_LOCK). */
  lock?: string;
  /** How many times it loaded again. */
  loads?: number;
}

/** The part after `#` of an address ('/' when there is none). */
const shownBy = (url: string): string => new URL(url).hash.slice(1) || '/';

/** A message channel that delivers at once, so the fake clock of a test decides every wait. */
class FakeChannel {
  port1: { onmessage: ((e: { data: unknown }) => void) | null; close: () => void } = { onmessage: null, close: () => undefined };
  port2 = { postMessage: (data: unknown) => this.port1.onmessage?.({ data }) };
}

function loadWorker(
  windows: FakeWindow[] = [],
  env: { origin?: string; fetch?: (url: string, init: RequestInit) => Promise<Response>; openWindow?: 'works' | 'refused' } = {},
) {
  const listeners: Record<string, Listener> = {};
  const shown: { title: string; opts: Record<string, unknown> }[] = [];
  const opened: string[] = [];
  const fetched: { url: string; init: RequestInit }[] = [];
  // As Chrome does: a tap gives ONE right, and focus() and openWindow() both use it up. navigate() needs none.
  let right = false;
  let front: FakeWindow | null = null;
  const refuse = (why: string): never => {
    throw Object.assign(new Error(why), { name: 'InvalidAccessError' });
  };
  const toFront = (w: FakeWindow) => {
    if (!right) refuse('Not allowed to focus a window.');
    right = false;
    for (const x of windows) x.focused = false;
    w.focused = true;
    front = w;
  };
  const client = (w: FakeWindow) => {
    let waiting: string | null = null;
    return {
      id: `window-${windows.indexOf(w)}`,
      get url() {
        return w.url;
      },
      get focused() {
        return w.focused === true;
      },
      get visibilityState() {
        return w.visibilityState ?? 'visible';
      },
      focus: async () => {
        toFront(w);
        if (waiting !== null) w.shows = waiting;
      },
      navigate: async (u: string) => {
        const how = w.navigates ?? 'works';
        if (how === 'throws') throw new TypeError('This service worker is not the client\u2019s active service worker.');
        if (how === 'null') return null;
        if (how === 'hangs') return new Promise<never>(() => undefined);
        w.url = u;
        w.shows = shownBy(u);
        w.loads = (w.loads ?? 0) + 1;
        return client(w);
      },
      postMessage: (m: unknown, ports?: { postMessage: (data: unknown) => void }[]) => {
        (w.messages ??= []).push(m);
        const { type, route } = m as { type?: string; route?: string };
        if (type !== 'mettleup-open' || typeof route !== 'string') return;
        if ((w.answers ?? 'now') === 'now') {
          w.shows = route;
          ports?.[0]?.postMessage({ ok: true });
        } else if (w.answers === 'late') waiting = route;
      },
    };
  };
  const self = {
    // As Chrome does it: the id of a lock is not the id of its page (cloud run 51419730508).
    navigator: { locks: { query: async () => ({ held: windows.flatMap((w, i) => (w.lock ? [{ name: w.lock, clientId: `not-the-page-${i}` }] : [])) }) } },
    location: { origin: env.origin ?? 'https://app.mettleup.fit' },
    addEventListener: (name: string, fn: Listener) => {
      listeners[name] = fn;
    },
    skipWaiting: () => undefined,
    registration: {
      showNotification: async (title: string, opts: Record<string, unknown>) => {
        shown.push({ title, opts });
      },
    },
    clients: {
      claim: async () => undefined,
      matchAll: async () => windows.map(client),
      openWindow: async (u: string) => {
        if (env.openWindow === 'refused' || !right) refuse('Not allowed to open a window.');
        right = false;
        opened.push(u);
        const w: FakeWindow = { url: u, shows: shownBy(u), focused: true };
        for (const x of windows) x.focused = false;
        windows.push(w);
        front = w;
        return client(w);
      },
    },
  };
  const src = readFileSync(join(__dirname, '../../public/sw.js'), 'utf8');
  const fetchImpl = async (url: string, init: RequestInit) => {
    fetched.push({ url, init });
    return env.fetch ? env.fetch(url, init) : new Response('{"ok":true}');
  };
  new Function('self', 'caches', 'fetch', 'MessageChannel', src)(self, {}, fetchImpl, FakeChannel);
  const fire = async (name: string, e: Record<string, unknown>) => {
    let wait: Promise<unknown> = Promise.resolve();
    right = name === 'notificationclick';
    listeners[name]({ ...e, waitUntil: (p: Promise<unknown>) => (wait = p) });
    await wait;
  };
  /** Where the desk ends: the window that this tap brought to the front, and the page it shows. */
  const end = (): { window: FakeWindow | null; shows: string | null } => ({ window: front, shows: front ? (front.shows ?? shownBy(front.url)) : null });
  return { fire, shown, opened, windows, fetched, end };
}

describe('R-1200: the words about devices', () => {
  it('stand letter by letter as in the plan', () => {
    expect(PUSH_WORDS.nobodyTold).toBe('No phone or computer of your gym gets alerts now. You will see a new question or request only when you open the admin app.');
    expect(PUSH_WORDS.elsewhere).toBe('This device gets the alerts of your other gym or branch. Turn on alerts on another phone or computer for this gym.');
    expect(PUSH_WORDS.stillRings).toBe('While the admin app is open, this device still makes a sound for new alerts.');
  });
});

describe('the service worker shows an alert and opens its page', () => {
  it('R-1124: an alert about one request opens that request; a summary, a test, a bad id or another page stays as it was', async () => {
    const id = '0b8c1c1e-5790-4222-8333-000000001124';
    const routeOf = async (route: string, tag: string) => {
      const w = loadWorker();
      await w.fire('push', { data: { json: () => ({ title: 'T', body: 'B', route, tag }) } });
      return [(w.shown[0].opts.data as { route: string }).route, w.shown[0].opts.tag];
    };
    expect(await routeOf('/', `mettleup-alert-${id}`)).toEqual([`/request/${id}`, `mettleup-alert-${id}`]);
    expect(await routeOf('/', 'mettleup-digest')).toEqual(['/', 'mettleup-digest']);
    expect((await routeOf('/', `mettleup-test-${id}`))[0]).toBe('/');
    expect((await routeOf('/', 'mettleup-alert-../x'))[0]).toBe('/');
    expect((await routeOf('/shop', `mettleup-alert-${id}`))[0]).toBe('/shop');
  });

  // F482 (join-answer-fixes D8 part 4): the alert names one person, so its tap opens the list at that person.
  describe('"… joined your gym in the MettleUp app" opens Members using the app at that person', () => {
    const id = '0b8c1c1e-5790-4222-8333-000000000482';
    const JOINED = 'joined your gym in the MettleUp app.';
    const push = async (body: string, over: Record<string, unknown> = {}) => {
      const w = loadWorker();
      await w.fire('push', { data: { json: () => ({ title: 'T', body, route: '/members/app', tag: `mettleup-alert-${id}`, ...over }) } });
      return (w.shown[0].opts.data as { route: string }).route;
    };
    /** The page the browser goes to at the tap: the click reads the kept route again. */
    const tapped = async (route: string) => {
      const none = loadWorker([]);
      await none.fire('notificationclick', { notification: { data: { route }, close: () => undefined } });
      return none.opened[0];
    };

    it('each of the lines (0189: a new end for a number that is not on the list), with a name in one or two words or with dots', async () => {
      for (const end of ['Their phone number is on your member list.', 'Their phone number is not on your member list.', 'Their phone number is not on your member list. Tap to add them.', 'See them in Members using the app.']) {
        expect(await push(`Vikram ${JOINED} ${end}`)).toBe('/members/app/find/Vikram');
      }
      for (const name of ['Sita Devi', 'J. P. Singh', "D'Souza (Ria)", 'José']) {
        const route = await push(`${name} ${JOINED}`);
        expect(route).toBe(`/members/app/find/${encodeURIComponent(name)}`);
        expect(await tapped(route)).toBe(`https://app.mettleup.fit/#${route}`);
      }
    });

    it('40 Hindi letters fit; a name too long for the address opens the list, never Today', async () => {
      const forty = 'क'.repeat(40);
      const route = await push(`${forty} ${JOINED}`);
      expect(route).toBe(`/members/app/find/${encodeURIComponent(forty)}`);
      expect(await tapped(route)).toBe(`https://app.mettleup.fit/#${route}`);
      expect(await push(`${'क'.repeat(50)} ${JOINED}`)).toBe('/members/app');
      expect(await push(`${'a'.repeat(61)} ${JOINED}`)).toBe('/members/app');
    });

    it('nobody named, many people, other words or another page: the page as it was sent', async () => {
      expect(await push(`A member ${JOINED}`)).toBe('/members/app');
      expect(await push(`An athlete ${JOINED}`)).toBe('/members/app');
      expect(await push('4 people joined your gym in the MettleUp app.', { tag: `mettleup-joined-${id}` })).toBe('/members/app');
      expect(await push('Kiran got a new number.')).toBe('/members/app');
      expect(await push(`Vikram ${JOINED}`, { tag: 'mettleup-digest', route: '/' })).toBe('/');
      expect(await push(`Vikram ${JOINED}`, { route: '/shop' })).toBe('/shop');
    });

    it('the click takes no other address with marks in it', async () => {
      for (const bad of ['/members/app/find/a/../../x', '/members/app/find/a b', '/shop/find/%41', `/members/app/find/${'a'.repeat(401)}`]) {
        expect(await tapped(bad), bad).toBe('https://app.mettleup.fit/#/');
      }
    });
  });

  it('a push shows the words with the tag and the page; a broken push still shows something plain', async () => {
    const w = loadWorker();
    const data = { json: () => ({ title: 'MettleUp: news from your members', body: 'Ravi sent your gym a complaint. Open Member messages to read it.', route: '/member-messages', tag: 'mettleup-alert-a3' }) };
    await w.fire('push', { data });
    expect(w.shown[0]).toEqual({
      title: 'MettleUp: news from your members',
      opts: { body: 'Ravi sent your gym a complaint. Open Member messages to read it.', tag: 'mettleup-alert-a3', icon: '/brand/admin-icon-192.png', badge: '/brand/admin-badge-96.png', data: { route: '/member-messages' } },
    });
    await w.fire('push', { data: { json: () => { throw new Error('not json'); } } });
    expect(w.shown[1].title).toBe('MettleUp: news from your members');
    expect(w.shown[1].opts.body).toBe('Open the admin app to see what is new.');
    await w.fire('push', { data: { json: () => ({ body: 'x', route: 'https://evil.example' }) } });
    expect((w.shown[2].opts.data as { route: string }).route).toBe('/');
  });

  it('R-1256: a push tells each open page of the admin app that something is new, and never says what', async () => {
    const one: FakeWindow = { url: 'https://app.mettleup.fit/#/members' };
    const two: FakeWindow = { url: 'https://app.mettleup.fit/#/shop' };
    const others: FakeWindow[] = [{ url: 'https://app.mettleup.fit/?demo=1#/' }, { url: 'https://app.mettleup.fit/j/3A9DE2' }];
    const w = loadWorker([one, two, ...others]);
    await w.fire('push', { data: { json: () => ({ title: 'T', body: 'Ravi asked to join', route: '/', tag: 'mettleup-alert-a3' }) } });
    expect(w.shown).toHaveLength(1);
    for (const p of [one, two]) expect(p.messages).toEqual([{ type: 'mettleup-news' }]);
    for (const p of others) expect(p.messages).toBeUndefined();
    // Nobody has the panel open: the alert shows as before.
    const none = loadWorker([]);
    await none.fire('push', { data: { json: () => ({ title: 'T', body: 'B', route: '/', tag: 'mettleup-alert-a4' }) } });
    expect(none.shown).toHaveLength(1);
  });

  it('a tap opens the page in the open admin app tab, or a new one', async () => {
    const tab: FakeWindow = { url: 'https://app.mettleup.fit/#/' };
    const w = loadWorker([{ url: 'https://other.example/' }, tab]);
    let closed = false;
    await w.fire('notificationclick', { notification: { data: { route: '/questions' }, close: () => (closed = true) } });
    expect(closed).toBe(true);
    expect(w.end()).toEqual({ window: tab, shows: '/questions' });
    expect(w.opened).toEqual([]);
    const none = loadWorker([]);
    await none.fire('notificationclick', { notification: { data: { route: '/shop' }, close: () => undefined } });
    expect(none.opened).toEqual(['https://app.mettleup.fit/#/shop']);
  });
});

// ---------------------------------------------------------------- R-1189 (F582): a tap always ends at its page
describe('R-1189: a tap on an alert ends in front of the desk, at the page of that alert', () => {
  const REQUEST = '/request/0b8c1c1e-5790-4222-8333-000000001189';
  const HOME = 'https://app.mettleup.fit/#/';
  const warn = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    warn.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(warn);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** One tap; every wait of the worker is over after 2 seconds. */
  async function tap(windows: FakeWindow[], route = REQUEST, env: Parameters<typeof loadWorker>[1] = {}) {
    const w = loadWorker(windows, env);
    const done = w.fire('notificationclick', { notification: { data: { route }, close: () => undefined } });
    await vi.advanceTimersByTimeAsync(2_000);
    await done;
    return w;
  }

  it('no window is open: a new one at the page', async () => {
    const w = await tap([]);
    expect(w.end().shows).toBe(REQUEST);
    expect(w.opened).toEqual([`https://app.mettleup.fit/#${REQUEST}`]);
  });

  it('the open page answers: that window, at the page, not loaded again', async () => {
    const page: FakeWindow = { url: 'https://app.mettleup.fit/#/members', answers: 'now', loads: 0 };
    const w = await tap([page]);
    expect(w.end()).toEqual({ window: page, shows: REQUEST });
    expect(page.loads).toBe(0);
    expect(w.opened).toEqual([]);
    const m = page.messages?.[0] as { type: string; v: number; route: string; at: number };
    expect(m).toMatchObject({ type: 'mettleup-open', v: 1, route: REQUEST });
    expect(Math.abs(Date.now() - m.at)).toBeLessThan(60_000);
  });

  it('a page of this version that is busy (a browser question is open, or it sleeps): never loaded new, it takes the page itself', async () => {
    const page: FakeWindow = { url: HOME, answers: 'late', lock: TAPS_LOCK, loads: 0 };
    const w = await tap([page]);
    expect(w.end()).toEqual({ window: page, shows: REQUEST });
    expect(page.loads).toBe(0);
    expect(w.opened).toEqual([]);
  });

  it('the lock of another tab, or of a page that knows only older addresses, does not count', async () => {
    const page: FakeWindow = { url: HOME, answers: 'never', focused: true };
    const other: FakeWindow = { url: HOME, lock: TAPS_LOCK };
    expect((await tap([page, other])).end()).toEqual({ window: page, shows: REQUEST });
    expect(page.loads).toBe(1);
    const older: FakeWindow = { url: HOME, answers: 'never', lock: 'mettleup-alert-taps-v0' };
    expect((await tap([older])).end().shows).toBe(REQUEST);
    expect(older.loads).toBe(1);
  });

  it('an old page gives no answer: it loads new at the page, in front', async () => {
    const page: FakeWindow = { url: HOME, answers: 'never', navigates: 'works' };
    const w = await tap([page]);
    expect(w.end()).toEqual({ window: page, shows: REQUEST });
    expect(page.url).toMatch(/^https:\/\/app\.mettleup\.fit\/\?open=\d+#\/request\/0b8c1c1e-5790-4222-8333-000000001189$/);
    expect(w.opened).toEqual([]);
  });

  it.each(['throws', 'null'] as const)('the browser does not move the old page (%s): a NEW window in front, at the page', async (navigates) => {
    const page: FakeWindow = { url: HOME, answers: 'never', navigates };
    const w = await tap([page]);
    expect(w.end().window).not.toBe(page);
    expect(w.end().shows).toBe(REQUEST);
    expect(page.url).toBe(HOME);
  });

  it('slow internet: after 1 second the old page is in front, and the load ends there', async () => {
    const page: FakeWindow = { url: HOME, answers: 'never', navigates: 'hangs' };
    const w = loadWorker([page]);
    const done = w.fire('notificationclick', { notification: { data: { route: REQUEST }, close: () => undefined } });
    await vi.advanceTimersByTimeAsync(1_600);
    expect(w.end().window).toBeNull();
    await vi.advanceTimersByTimeAsync(200);
    expect(w.end().window).toBe(page);
    await done;
    expect(w.opened).toEqual([]);
  });

  it('a page of this version that sleeps, and nothing else works: it comes to the front and takes the page', async () => {
    const page: FakeWindow = { url: HOME, answers: 'late', navigates: 'throws' };
    const w = await tap([page], REQUEST, { openWindow: 'refused' });
    expect(w.end()).toEqual({ window: page, shows: REQUEST });
  });

  it('an old page, and nothing else works: it comes to the front as it was, and the log says why', async () => {
    const page: FakeWindow = { url: HOME, answers: 'never', navigates: 'throws' };
    const w = await tap([page], REQUEST, { openWindow: 'refused' });
    expect(w.end()).toEqual({ window: page, shows: '/' });
    expect(warn).toHaveBeenCalled();
  });

  it.each(['https://app.mettleup.fit/j/ABC123', 'https://app.mettleup.fit/m/ABC123', 'https://app.mettleup.fit/demo', 'https://app.mettleup.fit/?demo=1'])(
    'only %s is open: it stays as it is, and the admin app gets its own window',
    async (url) => {
      const page: FakeWindow = { url, focused: true };
      const w = await tap([page]);
      expect(w.end().window).not.toBe(page);
      expect(w.end().shows).toBe(REQUEST);
      expect(page.url).toBe(url);
      expect(page.messages).toBeUndefined();
    },
  );

  it('two windows of the admin app: the one in use, else the one that can be seen', async () => {
    const other: FakeWindow = { url: HOME, visibilityState: 'hidden' };
    const used: FakeWindow = { url: 'https://app.mettleup.fit/index.html#/plans', focused: true };
    expect((await tap([other, used])).end()).toEqual({ window: used, shows: REQUEST });
    const hidden: FakeWindow = { url: HOME, visibilityState: 'hidden' };
    const seen: FakeWindow = { url: HOME, visibilityState: 'visible' };
    expect((await tap([hidden, seen])).end()).toEqual({ window: seen, shows: REQUEST });
  });

  it.each([REQUEST, '/members/app/find/Vikram', '/questions', '/shop', '/member-messages/complaint', '/'])('%s opens its own page: closed, open, and from an old page', async (route) => {
    expect((await tap([], route)).end().shows).toBe(route);
    expect((await tap([{ url: 'https://app.mettleup.fit/#/plans', answers: 'now' }], route)).end().shows).toBe(route);
    expect((await tap([{ url: 'https://app.mettleup.fit/#/plans', answers: 'never' }], route)).end().shows).toBe(route);
  });
});

// ---------------------------------------------------------------- R-578 "Send a test alert"
describe('the test alert: answers, what the card says, when it asks again', () => {
  const ID = '0b6f6a52-3c1e-4d2a-9f53-2a6c1d9e7b10';
  const AT = Date.UTC(2026, 10, 15, 14, 10, 0); // 7:40 pm India time

  it('reads the server answers, refusing anything else', () => {
    expect(testAlertFrom({ ok: true, on: true, test: null, wait: 0 })).toEqual({ on: true, test: null, wait: 0, serverNow: null });
    expect(testAlertFrom({ ok: true, on: true, test: null, wait: 0, now: AT })?.serverNow).toBe(AT);
    expect(testAlertFrom({ ok: true, on: true, wait: 42, test: { id: ID, at: AT, sentAt: AT + 30_000, sentHow: 'instant', shownAt: null } })).toEqual({
      on: true,
      wait: 42,
      serverNow: null,
      test: { id: ID, at: AT, sentAt: AT + 30_000, sentHow: 'instant', shownAt: null },
    });
    expect(testAlertFrom({ ok: true, on: false, test: null, wait: 0 })?.on).toBe(false);
    expect(testAlertFrom({ ok: true, test: { id: 7, at: AT } })).toBeNull();
    expect(testAlertFrom({ ok: true, test: 'x' })).toBeNull();
    expect(testAlertFrom({ ok: false })).toBeNull();
    expect(sendTestFrom({ ok: true, id: ID, at: AT })).toEqual({ ok: true, id: ID, at: AT });
    expect(sendTestFrom({ ok: false, error: 'TOO_SOON', wait: 37 })).toEqual({ ok: false, error: 'TOO_SOON', wait: 37 });
    expect(sendTestFrom({ ok: false, error: 'NOT_ON' })).toEqual({ ok: false, error: 'NOT_ON', wait: 0 });
    expect(sendTestFrom({ ok: false, error: 'SOMETHING' })).toEqual({ ok: false, error: 'UNREADABLE', wait: 0 });
    expect(sendTestFrom(null).ok).toBe(false);
  });

  it('waits about 90 seconds, then says shown, not shown, or still with us', () => {
    const t = { id: ID, at: AT, sentAt: null, sentHow: null, shownAt: null };
    expect(testAlertState(null, AT)).toBe('none');
    expect(testAlertState(t, AT + 10_000)).toBe('waiting');
    expect(testAlertState({ ...t, sentAt: AT + 40_000, sentHow: 'instant' }, AT + TEST_WAIT_MS - 1)).toBe('waiting');
    expect(testAlertState({ ...t, sentAt: AT + 40_000, sentHow: 'instant' }, AT + TEST_WAIT_MS)).toBe('not-shown');
    expect(testAlertState(t, AT + TEST_WAIT_MS)).toBe('not-sent');
    // Shown wins at any time, even after "not shown yet" (a phone that showed it late).
    expect(testAlertState({ ...t, sentAt: AT + 40_000, sentHow: 'instant', shownAt: AT + 45_000 }, AT + 5 * 60_000)).toBe('shown');
    expect(testAlertState({ ...t, sentAt: AT + 40_000, sentHow: 'instant', shownAt: AT + 45_000 }, AT + 45_000)).toBe('shown');
    expect(testAlertState({ ...t, sentAt: AT + 40_000, sentHow: 'none' }, AT + 50_000)).toBe('unreached');
  });

  it('fresh eyes: the button shows only once the gym server answered; a failure before that keeps it hidden', () => {
    expect(testBoxVisible('answered', false)).toBe(true);
    // A weak network, a timeout or a server error on the first read: hidden (0095 may not be live).
    expect(testBoxVisible('failed', false)).toBe(false);
    expect(testBoxVisible('no-device', false)).toBe(false);
    expect(testBoxVisible('missing', false)).toBe(false);
    // Once the server answered, a later failed read keeps it; no 0095 always hides it.
    expect(testBoxVisible('failed', true)).toBe(true);
    expect(testBoxVisible('no-device', true)).toBe(true);
    expect(testBoxVisible('missing', true)).toBe(false);
  });

  it('asks every 5 s for 2 minutes, then every 20 s, and stops at 10 minutes or once answered', () => {
    expect(testPollMs('waiting', 1_000)).toBe(5_000);
    expect(testPollMs('not-shown', 119_000)).toBe(5_000);
    expect(testPollMs('not-shown', 121_000)).toBe(20_000);
    expect(testPollMs('not-sent', 9 * 60_000)).toBe(20_000);
    expect(testPollMs('not-shown', 10 * 60_000)).toBeNull();
    expect(testPollMs('shown', 1_000)).toBeNull();
    expect(testPollMs('unreached', 1_000)).toBeNull();
    expect(testPollMs('none', 0)).toBeNull();
  });

  it('says the time on the device clock', () => {
    expect(clockLabel(AT + 60_000, 330)).toBe('7:41 pm');
    expect(clockLabel(AT + 60_000, 0)).toBe('2:11 pm');
    expect(clockLabel(Date.UTC(2026, 10, 15, 2, 0, 0), -300)).toBe('9:00 pm');
    expect(testWords(TEST_WORDS.shown, { time: '7:41 pm' })).toBe('Sent. Did a notice pop up? It showed on this device at 7:41 pm.');
    expect(testWords(TEST_WORDS.tooSoon, { n: 37 })).toBe('You just sent a test. You can send another in 37 seconds.');
  });

  it('plain words that never blame the device or its owner', () => {
    expect(TEST_WORDS.button).toBe('Send a test alert');
    expect(TEST_WORDS.notShown).toBe('We sent it, but this device has not shown it yet.');
    for (const w of Object.values(TEST_WORDS)) {
      expect(w).not.toMatch(/\b(volume|PR|session|push|VAPID|subscription|service worker|endpoint|wrong|fault|broken|your mistake|you must|you need to)\b/i);
      expect(w.length).toBeLessThanOrEqual(220);
    }
    // The checks are things to look at, never "you turned it off".
    for (const w of [TEST_WORDS.checkAllowed, TEST_WORDS.checkQuiet, TEST_WORDS.checkOnline]) expect(w).not.toMatch(/\byou\b/i);
    expect(TEST_WORDS.notSent).toMatch(/on our side/);
  });
});

describe('the service worker shows a test alert and says so', () => {
  const ID = '0b6f6a52-3c1e-4d2a-9f53-2a6c1d9e7b10';
  const testPush = (tag = `mettleup-test-${ID}`) => ({
    data: { json: () => ({ title: 'MettleUp: test alert', body: 'Alerts work on this device. Alerts from your members will look like this.', route: '/settings', tag }) },
  });

  it('shown first, then the alert id (only) to the gym server at our own address, then the open tabs', async () => {
    const tab = { url: 'https://app.mettleup.fit/#/settings', messages: [] as unknown[] };
    const w = loadWorker([tab]);
    await w.fire('push', testPush());
    expect(w.shown).toHaveLength(1);
    expect(w.shown[0].title).toBe('MettleUp: test alert');
    expect(w.shown[0].opts.tag).toBe(`mettleup-test-${ID}`);
    expect(w.fetched).toHaveLength(1);
    expect(w.fetched[0].url).toBe('https://app.mettleup.fit/sb/rest/v1/rpc/panel_test_alert_shown');
    expect(w.fetched[0].init.method).toBe('POST');
    expect(JSON.parse(String(w.fetched[0].init.body))).toEqual({ p_alert: ID });
    expect((w.fetched[0].init.headers as Record<string, string>).apikey).toMatch(/^sb_publishable_/);
    expect(tab.messages).toEqual([{ type: 'mettleup-test-shown', id: ID }]);
  });

  it('our address failing: the direct address once; off our site: the direct address only', async () => {
    const urls: string[] = [];
    const w = loadWorker([], {
      fetch: async (url) => {
        urls.push(url);
        if (url.startsWith('https://app.mettleup.fit/')) throw new TypeError('network');
        return new Response('{"ok":true}');
      },
    });
    await w.fire('push', testPush());
    expect(urls).toEqual(['https://app.mettleup.fit/sb/rest/v1/rpc/panel_test_alert_shown', 'https://hdxzqbdiokjklnypfisq.supabase.co/rest/v1/rpc/panel_test_alert_shown']);
    const dev = loadWorker([], { origin: 'http://localhost:5173' });
    await dev.fire('push', testPush());
    expect(dev.fetched.map((f) => f.url)).toEqual(['https://hdxzqbdiokjklnypfisq.supabase.co/rest/v1/rpc/panel_test_alert_shown']);
  });

  it('a normal alert, or a tag that only looks like a test, tells nobody; a server that fails still shows the notice', async () => {
    const w = loadWorker();
    await w.fire('push', { data: { json: () => ({ body: 'New shop order 7 from Neha. Get it ready on Shop.', route: '/shop', tag: `mettleup-alert-${ID}` }) } });
    await w.fire('push', testPush('mettleup-test-not-an-id'));
    await w.fire('push', testPush(`mettleup-test-${ID}-x`));
    expect(w.shown).toHaveLength(3);
    expect(w.fetched).toEqual([]);
    const down = loadWorker([], { fetch: async () => new Response('', { status: 503 }) });
    await down.fire('push', testPush());
    expect(down.shown).toHaveLength(1);
    expect(down.fetched).toHaveLength(2);
  });
});

describe('F484 (R-1181): the service worker leaves the private receipt page alone', () => {
  /** True when the worker answers this page itself (and so may keep a copy); false when the browser goes to the network. */
  const answers = async (path: string) => {
    let took = false;
    const w = loadWorker([], { fetch: async () => new Response('', { status: 503 }) });
    const request = { method: 'GET', url: `https://app.mettleup.fit${path}`, mode: 'navigate' };
    await w.fire('fetch', {
      request,
      respondWith: (p: Promise<unknown>) => {
        took = true;
        void Promise.resolve(p).catch(() => undefined);
      },
    });
    return took;
  };

  it('/r, /receipt and /api/receipt are never answered or kept by it', async () => {
    for (const path of ['/r', '/r/', '/receipt', '/receipt.html', '/api/receipt']) expect(await answers(path), path).toBe(false);
  });

  it('still works: the panel pages open through it, the join, check-in and friend pages do not', async () => {
    for (const path of ['/', '/members', '/renewals', '/receipts', '/settings/mettleup/receipt/7']) expect(await answers(path), path).toBe(true);
    for (const path of ['/j/QA0002', '/c/QA0002', '/f/ABCDEFGH', '/m/QA0002', '/join', '/privacy']) expect(await answers(path), path).toBe(false);
  });
});

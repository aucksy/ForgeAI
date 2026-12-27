/**
 * R-1189: the parts of openspec desk-side-of-joining that its verify.md calls PARTLY or NOT PROVEN and that a unit test
 * proves. The parts that need a real screen: e2e/desk-side-parts.spec.mjs.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { requestIdOf } from '../../src/crm/logic/openRequest';
import { safeAlertRoute } from '../../src/crm/ui/alertTaps';

const ID = '0b8c1c1e-5790-4222-8333-000000001189';
const REQUEST = `/request/${ID}`;
const HOME = 'https://app.mettleup.fit/#/';
const NEW_WORKER = readFileSync(join(__dirname, '../../public/sw.js'), 'utf8');

/** The tap as the worker from before R-1189 has it, word for word (public/sw.js before commit af7d76d28). */
const OLD_CLICK = `
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const route = pushNotice({ route: e.notification.data && e.notification.data.route }).route;
  const url = new URL(\`/#\${route}\`, self.location.origin).href;
  e.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of open) {
        if (new URL(c.url).origin !== self.location.origin) continue;
        await c.focus();
        try {
          await c.navigate(url);
        } catch (err) {
          console.warn('[sw] could not open the page in the open tab', err);
        }
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});`;
/** Everything of the worker up to its tap, then the old tap: how a push is read did not change with R-1189. */
const oldWorker = (): string => {
  const at = NEW_WORKER.indexOf('// R-1189 (F582');
  expect(at, 'the tap of today starts at this line').toBeGreaterThan(0);
  return NEW_WORKER.slice(0, at) + OLD_CLICK;
};

type Listener = (e: Record<string, unknown>) => void;
interface Page {
  url: string;
  /** True: this page answers the question of today's worker (ui/alertTaps.ts). */
  answers: boolean;
  shows: string;
}

/** A worker in a stand-in browser. `did` holds in order what it did to the windows. */
function run(src: string, page: Page | null) {
  const listeners: Record<string, Listener> = {};
  const did: string[] = [];
  const shown: { tag: string; data: { route: string } }[] = [];
  const at = page ?? { url: '', answers: false, shows: '' };
  const client = {
    get url() {
      return at.url;
    },
    focused: true,
    visibilityState: 'visible',
    focus: async () => void did.push('front'),
    navigate: async (u: string): Promise<unknown> => {
      did.push('load');
      at.url = u;
      at.shows = new URL(u).hash.slice(1);
      return client;
    },
    postMessage: (m: { type?: string; route?: string }, ports?: { postMessage: (d: unknown) => void }[]) => {
      // R-1256: the word "something is new", when the alert rings. It asks nothing.
      did.push(m.type === 'mettleup-news' ? 'news' : 'ask');
      const route = safeAlertRoute(m.route);
      if (!at.answers || m.type !== 'mettleup-open' || route === null) return;
      at.shows = route;
      ports?.[0]?.postMessage({ ok: true });
    },
  };
  class Channel {
    port1: { onmessage: ((e: { data: unknown }) => void) | null; close: () => void } = { onmessage: null, close: () => undefined };
    port2 = { postMessage: (data: unknown) => this.port1.onmessage?.({ data }) };
  }
  const caches = {
    open: async () => ({ put: async () => undefined, match: async () => undefined, add: async () => undefined, keys: async () => [], delete: async () => true }),
    keys: async () => [],
    delete: async () => true,
  };
  const self = {
    navigator: { locks: { query: async () => ({ held: [] }) } },
    location: { origin: 'https://app.mettleup.fit' },
    addEventListener: (name: string, fn: Listener) => {
      listeners[name] = fn;
    },
    skipWaiting: () => void did.push('no waiting'),
    registration: {
      showNotification: async (_title: string, o: { tag: string; data: { route: string } }) => void shown.push(o),
    },
    clients: {
      claim: async () => void did.push('takes the open pages'),
      matchAll: async () => (page ? [client] : []),
      openWindow: async (u: string) => void did.push(`window ${u}`),
    },
  };
  new Function('self', 'caches', 'fetch', 'MessageChannel', src)(self, caches, async () => new Response('<html></html>'), Channel);
  const fire = async (name: string, e: Record<string, unknown> = {}) => {
    let wait: Promise<unknown> = Promise.resolve();
    listeners[name]({ ...e, waitUntil: (p: Promise<unknown>) => (wait = p) });
    await vi.advanceTimersByTimeAsync(2_000);
    await wait;
  };
  /** A push of the server comes, and the desk taps the notice that it made. */
  const pushAndTap = async (m: { route: string; tag: string; body: string }) => {
    await fire('push', { data: { json: () => ({ title: 'MettleUp: news from your members', ...m }) } });
    await fire('notificationclick', { notification: { data: shown[shown.length - 1].data, close: () => undefined } });
  };
  return { fire, pushAndTap, did };
}

const JOIN = { route: '/', tag: `mettleup-alert-${ID}`, body: 'Neha asked to join your gym online (Monthly, from 17 Oct). Make them a member on Today.' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('R-1189 part: the old service worker is still there', () => {
  it('R-1189 part: its tap acts as before: the open page comes to the front and is loaded at the request, with no question to it', async () => {
    const page: Page = { url: 'https://app.mettleup.fit/#/members', answers: true, shows: '/members' };
    const w = run(oldWorker(), page);
    await w.pushAndTap(JOIN);
    expect(w.did).toEqual(['front', 'load']);
    expect(page.url).toBe(`https://app.mettleup.fit/#${REQUEST}`);
    // The admin app of today still reads the address that the old worker opens.
    expect(requestIdOf(page.shows)).toBe(ID);
    const closed = run(oldWorker(), null);
    await closed.pushAndTap(JOIN);
    expect(closed.did).toEqual([`window https://app.mettleup.fit/#${REQUEST}`]);
  });

  it('R-1189 part: at the next opening the new worker waits for nobody, takes the open page, and asks it instead of loading it', async () => {
    const page: Page = { url: HOME, answers: true, shows: '/' };
    const w = run(NEW_WORKER, page);
    await w.fire('install');
    await w.fire('activate');
    expect(w.did).toEqual(['no waiting', 'takes the open pages']);
    w.did.length = 0;
    await w.pushAndTap(JOIN);
    expect(w.did).toEqual(['news', 'ask', 'front']);
    expect(page.shows).toBe(REQUEST);
    expect(page.url).toBe(HOME);
    // Each opening of the live admin app asks for the worker at the same address, so the browser finds the new one.
    const install = readFileSync(join(__dirname, '../../src/crm/install.ts'), 'utf8');
    expect(install).toContain("navigator.serviceWorker.register('/sw.js')");
  });
});

describe('R-1189 part: the alert of an online payment', () => {
  it('R-1189 part: its push keeps the page Money, and a tap opens Money: closed, open, and from an old page', async () => {
    const paid = { route: '/money', tag: `mettleup-alert-${ID}`, body: 'Asha paid online for Monthly. See it on Money.' };
    const closed = run(NEW_WORKER, null);
    await closed.pushAndTap(paid);
    expect(closed.did).toEqual(['window https://app.mettleup.fit/#/money']);
    const open: Page = { url: HOME, answers: true, shows: '/' };
    await run(NEW_WORKER, open).pushAndTap(paid);
    expect([open.shows, open.url]).toEqual(['/money', HOME]);
    const old: Page = { url: HOME, answers: false, shows: '/' };
    await run(NEW_WORKER, old).pushAndTap(paid);
    expect(old.shows).toBe('/money');
  });
});

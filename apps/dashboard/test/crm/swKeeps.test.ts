/**
 * R-1202 (openspec desk-small-truths): the service worker (public/sw.js) never keeps a page as a script. Our site answers a
 * file that is gone with the normal page and status 200; without internet that page would then stand in for the script.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const WORKER = readFileSync(join(__dirname, '../../public/sw.js'), 'utf8');
const SITE = 'https://app.mettleup.fit';
const HTML = '<html><script type="module" src="/assets/main-NEW.js"></script></html>';
const pageAnswer = () => new Response(HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
const scriptAnswer = () => new Response('let a = 1;', { headers: { 'Content-Type': 'text/javascript' } });

/** The worker in a stand-in browser. `answers`: what our site gives for a path; `kept`: what the worker holds. */
function run(answers: Record<string, () => Response>, kept: string[] = []) {
  const pathOf = (r: string | { url: string }) => new URL(typeof r === 'string' ? r : r.url, SITE).pathname;
  const store = new Map<string, Response>(kept.map((p) => [p, scriptAnswer()]));
  const cache = {
    match: async (r: string) => store.get(pathOf(r)),
    put: async (r: string, res: Response) => void store.set(pathOf(r), res),
    keys: async () => [...store.keys()].map((p) => ({ url: SITE + p })),
    delete: async (r: { url: string }) => store.delete(pathOf(r)),
  };
  const listeners: Record<string, (e: Record<string, unknown>) => void> = {};
  const self = { location: { origin: SITE }, addEventListener: (n: string, fn: (e: Record<string, unknown>) => void) => (listeners[n] = fn), skipWaiting: () => undefined };
  const caches = { open: async () => cache, match: cache.match, keys: async () => [], delete: async () => true };
  new Function('self', 'caches', 'fetch', 'console', WORKER)(self, caches, async (r: string) => answers[pathOf(r)]!(), { ...console, warn: () => undefined });
  const fire = async (name: string, e: Record<string, unknown> = {}) => {
    let done: unknown;
    listeners[name]!({ ...e, waitUntil: (p: unknown) => (done = p), respondWith: (p: unknown) => (done = p) });
    const out = await done;
    await new Promise((r) => setTimeout(r, 0)); // a file is kept after its answer is given
    return out as Response;
  };
  const get = (path: string) => fire('fetch', { request: { method: 'GET', mode: 'no-cors', url: SITE + path } });
  /** The person opens the panel. */
  const openPage = () => fire('fetch', { request: { method: 'GET', mode: 'navigate', url: `${SITE}/` } });
  return { store, fire, get, openPage };
}

describe('what the service worker keeps', () => {
  it('a script is kept; a page in the place of a script is given on, but not kept', async () => {
    const w = run({ '/assets/a.js': scriptAnswer, '/assets/gone.js': pageAnswer });
    await w.get('/assets/a.js');
    expect(await (await w.get('/assets/gone.js')).text()).toBe(HTML);
    expect([...w.store.keys()]).toEqual(['/assets/a.js']);
  });

  it('at the first visit: the page and its script', async () => {
    const w = run({ '/': pageAnswer, '/assets/main-NEW.js': scriptAnswer }, ['/assets/main-OLD.js']);
    await w.fire('install');
    expect([...w.store.keys()].sort()).toEqual(['/', '/assets/main-NEW.js']);
  });

  it('while its script is not there yet: the script is not kept, and the older files stay', async () => {
    const w = run({ '/': pageAnswer, '/assets/main-NEW.js': pageAnswer }, ['/assets/main-OLD.js']);
    await w.fire('install');
    expect([...w.store.keys()].sort()).toEqual(['/', '/assets/main-OLD.js']);
  });
});

// R-1264 (D3b, D3c): on the day our free Cloudflare requests are used up, our site gives an error in place of the page. A
// device that opened the panel before opens the kept one, also when its script files are gone from our site since then.
describe('R-1264: the panel is opened on a limit day', () => {
  const KEPT = '<html><script type="module" src="/assets/main-OLD.js"></script></html>';
  const error = (status: number) => () => new Response('error code: 1027', { status, headers: { 'Content-Type': 'text/html' } });

  it('429 or 503: the kept page opens, and it stays as it was', async () => {
    for (const status of [429, 503]) {
      const w = run({ '/': error(status) }, ['/assets/main-OLD.js']);
      w.store.set('/', new Response(KEPT, { headers: { 'Content-Type': 'text/html' } }));
      const res = await w.openPage();
      expect(res.status, String(status)).toBe(200);
      expect(await res.text()).toBe(KEPT);
      expect([...w.store.keys()].sort()).toEqual(['/', '/assets/main-OLD.js']);
      expect(w.store.get('/')).toBe(res);
    }
  });

  it('nothing is kept on this device: the error comes back', async () => {
    const w = run({ '/': error(429) });
    expect((await w.openPage()).status).toBe(429);
    expect([...w.store.keys()]).toEqual([]);
  });

  it('a 404 comes back as it is (guard)', async () => {
    const w = run({ '/': error(404) });
    w.store.set('/', new Response(KEPT));
    expect((await w.openPage()).status).toBe(404);
  });

  it('a release file under /dl/ that fails is not our page: the panel is never shown for it', async () => {
    const w = run({ '/dl/v1.0.0.aab': error(503) });
    w.store.set('/', new Response(KEPT));
    expect(await w.fire('fetch', { request: { method: 'GET', mode: 'navigate', url: `${SITE}/dl/v1.0.0.aab` } })).toBeUndefined();
  });

  it('after a deploy: the kept script is used when our site gives the page or an error in its place', async () => {
    for (const answer of [pageAnswer, error(429)]) {
      const w = run({ '/assets/main-OLD.js': answer }, ['/assets/main-OLD.js']);
      expect(await (await w.get('/assets/main-OLD.js')).text()).toBe('let a = 1;');
    }
  });

  it('no kept script, or not a script: the answer comes back (guard)', async () => {
    const w = run({ '/assets/main-OLD.js': error(429), '/icons/admin-192.png': error(429) }, ['/icons/admin-192.png']);
    expect((await w.get('/assets/main-OLD.js')).status).toBe(429);
    expect((await w.get('/icons/admin-192.png')).status).toBe(429);
  });
});

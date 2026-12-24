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
  return { store, fire, get };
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

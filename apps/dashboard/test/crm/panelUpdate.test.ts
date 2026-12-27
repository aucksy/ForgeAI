/**
 * R-1202 (openspec desk-small-truths, D1): when an open tab may say "MettleUp was updated" (logic/panelUpdate.ts), how
 * seldom it asks, and that a part of the page that did not load is never called a broken file. In a browser:
 * e2e/desk-small-truths.spec.mjs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ANSWER_MS, CHECK_GAP_MS, LOOK_MS, PartNotLoadedError, checkForUpdate, loadPart, ownScript, resetUpdateForTests, scriptOf, startUpdateCheck } from '../../src/crm/logic/panelUpdate';
import { readSheets } from '../../src/crm/logic/sheets';

const T0 = Date.UTC(2026, 9, 17, 4, 30, 0);
const OWN = '/assets/main-AAAA.js';
const NEW = '/assets/main-BBBB.js';
const pageWith = (src: string) => `<!doctype html><html><head><script>var a = 1;</script><script type="module" crossorigin src="${src}"></script></head><body></body></html>`;

/** What our site answers now. `page` null: no internet. */
const site = { page: pageWith(OWN) as string | null, status: 200, type: 'text/html; charset=utf-8', fileStatus: 200, fileType: 'text/javascript' as string, silent: '' };
let own: string | null = OWN;
let pages = 0;
let files: string[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  Object.assign(site, { page: pageWith(OWN), status: 200, type: 'text/html; charset=utf-8', fileStatus: 200, fileType: 'text/javascript', silent: '' });
  own = OWN;
  pages = 0;
  files = [];
  vi.stubGlobal('document', { querySelector: () => (own === null ? null : { getAttribute: () => own }) });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(init.cache).toBe('no-store');
    if (url === site.silent) return new Promise((_, no) => init.signal!.addEventListener('abort', () => no(new DOMException('stopped', 'AbortError'))));
    if (url === '/') {
      pages += 1;
      if (site.page === null) throw new TypeError('Failed to fetch');
      return new Response(site.page, { status: site.status, headers: { 'Content-Type': site.type } });
    }
    expect(init.method).toBe('HEAD');
    files.push(url);
    return new Response(null, { status: site.fileStatus, headers: { 'Content-Type': site.fileType } });
  });
  resetUpdateForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe('the script a page names', () => {
  it('is read with both names of our build and with the attributes in any order', () => {
    expect(scriptOf(pageWith('/assets/index-AAAA.js'))).toBe('/assets/index-AAAA.js');
    expect(scriptOf(pageWith('/assets/main-AAAA.js'))).toBe('/assets/main-AAAA.js');
    expect(scriptOf('<script src="/assets/main-AAAA.js" crossorigin type="module"></script>')).toBe('/assets/main-AAAA.js');
  });

  it('is nothing on a Wi-Fi sign-in page, on a dev server, and for a plain script', () => {
    expect(scriptOf('<html><title>Free Wi-Fi</title><script src="/login.js"></script></html>')).toBeNull();
    expect(scriptOf('<script type="module" src="/src/main.tsx"></script>')).toBeNull();
    expect(scriptOf('<script src="/assets/main-AAAA.js"></script>')).toBeNull();
    own = null;
    expect(ownScript()).toBeNull();
  });
});

describe('is another version live?', () => {
  it('another name whose file is there: newer', async () => {
    site.page = pageWith(NEW);
    expect(await checkForUpdate(true)).toBe('newer');
    expect(files).toEqual([NEW]);
  });

  it('the same name: same, and the file is not asked', async () => {
    expect(await checkForUpdate(true)).toBe('same');
    expect(files).toEqual([]);
  });

  it('R1: another name whose file is a page, an error or missing: unknown', async () => {
    site.page = pageWith(NEW);
    site.fileType = 'text/html';
    expect(await checkForUpdate(true)).toBe('unknown');
    Object.assign(site, { fileType: 'text/javascript', fileStatus: 404 });
    expect(await checkForUpdate(true)).toBe('unknown');
    site.fileStatus = 200;
    expect(await checkForUpdate(true)).toBe('newer');
  });

  it('an error page, another kind of answer, a page of somebody else, no internet: unknown', async () => {
    site.status = 500;
    expect(await checkForUpdate(true)).toBe('unknown');
    Object.assign(site, { status: 200, type: 'application/json' });
    expect(await checkForUpdate(true)).toBe('unknown');
    Object.assign(site, { type: 'text/html', page: '<html>Free Wi-Fi</html>' });
    expect(await checkForUpdate(true)).toBe('unknown');
    site.page = null;
    expect(await checkForUpdate(true)).toBe('unknown');
  });

  it('a page without our script (a dev server) never asks', async () => {
    own = null;
    later(5 * CHECK_GAP_MS);
    expect(await checkForUpdate()).toBe('unknown');
    expect(await checkForUpdate(true)).toBe('unknown');
    expect(pages).toBe(0);
  });
});

describe('how seldom it asks', () => {
  it('3 hours in view: at most 3 questions', async () => {
    for (let i = 0; i * LOOK_MS <= 3 * 60 * 60_000; i += 1) {
      await checkForUpdate();
      later(LOOK_MS);
    }
    expect(pages).toBeGreaterThan(0);
    expect(pages).toBeLessThanOrEqual(3);
  });

  it('20 looks in the first minute: no question; a forced one asks at once', async () => {
    for (let i = 0; i < 20; i += 1) {
      await checkForUpdate();
      later(3_000);
    }
    expect(pages).toBe(0);
    await checkForUpdate(true);
    expect(pages).toBe(1);
  });

  it('after no answer the next look asks again', async () => {
    later(CHECK_GAP_MS);
    site.page = null;
    expect(await checkForUpdate()).toBe('unknown');
    site.page = pageWith(NEW);
    expect(await checkForUpdate()).toBe('newer');
    expect(pages).toBe(2);
    // Inside the hour the last answer stands, without a question.
    expect(await checkForUpdate()).toBe('newer');
    expect(pages).toBe(2);
  });

  it('a hidden tab never asks; it asks when somebody looks at it again', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(T0);
    let look = () => undefined as void;
    const doc = { visibilityState: 'hidden', querySelector: () => ({ getAttribute: () => OWN }), addEventListener: (_: string, fn: () => void) => (look = fn), removeEventListener: () => undefined };
    vi.stubGlobal('document', doc);
    vi.stubGlobal('window', { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout });
    const stop = startUpdateCheck();
    await vi.advanceTimersByTimeAsync(5 * CHECK_GAP_MS);
    expect(pages).toBe(0);
    doc.visibilityState = 'visible';
    look();
    await vi.advanceTimersByTimeAsync(0);
    expect(pages).toBe(1);
    stop();
  });

  it.each(['/', NEW])('no answer from %s within the time limit: unknown, and the next tap asks again', async (silent) => {
    // The clock of beforeEach is on already, and a second useFakeTimers does nothing: take it off first.
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(T0);
    Object.assign(site, { page: pageWith(NEW), silent });
    const answer = checkForUpdate(true);
    // The page is read in real steps of the machine, not by the clock: let them pass, so the question that waits is asked.
    for (let i = 0; i < 5; i += 1) await new Promise((done) => setImmediate(done));
    let known: string | null = null;
    void answer.then((a) => (known = a));
    await vi.advanceTimersByTimeAsync(ANSWER_MS - 1);
    expect(known).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(await answer).toBe('unknown');
    site.silent = '';
    expect(await checkForUpdate(true)).toBe('newer');
  });

  it('two calls together make one question', async () => {
    expect(await Promise.all([checkForUpdate(true), checkForUpdate(true)])).toEqual(['same', 'same']);
    expect(pages).toBe(1);
  });
});

describe('a part of the page that did not load', () => {
  it('has its own error; a part that loads is given as it is', async () => {
    await expect(loadPart(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')))).rejects.toBeInstanceOf(PartNotLoadedError);
    await expect(loadPart(async () => ({ a: 1 }))).resolves.toEqual({ a: 1 });
  });

  it('a damaged Excel file is not that error', async () => {
    const damaged = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...Array.from({ length: 200 }, (_, i) => i % 7)]).buffer;
    const error = await readSheets('members.xlsx', damaged).then(
      () => null,
      (e: unknown) => e,
    );
    expect(error).not.toBeNull();
    expect(error).not.toBeInstanceOf(PartNotLoadedError);
  });
});

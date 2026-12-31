/**
 * R-1189 (F582, owner, 23 Dec 2026): "tapping the notification on the phone did not really take me to the desired place,
 * but just on the today section". The page's side of a tap (ui/alertTaps.ts): it answers the service worker, opens the
 * alert's page, and asks first when that would close a form. The worker's side: webPush.test.ts; both together in a real
 * browser: e2e/r1189-desk-side.spec.mjs.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { ALERT_ASK, listenForAlertTaps, onAlertMessage, openFromAlert, PERSON_ROUTE, ROUTE, safeAlertRoute, TAP_MS, TAPS_LOCK } from '../../src/crm/ui/alertTaps';

const REQUEST = '/request/0b8c1c1e-5790-4222-8333-000000001189';
const VIKRAM = '/members/app/find/Vikram';
const T = Date.UTC(2026, 9, 17, 4, 30, 0);

/** The page as the browser has it: its address, if it can be seen, and if a form is open. */
const page = { hash: '#/', search: '', state: 'visible', form: false, asked: [] as string[], answer: true };
let onVisible: (() => void)[] = [];
let replaced: string[] = [];
let onInput: ((e: unknown) => void) | undefined;

/** The desk looks at the page again. */
function look(): void {
  page.state = 'visible';
  for (const fn of [...onVisible]) fn();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T);
  Object.assign(page, { hash: '#/', search: '', state: 'visible', form: false, asked: [], answer: true });
  onVisible = [];
  replaced = [];
  const location = {
    get hash() {
      return page.hash;
    },
    set hash(h: string) {
      page.hash = h.startsWith('#') ? h : `#${h}`;
    },
    get search() {
      return page.search;
    },
    pathname: '/',
  };
  vi.stubGlobal('window', {
    location,
    confirm: (words: string) => {
      page.asked.push(words);
      return page.answer;
    },
    history: {
      replaceState: (_state: unknown, _title: string, url: string) => {
        replaced.push(url);
        page.search = '';
      },
    },
  });
  vi.stubGlobal('document', {
    get visibilityState() {
      return page.state;
    },
    querySelector: (selector: string) => (selector === '[aria-modal="true"]' && page.form ? {} : null),
    addEventListener: (name: string, fn: () => void) => {
      if (name === 'input') onInput = fn as unknown as (e: unknown) => void;
      if (name === 'visibilitychange' && !onVisible.includes(fn)) onVisible.push(fn);
    },
    removeEventListener: (_name: string, fn: () => void) => {
      onVisible = onVisible.filter((x) => x !== fn);
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** The worker's message, and what the page answered. */
function message(over: Record<string, unknown> = {}): unknown[] {
  const answers: unknown[] = [];
  onAlertMessage({ type: 'mettleup-open', v: 1, route: '/shop', at: Date.now(), ...over }, { postMessage: (m: unknown) => answers.push(m) });
  return answers;
}

describe('the open page answers the service worker', () => {
  it('a good page: it says yes and opens it', () => {
    expect(message()).toEqual([{ ok: true }]);
    expect(page.hash).toBe('#/shop');
    expect(message({ route: VIKRAM })).toEqual([{ ok: true }]);
    expect(page.hash).toBe(`#${VIKRAM}`);
  });
  it('R-1256: "something is new" moves no page and gets no answer; the page looks again', () => {
    const said: string[] = [];
    (window as unknown as { dispatchEvent: (e: Event) => boolean }).dispatchEvent = (e) => said.push(e.type) > 0;
    page.hash = '#/plans';
    expect(message({ type: 'mettleup-news' })).toEqual([]);
    expect(page.hash).toBe('#/plans');
    expect(said).toEqual(['mettleup:panel-news']);
  });
  it('a request opens on Today, and the address keeps no request', () => {
    page.hash = '#/plans';
    expect(message({ route: REQUEST })).toEqual([{ ok: true }]);
    expect(page.hash).toBe('#/');
  });
  it('a bad page, another message, a newer kind, or a message of 61 seconds ago: no answer, and nothing moves', () => {
    page.hash = '#/plans';
    for (const over of [{ route: 'https://evil.example' }, { route: '/shop/../x' }, { route: 7 }, { type: 'mettleup-test-shown' }, { v: 2 }, { v: undefined }, { at: Date.now() - 61_000 }, { at: undefined }]) {
      expect(message(over), JSON.stringify(over)).toEqual([]);
      expect(page.hash).toBe('#/plans');
    }
    expect(TAP_MS).toBe(60_000);
    onAlertMessage(null, undefined);
    onAlertMessage('mettleup-open', undefined);
    expect(page.hash).toBe('#/plans');
  });
  it('holds the lock that the service worker looks for', () => {
    const sw = readFileSync(join(__dirname, '../../public/sw.js'), 'utf8');
    expect(sw).toContain('l.name === `mettleup-alert-taps-v${ASK_V}`');
    expect(TAPS_LOCK).toBe(`mettleup-alert-taps-v${/const ASK_V = (\d+);/.exec(sw)?.[1]}`);
  });
  it('takes the same addresses as the service worker', () => {
    const sw = readFileSync(join(__dirname, '../../public/sw.js'), 'utf8');
    const inWorker = (name: string) => new RegExp(`const ${name} = (/.+/);`).exec(sw)?.[1];
    expect(inWorker('ROUTE')).toBe(String(ROUTE));
    expect(inWorker('PERSON_ROUTE')).toBe(String(PERSON_ROUTE));
    expect(safeAlertRoute(REQUEST)).toBe(REQUEST);
    expect(safeAlertRoute('//evil.example')).toBeNull();
  });
});

describe('the start of the page', () => {
  it('listens to the worker, and takes "?open=" out of the address (the page after # stays)', () => {
    let heard: ((e: { data: unknown; ports: unknown[] }) => void) | undefined;
    let started = 0;
    const held: unknown[] = [];
    vi.stubGlobal('navigator', {
      locks: {
        request: (name: string, how: { mode: string }, hold: () => Promise<never>) => {
          held.push([name, how.mode]);
          return hold();
        },
      },
      serviceWorker: {
        addEventListener: (name: string, fn: (e: { data: unknown; ports: unknown[] }) => void) => {
          if (name === 'message') heard = fn;
        },
        startMessages: () => {
          started += 1;
        },
      },
    });
    page.search = '?open=5';
    page.hash = `#${REQUEST}`;
    listenForAlertTaps();
    expect(held).toEqual([[TAPS_LOCK, 'shared']]);
    expect(replaced).toEqual([`/#${REQUEST}`]);
    expect(started).toBe(1);
    const answers: unknown[] = [];
    heard?.({ data: { type: 'mettleup-open', v: 1, route: '/questions', at: Date.now() }, ports: [{ postMessage: (m: unknown) => answers.push(m) }] });
    expect(answers).toEqual([{ ok: true }]);
    expect(page.hash).toBe('#/questions');
  });
  it('an address without "?open=" stays as it is, also in a browser with no service worker', () => {
    vi.stubGlobal('navigator', {});
    page.search = '?gym=2';
    listenForAlertTaps();
    expect(replaced).toEqual([]);
  });
  it('a browser that lacks a part of it still starts the admin app (run 51419730508: the whole page stayed blank)', () => {
    vi.stubGlobal('navigator', { serviceWorker: { addEventListener: () => undefined } });
    expect(() => listenForAlertTaps()).not.toThrow();
    vi.stubGlobal('navigator', { serviceWorker: { addEventListener: () => undefined, startMessages: () => { throw new Error('refused'); } } });
    expect(() => listenForAlertTaps()).not.toThrow();
  });
});

describe('a form is open: nothing typed is lost without a question', () => {
  it('on Members: "Cancel" keeps the page, "OK" goes', () => {
    page.form = true;
    page.hash = '#/members';
    page.answer = false;
    openFromAlert(REQUEST);
    expect(page.asked).toEqual([ALERT_ASK]);
    expect(page.hash).toBe('#/members');
    page.answer = true;
    openFromAlert(REQUEST);
    expect(page.asked).toHaveLength(2);
    expect(page.hash).toBe('#/');
  });
  it('on Today: a request or Today itself asks nothing; a page of its own asks', () => {
    page.form = true;
    page.answer = false;
    openFromAlert(REQUEST);
    openFromAlert('/');
    expect(page.asked).toEqual([]);
    openFromAlert('/shop');
    openFromAlert(VIKRAM);
    expect(page.asked).toHaveLength(2);
    expect(page.hash).toBe('#/');
  });
  it('the page is hidden: it answers at once, asks only when the desk looks, and the newest alert wins', () => {
    page.form = true;
    page.hash = '#/members';
    page.state = 'hidden';
    expect(message({ route: '/shop' })).toEqual([{ ok: true }]);
    expect(message({ route: '/questions' })).toEqual([{ ok: true }]);
    expect(page.asked).toEqual([]);
    expect(page.hash).toBe('#/members');
    look();
    expect(page.asked).toHaveLength(1);
    expect(page.hash).toBe('#/questions');
    look();
    expect(page.asked).toHaveLength(1);
  });
  it('the form was closed before the desk looked: it opens with no question', () => {
    page.form = true;
    page.hash = '#/members';
    page.state = 'hidden';
    openFromAlert('/shop');
    page.form = false;
    look();
    expect(page.asked).toEqual([]);
    expect(page.hash).toBe('#/shop');
  });
  it('the page is hidden and no form is open: it goes at once', () => {
    page.state = 'hidden';
    openFromAlert('/shop');
    expect(page.hash).toBe('#/shop');
  });
  it('hidden for more than 60 seconds: no question, and nothing moves', () => {
    page.form = true;
    page.hash = '#/members';
    page.state = 'hidden';
    openFromAlert('/shop');
    vi.setSystemTime(T + 61_000);
    look();
    expect(page.asked).toEqual([]);
    expect(page.hash).toBe('#/members');
  });
  it('the page of the alert is open already: no question, and the form stays', () => {
    page.form = true;
    page.hash = '#/shop';
    openFromAlert('/shop');
    expect(page.asked).toEqual([]);
    expect(page.hash).toBe('#/shop');
  });
  it('a reply typed on the page itself: it asks; sent, empty or gone from the page, or a search box: it does not', () => {
    vi.stubGlobal('navigator', { serviceWorker: { addEventListener: () => undefined, startMessages: () => undefined } });
    listenForAlertTaps();
    page.hash = '#/questions';
    page.answer = false;
    const reply = { tagName: 'TEXTAREA', isConnected: true, value: 'We open at 6' };
    onInput?.({ target: { tagName: 'INPUT', isConnected: true, value: 'Neha' } });
    onInput?.({ target: reply });
    openFromAlert('/shop');
    expect(page.asked).toEqual([ALERT_ASK]);
    expect(page.hash).toBe('#/questions');
    reply.value = ' ';
    openFromAlert('/shop');
    expect(page.hash).toBe('#/shop');
    Object.assign(reply, { value: 'We open at 6', isConnected: false });
    openFromAlert('/plans');
    expect(page.hash).toBe('#/plans');
    expect(page.asked).toHaveLength(1);
  });
  it('the words, in English and in Hinglish', () => {
    expect(ALERT_ASK).toBe('A form is open on this page. Open the alert now? What you typed in the form will be lost.');
    expect(HINGLISH[ALERT_ASK]).toBeTruthy();
  });
});

describe('the wiring', () => {
  const src = (p: string) => readFileSync(join(__dirname, '../../src', p), 'utf8');
  it('the page listens before React draws, never in the demo gym; the pop-up of an open panel asks too', () => {
    expect(src('main.tsx')).toMatch(/\} else \{[^}]*listenForInstall\(\);[^}]*listenForAlertTaps\(\);\s*\}/);
    expect(src('crm/ui/notice.ts')).toMatch(/window\.focus\(\);\s*openFromAlert\(route\);/);
  });
});

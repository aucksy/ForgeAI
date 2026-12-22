/**
 * R-670 (CI 29 Nov 2026, alerts-uat:394): Today's news must leave after the owner opens Money and comes straight back,
 * however fast. The browser changes the address at once but delivers each hashchange event later, so when Money and
 * Today are set before the first event arrives, both events find the address already back on Today. The count of page
 * changes (useAddressChanges, which starts a new Today visit) must still move: each event carries the address that
 * change went to (newURL). The last page counted stays the address now, so an old event cannot leave it wrong.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { addressChangeCount, pathFromHash, subscribeAddress } from '../../src/crm/ui/addressChanges';

/** A stand-in browser window: an event target with an address. */
function fakeWindow(hash: string) {
  const w = Object.assign(new EventTarget(), { location: { hash } });
  vi.stubGlobal('window', w);
  return w;
}

/** A real browser's hashchange: it says where the change came from and went to. */
function hashChange(from: string, to: string): Event {
  return Object.assign(new Event('hashchange'), { oldURL: `http://localhost:4181/${from}`, newURL: `http://localhost:4181/${to}` });
}

let stop: (() => void) | null = null;

beforeEach(() => {
  stop = null;
});

afterEach(() => {
  stop?.();
  vi.unstubAllGlobals();
});

describe('page changes are counted from the browser events (R-670)', () => {
  it('Money and straight back to Today before the first event arrives still counts as leaving Today', () => {
    const w = fakeWindow('#/');
    stop = subscribeAddress(() => undefined);
    const before = addressChangeCount();
    // The test (or a very fast owner) sets #/money, then #/, before the browser delivers either event.
    w.location.hash = '#/';
    w.dispatchEvent(hashChange('#/', '#/money'));
    w.dispatchEvent(hashChange('#/money', '#/'));
    // Once is enough: any move starts a new Today visit (the old code counted 0 here).
    expect(addressChangeCount() - before).toBe(1);
  });

  it('an older event that runs after replace() does not leave the count pointing at the wrong page', () => {
    const w = fakeWindow('#/');
    stop = subscribeAddress(() => undefined);
    const before = addressChangeCount();
    // The address goes to #/a (its event waits), then replace('/b') sets #/b and sends its own event at once.
    w.location.hash = '#/b';
    w.dispatchEvent(Object.assign(new Event('hashchange'), { oldURL: '', newURL: '' }));
    w.dispatchEvent(hashChange('#/', '#/a'));
    const settled = addressChangeCount();
    // The owner now really goes to #/a: that is a page change and must count.
    w.location.hash = '#/a';
    w.dispatchEvent(hashChange('#/b', '#/a'));
    expect(settled - before).toBeGreaterThan(0);
    expect(addressChangeCount() - settled).toBe(1);
  });

  it('one change at a time counts one each', () => {
    const w = fakeWindow('#/');
    stop = subscribeAddress(() => undefined);
    const before = addressChangeCount();
    w.location.hash = '#/money';
    w.dispatchEvent(hashChange('#/', '#/money'));
    expect(addressChangeCount() - before).toBe(1);
    w.location.hash = '#/';
    w.dispatchEvent(hashChange('#/money', '#/'));
    expect(addressChangeCount() - before).toBe(2);
  });

  it('R-1124: a request opened on Today is still Today: going there and back counts nothing', () => {
    const w = fakeWindow('#/');
    stop = subscribeAddress(() => undefined);
    const before = addressChangeCount();
    w.location.hash = '#/request/0b8c1c1e';
    w.dispatchEvent(hashChange('#/', '#/request/0b8c1c1e'));
    w.location.hash = '#/';
    w.dispatchEvent(Object.assign(new Event('hashchange'), { oldURL: '', newURL: '' }));
    expect(addressChangeCount() - before).toBe(0);
    // From another page it is a move to Today.
    w.location.hash = '#/money';
    w.dispatchEvent(hashChange('#/', '#/money'));
    w.location.hash = '#/request/0b8c1c1e';
    w.dispatchEvent(hashChange('#/money', '#/request/0b8c1c1e'));
    expect(addressChangeCount() - before).toBe(2);
  });

  it('an event for the page already on screen counts nothing', () => {
    const w = fakeWindow('#/money');
    stop = subscribeAddress(() => undefined);
    const before = addressChangeCount();
    w.dispatchEvent(hashChange('#/money', '#money'));
    expect(addressChangeCount() - before).toBe(0);
  });

  it("replace()'s own event (no addresses on it) reads the address the page is on", () => {
    const w = fakeWindow('#/');
    stop = subscribeAddress(() => undefined);
    const before = addressChangeCount();
    w.location.hash = '#/members';
    w.dispatchEvent(new Event('hashchange'));
    expect(addressChangeCount() - before).toBe(1);
    // What replace() really sends: a HashChangeEvent whose addresses are empty strings.
    w.location.hash = '#/settings';
    w.dispatchEvent(Object.assign(new Event('hashchange'), { oldURL: '', newURL: '' }));
    expect(addressChangeCount() - before).toBe(2);
  });

  it('tells each listener when the count moves', () => {
    const w = fakeWindow('#/');
    const heard: number[] = [];
    stop = subscribeAddress(() => heard.push(addressChangeCount()));
    w.dispatchEvent(hashChange('#/', '#/money'));
    expect(heard).toHaveLength(1);
  });

  it('reads an address the same way as the router', () => {
    expect(pathFromHash('')).toBe('/');
    expect(pathFromHash('#')).toBe('/');
    expect(pathFromHash('#/money')).toBe('/money');
    expect(pathFromHash('#members/app')).toBe('/members/app');
  });
});

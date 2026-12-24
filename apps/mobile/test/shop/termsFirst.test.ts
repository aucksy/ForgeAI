/**
 * R-1140 (F348): "We've updated our terms" comes first. While it is on screen no gym page opens over it; it is answered
 * by Continue or by going back, and then what waited opens, one time and in order.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
vi.mock('expo-linking', () => ({ getLinkingURL: () => null, clearInitialURL: () => undefined }));

import { redirectSystemPath } from '@/app/+native-intent';
import { peekPendingInvite, pendingInviteFrom, setPendingCheckIn, setPendingInvite, takePendingCheckIn } from '@/shop/pendingInvite';
import { afterTermsPage, resetTermsFirst, termsPageCount, termsPageOpening, termsPageUp, whenTermsPageCloses } from '@/shop/termsFirst';

const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8').replace(/\r\n/g, '\n');

let ran: string[] = [];
const wait = (name: string): void => afterTermsPage(() => void ran.push(name));

beforeEach(() => {
  vi.useFakeTimers();
  termsPageCount(0);
  resetTermsFirst();
  ran = [];
  whenTermsPageCloses(() => void ran.push('listener'));
  setPendingInvite(null);
  setPendingCheckIn(null);
});
afterEach(() => {
  termsPageCount(0);
  resetTermsFirst();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('what waits for the terms page (D8)', () => {
  it('no terms page: it runs at once, and the listener is not called', async () => {
    wait('a');
    expect(ran).toEqual(['a']);
    await vi.advanceTimersByTimeAsync(5000);
    expect(ran).toEqual(['a']);
  });

  it('it runs 300 ms after the last copy closed, one time and in order, then the listener', async () => {
    termsPageOpening();
    termsPageCount(1);
    termsPageCount(2);
    wait('a');
    wait('b');
    termsPageCount(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(ran).toEqual([]);
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(299);
    expect(ran).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(ran).toEqual(['a', 'b', 'listener']);
    await vi.advanceTimersByTimeAsync(5000);
    expect(ran).toEqual(['a', 'b', 'listener']);
  });

  it('the page was asked for and never came up: it runs after 3 seconds', async () => {
    termsPageOpening();
    expect(termsPageUp()).toBe(true);
    wait('a');
    await vi.advanceTimersByTimeAsync(2999);
    expect(ran).toEqual([]);
    await vi.advanceTimersByTimeAsync(301);
    expect(ran).toEqual(['a', 'listener']);
    expect(termsPageUp()).toBe(false);
  });

  it('a page that came up is not ended by the 3 seconds', async () => {
    termsPageOpening();
    termsPageCount(1);
    wait('a');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(termsPageUp()).toBe(true);
    expect(ran).toEqual([]);
  });

  it('up again within 300 ms (the app is drawn again): it goes on waiting', async () => {
    termsPageCount(1);
    wait('a');
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(200);
    termsPageCount(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(ran).toEqual([]);
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(300);
    expect(ran).toEqual(['a', 'listener']);
  });

  it('the welcome opened: nothing that waited runs, also in the 300 ms after the page closed', async () => {
    termsPageCount(1);
    wait('a');
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(100);
    resetTermsFirst();
    await vi.advanceTimersByTimeAsync(5000);
    expect(ran).toEqual([]);
    termsPageOpening();
    resetTermsFirst();
    expect(termsPageUp()).toBe(false);
  });

  it('one broken page does not stop the next one', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    termsPageCount(1);
    afterTermsPage(() => {
      throw new Error('broken');
    });
    wait('b');
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(300);
    expect(ran).toEqual(['b', 'listener']);
  });

  it('the terms check says "opening" right before it opens the page, and each copy is counted', () => {
    const run = src('shop/termsTickRun.ts');
    expect(run).toMatch(/termsPageOpening\(\);\n\s*router\.push\('\/terms-changed'\);/);
    expect(run).toMatch(/sheetsShowing = Math\.max\(0, sheetsShowing \+ \(on \? 1 : -1\)\);\n\s*termsPageCount\(sheetsShowing\);/);
  });
});

describe('a link while the terms page is open (D9)', () => {
  const link = (path: string, initial = false): string => redirectSystemPath({ path, initial });

  it.each(['https://app.mettleup.fit/j/RAMS01', 'mettleup://j/RAMS01'])('%s opens nothing now, and the code waits', (url) => {
    termsPageCount(1);
    expect(link(url)).toBe('');
    expect(peekPendingInvite()).toBe('RAMS01');
    expect(pendingInviteFrom()).toBe('link');
  });

  it('a check-in poster waits too', () => {
    termsPageCount(1);
    expect(link('https://app.mettleup.fit/c/RAMS01')).toBe('');
    expect(takePendingCheckIn()).toBe('RAMS01');
    expect(peekPendingInvite()).toBeNull();
  });

  it('with no terms page each link opens as today, and nothing waits', () => {
    for (const url of ['https://app.mettleup.fit/j/RAMS01', 'mettleup://j/RAMS01', 'https://app.mettleup.fit/c/RAMS01']) expect(link(url)).toBe(url);
    expect(peekPendingInvite()).toBeNull();
    expect(takePendingCheckIn()).toBeNull();
  });

  it('a link that starts the app is not held, and every other link opens also over the terms page', () => {
    termsPageCount(1);
    expect(link('mettleup://j/RAMS01', true)).toBe('mettleup://j/RAMS01');
    expect(link('mettleup://workout')).toBe('mettleup://workout');
    expect(link('https://example.com/j/RAMS01')).toBe('https://example.com/j/RAMS01');
    expect(peekPendingInvite()).toBeNull();
  });
});

describe('the start of the app waits for the terms page (D9)', () => {
  const layout = src('app/_layout.tsx');
  const between = (a: string, b: string): string => layout.slice(layout.indexOf(a), layout.indexOf(b, layout.indexOf(a)));

  it('a waiting gym code is not taken while the terms page is open, so it also lives through a closed app', () => {
    const f = between('function openWaitingInvite(', '\n}\n');
    const guard = f.indexOf('if (termsPageUp()) return null;');
    expect(guard).toBeGreaterThan(0);
    expect(guard).toBeLessThan(f.indexOf('takePendingInvite()'));
    expect(guard).toBeLessThan(f.indexOf('playInviteWaits'));
  });

  it('the start step and its two late pages stand behind the terms page', () => {
    const step = between('void restorePendingLinks().then(() => {', "opening a waiting gym link'");
    expect(step).toMatch(/^void restorePendingLinks\(\)\.then\(\(\) => \{\n\s*\/\/ .*\n\s*afterTermsPage\(\(\) => \{\n\s*if \(!live\) return;/);
    expect(step).toMatch(/afterTermsPage\(\(\) => \{\n\s*if \(w && live\) router\.push\('\/verify-gym' as never\);\n\s*\}\);/);
    expect(step).toMatch(/afterTermsPage\(\(\) => \{\n\s*if \(path && live\) router\.push\(path as never\);\n\s*\}\);/);
  });

  it('the check-in poster still opens in the start step, after the gym code', () => {
    const step = between('void restorePendingLinks().then(() => {', "opening a waiting gym link'");
    expect(step).toMatch(/const code = openWaitingInvite\(\);\n\s*const checkIn = takePendingCheckIn\(\);\n\s*if \(checkIn\) router\.push\(`\/c\/\$\{checkIn\}`\);/);
  });

  it('after the terms page: the app is set up, or no code is taken', () => {
    const cb = between('whenTermsPageCloses(() => {', '\n});');
    const guard = cb.indexOf("if (useOnboarding.getState().status !== 'ready') return;");
    expect(guard).toBeGreaterThan(0);
    expect(guard).toBeLessThan(cb.indexOf('openPlayInvite()'));
    expect(cb.indexOf('openPlayInvite()')).toBeLessThan(cb.indexOf('takePendingCheckIn()'));
  });

  it('only the welcome forgets what waits, never a sign-out inside the app', () => {
    expect(layout.split('resetTermsFirst();').length - 1).toBe(1);
    expect(layout).toMatch(/if \(status === 'welcome'\) \{\n\s*resetStartupSheets\(\);\n\s*welcomeSeen = true;\n\s*resetTermsFirst\(\);\n\s*\}/);
    expect(src('shop/termsTickRun.ts')).not.toContain('resetTermsFirst');
  });
});

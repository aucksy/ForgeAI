/**
 * R-1189 (design D2b): the pop-up of an open panel. On a computer it goes through the service worker, as the push does, so
 * the two are one pop-up; everywhere else it is the page's own notice, as before. Only the choice is tested here; the real
 * browser with a real push: e2e/r1189-desk-side.spec.mjs.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { showNotice } from '../../src/crm/ui/notice';

const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36';
const TABLET = 'Mozilla/5.0 (Linux; Android 15; SM-X710) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
const N = { title: 'New request to join', body: 'Asha asked to join your gym.', tag: 'mettleup-alert-1', route: '/request/1' };

let byWorker: unknown[][] = [];
let byPage: unknown[][] = [];

/** `worker`: an active one, one that throws, a registration with none active yet, no registration, or no support. */
function device(userAgent: string, touch: number, size: [number, number], worker: 'active' | 'throws' | 'waiting' | 'none' | 'unsupported'): void {
  const showNotification = async (...args: unknown[]) => {
    if (worker === 'throws') throw new TypeError('No active registration');
    byWorker.push(args);
  };
  const registration = worker === 'none' ? undefined : { active: worker === 'waiting' ? null : {}, showNotification };
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints: touch, ...(worker === 'unsupported' ? {} : { serviceWorker: { getRegistration: async () => registration } }) });
  vi.stubGlobal('screen', { width: size[0], height: size[1] });
}

beforeEach(() => {
  byWorker = [];
  byPage = [];
  vi.stubGlobal(
    'Notification',
    class {
      onclick: (() => void) | null = null;
      constructor(...args: unknown[]) {
        byPage.push(args);
      }
      close(): void {}
    },
  );
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('which way the pop-up of an open panel takes', () => {
  it('a computer with an active worker: the worker, with the tag, the page and the pictures of a push', async () => {
    device(WINDOWS, 0, [1280, 900], 'active');
    await showNotice(N);
    expect(byWorker).toEqual([[N.title, { body: N.body, tag: N.tag, icon: '/brand/admin-icon-192.png', badge: '/brand/admin-badge-96.png', data: { route: N.route } }]]);
    expect(byPage).toEqual([]);
    const sw = readFileSync(join(__dirname, '../../public/sw.js'), 'utf8');
    expect(sw).toContain("icon: '/brand/admin-icon-192.png', badge: '/brand/admin-badge-96.png', data: { route: n.route }");
  });
  it.each([
    ['a phone', ANDROID, 5, [412, 915]],
    ['a phone in computer mode', WINDOWS, 5, [412, 915]],
    ['an Android tablet', TABLET, 5, [800, 1280]],
    ['an iPad', IPAD, 5, [820, 1180]],
  ] as [string, string, number, [number, number]][])('%s: the page, as before, also with an active worker', async (_what, ua, touch, size) => {
    device(ua, touch, size, 'active');
    await showNotice(N);
    expect(byWorker).toEqual([]);
    expect(byPage).toEqual([[N.title, { body: N.body, tag: N.tag }]]);
  });
  it.each(['throws', 'waiting', 'none', 'unsupported'] as const)('a computer whose worker is "%s": the page, one time', async (worker) => {
    device(WINDOWS, 0, [1280, 900], worker);
    await showNotice(N);
    expect(byWorker).toEqual([]);
    expect(byPage).toEqual([[N.title, { body: N.body, tag: N.tag }]]);
  });
  it('the panel rings once and shows its pop-up only this way', () => {
    const ui = readFileSync(join(__dirname, '../../src/crm/ui/NeedsYou.tsx'), 'utf8');
    expect(ui).toMatch(/chime\(\);\s*void showNotice\(\{ title, body, tag, route \}\);/);
    expect(ui).not.toContain('new Notification(');
  });
});

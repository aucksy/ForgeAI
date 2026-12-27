/**
 * R-1140 (F348): "We've updated our terms" comes first. While it is on screen no gym page opens over it; it is answered
 * by Continue or by going back, and then what waited opens, one time and in order.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** What the phone keeps, also after the app was closed. */
const kept = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => kept.get(k) ?? null,
    setItem: async (k: string, v: string) => void kept.set(k, v),
    removeItem: async (k: string) => void kept.delete(k),
  },
}));
/** The app's settings, and what the app's own router is asked for. */
const app0 = vi.hoisted(() => ({ meta: new Map<string, string>(), push: (_to: string): void => undefined }));
vi.mock('@/db', () => ({ getMeta: async (k: string) => app0.meta.get(k) ?? null, setMeta: async () => undefined }));
vi.mock('expo-router', () => ({ router: { push: (to: string) => app0.push(to) } }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: async () => false }));
vi.mock('@/cloud/accountMeta', async (orig) => ({ ...(await orig<typeof import('@/cloud/accountMeta')>()), getStoredAccount: async () => null }));
// R-1342: Android writes the link of a new screen into this record before the page starts (MainActivity.kt).
const launch = vi.hoisted(() => ({ record: null as string | null }));
vi.mock('expo-linking', () => ({ getLinkingURL: () => launch.record, clearInitialURL: () => undefined }));

import { redirectSystemPath } from '@/app/+native-intent';
import { inviteStanding } from '@/shop/gym';
import { useGymShop } from '@/shop/gymStore';
import { isJoinPage, referrerPlace } from '@/shop/installReferrer';
import { AGREED_KEY, agreementRecord } from '@/shop/joinTerms';
import { peekPendingInvite, pendingInviteFrom, pendingSaved, setPendingCheckIn, setPendingInvite, takePendingCheckIn, takePendingInvite } from '@/shop/pendingInvite';
import * as links from '@/shop/pendingInvite';
import * as first from '@/shop/termsFirst';
import { afterTermsPage, resetTermsFirst, termsPageCount, termsPageOpening, termsPageUp, whenTermsPageCloses } from '@/shop/termsFirst';
import * as tick from '@/shop/termsTickRun';
import { closeTermsSheet, termsSheetShown, topSheetCopies } from '@/shop/termsTickRun';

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

  it('the 300 ms after it closed count as up: a page that comes then waits its turn, and a gym link is held', async () => {
    termsPageCount(1);
    wait('a');
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(100);
    expect(termsPageUp()).toBe(true);
    wait('b');
    expect(ran).toEqual([]);
    await vi.advanceTimersByTimeAsync(200);
    expect(ran).toEqual(['a', 'b', 'listener']);
    expect(termsPageUp()).toBe(false);
    wait('c');
    expect(ran).toEqual(['a', 'b', 'listener', 'c']);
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
    launch.record = 'mettleup://j/RAMS01';
    expect(link('mettleup://j/RAMS01', true)).toBe('mettleup://j/RAMS01');
    expect(link('mettleup://workout')).toBe('mettleup://workout');
    expect(link('https://example.com/j/RAMS01')).toBe('https://example.com/j/RAMS01');
    expect(peekPendingInvite()).toBeNull();
  });
});

/** The layout's own lines, run for real with the real waiting codes; only the screens and the stores are made up. */
describe('the terms page closes, then one page opens (the code of app/_layout.tsx runs)', () => {
  let status = 'ready';
  let pushed: string[] = [];
  let openWaitingInvite: () => string | null;
  const link = (path: string): string => redirectSystemPath({ path, initial: false });
  const start = (): void => {
    status = 'ready';
    pushed = [];
    const layout = src('app/_layout.tsx');
    const cut = (from: string, to: string): string => {
      const at = layout.indexOf(from);
      const end = layout.indexOf(to, at);
      expect(at).toBeGreaterThan(0);
      expect(end).toBeGreaterThan(at);
      return layout.slice(at, end + to.length);
    };
    const code = [cut('let playInviteWaits = false;', '\n}\n'), cut('function openPlayInvite(', '\n}\n'), cut('whenTermsPageCloses(() => {', '\n});')]
      .join('\n')
      .replace(/\): (string \| null|void) \{/g, ') {')
      .replace(/\(e: unknown\)/g, '(e)');
    const parts: Record<string, unknown> = {
      termsPageUp,
      whenTermsPageCloses,
      pendingInviteFrom,
      takePendingInvite,
      takePendingCheckIn,
      workoutOpen: () => false,
      router: { push: (p: string) => void pushed.push(p) },
      useGymFirst: { getState: () => ({ held: null, joined: null }) },
      useOnboarding: { getState: () => ({ status }) },
      isJoinPage: () => false,
      pathNow: '/workout',
      playCodeToGymTab: async () => true,
    };
    openWaitingInvite = (new Function(...Object.keys(parts), `${code}\nreturn openWaitingInvite;`) as (...a: unknown[]) => () => string | null)(...Object.values(parts));
  };

  it('a gym link that waited opens one time, also when the start step waited too', async () => {
    start();
    termsPageCount(1);
    expect(link('https://app.mettleup.fit/j/RAMS01')).toBe('');
    afterTermsPage(() => void openWaitingInvite());
    expect(openWaitingInvite()).toBeNull();
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual([]);
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual(['/j/RAMS01']);
    expect(peekPendingInvite()).toBeNull();
  });

  it('a gym link tapped in the 300 ms after the page closed: one page', async () => {
    start();
    termsPageCount(1);
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(100);
    expect(link('mettleup://j/RAMS01')).toBe('');
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual(['/j/RAMS01']);
  });

  it('a check-in poster that waited opens; with nothing waiting no page opens', async () => {
    start();
    termsPageCount(1);
    link('https://app.mettleup.fit/c/RAMS01');
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(300);
    expect(pushed).toEqual(['/c/RAMS01']);
    termsPageCount(1);
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual(['/c/RAMS01']);
  });

  it('the app moved to the welcome: no page opens, and the code waits', async () => {
    start();
    termsPageCount(1);
    link('https://app.mettleup.fit/j/RAMS01');
    status = 'welcome';
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual([]);
    expect(peekPendingInvite()).toBe('RAMS01');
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

/** The start step, the Play code and the end of a workout, cut out of app/_layout.tsx and run for real. */
describe('one start of the app with the terms page (the code of app/_layout.tsx runs)', () => {
  interface Mods {
    first: typeof first;
    links: typeof links;
  }
  interface App {
    keepPlayCode: (code: string, tap: 'fresh' | 'unknown', oldMark: boolean) => Promise<boolean>;
    startStep: () => void;
    startSheets: () => void;
    workoutChanged: () => void;
  }
  let pushed: string[] = [];
  let workout = false;
  let pathNow = '/workout';
  let checkRuns: () => Promise<boolean> = async () => false;
  /** The app's own terms check at the start is done. */
  let termsChecked = (): void => undefined;

  const boot = (mods: Mods = { first, links }, o: { gym?: string; onLink?: boolean } = {}): App => {
    const layout = src('app/_layout.tsx');
    const cut = (from: string, to: string): string => {
      const at = layout.indexOf(from);
      const end = layout.indexOf(to, at);
      expect(at).toBeGreaterThan(0);
      expect(end).toBeGreaterThan(at);
      return layout.slice(at, end + to.length);
    };
    const code = [
      `let welcomeSeen = false; let linkOpened = ${o.onLink === true};`,
      cut('let playInviteWaits = false;', '\n}\n'),
      cut('function openPlayInvite(', '\n}\n'),
      cut('whenTermsPageCloses(() => {', '\n});'),
      cut('async function keepPlayCode(', '\n}\n'),
      `function workoutChanged() { ${cut('if (playInviteWaits && !workoutOpen()) {', '\n  }')} }`,
      `function startStep() { let live = true; ${cut('void restorePendingLinks().then(() => {', "opening a waiting gym link', e));")} }`,
      `function startSheets() { const ready = true; const status = 'ready'; ${cut("if (!(ready && status === 'ready') || !claimStartupSheets()) return;", "could not start the terms check', e));").replace(/\bimport\(/g, 'load(')} }`,
    ]
      .join('\n')
      .replace(/async function keepPlayCode\([^)]*\): Promise<boolean> \{/, 'async function keepPlayCode(code, tap, oldMark) {')
      .replace(/\): (string \| null|void) \{/g, ') {')
      .replace(/\(e: unknown\)/g, '(e)')
      .replace(/ as never\)/g, ')');
    const parts: Record<string, unknown> = {
      ...Object.fromEntries([...Object.entries(mods.first), ...Object.entries(mods.links)].filter(([name]) => name !== 'default')),
      claimStartupSheets: tick.claimStartupSheets,
      load: (file: string): Promise<unknown> => {
        if (file === '@/cloud/under18Ask') return import('@/cloud/under18Ask');
        if (file === '@/shop/termsTickRun') return Promise.resolve({ startTermsCheck: () => tick.startTermsCheck().finally(() => termsChecked()) });
        throw new Error(`the start code loads ${file}`);
      },
      pathNow,
      isJoinPage,
      referrerPlace,
      workoutOpen: () => workout,
      router: { push: (p: string) => void pushed.push(p), replace: (p: string) => void pushed.push(`replace ${p}`) },
      useGymFirst: { getState: () => ({ held: null, joined: null }) },
      useOnboarding: { getState: () => ({ status: 'ready' }) },
      useGymShop: { getState: () => ({ link: o.gym ? { joinCode: o.gym } : null }) },
      playCodeToGymTab: async () => true,
      noteFinding: () => undefined,
      readPendingGym: async () => null,
      takeLandVerified: () => null,
      takeLandOnGym: () => false,
      takeWelcomeDone: () => false,
      takeImportChosen: () => false,
      backPickWaiting: () => false,
      BACK_PICK_PATH: '/pick',
      showVerifiedNote: () => true,
      requestGymSection: () => undefined,
      afterSetupPath: () => '/workout',
      keepsLinkPage: () => true,
      appCheckWaiting: () => checkRuns(),
      joinPathAtStart: async () => null,
      Platform: { OS: 'android' },
    };
    const make = new Function(...Object.keys(parts), `${code}\nreturn { keepPlayCode, startStep, startSheets, workoutChanged };`) as (...a: unknown[]) => App;
    return make(...Object.values(parts));
  };
  /** The terms page closes by "Continue" or by going back (terms-changed.tsx calls this with the pages of the app). */
  const closeTerms = (pages: string[], why: 'continue' | 'back'): void =>
    closeTermsSheet(
      {
        canDismiss: () => pages.length > 1,
        dismiss: (n = 1) => pages.splice(pages.length - n, n).forEach(() => termsSheetShown(false)),
        replace: () => undefined,
      },
      topSheetCopies(pages),
      why,
    );

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    pushed = [];
    workout = false;
    pathNow = '/workout';
    checkRuns = async () => false;
  });

  it('an update brings new terms and a gym code from Google Play: the terms page stays, and after "Continue" the page of the other gym opens one time', async () => {
    const app = boot(undefined, { gym: 'OTHER1' });
    const pages = ['(tabs)', 'terms-changed'];
    termsPageOpening();
    termsSheetShown(true);
    expect(await app.keepPlayCode('RAMS01', 'fresh', false)).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pushed).toEqual([]);
    expect(pages).toEqual(['(tabs)', 'terms-changed']);
    expect(peekPendingInvite()).toBe('RAMS01');
    closeTerms(pages, 'continue');
    await vi.advanceTimersByTimeAsync(5000);
    expect(pages).toEqual(['(tabs)']);
    expect(pushed).toEqual(['/j/RAMS01']);
    expect(peekPendingInvite()).toBeNull();
    // For a member of another gym this page is the switch.
    expect(inviteStanding({ joinCode: 'OTHER1' }, 'RAMS01')).toBe('other');
  });

  it('the app is closed on the terms page: the next start shows the terms page, and the gym page is there after it', async () => {
    boot();
    termsPageCount(1);
    expect(redirectSystemPath({ path: 'https://app.mettleup.fit/j/RAMS01', initial: false })).toBe('');
    expect(await pendingSaved()).toBe(true);
    // The app is closed: only the phone's storage is left.
    vi.resetModules();
    const again: Mods = { first: await import('@/shop/termsFirst'), links: await import('@/shop/pendingInvite') };
    expect(again.links.peekPendingInvite()).toBeNull();
    const app = boot(again);
    again.first.termsPageOpening();
    again.first.termsPageCount(1);
    app.startStep();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pushed).toEqual([]);
    expect(kept.get(links.PENDING_LINK_STORAGE_KEY) ?? '').toContain('RAMS01');
    again.first.termsPageCount(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual(['/j/RAMS01']);
    expect(await again.links.pendingSaved()).toBe(true);
    expect(kept.has(links.PENDING_LINK_STORAGE_KEY)).toBe(false);
  });

  describe('a gym link starts the app', () => {
    let pages: string[] = [];
    /** Everything that a start runs, in the order of app/_layout.tsx, for a member of a gym who opens a gym link. */
    const startOnLink = async (): Promise<void> => {
      launch.record = 'mettleup://j/RAMS01';
      expect(redirectSystemPath({ path: 'mettleup://j/RAMS01', initial: true })).toBe('mettleup://j/RAMS01');
      pathNow = '/j/RAMS01';
      const app = boot(undefined, { onLink: true });
      const checked = new Promise<void>((done) => (termsChecked = done));
      app.startSheets();
      app.startStep();
      await checked;
      await vi.advanceTimersByTimeAsync(5000);
    };
    beforeEach(async () => {
      // Loaded first, so that the start code meets no slow first load under the made-up clock.
      await Promise.all([import('expo-router'), import('@/cloud/copySync'), import('@/cloud/accountMeta'), import('@/cloud/under18Ask'), import('@/cloud/under18Run')]);
      tick.resetTermsCheckForTests();
      app0.meta.clear();
      useGymShop.setState({ link: { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: 'Other Gym', joinCode: 'OTHER1', name: 'Asha' } as never });
      pages = ['j/[code]'];
      app0.push = (to) => {
        pages.push(to.slice(1));
        // The terms page says that it is on the screen (terms-changed.tsx, its first effect).
        if (to === '/terms-changed') termsSheetShown(true);
      };
    });
    afterEach(() => {
      tick.resetTermsCheckForTests();
      app0.meta.clear();
      app0.push = () => undefined;
      useGymShop.setState({ link: null });
    });

    it.each(['continue', 'back'] as const)('with new terms to read: the start code opens the terms page over the join page, and after "%s" the join page is there', async (why) => {
      // She agreed to older terms.
      app0.meta.set(AGREED_KEY, agreementRecord(1, '2025-01-01'));
      await startOnLink();
      expect(pages).toEqual(['j/[code]', 'terms-changed']);
      expect(termsPageUp()).toBe(true);
      closeTerms(pages, why);
      await vi.advanceTimersByTimeAsync(5000);
      expect(pages).toEqual(['j/[code]']);
      expect(termsPageUp()).toBe(false);
      // No second join page, and nothing takes this one away.
      expect(pushed).toEqual([]);
    });

    it('never: she agreed to these terms already, so only the join page is there', async () => {
      app0.meta.set(AGREED_KEY, agreementRecord(Date.now()));
      await startOnLink();
      expect(pages).toEqual(['j/[code]']);
      expect(pushed).toEqual([]);
    });
  });

  it('a verify page that waited: it opens after the terms page, one time, also when the terms page comes up during the look', async () => {
    checkRuns = async () => true;
    termsPageCount(1);
    boot().startStep();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pushed).toEqual([]);
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual(['/verify-gym']);

    pushed = [];
    let answer = (_yes: boolean): void => undefined;
    checkRuns = () => new Promise<boolean>((r) => (answer = r));
    boot().startStep();
    await vi.advanceTimersByTimeAsync(0);
    termsPageCount(1);
    answer(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual([]);
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual(['/verify-gym']);
  });

  it('negative: with no message on its way, no verify page opens after the terms page', async () => {
    termsPageCount(1);
    boot().startStep();
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual([]);
  });

  it('a gym code from Google Play waits for the terms page and a workout is open: nothing opens until the workout ends', async () => {
    workout = true;
    const app = boot();
    termsPageCount(1);
    expect(await app.keepPlayCode('RAMS01', 'fresh', false)).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    termsPageCount(0);
    await vi.advanceTimersByTimeAsync(60_000);
    app.workoutChanged();
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual([]);
    expect(peekPendingInvite()).toBe('RAMS01');
    workout = false;
    app.workoutChanged();
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual(['/j/RAMS01']);
    app.workoutChanged();
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toHaveLength(1);
  });
});

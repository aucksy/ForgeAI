/**
 * 12 Nov 2026, UAT UK5 (default-profile run 43106098012): the app-icon shortcut "Log body weight"
 * made a new app screen, and React Native answered "the link the app was opened with" from the OLD
 * screen (the replayed Start link), so the member saw "Start Push Day A?" instead of Measures.
 * expo-linking's record of this launch's own link now wins.
 *
 * R-1342 (TF-213): the same could still happen when the new page asked before expo-linking had written its record. On
 * Android MainActivity now writes the record before the page starts, a link or none, and nothing clears it; on iPhone it
 * is cleared after every link, as before.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// expo-linking's native record of the launch link. Android: MainActivity writes it for each new screen.
const record: { url: string | null } = { url: null };
vi.mock('expo-linking', () => ({
  getLinkingURL: () => record.url,
  clearInitialURL: () => {
    record.url = null;
  },
}));
const os = vi.hoisted(() => ({ iphone: false }));
vi.mock('@/lib/onIphone', () => ({ onIphone: () => os.iphone }));

import { redirectSystemPath } from '@/app/+native-intent';
import { FIRST_PAGE, launchLinkPath, linkForLog } from '@/lib/launchLink';
import { peekPendingInvite } from '@/shop/pendingInvite';
import { resetTermsFirst, termsPageCount, termsPageUp } from '@/shop/termsFirst';

const STALE_START = 'forgeai://workout/start?routine=seed-push-a&t=spent-key';
const WEIGHT = 'forgeai://measures?kind=bodyweight';
const ROOT = 'mettleup:///';

/** Android makes a new app screen: MainActivity writes its link, or none, before the page can ask. */
const newScreen = (url: string | null): void => {
  record.url = url;
};
/** A link comes to the running app: expo-linking writes only a link. */
const toRunningApp = (url: string | null): void => {
  if (url) record.url = url;
};

beforeEach(() => {
  record.url = null;
  os.iphone = false;
});

describe('launchLinkPath (pure)', () => {
  it('UK5: the launch record beats the old screen\'s link React Native returned', () => {
    expect(launchLinkPath({ path: STALE_START, launchRecord: WEIGHT, ownRecord: false })).toBe(WEIGHT);
  });
  it('UK2 variant: React Native timed out (the first page), the record still opens the link', () => {
    expect(launchLinkPath({ path: ROOT, launchRecord: 'forgeai://workout/start', ownRecord: false })).toBe('forgeai://workout/start');
  });
  it('no record: React Native\'s answer stands', () => {
    expect(launchLinkPath({ path: WEIGHT, launchRecord: null, ownRecord: false })).toBe(WEIGHT);
    expect(launchLinkPath({ path: ROOT, launchRecord: undefined, ownRecord: false })).toBe(ROOT);
    expect(launchLinkPath({ path: ROOT, launchRecord: '   ', ownRecord: false })).toBe(ROOT);
  });
  it('a record that is not a link is ignored', () => {
    expect(launchLinkPath({ path: WEIGHT, launchRecord: 'not a link', ownRecord: false })).toBe(WEIGHT);
  });
  it('Android: a new screen with an empty record opens the first page, whatever React Native answers', () => {
    expect(launchLinkPath({ path: STALE_START, launchRecord: null, ownRecord: true })).toBe(FIRST_PAGE);
    expect(launchLinkPath({ path: STALE_START, launchRecord: '   ', ownRecord: true })).toBe('/');
    // The record is this screen's own link, so a raw space in it changes nothing.
    expect(launchLinkPath({ path: STALE_START, launchRecord: 'mettleup://x?name=My plan', ownRecord: true })).toBe('mettleup://x?name=My plan');
    expect(launchLinkPath({ path: STALE_START, launchRecord: WEIGHT, ownRecord: true })).toBe(WEIGHT);
  });
  it('the log never carries a Start link\'s key', () => {
    expect(linkForLog(STALE_START)).toBe('forgeai://workout/start');
    expect(linkForLog(null)).toBe('(none)');
  });
});

describe('+native-intent redirectSystemPath on Android: each new screen opens its own link', () => {
  it('a new screen made by the "Log body weight" shortcut opens Measures, not the old Start link', () => {
    // 1. The replayed Start link made the previous screen.
    newScreen(STALE_START);
    expect(redirectSystemPath({ path: STALE_START, initial: true })).toBe(STALE_START);
    // 2. The shortcut makes a new screen; React Native, still pointing at the old screen, answers with the old link.
    newScreen(WEIGHT);
    expect(redirectSystemPath({ path: STALE_START, initial: true })).toBe(WEIGHT);
  });

  it('a later launch without a link never reopens a link already handled', () => {
    newScreen(WEIGHT);
    redirectSystemPath({ path: WEIGHT, initial: true });
    newScreen(null);
    expect(redirectSystemPath({ path: ROOT, initial: true })).toBe(FIRST_PAGE);
  });

  it('a link to the running app is opened as given, and a later new screen does not reopen it', () => {
    toRunningApp('forgeai://profile');
    expect(redirectSystemPath({ path: 'forgeai://profile', initial: false })).toBe('forgeai://profile');
    newScreen(null);
    expect(redirectSystemPath({ path: ROOT, initial: true })).toBe(FIRST_PAGE);
  });

  it('the older link is handled late: the new screen opens the newer link', () => {
    toRunningApp(STALE_START);
    newScreen(WEIGHT);
    expect(redirectSystemPath({ path: STALE_START, initial: false })).toBe(STALE_START);
    expect(redirectSystemPath({ path: STALE_START, initial: true })).toBe(WEIGHT);
  });

  it('the router asks two times: both answers are the link of this screen', () => {
    newScreen(WEIGHT);
    expect(redirectSystemPath({ path: STALE_START, initial: true })).toBe(WEIGHT);
    expect(redirectSystemPath({ path: STALE_START, initial: true })).toBe(WEIGHT);
  });

  it('two quick taps on one shortcut: each screen opens its page', () => {
    newScreen(WEIGHT);
    newScreen(WEIGHT);
    expect(redirectSystemPath({ path: STALE_START, initial: true })).toBe(WEIGHT);
    expect(redirectSystemPath({ path: STALE_START, initial: true })).toBe(WEIGHT);
  });

  it('a new screen with no link opens the first page, also when React Native still answers with the older link', () => {
    newScreen(null);
    expect(redirectSystemPath({ path: STALE_START, initial: true })).toBe('/');
  });
});

describe('+native-intent redirectSystemPath on iPhone: as before', () => {
  beforeEach(() => {
    os.iphone = true;
  });

  it('the record of this launch wins, and it is cleared', () => {
    record.url = STALE_START;
    expect(redirectSystemPath({ path: STALE_START, initial: true })).toBe(STALE_START);
    expect(record.url).toBeNull();
    record.url = WEIGHT;
    expect(redirectSystemPath({ path: STALE_START, initial: true })).toBe(WEIGHT);
    expect(record.url).toBeNull();
  });

  it('a later launch without a link never reopens a link already handled', () => {
    record.url = WEIGHT;
    redirectSystemPath({ path: WEIGHT, initial: true });
    expect(record.url).toBeNull();
    expect(redirectSystemPath({ path: ROOT, initial: true })).toBe(ROOT);
  });

  it('a link to the running app is opened as given and clears the record', () => {
    record.url = 'forgeai://profile';
    expect(redirectSystemPath({ path: 'forgeai://profile', initial: false })).toBe('forgeai://profile');
    expect(record.url).toBeNull();
    expect(redirectSystemPath({ path: ROOT, initial: true })).toBe(ROOT);
  });

  it('an empty record: the answer of React Native stands', () => {
    expect(redirectSystemPath({ path: WEIGHT, initial: true })).toBe(WEIGHT);
  });
});

describe('the start code of Android', () => {
  it('[source-text check] MainActivity writes the link of this screen before Expo starts the page', () => {
    const kt = readFileSync(join(__dirname, '../../android/app/src/main/java/com/forgeai/app/MainActivity.kt'), 'utf8');
    const line = 'ExpoLinkingModule.initialURL = intent?.data';
    expect(kt).toContain('import expo.modules.linking.ExpoLinkingModule');
    expect(kt.split(line)).toHaveLength(2);
    expect(kt.split('super.onCreate(null)')).toHaveLength(2);
    expect(kt.indexOf(line)).toBeLessThan(kt.indexOf('super.onCreate(null)'));
  });
});

describe('R-1140: an app icon shortcut while "We\'ve updated our terms" is open', () => {
  it('it opens as always, in the running app and on a new screen, and nothing waits', () => {
    termsPageCount(1);
    try {
      expect(termsPageUp()).toBe(true);
      for (const url of [WEIGHT, 'forgeai://workout/start']) {
        toRunningApp(url);
        expect(redirectSystemPath({ path: url, initial: false })).toBe(url);
        newScreen(url);
        expect(redirectSystemPath({ path: STALE_START, initial: true })).toBe(url);
      }
      expect(peekPendingInvite()).toBeNull();
      expect(termsPageUp()).toBe(true);
    } finally {
      termsPageCount(0);
      resetTermsFirst();
    }
  });
});

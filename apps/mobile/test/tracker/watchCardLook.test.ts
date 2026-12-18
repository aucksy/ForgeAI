/**
 * F446 (R-1099) "design B, short" (owner yes 18 Dec 2026 19:53 IST, design X4/X5): both watch offers (the first
 * workout start, the Workout tab) draw ONE card, WatchOfferCard: no title and no body line, the watch picture, then
 * "Install MettleUp on your watch" and "Not now"; after a tap, whatever the result, the result line and "Got it". The
 * footer is a pure view-model (watchOfferView); the wiring is read as text (no renderer under Node). The QA stand-in
 * 'watchCard' answers for Wear OS only in a build that carries it.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/tracker/services/restCard', () => ({
  nativeWatchAppState: vi.fn(async () => null),
  nativeInstallOnWatch: vi.fn(async () => 'failed'),
}));

import { usesBannedWord } from '@/lib/words';
import { applyQaWatch, applyQaWatchLink, hasWatchCardStandIn, qaWatchFromParam, qaWatchFromUrl, qaWatchState } from '@/tracker/services/qaWatch';
import {
  installNote,
  readWatchState,
  readWatchStateQuick,
  WATCH_PICTURE,
  WATCH_WORDS,
  watchOfferView,
  type InstallResult,
} from '@/tracker/services/watchInstall';

const read = (p: string) => readFileSync(resolve(__dirname, '../../src', p), 'utf8');
const QA = { qaStandIns: ['gymTalk', 'watchCard'] };
const STORE = { qaStandIns: ['gymTalk'] };

afterEach(() => {
  applyQaWatch(null, QA);
});

describe('(a) both cards draw WatchOfferCard: no title, no body line, Install and Not now', () => {
  it('the start card and the Workout tab card render the one shared card', () => {
    for (const f of ['tracker/components/WatchStartCard.tsx', 'components/WatchInstallCard.tsx']) {
      const src = read(f);
      expect(src, f).toContain("import { WatchOfferCard } from '@/components/WatchOfferCard';");
      expect(src, f).toContain('<WatchOfferCard busy={busy} note={note} onInstall={install} onClose={close} />');
      expect(src, f).not.toMatch(/accessibilityRole="header"|WATCH_WORDS\.(cardTitle|cardBody|startTitle|startBody)/);
    }
  });

  it('the card itself has no title and no body line', () => {
    const src = read('components/WatchOfferCard.tsx');
    expect(src).not.toMatch(/accessibilityRole="header"|cardTitle|cardBody/);
  });

  it('before a tap: "Install MettleUp on your watch" and "Not now"; while busy the button says it is opening', () => {
    expect(WATCH_WORDS.installFull).toBe('Install MettleUp on your watch');
    expect(watchOfferView(false, null)).toEqual({ install: 'Install MettleUp on your watch', note: null, close: 'Not now' });
    expect(watchOfferView(true, null)).toEqual({ install: 'Opening on your watch…', note: null, close: 'Not now' });
  });

  it('the old start card words are gone; Settings keeps its row title', () => {
    const words = WATCH_WORDS as Record<string, string>;
    expect(words.startTitle).toBeUndefined();
    expect(words.startBody).toBeUndefined();
    expect(words.cardBody).toBeUndefined();
    expect(WATCH_WORDS.cardTitle).toBe('MettleUp works on your watch too');
    expect(read('app/settings/watch.tsx')).toContain('WATCH_WORDS.cardTitle');
  });

  it('the install button is a full-width accent pill on one line; Not now is a text button; both 48 dp tall', () => {
    const src = read('components/WatchOfferCard.tsx');
    expect(src).toContain('testID="watch-offer-install"');
    expect(src).toContain('testID="watch-offer-close"');
    expect(src).toMatch(/minHeight: 48, borderRadius: radius\.pill, backgroundColor: color\.accent/);
    expect(src).toMatch(/<Text numberOfLines=\{1\} style=\{\{ fontFamily: type\.bodyBold, fontSize: type\.size\.sub, color: color\.onAccent \}\}>/);
  });
});

describe('(b) after a tap on Install, every result shows its line and "Got it", never the Install button', () => {
  const lines: Record<InstallResult, string> = {
    opened: WATCH_WORDS.opened,
    installed: WATCH_WORDS.already,
    none: WATCH_WORDS.noWatch,
    failed: WATCH_WORDS.fallback,
    unknown: WATCH_WORDS.fallback,
  };
  it.each(Object.keys(lines) as InstallResult[])('%s', (r) => {
    const v = watchOfferView(false, installNote(r));
    expect(v.note).toBe(lines[r]);
    expect(v.close).toBe('Got it');
    expect(v.install).toBeNull();
  });

  it('the result line is read out when it comes (live region) and the Install button is replaced', () => {
    const src = read('components/WatchOfferCard.tsx');
    expect(src).toMatch(/view\.install != null \? \([\s\S]*watch-offer-install[\s\S]*\) : \([\s\S]*accessibilityLiveRegion="polite"[\s\S]*\{view\.note\}/);
  });
});

describe('(c) "Got it" and "Not now" close the card at once and for good', () => {
  it('one close button, always drawn, says Not now before a tap and Got it after', () => {
    const src = read('components/WatchOfferCard.tsx');
    expect(src.match(/onPress=\{onClose\}/g)).toHaveLength(1);
    expect(src).toContain('{view.close}');
  });

  it('the Workout tab card marks itself done on close (Not now and Got it)', () => {
    const src = read('components/WatchInstallCard.tsx');
    expect(src).toMatch(/const close = \(\) => \{\s*setNote\(null\);\s*setStored\('done'\);\s*onDone\?\.\(\);\s*markWatchCardDone\(\)/);
  });

  it('the start card hides on close; its mark was stored when it first showed', () => {
    const src = read('tracker/components/WatchStartCard.tsx');
    expect(src).toContain('const close = () => setShows(false);');
    expect(src.indexOf('setShows(true)')).toBeLessThan(src.indexOf('markStartCardDone()'));
  });
});

describe('(d) the hero row is one picture for a screen reader', () => {
  it('its label says what the watch does', () => {
    expect(WATCH_WORDS.pictureLabel).toBe('MettleUp on your watch: rest timer, next set and heart rate');
    const src = read('components/WatchOfferCard.tsx');
    expect(src).toMatch(/accessible\s+accessibilityRole="image"\s+accessibilityLabel=\{WATCH_WORDS\.pictureLabel\}/);
  });

  it('the X4 measures: hero 128, watch 118, chips 80 wide 10 from the edge, the picture words', () => {
    const src = read('components/WatchOfferCard.tsx');
    expect(src).toContain('const HERO_HEIGHT = 128;');
    expect(src).toContain('const WATCH_HEIGHT = 118;');
    expect(src).toContain('const CHIP_WIDTH = 80;');
    expect(src).toContain('const CHIP_EDGE = 10;');
    expect(src).toContain('<WatchPicture height={WATCH_HEIGHT} face="rest" moving={!reduced} />');
    expect(WATCH_PICTURE).toMatchObject({ nextLabel: 'NEXT SET', next: '60 × 9', heartLabel: 'HEART', heart: '132' });
  });

  it('the ring and the heart stand still when the phone asks for less movement', () => {
    const card = read('components/WatchOfferCard.tsx');
    expect(card).toContain('const reduced = useReduceMotion();');
    expect(card).toContain('<Heart moving={!reduced} />');
    const pic = read('components/WatchPicture.tsx');
    expect(pic).toMatch(/if \(!moving\) \{\s*cancelAnimation\(hidden\);/);
  });
});

describe('(e) every watch line a member reads is free of banned words', () => {
  it('WATCH_WORDS and the picture words', () => {
    const lines = [...Object.values(WATCH_WORDS), ...Object.values(WATCH_PICTURE)];
    for (const l of lines) expect(usesBannedWord(l), l).toBe(false);
  });
});

describe('(f) the QA stand-in (X5) does nothing without watchCard', () => {
  it('reads the link', () => {
    expect(qaWatchFromUrl('mettleup://qa-watch?watch=missing')).toBe('missing');
    expect(qaWatchFromUrl('mettleup:///qa-watch/?watch=installed')).toBe('installed');
    expect(qaWatchFromUrl('mettleup://qa-watch?watch=none')).toBe('none');
    expect(qaWatchFromUrl('mettleup://qa-watch')).toBeNull();
    expect(qaWatchFromUrl('mettleup://qa-intro?watch=missing')).toBeUndefined();
    expect(qaWatchFromUrl(null)).toBeUndefined();
    expect(qaWatchFromParam('junk')).toBeNull();
  });

  it('a store build ignores the link: Wear OS answers as always', async () => {
    expect(hasWatchCardStandIn(STORE)).toBe(false);
    expect(hasWatchCardStandIn(undefined)).toBe(false);
    expect(applyQaWatchLink('mettleup://qa-watch?watch=missing', STORE)).toBe(false);
    expect(qaWatchState()).toBeNull();
    await expect(readWatchState()).resolves.toBe('unknown');
  });

  it('a QA build stands in for Wear OS in both reads, and takes it back', async () => {
    expect(applyQaWatchLink('mettleup://qa-watch?watch=missing', QA)).toBe(true);
    expect(qaWatchState()).toBe('missing');
    await expect(readWatchState()).resolves.toBe('missing');
    await expect(readWatchStateQuick(10)).resolves.toBe('missing');
    expect(applyQaWatchLink('mettleup://qa-watch?watch=none', QA)).toBe(true);
    await expect(readWatchState()).resolves.toBe('none');
    expect(applyQaWatchLink('mettleup://qa-watch', QA)).toBe(true);
    expect(qaWatchState()).toBeNull();
    await expect(readWatchState()).resolves.toBe('unknown');
  });

  it('works after setup too: a route reads it, as the other qa links', () => {
    const src = read('app/qa-watch.tsx');
    expect(src).toContain('applyQaWatch(qaWatchFromParam(watch), Constants.expoConfig?.extra);');
  });
});

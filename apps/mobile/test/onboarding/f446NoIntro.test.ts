/**
 * F446 (R-1099, owner 18 Dec 2026, design X1-X3): no watch welcome screen. The welcome shows at once at first open,
 * with no "We found your watch" screen and no wait for Wear OS; the intro's files, its QA link and its picture tour (old words on purpose)
 * are gone, and the watch drawing lives on in components/WatchPicture.tsx for the watch cards. Read as text.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { WATCH_PICTURE } from '@/tracker/services/watchInstall';

const SRC = resolve(__dirname, '../../src');
const ROOT = resolve(__dirname, '../../../..');
const read = (p: string) => readFileSync(resolve(SRC, p), 'utf8');
const readRoot = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');

describe('F446 the welcome shows at once (no watch screen before it)', () => {
  it('the root layout draws the welcome with no intro gate', () => {
    const src = read('app/_layout.tsx');
    expect(src).toContain('<WelcomeScreen />');
    expect(src).not.toMatch(/IntroGate|IntroSlides|introSlides/);
  });

  it('the intro files are gone', () => {
    for (const f of ['onboarding/components/IntroSlides.tsx', 'onboarding/introSlides.ts', 'onboarding/qaIntro.ts']) { // old words on purpose
      expect(existsSync(resolve(SRC, f)), f).toBe(false);
    }
  });

  it('the welcome reads no qa-intro link; it reads the qa-watch link (the watch cards stand-in)', () => {
    const src = read('app/_layout.tsx');
    expect(src).not.toMatch(/qa-intro|qaIntro|applyQaIntroLink/);
    expect(src).toContain('if (applyQaWatchLink(url, Constants.expoConfig?.extra)) return;');
  });
});

describe('F446 QA and CI lists (fix the family)', () => {
  it("the QA build's stand-ins have 'watchCard' and no 'watchIntro'", () => {
    const yml = readRoot('.github/workflows/qa-device.yml');
    const list = /\['qaStandIns'\] = \[([^\]]*)\]/.exec(yml)?.[1] ?? '';
    expect(list).toContain("'watchCard'");
    expect(list).not.toContain('watchIntro');
    expect(yml).not.toMatch(/watchIntro|qa-intro/);
  });

  it('the picture tour of the old first-launch screens is gone from the flows, the runner and the whole-run list', () => {
    expect(existsSync(resolve(ROOT, 'apps/mobile/qa/tour-first-run.yaml'))).toBe(false);
    expect(readRoot('apps/mobile/qa/run-device-qa.sh')).not.toMatch(/\butour\b|UTOUR|tour-first-run/);
    expect(readRoot('scripts/ci/whole-run-allowlist.json')).not.toContain('tour-first-run.yaml');
  });

  it('the backup list no longer names the intro seen mark', () => {
    expect(read('backup/backupCoverage.ts')).not.toContain('intro_seen');
  });
});

describe('F446 the watch drawing moved (design X3)', () => {
  it('WatchPicture draws the rest face: "REST" above "1:24"', () => {
    expect(WATCH_PICTURE.time).toBe('1:24');
    expect(WATCH_PICTURE.rest).toBe('REST');
    const src = read('components/WatchPicture.tsx');
    expect(src).toContain('export function WatchPicture({ height, face, moving = false }: WatchPictureProps)');
    expect(src).toContain('const k = height / 300;');
    expect(src.indexOf('{WATCH_PICTURE.rest}')).toBeGreaterThan(-1);
    expect(src.indexOf('{WATCH_PICTURE.rest}')).toBeLessThan(src.indexOf('{WATCH_PICTURE.time}'));
  });

  it("keeps the intro's chips and other face words out (only the intro used them)", () => {
    const src = read('components/WatchPicture.tsx');
    expect(src).not.toMatch(/chips|WATCH_ART|Next: 60 kg/);
  });

  it('the strap edge stays visible on the card colour (0.18, not 0.08)', () => {
    expect(read('components/WatchPicture.tsx')).toContain("WATCH_STRAP_EDGE = 'rgba(255,255,255,0.18)'");
  });

  it('the picture is hidden from screen readers (the card hero row carries the label)', () => {
    const src = read('components/WatchPicture.tsx');
    expect(src).toContain('accessibilityElementsHidden');
    expect(src).toContain('importantForAccessibility="no-hide-descendants"');
  });
});

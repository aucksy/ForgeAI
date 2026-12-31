/**
 * First MettleUp release (0.56.0): the Forged mark (branding/mettleup/BRAND.md) drawn from plain
 * paths, the M cut out in the geometry. Rendered with resvg and read back pixel by pixel, so what is
 * checked is what a phone draws: three face colours in their order, and the M showing through.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';

import {
  clipToConvex,
  HEX,
  M_CUT,
  MARK_BOX,
  MARK_FACES,
  METTLEUP_COLOURS,
  signedArea2,
  WORDMARK_BOX,
  WORDMARK_FORGE_STOPS,
  WORDMARK_METTLE_D,
  WORDMARK_STEEL_STOPS,
  WORDMARK_STEEL_ON_LIGHT_STOPS,
  WORDMARK_FORGE_ON_LIGHT_STOPS,
  WORDMARK_UP_D,
} from '@/components/brand/mettleUpMark';

const SIZE = 512;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 512 512">${MARK_FACES.map((f) => `<path d="${f.d}" fill="${f.fill}"/>`).join('')}</svg>`;
const img = new Resvg(svg, { fitTo: { mode: 'width', value: SIZE } }).render();
const px = img.pixels;
const at = (x: number, y: number) => {
  const i = (Math.round(y) * SIZE + Math.round(x)) * 4;
  return { rgb: `#${[px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`, a: px[i + 3] };
};

describe('MettleUp mark: the Forged hex', () => {
  it('the brand colours, as BRAND.md', () => {
    expect(METTLEUP_COLOURS).toEqual({ molten: '#FF8A4C', forge: '#F0662A', slag: '#C9481A' });
  });
  it('lightest on top: Molten top faces, Forge sides, Slag bottom', () => {
    expect(at(256, 110)).toEqual({ rgb: METTLEUP_COLOURS.molten, a: 255 });
    expect(at(200, 140)).toEqual({ rgb: METTLEUP_COLOURS.molten, a: 255 });
    expect(at(410, 256)).toEqual({ rgb: METTLEUP_COLOURS.forge, a: 255 });
    expect(at(100, 256)).toEqual({ rgb: METTLEUP_COLOURS.forge, a: 255 });
    expect(at(256, 420)).toEqual({ rgb: METTLEUP_COLOURS.slag, a: 255 });
    expect(at(230, 320)).toEqual({ rgb: METTLEUP_COLOURS.slag, a: 255 }); // the gap under the V stays open
  });
  it('the M is a cut: the background shows through its stems and its V', () => {
    expect(at(184, 300).a).toBe(0); // left stem
    expect(at(328, 200).a).toBe(0); // right stem, in a top face's corner
    expect(at(256, 275).a).toBe(0); // the V, where all six faces meet
    expect(at(184, 340).a).toBe(0); // left stem foot, in a bottom face
  });
  it('outside the hex: nothing', () => {
    expect(at(60, 60).a).toBe(0);
    expect(at(450, 450).a).toBe(0);
  });
  it('covers exactly the hex minus the M (no face paints over the cut, none leaves a gap)', () => {
    let alpha = 0;
    for (let i = 3; i < px.length; i += 4) alpha += px[i];
    const expected = Math.abs(signedArea2(HEX)) / 2 - Math.abs(signedArea2(M_CUT)) / 2;
    expect(Math.abs(alpha / 255 - expected) / expected).toBeLessThan(0.005);
  });
  it('the clip keeps only what is inside the convex shape', () => {
    const square = [[0, 0], [10, 0], [10, 10], [0, 10]] as const;
    const part = clipToConvex([[5, 5], [15, 5], [15, 15], [5, 15]], square);
    expect(Math.abs(signedArea2(part)) / 2).toBeCloseTo(25);
  });
  it('the hex fills its box top to bottom (the old mark\'s square, same size on screen)', () => {
    const ys = HEX.map((p) => p[1]);
    expect(Math.min(...ys)).toBe(MARK_BOX.y);
    expect(Math.max(...ys)).toBe(MARK_BOX.y + MARK_BOX.size);
  });
  it('same geometry as the brand files (branding/mettleup/web/mark.svg)', () => {
    const brand = readFileSync(join(__dirname, '..', '..', '..', '..', 'branding', 'mettleup', 'web', 'mark.svg'), 'utf8');
    expect(brand).toContain('M256 52 432.67 154 432.67 358 256 460 79.33 358 79.33 154Z');
    expect(brand).toContain(`M${M_CUT.map((p) => p.join(' ')).join(' ')}Z`);
  });
});

describe('the welcome screen shows MettleUp, not the frozen FORGEAI Logo', () => {
  const src = (p: string) => readFileSync(join(__dirname, '..', '..', 'src', ...p.split('/')), 'utf8');
  it('no screen imports the old Logo any more', () => {
    expect(src('onboarding/components/WelcomeScreen.tsx')).not.toMatch(/components\/ui\/Logo/);
    expect(src('onboarding/components/WelcomeScreen.tsx')).toContain('<MettleUpLogo height={26} />');
  });
  it('the lockup is read out as MettleUp; the name has the splash shine at every size, never flat (9 Nov 2026)', () => {
    const logo = src('components/brand/MettleUpLogo.tsx');
    expect(logo).toContain('accessibilityLabel="MettleUp"');
    // Light mode (9 Nov 2026): on a light page the name takes the generator's on-light stops.
    expect(logo).toContain('stops={light ? WORDMARK_STEEL_ON_LIGHT_STOPS : WORDMARK_STEEL_STOPS}');
    expect(logo).toContain('stops={light ? WORDMARK_FORGE_ON_LIGHT_STOPS : WORDMARK_FORGE_STOPS}');
    expect(logo).toContain('gradientUnits="userSpaceOnUse"');
    expect(logo).toContain('<Path d={WORDMARK_METTLE_D} fill={ink ?? `url(#${uid}s)`} />');
    expect(logo).toContain('<Path d={WORDMARK_UP_D} fill={ink ?? `url(#${uid}f)`} />');
    // Its own gradient ids per lockup, so two logos on one screen never clash.
    expect(logo).toContain('useId()');
    expect(logo).not.toContain('METTLEUP_COLOURS.forge');
  });
});

describe('R-259: the "steel plate" name (branding/mettleup/_src/steel_wordmark.py)', () => {
  const word = `<svg xmlns="http://www.w3.org/2000/svg" width="675" height="100" viewBox="0 0 675 100"><path d="${WORDMARK_METTLE_D}" fill="#FFFFFF"/><path d="${WORDMARK_UP_D}" fill="#FFFFFF"/></svg>`;
  const w = new Resvg(word, { fitTo: { mode: 'width', value: 675 } }).render().pixels;
  const alpha = (x: number, y: number) => w[(y * 675 + x) * 4 + 3];
  it("the shine stops are the generator's STEEL_FILL / FORGE_FILL (the splash screen's)", () => {
    const py = readFileSync(join(__dirname, '..', '..', '..', '..', 'branding', 'mettleup', '_src', 'steel_wordmark.py'), 'utf8');
    const list = (name: string) => {
      const line = py.split(/\r?\n/).find((l) => l.startsWith(`${name} = [`)) ?? '';
      return [...line.matchAll(/\(([0-9.]+), '(#[0-9A-F]{6})'\)/g)].map((m) => ({ offset: Number(m[1]), color: m[2] }));
    };
    expect(list('STEEL_FILL')).toEqual(WORDMARK_STEEL_STOPS);
    expect(list('FORGE_FILL')).toEqual(WORDMARK_FORGE_STOPS);
    expect(list('STEEL_ON_LIGHT')).toEqual(WORDMARK_STEEL_ON_LIGHT_STOPS);
    expect(list('FORGE_ON_LIGHT')).toEqual(WORDMARK_FORGE_ON_LIGHT_STOPS);
    expect(WORDMARK_STEEL_STOPS).toHaveLength(5);
    expect(WORDMARK_STEEL_STOPS[2]).toEqual({ offset: 0.5, color: '#7A818C' });
  });
  it('straight strokes only: no curves in either path', () => {
    for (const d of [WORDMARK_METTLE_D, WORDMARK_UP_D]) expect(d).toMatch(/^[MLZ0-9 .]+$/);
  });
  it('fills its box: cap height 100, M at the left edge, P at the right edge', () => {
    expect(WORDMARK_BOX).toEqual({ x: 0, y: 0, w: 675, h: 100 });
    expect(alpha(4, 50)).toBe(255);
    expect(alpha(670, 30)).toBe(255);
  });
  it("the P's bowl is open (the hole cuts through) and its stem is solid", () => {
    expect(alpha(637, 30)).toBe(0);
    expect(alpha(610, 80)).toBe(255);
  });
});

describe('R-256 / R-259: the logo sits top-right on Workout, Progress and Gym, not Profile', () => {
  const src = (p: string) => readFileSync(join(__dirname, '..', '..', 'src', ...p.split('/')), 'utf8');
  it('the 3 tabs pass the BrandCorner as the right side of the page header', () => {
    // R-721: the PLUS pill sits under the logo on this tab only, so the BrandCorner may carry it as a child.
    expect(src('app/(tabs)/workout.tsx')).toMatch(/<Screen title="Workout" right=\{<BrandCorner( \/>\}>|>\{planLabel \? <PlanLabel \/> : null\}<\/BrandCorner>\}>)/);
    // F199 (R-403): the Progress tab is gone (its route only redirects to Profile, which has no corner logo).
    expect(src('app/(tabs)/progress.tsx')).toContain('<Redirect href="/profile" />');
    const gym = src('shop/ShopScreen.tsx');
    // R-264: only the no-gym screen. A joined gym's corner is the bell and bag; loading shows none (no flash).
    expect(gym.match(/<BrandCorner/g)?.length).toBe(1);
  });
  it('Profile has no corner logo', () => {
    expect(src('app/(tabs)/profile.tsx')).not.toContain('BrandCorner');
  });
});

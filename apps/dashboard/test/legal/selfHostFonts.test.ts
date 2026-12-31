// R-631 D2 (owner: "Yes to all your views", 27 Nov 2026): the websites and the admin app serve their letters
// (fonts) from our own site, so no visitor's page load reaches Google. The build fetches the same font files once
// (apps/dashboard/scripts/selfHostFonts.mjs); visitors get them from /assets/fonts/.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  FONT_CSS_URL,
  KEEP_SUBSETS,
  WAITS,
  fontFileName,
  localCss,
  pickFaces,
  selfHostFonts,
  type FontFetch,
} from '../../scripts/selfHostFonts.mjs';
import { readRepoFile } from './dataFlowsScan';

const face = (family: string, weight: number, subset: string, file: string) =>
  `/* ${subset} */\n@font-face {\n  font-family: '${family}';\n  font-style: normal;\n  font-weight: ${weight};\n  font-display: swap;\n  src: url(https://fonts.gstatic.com/s/${family.toLowerCase()}/v20/${file}.woff2) format('woff2');\n  unicode-range: U+0000-00FF;\n}\n`;

const SAMPLE = [
  face('Hind', 400, 'devanagari', 'hindDeva1'),
  face('Hind', 400, 'latin-ext', 'hindExt1'),
  face('Hind', 400, 'latin', 'hindLat1'),
  face('Manrope', 400, 'cyrillic', 'manCyr'),
  face('Manrope', 400, 'greek', 'manGreek'),
  face('Manrope', 400, 'vietnamese', 'manViet'),
  face('Manrope', 400, 'latin', 'manLat'),
  face('Manrope', 700, 'latin', 'manLat'), // a variable font: one file serves every weight
].join('');

// A real woff2 file starts with the letters "wOF2".
const WOFF2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, ...new Array(2000).fill(7)]);

function fakeFetch(css = SAMPLE, font: Uint8Array = WOFF2) {
  const calls: string[] = [];
  const f = async (url: string) => {
    calls.push(url);
    if (url === FONT_CSS_URL) return { ok: true, status: 200, text: async () => css, arrayBuffer: async () => new ArrayBuffer(0) };
    return { ok: true, status: 200, text: async () => '', arrayBuffer: async () => font.slice().buffer as ArrayBuffer };
  };
  return { f, calls };
}

const dirs: string[] = [];
const tempDir = () => {
  const d = mkdtempSync(join(tmpdir(), 'fonts-'));
  dirs.push(d);
  return join(d, 'fonts');
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('R-631 D2: the build keeps a copy of the fonts, so pages never ask Google', () => {
  it('asks Google for every family and weight the pages use', () => {
    const want: Record<string, string> = {
      Manrope: '400;500;600;700;800', // admin app 400-700, websites 500-800
      Sora: '600;700;800',
      'Space+Grotesk': '500;700',
      Mukta: '500;700;800', // the websites' Hindi letters
      Teko: '500;600;700', // gym pages
      Hind: '400;500;600;700', // gym pages' Hindi letters
    };
    for (const [family, weights] of Object.entries(want)) expect(FONT_CSS_URL).toContain(`family=${family}:wght@${weights}`);
    expect(FONT_CSS_URL).toContain('display=swap');
  });

  it('keeps the Latin and Hindi letter sets only', () => {
    expect([...KEEP_SUBSETS].sort()).toEqual(['devanagari', 'latin', 'latin-ext']);
    const faces = pickFaces(SAMPLE);
    expect(faces.map((x) => x.subset)).toEqual(['devanagari', 'latin-ext', 'latin', 'latin', 'latin']);
    expect(faces.every((x) => x.url.startsWith('https://fonts.gstatic.com/s/'))).toBe(true);
  });

  it('points every font at our own site and keeps the rest of each rule', () => {
    const css = localCss(pickFaces(SAMPLE));
    expect(css).not.toMatch(/fonts\.gstatic\.com|fonts\.googleapis\.com/);
    expect(css).toContain("url(/assets/fonts/hind-v20-hindDeva1.woff2) format('woff2')");
    expect(css).toContain("font-family: 'Manrope'");
    expect(css).toContain('font-weight: 700');
    expect(css).toContain('unicode-range: U+0000-00FF');
    expect(css).not.toContain('manCyr');
  });

  it('names a file only from a Google font address with plain characters', () => {
    expect(fontFileName('https://fonts.gstatic.com/s/manrope/v20/xn7g_YHE-41.woff2')).toBe('manrope-v20-xn7g_YHE-41.woff2');
    expect(() => fontFileName('https://evil.example/s/manrope/v20/x.woff2')).toThrow();
    expect(() => fontFileName('https://fonts.gstatic.com/s/../../etc/x.woff2')).toThrow();
    expect(() => fontFileName('https://fonts.gstatic.com/s/manrope/v20/x.ttf')).toThrow();
  });

  // R-789 (2 Dec 2026): Google now also sends "/l/font?kit=...&skey=...&v=v23" addresses; the build stopped on them.
  it('names a file from the new kit address form too, and still refuses odd ones', () => {
    expect(fontFileName('https://fonts.gstatic.com/l/font?kit=xn7KYHE41ni1AdIRqAuZuw1Bx9mbZk79FI3O0Ugp5H3HH7exiUyFrlRh0Qo&skey=c397ded15edc0853&v=v23')).toBe(
      'kit-v23-xn7KYHE41ni1AdIRqAuZuw1Bx9mbZk79FI3O0Ugp5H3HH7exiUyFrlRh0Qo-c397ded15edc0853.woff2',
    );
    expect(() => fontFileName('https://evil.example/l/font?kit=abc&skey=c397&v=v23')).toThrow();
    expect(() => fontFileName('https://fonts.gstatic.com/l/font?kit=../x&skey=c397&v=v23')).toThrow();
    expect(() => fontFileName('https://fonts.gstatic.com/l/font?kit=abc&skey=c397&v=v23&x=1')).toThrow();
    const css = localCss([{ subset: 'latin', block: "@font-face { src: url(https://fonts.gstatic.com/l/font?kit=abc&skey=0f&v=v23) format('woff2'); }", url: 'https://fonts.gstatic.com/l/font?kit=abc&skey=0f&v=v23' }]);
    expect(css).toContain('/assets/fonts/kit-v23-abc-0f.woff2');
    expect(css).not.toContain('gstatic');
  });

  it('writes the style sheet and each font file once (shared files are fetched once)', async () => {
    const out = tempDir();
    const { f, calls } = fakeFetch();
    await selfHostFonts({ outDir: out, fetchImpl: f, strict: true });
    expect(readdirSync(out).sort()).toEqual(
      ['fonts.css', 'hind-v20-hindDeva1.woff2', 'hind-v20-hindExt1.woff2', 'hind-v20-hindLat1.woff2', 'manrope-v20-manLat.woff2'].sort(),
    );
    expect(calls.filter((u) => u.endsWith('manLat.woff2'))).toHaveLength(1);
    expect(readFileSync(join(out, 'fonts.css'), 'utf8')).toContain('/assets/fonts/manrope-v20-manLat.woff2');
  });

  it('reuses the copy it already has, and fetches again when told to', async () => {
    const out = tempDir();
    await selfHostFonts({ outDir: out, fetchImpl: fakeFetch().f, strict: true });
    const again = fakeFetch();
    await selfHostFonts({ outDir: out, fetchImpl: again.f, strict: true });
    expect(again.calls).toHaveLength(0);
    await selfHostFonts({ outDir: out, fetchImpl: again.f, strict: true, force: true });
    expect(again.calls.length).toBeGreaterThan(0);
  });

  it('stops a build that cannot get real font files, and leaves no half copy', async () => {
    const out = tempDir();
    await expect(selfHostFonts({ outDir: out, fetchImpl: fakeFetch(SAMPLE, new Uint8Array([1, 2, 3])).f, strict: true })).rejects.toThrow();
    expect(existsSync(join(out, 'fonts.css'))).toBe(false);
    await expect(selfHostFonts({ outDir: tempDir(), fetchImpl: fakeFetch('no fonts here').f, strict: true })).rejects.toThrow();
    const down = async () => ({ ok: false, status: 503, text: async () => '', arrayBuffer: async () => new ArrayBuffer(0) });
    const waited: number[] = [];
    const pause = async (ms: number) => void waited.push(ms);
    await expect(selfHostFonts({ outDir: tempDir(), fetchImpl: down, strict: true, pause })).rejects.toThrow('Google Fonts answered 503');
    expect(waited).toEqual(WAITS);
    // On a laptop with no internet, the dev server still starts (pages fall back to the phone's own letters).
    await expect(selfHostFonts({ outDir: tempDir(), fetchImpl: down, strict: false })).resolves.toBe(false);
  });
});

// TF-260 (24 Dec 2026, run 51476121668): one lost answer ("fetch failed") stopped a part of the test run before its first test.
describe('a download that fails for a moment is tried again', () => {
  const pause = async () => undefined;

  it('a lost answer, a 503 and a body that breaks off: the build still gets every font', async () => {
    const out = tempDir();
    const good = fakeFetch();
    const seen = new Map<string, number>();
    const shaky: FontFetch = async (url) => {
      const n = (seen.get(url) ?? 0) + 1;
      seen.set(url, n);
      if (n === 1) throw new TypeError('fetch failed');
      if (n === 2) return { ok: false, status: 503, text: async () => '', arrayBuffer: async () => new ArrayBuffer(0) };
      if (n === 3) return { ok: true, status: 200, text: async () => Promise.reject(new Error('terminated')), arrayBuffer: async () => Promise.reject(new Error('terminated')) };
      return good.f(url);
    };
    await expect(selfHostFonts({ outDir: out, fetchImpl: shaky, strict: true, pause })).resolves.toBe(true);
    expect(existsSync(join(out, 'fonts.css'))).toBe(true);
    expect([...seen.values()].every((n) => n === WAITS.length + 1)).toBe(true);
  });

  it('a clear "no" (404) is final: no second try', async () => {
    let calls = 0;
    const gone: FontFetch = async () => {
      calls += 1;
      return { ok: false, status: 404, text: async () => '', arrayBuffer: async () => new ArrayBuffer(0) };
    };
    await expect(selfHostFonts({ outDir: tempDir(), fetchImpl: gone, strict: true, pause })).rejects.toThrow('404');
    expect(calls).toBe(1);
  });
});

describe('R-631 D2: no page a visitor opens loads letters from Google', () => {
  const PAGES = [
    'apps/dashboard/index.html',
    'apps/dashboard/public/home/index.html',
    'apps/dashboard/public/member-site/index.html',
    'deploy/panel/gymPage.js',
  ];
  const POLICIES = ['apps/dashboard/public/_headers', 'deploy/panel/gymPageServe.js'];

  it('pages link our own font sheet and never Google', () => {
    for (const file of [...PAGES, ...POLICIES]) {
      const text = readRepoFile(file);
      expect(text, file).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
    }
    for (const file of PAGES) expect(readRepoFile(file), file).toContain('href="/assets/fonts/fonts.css"');
  });

  it('the security policies allow letters from our own site only', () => {
    expect(readRepoFile('apps/dashboard/public/_headers')).toMatch(/font-src 'self';/);
    expect(readRepoFile('deploy/panel/gymPageServe.js')).toContain(`"font-src 'self'"`);
  });

  // R-1202 (24 Dec 2026): nothing under /assets/ is kept for a year any more (our site answers a missing script with a page).
  // Review 29 Nov 2026: /assets/* was kept for a year, but fonts.css keeps its name while each build may write new
  // font file names (Google bumps v20 to v21). A browser holding last year's sheet would ask for files that are gone.
  it('built files and the font sheet are always re-checked; nothing is kept for a year', () => {
    const headers = readRepoFile('apps/dashboard/public/_headers').replace(/\r\n/g, '\n');
    const assets = headers.indexOf('/assets/*\n  Cache-Control: no-cache\n');
    const sheet = headers.indexOf('/assets/fonts/fonts.css\n  ! Cache-Control\n  Cache-Control: no-cache');
    expect(assets, 'built files are asked for each time').toBeGreaterThanOrEqual(0);
    expect(headers.split('\n').filter((l) => !l.startsWith('#')).join('\n')).not.toContain('immutable');
    expect(sheet, 'fonts.css: its own rule comes after the rule for all files').toBeGreaterThan(assets);
  });

  it('every build and the dev server make the copy first; git never keeps it', () => {
    const vite = readRepoFile('apps/dashboard/vite.config.ts');
    expect(vite).toContain("from './scripts/selfHostFonts.mjs'");
    expect(vite).toContain('selfHostFontsPlugin()');
    expect(readRepoFile('.gitignore')).toContain('apps/dashboard/public/assets/fonts/');
  });

  it('the privacy notice no longer names Google Fonts (English and Hindi)', () => {
    for (const file of ['docs/legal/privacy.body.html', 'docs/legal/privacy-hi.body.html']) {
      expect(readRepoFile(file), file).not.toContain('Google Fonts');
    }
  });
});

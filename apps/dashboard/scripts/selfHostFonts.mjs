// R-631 D2 (owner, 27 Nov 2026: "Yes to all your views"): the websites, gym pages and the admin app serve their
// letters (fonts) from our own site, so no visitor's page load reaches Google. This runs when the site is built
// (the Vite plugin below, in vite.config.ts): it fetches the same font files from Google once, on the build machine,
// and writes them with one style sheet to public/assets/fonts/. Vite copies that folder into dist/, and the panel
// Worker serves /assets/* straight from its static files on every host (deploy/panel/wrangler.jsonc).
// The copy is not kept in git (.gitignore); test: test/legal/selfHostFonts.test.ts.
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Every family and weight the pages use. Admin app: Manrope, Sora, Space Grotesk. Websites (home, member-site):
 *  Sora, Manrope, Mukta (Hindi). Gym pages (deploy/panel/gymPage.js): Teko, Hind (Hindi). */
export const FONT_CSS_URL =
  'https://fonts.googleapis.com/css2' +
  '?family=Manrope:wght@400;500;600;700;800' +
  '&family=Sora:wght@600;700;800' +
  '&family=Space+Grotesk:wght@500;700' +
  '&family=Mukta:wght@500;700;800' +
  '&family=Teko:wght@500;600;700' +
  '&family=Hind:wght@400;500;600;700' +
  '&display=swap';

/** English and Hindi letters. Other scripts (Cyrillic, Greek, Vietnamese) are not kept. */
export const KEEP_SUBSETS = new Set(['latin', 'latin-ext', 'devanagari']);

/** Where the copy is written, and the address pages use for it. */
export const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', 'fonts');
export const BASE = '/assets/fonts/';

// Google sends woff2 files only to a modern browser.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** Each "/* subset *\/ @font-face {...}" rule Google sent, for the subsets we keep. */
export function pickFaces(css) {
  const out = [];
  for (const m of css.matchAll(/\/\*\s*([a-z0-9-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g)) {
    const [, subset, block] = m;
    if (!KEEP_SUBSETS.has(subset)) continue;
    const url = /url\((https:\/\/fonts\.gstatic\.com\/[^)\s]+)\)/.exec(block)?.[1];
    if (url) out.push({ subset, block, url });
  }
  return out;
}

/** "https://fonts.gstatic.com/s/manrope/v20/abc.woff2" -> "manrope-v20-abc.woff2" (or the kit form below). Anything else throws. */
export function fontFileName(url) {
  const m = /^https:\/\/fonts\.gstatic\.com\/s\/([a-z0-9]+)\/(v[0-9]+)\/([A-Za-z0-9_-]+)\.woff2$/.exec(url);
  if (m) return `${m[1]}-${m[2]}-${m[3]}.woff2`;
  // R-789 (2 Dec 2026): Google now also sends "/l/font?kit=<kit>&skey=<hex>&v=v23" -> "kit-v23-<kit>-<hex>.woff2".
  const k = /^https:\/\/fonts\.gstatic\.com\/l\/font\?kit=([A-Za-z0-9_-]+)&skey=([0-9a-f]+)&v=(v[0-9]+)$/.exec(url);
  if (k) return `kit-${k[3]}-${k[1]}-${k[2]}.woff2`;
  throw new Error(`not a Google font file address: ${url}`);
}

/** The style sheet the pages link, with every font pointed at our own site. */
export function localCss(faces, base = BASE) {
  const head = '/* MettleUp: fonts served from our own site (R-631 D2). Made by scripts/selfHostFonts.mjs; do not edit. */\n';
  return head + faces.map((f) => `/* ${f.subset} */\n${f.block.replace(f.url, base + fontFileName(f.url))}\n`).join('');
}

const isWoff2 = (bytes) => bytes.length > 1000 && bytes[0] === 0x77 && bytes[1] === 0x4f && bytes[2] === 0x46 && bytes[3] === 0x32;

/**
 * Make the copy in outDir. Keeps an existing copy unless force. strict (a build): any failure throws, so a site
 * is never deployed with missing letters. Not strict (the dev server on a laptop): a failure only warns and
 * returns false; pages then show the device's own letters. A failed run leaves no half copy.
 */
export async function selfHostFonts({ outDir = OUT_DIR, fetchImpl = globalThis.fetch, strict = true, force = false } = {}) {
  if (!force && existsSync(join(outDir, 'fonts.css'))) return true;
  const work = `${outDir}.tmp-${process.pid}-${Date.now()}`;
  try {
    const res = await fetchImpl(FONT_CSS_URL, { headers: { 'user-agent': UA } });
    if (!res.ok) throw new Error(`Google Fonts answered ${res.status}`);
    const faces = pickFaces(await res.text());
    if (faces.length === 0) throw new Error('Google Fonts sent no font rules we keep');
    mkdirSync(work, { recursive: true });
    const done = new Set();
    for (const f of faces) {
      const name = fontFileName(f.url);
      if (done.has(name)) continue;
      const r = await fetchImpl(f.url, { headers: { 'user-agent': UA } });
      if (!r.ok) throw new Error(`font file ${name}: ${r.status}`);
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (!isWoff2(bytes)) throw new Error(`font file ${name} is not a woff2 font`);
      writeFileSync(join(work, name), bytes);
      done.add(name);
    }
    writeFileSync(join(work, 'fonts.css'), localCss(faces));
    rmSync(outDir, { recursive: true, force: true });
    mkdirSync(dirname(outDir), { recursive: true });
    renameSync(work, outDir);
    return true;
  } catch (e) {
    rmSync(work, { recursive: true, force: true });
    if (strict) throw new Error(`self-hosted fonts: ${e instanceof Error ? e.message : String(e)}`);
    console.warn(`[fonts] could not copy the fonts (${e instanceof Error ? e.message : String(e)}); pages use the device's letters.`);
    return false;
  }
}

/** Vite plugin: a build makes a fresh copy (strict); the dev server reuses a copy or carries on without one. */
export function selfHostFontsPlugin() {
  let build = false;
  return {
    name: 'mettleup-self-host-fonts',
    configResolved(config) {
      build = config.command === 'build';
    },
    async buildStart() {
      await selfHostFonts({ strict: build, force: build });
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await selfHostFonts({ force: true });
  console.log(`[fonts] copied to ${OUT_DIR}`);
}

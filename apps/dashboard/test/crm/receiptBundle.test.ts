/**
 * F484 (openspec/changes/receipt-link-on-whatsapp, design D8): a member's private receipt page must never load the panel:
 * not its server client, its store, its crash reports or its dictionary. This follows every import from
 * src/receipt/main.tsx, as the build does, and reads receipt.html.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SRC = resolve(ROOT, 'src');

/** Every import that stays in the built page: `import type` goes away, a dynamic import() does not. */
const IMPORTS = [
  /^import\s+(?!type\s)(?:[\w*{][^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm,
  /^export\s+(?!type\s)(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s+from\s+['"]([^'"]+)['"]/gm,
  /\bimport\(\s*['"]([^'"]+)['"]/g,
];

/** The files (from src/, with no ending) and the packages that `entry` brings along. */
function tree(entry: string): { files: string[]; packages: string[] } {
  const files = new Set<string>();
  const packages = new Set<string>();
  const todo = [resolve(SRC, entry)];
  while (todo.length) {
    const file = todo.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    if (!/\.tsx?$/.test(file)) continue;
    const code = readFileSync(file, 'utf8');
    for (const re of IMPORTS) {
      for (const [, from] of code.matchAll(re)) {
        if (!from!.startsWith('.')) {
          packages.add(from!);
          continue;
        }
        const base = resolve(dirname(file), from!);
        const hit = [base, `${base}.ts`, `${base}.tsx`, resolve(base, 'index.ts')].find((f) => /\.\w+$/.test(f) && existsSync(f));
        if (!hit) throw new Error(`${relative(SRC, file)} imports ${from}, which is not found`);
        todo.push(hit);
      }
    }
  }
  return { files: [...files].map((f) => relative(SRC, f).replaceAll('\\', '/').replace(/\.tsx?$/, '')).sort(), packages: [...packages].sort() };
}

const PANEL_ONLY = ['crm/shop/api', 'crm/store', 'lib/supabase', 'crm/lang/hinglish', 'crm/crashReport'];

describe('F484: what the receipt page loads', () => {
  const page = tree('receipt/main.tsx');

  it('the same paper as the panel, and none of the panel', () => {
    expect(page.files).toEqual(expect.arrayContaining(['crm/ui/ReceiptPaper', 'crm/logic/receiptDoc', 'crm/brand/LogoTile', 'index.css', 'receipt/receipt.css']));
    expect(page.files.filter((f) => PANEL_ONLY.includes(f) || /^crm\/(shop|auth|data|demo|lang)\/|^components\//.test(f))).toEqual([]);
  });

  it('no package but these: no server client, no counter', () => {
    expect(page.packages).toEqual(['@forgeai/theme', 'qrcode-generator', 'react', 'react-dom/client']);
  });

  it('the check works: the panel itself does reach them', () => {
    const panel = tree('main.tsx');
    for (const f of PANEL_ONLY.filter((x) => x !== 'lib/supabase')) expect(panel.files, f).toContain(f);
  });

  it('it keeps nothing in the browser, calls only our own Worker, and never logs the address', () => {
    const own = readdirSync(resolve(SRC, 'receipt')).filter((f) => /\.tsx?$/.test(f));
    expect(own.sort()).toEqual(['ReceiptPage.tsx', 'hideTicket.ts', 'main.tsx', 'receiptData.ts'].sort());
    const code = own.map((f) => readFileSync(resolve(SRC, 'receipt', f), 'utf8')).join('\n');
    expect(code).not.toMatch(/localStorage|sessionStorage|indexedDB|\.cookie|sendBeacon|serviceWorker/);
    expect(code.match(/fetch\([^,)]*/g)).toEqual(["fetch('/api/receipt'"]);
    expect(code).not.toMatch(/console\.\w+\([^)]*(ticket|hash|receipt\b(?!\]))/i);
  });
});

describe('F484: receipt.html', () => {
  const html = readFileSync(resolve(ROOT, 'receipt.html'), 'utf8');

  it("the same words for every receipt in WhatsApp's preview, and nothing for search engines or other sites", () => {
    expect(html).toContain('<title>Your gym receipt</title>');
    expect(html).toContain('<meta property="og:title" content="Your gym receipt" />');
    expect(html).toContain('<meta property="og:description" content="Open this private link to see your receipt." />');
    expect(html).toContain('<meta property="og:image" content="https://mettleup.fit/brand/og-1200x630.png" />');
    expect(html).toContain('<meta name="robots" content="noindex, nofollow, noarchive" />');
    expect(html).toContain('<meta name="referrer" content="no-referrer" />');
    expect(html).not.toContain('rel="manifest"');
  });

  it("one script, the page's own; no style or script inside the page, which its security policy may refuse", () => {
    expect([...html.matchAll(/<script[^>]*>/g)].map((m) => m[0])).toEqual(['<script type="module" src="/src/receipt/main.tsx">']);
  });

  it('the build makes both pages', () => {
    const config = readFileSync(resolve(ROOT, 'vite.config.ts'), 'utf8');
    expect(config).toMatch(/input: \{ main: page\('index\.html'\), receipt: page\('receipt\.html'\) \}/);
  });
});

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { selfHostFontsPlugin } from './scripts/selfHostFonts.mjs';

// Static SPA — Cloudflare serves dist/, the browser talks to Supabase directly
// (RLS-scoped owner reads). No SSR (read-mostly, authenticated, no SEO).

/** The panel's security policy, read from public/_headers (launch A6), so `vite preview` — and with
 *  it every admin-app journey — runs under the same rule as the live site. */
function livePolicy(): Record<string, string> {
  const m = /^\s+Content-Security-Policy: (.+)$/m.exec(readFileSync(new URL('./public/_headers', import.meta.url), 'utf8'));
  if (!m) throw new Error('public/_headers has no Content-Security-Policy line');
  const p = /^\s+Permissions-Policy: (.+)$/m.exec(readFileSync(new URL('./public/_headers', import.meta.url), 'utf8'));
  // F107: the camera rule travels with the security policy, so the desk photo is tested under it too.
  return { 'Content-Security-Policy': m[1].trim(), ...(p ? { 'Permissions-Policy': p[1].trim() } : {}) };
}

const page = (file: string): string => fileURLToPath(new URL(`./${file}`, import.meta.url));

export default defineConfig({
  // R-631 D2: the build copies the fonts into public/assets/fonts/, so pages never load letters from Google.
  plugins: [react(), selfHostFontsPlugin()],
  // Two pages: the panel, and a member's private receipt (F484). receipt.html shares the paper's code with the panel, and
  // never loads the panel's server client (test/crm/receiptBundle.test.ts).
  build: { outDir: 'dist', rollupOptions: { input: { main: page('index.html'), receipt: page('receipt.html') } } },
  preview: {
    headers: livePolicy(),
    // Live journeys only (e2e-live/live.config.mjs sets XJ_API_PROXY): /api goes to the real panel
    // Worker, so XJ7 runs a real AI column match against the live site (#47).
    proxy: process.env.XJ_API_PROXY ? { '/api': { target: process.env.XJ_API_PROXY, changeOrigin: true } } : undefined,
  },
});

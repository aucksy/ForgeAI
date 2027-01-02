// F689 (R-1435, owner, 1 Jan 2027: "just for me and my profile, I wonder if there's a way to put my stats on the
// metal-up.fit website"): the public stats page of ONE person, mettleup.fit/@aucksy. This file draws the page
// and answers its addresses (hosts.js kind 'person'). One account, set in the database (supabase 0241): the question has no
// input. Every other name is "not here" and never asks the database. Plan: openspec/changes/owner-stats-page.
//
// No input of a visitor ever gets into a page. Every field is checked (checkStats) before it is drawn.

import { escapeHtml } from './gymPage.js';
import { SUPABASE } from './proxy.js';

export const PAGE_URL = 'https://mettleup.fit/@aucksy';
const APP = 'https://app.mettleup.fit/get-app?utm_source=aucksy&utm_medium=profile';
/** NASA's SLS Moon rocket on the launch pad with all its fuel: 5.75 million pounds. */
export const ROCKET_KG = 2_608_000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const LIFTS = {
  leg_press: 'Leg press',
  machine_lat_pulldown: 'Lat pulldown',
  straight_bar_cable_row: 'Cable row',
  sumo_deadlift: 'Sumo deadlift',
  standing_calf_raise: 'Calf raise',
  barbell_bench_press: 'Bench press',
};
export const KINDS = { push: 'Push', pull: 'Pull', legs: 'Legs', upper: 'Upper body', lower: 'Lower body', full: 'Full body', other: 'Workout' };

// ------------------------------------------------------------------ small helpers (PURE)

const whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const number = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const many = (n, one, more) => (n === 1 ? one : more);

/** "2026-12-31" is a real day. */
function dayOk(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** "2026-12-31" -> "31 Dec 2026". */
function dayText(s) {
  return `${Number(s.slice(8))} ${MONTHS[Number(s.slice(5, 7)) - 1].slice(0, 3)} ${s.slice(0, 4)}`;
}

/** The year in India at this moment. */
const indiaYear = (now) => new Date(now.getTime() + 5.5 * 3_600_000).getUTCFullYear();

/** The database's answer with only the known fields, or null when one of them is not what it must be. PURE. */
export function checkStats(a) {
  if (!a || typeof a !== 'object' || a.state !== 'ok' || a.v !== 1) return null;
  if (!whole(a.kg, 1e9) || !whole(a.workouts, 1e5) || a.workouts < 1 || !whole(a.hours, 1e6) || !whole(a.weeks, 1e4)) return null;
  if (typeof a.since !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(a.since) || !dayOk(a.updated)) return null;
  const list = (v, max, ok) => Array.isArray(v) && v.length <= max && v.every((x) => Array.isArray(x) && ok(x));
  if (!list(a.years, 80, ([y, n]) => whole(y, 2100) && y > 1990 && whole(n, 5000))) return null;
  if (!list(a.best, 6, ([k, kg, reps]) => has(LIFTS, k) && Number.isFinite(kg) && kg > 0 && kg < 2000 && whole(reps, 1000) && reps > 0)) return null;
  if (!list(a.recent, 5, ([d, k]) => dayOk(d) && has(KINDS, k))) return null;
  const { kg, workouts, hours, weeks, since, years, best, recent, updated } = a;
  return { kg, workouts, hours, weeks, since, years, best, recent, updated };
}

// ------------------------------------------------------------------ the page (PURE)

const CSS = `
:root{--bg:#09090B;--card:#121216;--line:#26262E;--ink:#F6F6F4;--ink2:#BDBDC6;--ink3:#9A9AA5;--ember:#FF8A4C;--on-ember:#1A0A02;
--display:"Sora",system-ui,sans-serif;--text:"Manrope",system-ui,sans-serif;color-scheme:dark}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;background:var(--bg)}
body{margin:0;background:var(--bg);color:var(--ink);font:500 1.0625rem/1.55 var(--text);font-variant-numeric:tabular-nums}
a{color:inherit;text-underline-offset:.2em}
:focus-visible{outline:3px solid var(--ember);outline-offset:3px;border-radius:6px}
h1,h2,p,ul,dl,dd{margin:0;padding:0}ul{list-style:none}
h1,h2{font-family:var(--display);text-wrap:balance}
.wrap{width:min(1080px,100% - 40px);margin-inline:auto}
.top{border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:68px}
.top a:first-child{display:flex;align-items:center;min-height:44px}
.top img{display:block}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:54px;padding:14px 24px;border-radius:16px;background:var(--ember);color:var(--on-ember);font:800 1.0625rem/1.2 var(--text);text-align:center;text-decoration:none}
.btn:hover{background:#FF9B64}
.btn.sm{min-height:44px;padding:9px 16px;border-radius:12px;font-size:.9375rem;background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px #3A3A44}
.btn.sm:hover{background:var(--card)}
.who{padding-top:40px}
.who .at{color:var(--ink3);font-weight:700}
h1{font-size:clamp(1.9rem,7vw,2.75rem);font-weight:800;line-height:1.1;letter-spacing:-.03em;margin-top:4px}
.who .since{color:var(--ink2);margin-top:12px;max-width:34em}
.total{margin-top:36px}
.total b{display:block;font:800 min(15.8vw,9rem)/1 var(--display);letter-spacing:-.03em;color:var(--ember)}
.total span{display:block;font:700 1.25rem/1.3 var(--display);margin-top:10px}
.total p{color:var(--ink2);margin-top:8px;max-width:32em}
.total .how{color:var(--ink3);font-size:.9375rem}
.facts{margin-top:32px;border-top:1px solid var(--line)}
.facts div{display:flex;flex-direction:row-reverse;justify-content:flex-end;align-items:baseline;gap:14px;padding:14px 0;border-bottom:1px solid var(--line)}
.facts dd{font:800 1.75rem/1.1 var(--display);letter-spacing:-.03em;min-width:3.2ch;flex:none}
.facts dt{color:var(--ink2);text-wrap:balance}
.cols{display:grid;gap:52px;margin-top:52px}
h2{font-size:1.375rem;font-weight:800;line-height:1.2;letter-spacing:-.02em;margin-bottom:14px}
.years li{display:grid;grid-template-columns:auto 1fr;align-items:center;column-gap:14px;padding:5px 0}
.years .y{color:var(--ink2);min-width:2.6em}
.years .bar{display:flex;align-items:center;gap:10px}
.years i{display:block;height:22px;border-radius:5px;background:var(--ember);min-width:3px}
.years b{font-weight:800}
.years .track{flex:0 1 auto;width:calc((100% - 3.4em)*var(--w))}
.rows li{display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:12px 0;border-bottom:1px solid var(--line)}
.rows li:first-child{border-top:1px solid var(--line)}
.rows b{font-weight:800;white-space:nowrap}
.rows .soft{color:var(--ink2);white-space:nowrap}
.get{margin-top:60px;padding:32px 24px;border-radius:20px;background:var(--card)}
.get p{color:var(--ink2);margin:10px 0 22px;max-width:36em}
.get h2{font-size:1.625rem;margin:0}
.foot{margin:32px auto 48px;color:var(--ink3);font-size:.9375rem}
.foot a{display:inline-block;padding:10px 0}
.plain{padding:72px 0 96px;max-width:34em}
.plain p{color:var(--ink2);margin:14px 0 28px}
@media (max-width:480px){.get .btn{width:100%}}
@media (min-width:860px){
.who{padding-top:64px}.total{margin-top:44px}.total b{font-size:9rem}
.facts{display:grid;grid-template-columns:1fr 1fr 1fr;gap:32px;border-bottom:1px solid var(--line)}
.facts div{border:0;padding:20px 0}.facts dd{font-size:2.25rem;min-width:0}
.cols{grid-template-columns:1fr 1fr;gap:64px 72px;margin-top:64px}.cols .wide{grid-column:1/-1}
.get{display:grid;grid-template-columns:1fr auto;align-items:center;gap:8px 48px;padding:40px}.get p{margin-bottom:0}.get .btn{grid-column:2;grid-row:1/3}
}`;

function shell({ title, head, body }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${head}
<meta name="theme-color" content="#09090B">
<link rel="icon" type="image/png" href="/brand/icon-192.png">
<link rel="apple-touch-icon" href="/brand/apple-touch-icon-180.png">
<link rel="stylesheet" href="/assets/fonts/fonts.css">
<style>${CSS}</style></head><body>
<header class="top"><div class="wrap"><a href="https://mettleup.fit/" aria-label="MettleUp home"><img src="/brand/lockup-steel.svg" width="112" height="26" alt="MettleUp"></a><a class="btn sm" href="${escapeHtml(APP)}">Get the app</a></div></header>
<main class="wrap">${body}</main></body></html>`;
}

/** The stats page. `s` = what checkStats gave back; `now` = the moment of drawing. PURE. */
export function renderStatsPage(s, now = new Date()) {
  const kg = number(s.kg);
  const line = `${kg} kg lifted in ${number(s.workouts)} ${many(s.workouts, 'workout', 'workouts')}. All logged in MettleUp.`;
  const title = "Aakash Pahuja's training numbers | MettleUp";
  const meta = (k, name, v) => `<meta ${k}="${name}" content="${escapeHtml(v)}">`;
  const head = [
    meta('name', 'description', line),
    `<link rel="canonical" href="${PAGE_URL}">`,
    meta('property', 'og:type', 'profile'),
    meta('property', 'og:url', PAGE_URL),
    meta('property', 'og:title', title),
    meta('property', 'og:description', line),
    meta('property', 'og:image', 'https://mettleup.fit/brand/og-1200x630.png'),
    meta('name', 'twitter:card', 'summary_large_image'),
  ].join('\n');
  const thisYear = indiaYear(now);
  const top = Math.max(1, ...s.years.map(([, n]) => n));
  const years = s.years.filter(([, n]) => n > 0).map(([y, n]) =>
    `<li><span class="y">${y}${y === thisYear ? ' so far' : ''}</span><span class="bar"><i class="track" style="--w:${(n / top).toFixed(3)}"></i><b>${number(n)}</b></span></li>`).join('');
  const best = s.best.map(([k, w, reps]) => `<li><span>${LIFTS[k]}</span><b>${number(w)} kg x ${reps} ${many(reps, 'rep', 'reps')}</b></li>`).join('');
  const recent = s.recent.map(([d, k]) => `<li><span>${KINDS[k]}</span><span class="soft">${dayText(d)}</span></li>`).join('');
  const fact = (n, label) => `<div><dt>${label}</dt><dd>${number(n)}</dd></div>`;
  return shell({ title, head, body: `
<section class="who"><p class="at">@aucksy</p><h1>Aakash Pahuja</h1>
<p class="since">Lifting since ${MONTHS[Number(s.since.slice(5)) - 1]} ${s.since.slice(0, 4)}. He logs every workout in MettleUp, a free workout app.</p></section>
<section class="total" aria-label="Total"><b>${kg}</b><span>kg lifted in total</span>${s.kg >= ROCKET_KG ? "<p>That is more than NASA's SLS Moon rocket weighs with all its fuel.</p>" : ''}<p class="how">This total does not count body weight or warm-up sets.</p></section>
<dl class="facts">${fact(s.workouts, many(s.workouts, 'workout', 'workouts'))}${fact(s.hours, many(s.hours, 'hour of training', 'hours of training'))}${fact(s.weeks, `${many(s.weeks, 'week', 'weeks')} in a row, his best streak`)}</dl>
<div class="cols">
${years ? `<section class="wide"><h2>Workouts each year</h2><ul class="years">${years}</ul></section>` : ''}
${best ? `<section><h2>Best lifts</h2><ul class="rows">${best}</ul></section>` : ''}
${recent ? `<section><h2>Previous workouts</h2><ul class="rows">${recent}</ul></section>` : ''}
</div>
<section class="get"><h2>Log your own workouts</h2><p>MettleUp is a free workout log for your phone. On every set you see what you lifted before, so you know what to beat.</p><a class="btn" href="${escapeHtml(APP)}">Get the app, free</a></section>
<footer class="foot"><p>Updated ${dayText(s.updated)}.</p><a href="/privacy">Privacy</a></footer>` });
}

const plain = (title, h, text, link, button) => shell({
  title,
  head: '<meta name="robots" content="noindex">',
  body: `<section class="plain"><h1>${h}</h1><p>${text}</p><a class="btn" href="${link}">${button}</a></section>`,
});

/** Every other name, and the page while it is switched off. The same text for each one. PURE. */
export const notHere = () => plain('Page not found', 'We can&#39;t find this page',
  'The link may have a mistake in it. You can still see what the MettleUp app does.', 'https://mettleup.fit/', 'See the MettleUp app');

/** The numbers do not come and no kept page is there. PURE. */
export const didNotOpen = () => plain('This page did not open', 'This page did not open',
  'There is a problem on our side. Please wait a minute, then try again.', PAGE_URL, 'Try again');

// ------------------------------------------------------------------ the addresses

// The public, read-only app key (the same one as in worker.js).
const KEY = 'sb_publishable_-GBJ1u036bdCX2mtff3ghQ_Gx-hZyGo';
const ASK_MS = 3000;
const NOW = new Request('https://cache.forgeai/owner-stats/now');
const SPARE = new Request('https://cache.forgeai/owner-stats/spare');
const HOUR_S = 3600;
const SPARE_S = 7 * 24 * HOUR_S;
const SHORT_S = 60;

/** The policy of the gym pages (gymPageServe.js PAGE_CSP), but with no script at all; the test compares the two. */
const CSP = [
  "default-src 'none'",
  "script-src 'none'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  `img-src 'self' data: ${SUPABASE}`,
  "connect-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

/** What the database says now: {state: 'ok', stats} | {state: 'off'} | {state: 'silent'} (no, late, busy or wrong answer). */
async function ask() {
  try {
    const r = await fetch(`${SUPABASE}/rest/v1/rpc/public_stats_page`, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(ASK_MS),
    });
    const a = r.ok ? await r.json() : null;
    if (a?.state === 'off') return { state: 'off' };
    if (checkStats(a)) return { state: 'ok', stats: a };
    console.warn('[owner-stats] no numbers', r.status, a?.state === 'busy' ? 'busy' : 'wrong answer');
  } catch (e) {
    console.warn('[owner-stats] the database did not answer', e instanceof Error ? e.name : 'error');
  }
  return { state: 'silent' };
}

async function kept(cache, key) {
  try {
    const hit = await cache?.match(key);
    return hit ? await hit.json() : null;
  } catch (e) {
    console.warn('[owner-stats] edge read failed', e instanceof Error ? e.message : 'error');
    return null;
  }
}

/** The numbers to show: {stats} | {off: true} | {} (nothing to show). */
async function numbers(ctx) {
  const cache = globalThis.caches?.default;
  let now = await kept(cache, NOW);
  if (!now) {
    now = await ask();
    if (cache) {
      const put = (key, v, s) => cache.put(key, new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${s}` } }));
      const jobs = [put(NOW, now, now.state === 'ok' ? HOUR_S : SHORT_S)];
      if (now.state === 'ok') jobs.push(put(SPARE, now.stats, SPARE_S));
      if (now.state === 'off') jobs.push(cache.delete(SPARE));
      ctx.waitUntil(Promise.all(jobs).catch((e) => console.warn('[owner-stats] edge write failed', e instanceof Error ? e.message : 'error')));
    }
  }
  if (now.state === 'off') return { off: true };
  const stats = checkStats(now.state === 'ok' ? now.stats : await kept(cache, SPARE));
  return stats ? { stats } : {};
}

/** mettleup.fit/@...: the page, its numbers as JSON, or "not here". The path is compared as it came, never decoded. */
export async function handleOwnerStats(request, ctx, url) {
  const send = (status, type, body, extra) => new Response(request.method === 'HEAD' ? null : body, {
    status,
    headers: { 'Content-Type': `${type}; charset=utf-8`, 'X-Content-Type-Options': 'nosniff', ...extra },
  });
  const page = (status, html, cache, extra = {}) => send(status, 'text/html', html, {
    'Cache-Control': cache,
    'Content-Security-Policy': CSP,
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    ...(status === 200 ? {} : { 'X-Robots-Tag': 'noindex' }),
    ...extra,
  });
  const json = (status, v, cache, extra = {}) => send(status, 'application/json', JSON.stringify(v), { 'Cache-Control': cache, 'Access-Control-Allow-Origin': '*', ...extra });

  if (request.method !== 'GET' && request.method !== 'HEAD') return send(405, 'text/plain', 'Method not allowed', { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' });
  const coded = /^\/%40aucksy(?:\/|(\.json))?$/i.exec(url.pathname);
  if (coded) return new Response(null, { status: 301, headers: { Location: `${PAGE_URL}${coded[1] ? '.json' : ''}${url.search}`, 'Cache-Control': 'max-age=3600' } });
  const asJson = /^\/@aucksy\.json$/i.test(url.pathname);
  if (!asJson && !/^\/@aucksy\/?$/i.test(url.pathname)) return page(404, notHere(), 'public, max-age=60');

  const { stats, off } = await numbers(ctx);
  if (stats) {
    if (!asJson) return page(200, renderStatsPage(stats), 'public, max-age=300');
    const { kg, workouts, hours, weeks, updated } = stats;
    return json(200, { kg, workouts, hours, weeks, updated }, 'public, max-age=300');
  }
  if (off) return asJson ? json(404, { error: 'NOT_HERE' }, 'max-age=60') : page(404, notHere(), 'public, max-age=60');
  const later = { 'Retry-After': '60' };
  return asJson ? json(503, { error: 'TRY_AGAIN' }, 'no-store', later) : page(503, didNotOpen(), 'no-store', later);
}

// F480 one-time proof (branch try/f480-proof only, never on land/). Serves the gym pages through the real appLink.js, with a
// made-up gym QA0002, plus small test pages. Every page reports what the phone's browser says about itself to /probe.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../..');
const PUBLIC = path.join(ROOT, 'apps/dashboard/public');
const OUT = process.env.OUT || path.join(HERE, 'out');
const L = await import(new URL(`file://${path.join(ROOT, 'deploy/panel/appLink.js')}`));
fs.mkdirSync(OUT, { recursive: true });

// The live values of deploy/panel/wrangler.jsonc.
const env = {
  JOIN_LINK_PLAY: 'on', APP_STORE_URL: '', IPHONE_TEST_URL: 'https://testflight.apple.com/join/g6kf32E3',
  ASSETS: { fetch: async () => new Response(fs.readFileSync(path.join(PUBLIC, 'get-app.html'), 'utf8'), { status: 200 }) },
};
const GYM = { gymName: 'QA Test Gym', joinCode: 'QA0002', brand: { accent: '#E11D48' } };
let row = 'start';
const events = [];
const note = (e) => { const x = { at: Date.now(), row, ...e }; events.push(x); fs.appendFileSync(path.join(OUT, 'server.jsonl'), JSON.stringify(x) + '\n'); };

// Round 2: the cloud phone has a computer's chip (x86), so its WebView says "Linux x86_64". A real phone says "Linux aarch64"
// or "Linux armv8l"; CHIP=phone gives the page that value. Chrome 113+ says "Linux armv81" by itself and is not touched.
const CHIP = process.env.CHIP === 'phone' ? "if(!/arm|aarch/.test(navigator.platform)){window.__realChip=navigator.platform;Object.defineProperty(Navigator.prototype,'platform',{get:function(){return 'Linux aarch64'}})}" : '';
const PROBE = `<script>(function(){${CHIP}
var id=Math.random().toString(36).slice(2,8);
var t0=0;function send(o){o.id=id;if(t0)o.ms=Date.now()-t0;o.href=location.href;var b=JSON.stringify(o);try{if(navigator.sendBeacon&&navigator.sendBeacon('/probe',b))return;}catch(e){}try{fetch('/probe',{method:'POST',body:b,keepalive:true});}catch(e){}}
window.__send=send;
function mm(q){try{return matchMedia(q).matches}catch(e){return null}}
function vals(){var u=navigator.userAgentData;return{ua:navigator.userAgent,platform:navigator.platform,touch:navigator.maxTouchPoints,coarse:mm('(pointer: coarse)'),anyFine:mm('(any-pointer: fine)'),hover:mm('(hover: hover)'),screen:screen.width+'x'+screen.height,inner:window.innerWidth+'x'+window.innerHeight,dpr:window.devicePixelRatio,chrome:typeof window.chrome,chromeKeys:window.chrome?Object.keys(window.chrome).join(','):null,uaData:u?{mobile:u.mobile,platform:u.platform,brands:(u.brands||[]).map(function(b){return b.brand+' '+b.version}).join('; ')}:null,secure:window.isSecureContext}}
window.addEventListener('load',function(){send({kind:'load',vals:vals()});setTimeout(function(){var r={};['open','play','download'].forEach(function(i){var n=document.getElementById(i);if(n){var b=n.getBoundingClientRect();if(b.width)r[i]=[b.left+b.width/2,b.top+b.height/2]}});var m=document.querySelector('main');send({kind:'rects',rects:r,w:window.innerWidth,zoom:m&&m.style.zoom,wide:document.documentElement.clientWidth})},700)});
window.addEventListener('pageshow',function(){send({kind:'pageshow'})});
document.addEventListener('visibilitychange',function(){send({kind:'vis',vis:document.visibilityState,focus:document.hasFocus()})});
window.addEventListener('pagehide',function(){send({kind:'pagehide'})});
window.addEventListener('blur',function(){send({kind:'blur'})});
window.addEventListener('focus',function(){send({kind:'focus'})});
document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a,button'):null;t0=Date.now();send({kind:'tap',focus:document.hasFocus(),vis:document.visibilityState,on:a?(a.id||a.textContent.slice(0,40)):'page',link:a&&a.href||null});
[300,1500].forEach(function(w){setTimeout(function(){send({kind:'at'+w,vis:document.visibilityState,focus:document.hasFocus()})},w)});
var n=0,t=setInterval(function(){n++;send({kind:'tick',n:n,vis:document.visibilityState,focus:document.hasFocus()});if(n>=7)clearInterval(t)},700)},true);
})();</script>`;

const CODE = 'QA0002';
const REF = 'referrer=gym%3DQA0002';
export const ADDRESSES = {
  mettleup: { ms: 0, to: `mettleup://j/${CODE}` },
  intentplay: { ms: 1200, to: `intent://details?id=com.mettleup.app&${REF}#Intent;scheme=market;package=com.android.vending;end` },
  market: { ms: 1800, to: `market://details?id=com.mettleup.app&${REF}` },
  joinintent: { ms: 0, to: L.joinIntent(CODE, L.playForGym(CODE)) },
  playapp: { ms: 0, to: `intent://details?id=com.mettleup.app#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=${encodeURIComponent(L.PLAY_URL)};end` },
  httpsplay: { ms: 0, to: L.playForGym(CODE) },
};
const BIG = 'position:fixed;left:0;top:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;text-align:center;font:bold 6vw sans-serif;border:0;width:100%;height:100%;color:#fff;word-break:break-all;text-decoration:none;';
const HEAD = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">';

function nav(next) {
  return `${HEAD}<title>nav</title></head><body><a id="next" style="${BIG}background:#14532d" href="${next.replace(/[^\w/?&=.-]/g, '')}">NEXT ${next.replace(/[^\w/?&=.-]/g, '')}</a></body></html>`;
}
function test(name, how) {
  const a = ADDRESSES[name];
  return `${HEAD}<title>test</title></head><body><button id="go" style="${BIG}background:#1e3a8a">GO ${name} ${how}</button><script>
var A=${JSON.stringify(a)},HOW=${JSON.stringify(how)};
document.getElementById('go').addEventListener('click',function(){this.textContent='TAPPED ${name} ${how}';setTimeout(function(){__send({kind:'fire',how:HOW,to:A.to});
if(HOW==='iframe'){var f=document.createElement('iframe');f.style.display='none';document.body.appendChild(f);f.src=A.to;}else location.href=A.to;},A.ms)});
</script></body></html>`;
}

// Supabase is never asked: the page's own second question goes to this server instead.
const own = (html) => html.replaceAll('https://hdxzqbdiokjklnypfisq.supabase.co', `http://localhost:${PORT}/fake`);
const withHead = (html, extra) => own(html).replace('<head>', `<head>${PROBE}`).replace('</head>', `${extra}</head>`);
const PORT = 8080;
const body = (req) => new Promise((ok) => { let s = ''; req.on('data', (c) => (s += c)); req.on('end', () => ok(s)); });

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const ua = req.headers['user-agent'] || '';
  const html = (s, status = 200) => { res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'strict-origin-when-cross-origin' }); res.end(s); };
  const send = async (r) => { res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(r.status === 302 ? '' : own(await r.text()).replace('<head>', `<head>${PROBE}`)); };
  try {
    if (url.pathname === '/row') { row = url.searchParams.get('name'); res.end('ok'); return; }
    if (url.pathname === '/events') { const s = Number(url.searchParams.get('since') || 0); res.end(JSON.stringify(events.filter((e) => e.at >= s))); return; }
    if (url.pathname === '/probe') { note({ type: 'probe', ...JSON.parse(await body(req)) }); res.writeHead(204); res.end(); return; }
    if (url.pathname.startsWith('/fake')) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('null'); return; }
    const seen = { type: 'http', path: req.url, ua, device: L.deviceOf(ua), chUa: req.headers['sec-ch-ua'], chMobile: req.headers['sec-ch-ua-mobile'], chPlatform: req.headers['sec-ch-ua-platform'], xrw: req.headers['x-requested-with'] };
    if (url.pathname === '/nav') { note(seen); html(nav(url.searchParams.get('next') || '/nav').replace('<head>', `<head>${PROBE}`)); return; }
    if (url.pathname === '/t') { note(seen); html(test(url.searchParams.get('a'), url.searchParams.get('how')).replace('<head>', `<head>${PROBE}`)); return; }
    if (url.pathname === '/app') { const r = await L.handleAppLink(new Request(url, { headers: { 'User-Agent': ua } }), env); note({ ...seen, answer: r.status, location: r.headers.get('Location') }); await send(r); return; }
    const j = /^\/(j|c)\/(QA0002)\/?$/.exec(url.pathname);
    if (j) {
      if (j[1] === 'j') {
        const to = L.joinRedirect(env, ua) || (L.joinSkipsPage(env, ua) ? L.joinPlayTarget(CODE, GYM) : null);
        if (to) { note({ ...seen, answer: 302, location: to }); await send(L.goTo(to)); return; }
      }
      note({ ...seen, answer: 200 });
      const file = fs.readFileSync(path.join(PUBLIC, j[1] === 'j' ? 'join.html' : 'checkin.html'), 'utf8');
      const inApp = L.ownView ? L.ownView(ua) : undefined; // the new pages (round 2)
      html(withHead(file, `${L.appBoot(env, L.deviceOf(ua), inApp)}<script>window.__GYM__=${JSON.stringify(GYM)};</script>`));
      return;
    }
    const f = path.normalize(path.join(PUBLIC, url.pathname));
    if (f.startsWith(PUBLIC) && fs.existsSync(f) && fs.statSync(f).isFile()) { res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); res.end(fs.readFileSync(f)); return; }
    res.writeHead(404); res.end();
  } catch (e) { note({ type: 'server-error', error: String(e && e.stack) }); res.writeHead(500); res.end(); }
}).listen(PORT, () => {
  for (const f of ['apps/dashboard/public/join.html', 'apps/dashboard/public/get-app.html', 'apps/dashboard/public/checkin.html', 'deploy/panel/appLink.js']) {
    const b = fs.readFileSync(path.join(ROOT, f));
    console.log('page', f, crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'));
  }
  console.log('ready');
});

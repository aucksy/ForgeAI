// The panel's Worker (14 Oct 2026). Since MettleUp (R-105) it runs first for every path but the
// hashed /assets/ files and (R-1264) the small files named in wrangler.jsonc run_worker_first, and first sends each address where it belongs (hosts.js: mettleup.fit is
// the member page, gyms.mettleup.fit the gym landing page (F184), app.mettleup.fit the admin app, the old address stays for good). Everything
// else is still the static panel (apps/dashboard/dist), except the paths that need server work:
//  - /api/moved, /api/move  the old address's admin app moving a desk to app.mettleup.fit (hosts.js).
//  - /j/<CODE>  the gym's invite link page (join.html), with the gym filled in before it is sent —
//               so WhatsApp's link preview shows "Join <gym>" and the gym's logo, and the page
//               draws at once. On a phone with the app, Android opens the app instead. R-1013: an Android
//               browser without the app goes straight to Google Play with the gym code (no page) once the
//               var JOIN_LINK_PLAY is "on" (appLink.js); in-app browsers, iPhones and computers keep the page.
//  - /c/<CODE>  the gym's check-in poster link (checkin.html), filled in the same way: on a phone
//               with the app, Android opens the app's "Check in at <gym>" screen instead; this page
//               is for phones without it ("Open this in the MettleUp app to check in" + get the app).
//  - /f/<CODE>  F147 Bring a friend: a member's invite page (friend.html), filled in the same way with the
//               gym and the member's first name (friend_invite_preview, supabase 0056). Never opens an app.
//  - /api/friend  that page's form (friend.js): checked, limited, then friend_invite_send writes the
//               enquiry into that gym's own records.
//  - /m/<CODE>  R-513 Join online: the gym's "Become a member" page (join-online.html), filled in the same way with
//               the gym's plans and prices (self_join_preview, supabase 0077). Never opens an app (the app claims
//               /j/ and /c/ only). Its form posts to /api/self-join (selfJoin.js): checked, limited, then
//               self_join_send writes the request into that gym's Enquiries ("Joined online" on Today).
//  - /r         F484: a member's private receipt page (receipt.html, receiptLink.js); its secret stands after "#", so never here.
//  - /api/receipt  that page's one question: the secret in the body -> that receipt, or ENDED (receipt_link_open, supabase 0177).
//  - join.mettleup.fit/<gym>  F207: every gym's own free page and its "Ask the gym" and "Report" forms (gymPageServe.js).
//               HIDDEN until GYM_PAGES is "live" and the host is routed (docs/gym-page/PLAN.md).
//  - join.mettleup.fit/f/<CODE>, /m/<CODE>  R-539: the friend invite and "Become a member" pages, outside the admin
//               app's scope, with only their own calls and files (hosts.js JOIN_LINK_PATHS); the same code as on
//               app.mettleup.fit, which keeps serving them for good.
//  - /api/links  R-539: {join}: the address the admin app and the member app make those two links with (hosts.js
//               joinOrigin: join.mettleup.fit once the var JOIN_HOST says so, else app.mettleup.fit).
//  - /api/videos  R-1334: {join, workout}: the YouTube links of the Hindi help videos, "" until one is ready (helpVideos.js).
//  - /api/feedback  "Send feedback" from both apps (feedback.js, launch H7).
//  - /api/call-me   "Ask MettleUp to call me" on the gym panel's sign-in page (callMe.js, R-1194).
//  - /api/help, /api/help/rate  "Help and feedback": the message saved as above, then a Claude answer (help.js, T22).
//  - /api/help/mine  R-1320: a signed-in person of a gym: their own questions and our replies, on every device (help.js).
//  - /api/feedback/voice  a spoken feedback clip -> text, via Groq Whisper (voice.js, R-206). Clip not kept.
//  - /api/crash     both apps' uncaught errors, no personal data (crash.js, #34 alerts).
//  - /api/account/delete-apple   "Delete my account" for a member with Sign in with Apple: the delete, then Apple is asked to
//               end the link (appleRevoke.js, R-1283).
//  - /api/account/apple-revoke   only that link, for the under-18 delete (appleRevoke.js).
//  - /api/account/apple-revoke/selftest  is our Apple key right? (appleRevoke.js)
//  - /api/hq-news   messages from MettleUp HQ for the admin app's bell (hqNews.js, R-243).
//  - /api/phone-code/status|send|verify  a 6-digit code by WhatsApp: Forgot PIN and the new-gym number check (phoneCode.js, F187).
//  - /api/phone-code/inbound/start|status  "Verify with WhatsApp": the person sends US the code (phoneInbound.js, 8 Nov 2026).
//  - /api/phone-code/inbound/review  the fixed code of the app-review number (phoneInbound.js, R-1283).
// Every day at 03:00 India time (Cron Trigger, wrangler.jsonc) crash reports older than 90 days are
// deleted (#72, the privacy notice says so).
//  - /api/billing/checkout  "Pay online" for a MettleUp plan, forwarded to the HQ Worker (billing.js, billing step 3).
//  - /api/push/web-key     the public key for the admin app's alerts with the app closed (webKey.js, R-506).
//  - /api/lead      the landing page's "free demo" form (leads.js, launch I3; the page is /home/).
//  - /api/ai/match-columns  "Ask AI to match the columns" in the member import (aiMatch.js, #47).
//  - /api/assist, /api/assist/rewrite, /api/assist/voice, /api/assist/plan  the owner's AI assistant (assist.js, F201): a sentence ->
//               1-3 tool calls for the admin app to show as cards; a message rewrite; a spoken ask -> text;
//               a workout plan the AI writes from the gym's exercise list (assistPlan.js, R-471).
//  - /sb/...    the gym server (Supabase) at our own address, so a block of supabase.co cannot stop
//               the apps (proxy.js, owner R-40, built R-55). After the admin app sends a message or
//               starts an offer, HQ is told to send the phone pop-ups now (proxy.js pushAfter).
//  - /app       the smart app link (R-579, appLink.js): Android goes straight to Google Play (owner, 14 Nov 2026), an
//               iPhone to the App Store once APP_STORE_URL is set (a "coming soon" page until then), a computer to a
//               page with a QR code and both stores, a link preview to a proper preview. Posters, pages and old
//               messages all use /app. With a gym, /j/<CODE> is the smart link (same rules, joinPage below).
//  - /app/apk   the newest MettleUp APK (whatever the latest GitHub release is), for a phone without Google Play.
// The app-link files (/.well-known/assetlinks.json, /.well-known/apple-app-site-association):
// wellKnown.js, answered first (F396).

import { handleAppleDelete, handleAppleRevoke, handleAppleSelfTest } from './appleRevoke.js';
import { deleteOldCrashes, handleCrash } from './crash.js';
import { handleWhatsNew } from './whatsNewFeed.js';
import { handleCallMe } from './callMe.js';
import { handleFeedback } from './feedback.js';
import { handleHelp, handleHelpMine, handleHelpRate, handleHelpReplies } from './help.js';
import { handleHqNews } from './hqNews.js';
import { handleLead } from './leads.js';
import { countPaperVisit } from './paperVisits.js';
import { deleteOldFriendAsks, handleFriend } from './friend.js';
import { handleSelfJoin } from './selfJoin.js';
import { handleReceipt, receiptPage } from './receiptLink.js';
import { handleJoinPay, offerForCode } from './joinPay.js';
import { handleGymPageHost } from './gymPageServe.js';
import { joinPayOpen, switchesAnswer, withNewApp } from './switches.js';
import { deleteOldVoiceCounts, handleVoice } from './voice.js';
import { handleMatchColumns } from './aiMatch.js';
import { deleteOldOwnerRows, handleAssist, handleAssistPlan, handleAssistRewrite, handleAssistVoice } from './assist.js';
import { handlePay, scheduledPay } from './pay.js';
import { handleBillingCheckout } from './billing.js';
import { handleWebKey } from './webKey.js';
import { deleteOldPhoneCodes, handlePhoneCode } from './phoneCode.js';
import { deleteOldInbound, deleteOldReviewUses, emptyGivenProofs } from './phoneInbound.js';
import { deleteOldOnceKeys } from './once.js';
import { handleWhatsAppHook } from './whatsappHook.js';
import { handleWhatsAppStatus } from './whatsappStatus.js';
import { handleProxy, isProxyPath, pushAfter } from './proxy.js';
import { APP_HOST, APP_ORIGIN, handleMove, linksAnswer, routeFor } from './hosts.js';
import { videosAnswer, videosNow } from './helpVideos.js';
import { appBoot, deviceOf, goTo, handleAppLink, handleGetApp, joinPlayTarget, joinRedirect, joinSkipsPage, ownView } from './appLink.js';
import { wellKnownResponse } from './wellKnown.js';

const SUPABASE = 'https://hdxzqbdiokjklnypfisq.supabase.co';
// The public, read-only app key (the same one in the panel and the app).
const KEY = 'sb_publishable_-GBJ1u036bdCX2mtff3ghQ_Gx-hZyGo';
const REPO = 'https://github.com/aucksy/ForgeAI';
/** F79: the payment check's Cron Trigger (wrangler.jsonc). */
const PAY_CRON = '*/10 * * * *';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // F396 (R-1085): the app-link files, before any host rule (wellKnown.js).
    const known = wellKnownResponse(url.pathname, request.method);
    if (known) return known;
    // MettleUp (R-105): which address shows what (hosts.js). Redirects first, then the landing page.
    const where = routeFor(url.hostname, url.pathname, url.search, request.method, { moveOld: env.MOVE !== 'off' });
    if (where.kind === 'redirect') return new Response(null, { status: where.status, headers: { Location: where.to, 'Cache-Control': 'max-age=3600' } });
    // F207: join.mettleup.fit/<gym> is a gym's own page (gymPageServe.js). Off unless GYM_PAGES is "live"; the host is
    // not in wrangler.jsonc's routes yet either (docs/gym-page/PLAN.md).
    // R-539: 'joinlink' (join.mettleup.fit/f/..., /m/... and their calls) goes on below like app.mettleup.fit.
    if (where.kind === 'gympage') return handleGymPageHost(request, env, ctx, url, rpc, { payOnline: (code) => offerForCode(env, rpc, code), appKey: KEY });
    // F184: mettleup.fit "/" is the member page (/member-site/), gyms.mettleup.fit "/" the gym page (/home/).
    // LANDING "off" hides both (the old kill switch).
    if (where.kind === 'landing' || where.kind === 'members') {
      if (env.LANDING !== 'live') return Response.redirect(`${APP_ORIGIN}/`, 302);
      // R-1246: a printed pamphlet's QR code (?from=paper-en, ?from=paper-hi): one total a day, no person.
      ctx.waitUntil(countPaperVisit(request, env, url));
      return env.ASSETS.fetch(new Request(new URL(where.kind === 'members' ? '/member-site/' : '/home/', url), request));
    }
    // The old address's admin app asks whether to move (src/crm/move); "off" keeps every desk where it is.
    if (url.pathname === '/api/moved') {
      return new Response(JSON.stringify({ move: env.MOVE !== 'off', to: APP_ORIGIN }), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }
    // The old address hands a desk's sign-in over to app.mettleup.fit (hosts.js handleMove).
    if (url.pathname === '/api/move') return url.hostname === APP_HOST ? handleMove(request) : new Response('Not found', { status: 404 });
    // R-55: the block-proof address for the gym server (proxy.js).
    // R-153 step 2: a message sent or an offer started goes to members' phones at once (deploy/hq/push.js).
    if (isProxyPath(url.pathname)) return pushAfter(request, url, env, ctx, await handleProxy(request, url, env));
    const invite = /^\/j\/([A-Za-z0-9]{6})\/?$/.exec(url.pathname);
    // R-579: the gym's link is the smart app link with a gym: an iPhone goes straight to the App Store once it is set.
    const toStore = invite ? joinRedirect(env, request.headers.get('User-Agent')) : null;
    if (toStore) return goTo(toStore);
    // R-1013: an Android browser skips the page: Google Play with the gym code, unless the code is no gym (then the page says so).
    if (invite && joinSkipsPage(env, request.headers.get('User-Agent'))) {
      const code = invite[1].toUpperCase();
      const toPlay = joinPlayTarget(code, await preview(code, ctx));
      if (toPlay) return goTo(toPlay);
    }
    if (invite) return joinPage(request, env, ctx, url, invite[1].toUpperCase());
    if (url.pathname.startsWith('/j/')) return joinPage(request, env, ctx, url, null);
    const checkIn = /^\/c\/([A-Za-z0-9]{6})\/?$/.exec(url.pathname);
    if (checkIn) return joinPage(request, env, ctx, url, checkIn[1].toUpperCase(), CHECKIN);
    if (url.pathname.startsWith('/c/')) return joinPage(request, env, ctx, url, null, CHECKIN);
    // F147: a member's "bring a friend" link (8 letters, no 0/O/1/I).
    const friend = /^\/f\/([A-Za-z0-9]{8})\/?$/.exec(url.pathname);
    if (friend) return joinPage(request, env, ctx, url, friend[1].toUpperCase(), FRIEND);
    if (url.pathname.startsWith('/f/')) return joinPage(request, env, ctx, url, null, FRIEND);
    if (url.pathname === '/api/friend') return handleFriend(request, env, rpc);
    // R-513: "Become a member" on the person's own phone (the gym code, 6 letters, as /j/).
    const selfJoin = /^\/m\/([A-Za-z0-9]{6})\/?$/.exec(url.pathname);
    if (selfJoin) return joinPage(request, env, ctx, url, selfJoin[1].toUpperCase(), SELFJOIN);
    if (url.pathname.startsWith('/m/')) return joinPage(request, env, ctx, url, null, SELFJOIN);
    if (url.pathname === '/api/self-join') return handleSelfJoin(request, env, rpc);
    // F484: the private link to one receipt (receiptLink.js).
    if (url.pathname === '/api/receipt') return handleReceipt(request, env, rpc);
    if (/^\/(r\/?|receipt(\.html)?)$/.test(url.pathname)) return receiptPage(request, env);
    // R-528: pay online on the join page (joinPay.js): can this gym be paid online, and the page's own payment.
    if (url.pathname.startsWith('/api/self-join/')) return handleJoinPay(request, env, url, rpc);
    // R-411: the update screen's What's new lines, from our own server (GitHub's India download edge failed).
    if (url.pathname === '/app/whats-new.json') return handleWhatsNew(request, ctx);
    if (url.pathname === '/app' || url.pathname === '/app/') return handleAppLink(request, env);
    if (url.pathname === '/get-app' || url.pathname === '/get-app/') return handleGetApp(request, env); // R-1408: the page for everyone
    if (url.pathname === '/app/apk') return latestApk(ctx);
    const bundle = /^\/dl\/(v[0-9]+\.[0-9]+\.[0-9]+)\.aab$/.exec(url.pathname);
    if (bundle) return playBundle(request, bundle[1], `mettleup-${bundle[1]}.aab`, 'application/octet-stream');
    const storeArt = /^\/dl\/(v[0-9]+\.[0-9]+\.[0-9]+)\/(store-[a-z0-9-]+\.png)$/.exec(url.pathname);
    if (storeArt) return playBundle(request, storeArt[1], storeArt[2], 'image/png');
    if (url.pathname === '/api/feedback') return handleFeedback(request, env);
    if (url.pathname === '/api/call-me') return handleCallMe(request, env);
    if (url.pathname === '/api/help') return handleHelp(request, env, undefined, { later: (job) => ctx?.waitUntil(job) });
    if (url.pathname === '/api/help/rate') return handleHelpRate(request, env);
    // R-319 item 10: the answer and the team's reply, for the app that asked (its install id + secret).
    if (url.pathname === '/api/help/replies') return handleHelpReplies(request, env);
    // R-1320: a signed-in person's own questions to MettleUp and our replies, on every device.
    if (url.pathname === '/api/help/mine') return handleHelpMine(request, env);
    if (url.pathname === '/api/feedback/voice') return handleVoice(request, env);
    if (url.pathname === '/api/crash') return handleCrash(request, env);
    if (url.pathname === '/api/account/delete-apple') return handleAppleDelete(request, env, { supabase: SUPABASE, key: KEY, ctx });
    if (url.pathname === '/api/account/apple-revoke') return handleAppleRevoke(request, env, { supabase: SUPABASE, key: KEY, ctx });
    if (url.pathname === '/api/account/apple-revoke/selftest') return handleAppleSelfTest(request, env);
    if (url.pathname === '/api/hq-news') return handleHqNews(request, env);
    if (url.pathname === '/api/ai/match-columns') return handleMatchColumns(request, env);
    if (url.pathname === '/api/assist') return handleAssist(request, env, { later: (job) => ctx?.waitUntil(job) });
    if (url.pathname === '/api/assist/rewrite') return handleAssistRewrite(request, env, { later: (job) => ctx?.waitUntil(job) });
    if (url.pathname === '/api/assist/voice') return handleAssistVoice(request, env);
    if (url.pathname === '/api/assist/plan') return handleAssistPlan(request, env, { later: (job) => ctx?.waitUntil(job) });
    // F79 (R-328): online payments for gyms (pay.js). Off ("not switched on yet") until 0011 is applied.
    if (url.pathname.startsWith('/api/pay/')) return handlePay(request, env, url);
    // Billing step 3: a gym owner buys a MettleUp plan online; forwarded to the HQ Worker (billing.js). Off until HQ is set up.
    if (url.pathname === '/api/billing/checkout') return handleBillingCheckout(request, env);
    // R-506 (0076): the PUBLIC key the admin app's browsers subscribe to alerts with, from the HQ Worker (webKey.js).
    if (url.pathname === '/api/push/web-key') return handleWebKey(request, env);
    // F187 (R-383): sign-in codes by WhatsApp (phoneCode.js). Off ("available: false") until the token is in place.
    if (url.pathname.startsWith('/api/phone-code/')) return handlePhoneCode(request, env, url, rpc, { ctx });
    // R-392: Meta's news about each WhatsApp message (delivered / failed + why). Logs only (whatsappHook.js).
    if (url.pathname === '/api/whatsapp/hook') return handleWhatsAppHook(request, env, url);
    // F551: do WhatsApp messages still reach us? HQ's alarm and the outage watch read it (whatsappStatus.js).
    if (url.pathname === '/api/whatsapp/status') return handleWhatsAppStatus(request, env);
    // R-539: where the friend invite and "Become a member" links point (join.mettleup.fit once JOIN_HOST is set).
    if (url.pathname === '/api/links') return linksAnswer(env);
    // F207: which built features are switched on, for the admin app to show (switches.js; GYM_PAGES today).
    if (url.pathname === '/api/switches') return switchesAnswer(await withNewApp(env)); // R-1424: HQ says if the new member app is out
    // R-1334: the Hindi help videos on YouTube, for the member app and the gym panel (helpVideos.js).
    if (url.pathname === '/api/videos') return videosAnswer(request);
    if (url.pathname === '/api/lead') return env.LANDING === 'live' ? handleLead(request, env) : new Response('Not found', { status: 404 });
    // Launch I2: the landing page goes public only when the owner says yes (wrangler.jsonc vars.LANDING).
    if (url.pathname === '/home' || url.pathname.startsWith('/home/') || url.pathname === '/member-site' || url.pathname.startsWith('/member-site/')) {
      return env.LANDING === 'live' ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
    }
    if (url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    return env.ASSETS.fetch(request);
  },

  // #72 (30 Oct 2026): crash reports are kept 90 days.
  async scheduled(controller, env, ctx) {
    // F79: every 10 minutes, open payment links are checked with each gym's payment company (pay.js).
    if (controller && controller.cron === PAY_CRON) {
      ctx.waitUntil(
        scheduledPay(env).then(
          (n) => n && console.log('[pay] scheduled check: payments found', n),
          (e) => console.error('[pay] scheduled check failed', e instanceof Error ? e.message : 'error'),
        ),
      );
      // R-1325: a proof that was given stays 2 minutes for a lost answer; here the ones nobody asked for again are emptied.
      if (env.WEB) {
        ctx.waitUntil(
          emptyGivenProofs(env.WEB).then(
            (n) => n && console.log('[phone-inbound] given proofs emptied', n),
            (e) => console.warn('[phone-inbound] given proofs not emptied (D1 migration 0013 applied?)', e instanceof Error ? e.message : 'error'),
          ),
        );
      }
      return;
    }
    if (!env.WEB) {
      console.error('[crash] clean-up skipped: D1 binding WEB missing');
      return;
    }
    ctx.waitUntil(
      deleteOldCrashes(env.WEB).then(
        (n) => console.log('[crash] clean-up: deleted', n, 'reports older than 90 days'),
        (e) => console.error('[crash] clean-up failed', e),
      ),
    );
    // #73: the spoken-feedback counts per phone and per address are kept 7 days.
    ctx.waitUntil(
      deleteOldVoiceCounts(env.WEB).then(
        (n) => console.log('[voice] clean-up: deleted', n, 'counts older than 7 days'),
        (e) => console.error('[voice] clean-up failed', e),
      ),
    );
    // R-1327: what one owner's trial gyms used of the AI money, under a coded number, is kept for its month only.
    ctx.waitUntil(
      deleteOldOwnerRows(env.WEB).then(
        (n) => n && console.log('[assist] clean-up: deleted', n, 'owner rows of the months before'),
        (e) => console.error('[assist] clean-up failed', e instanceof Error ? e.message : 'error'),
      ),
    );
    // F187: WhatsApp code hashes and their counts are kept 2 days (phoneCode.js).
    ctx.waitUntil(
      deleteOldPhoneCodes(env.WEB).then(
        (n) => console.log('[phone-code] clean-up: deleted', n, 'rows older than 2 days'),
        (e) => console.warn('[phone-code] clean-up skipped (D1 migration 0012 applied?)', e),
      ),
    );
    // "Verify with WhatsApp": its waiting taps are kept 2 days (phoneInbound.js).
    ctx.waitUntil(
      deleteOldInbound(env.WEB).then(
        (n) => console.log('[phone-inbound] clean-up: deleted', n, 'rows older than 2 days'),
        (e) => console.warn('[phone-inbound] clean-up skipped (D1 migration 0013 applied?)', e),
      ),
    );
    // R-1283: the log of the app-review number is kept 1 year (phoneInbound.js).
    ctx.waitUntil(
      deleteOldReviewUses(env.WEB).then(
        (n) => console.log('[review-number] clean-up: deleted', n, 'rows older than 1 year'),
        (e) => console.warn('[review-number] clean-up skipped (D1 migration 0021 applied?)', e),
      ),
    );
    // F147: the friend page's address hashes are kept 2 days (friend.js).
    ctx.waitUntil(
      deleteOldFriendAsks(env.WEB).then(
        (n) => console.log('[friend] clean-up: deleted', n, 'address counts older than 2 days'),
        (e) => console.warn('[friend] clean-up skipped (D1 migration 0010 applied?)', e),
      ),
    );
    // R-946: once-only write ids are kept 2 days (once.js).
    ctx.waitUntil(
      deleteOldOnceKeys(env.WEB).then(
        (n) => console.log('[once] clean-up: deleted', n, 'ids older than 2 days'),
        (e) => console.warn('[once] clean-up skipped (D1 migration 0020 applied?)', e),
      ),
    );
  },
};

/** R-1374 (audit D-64): shorter than the 15 s that the pages wait, longer than a busy database that still answers. */
export const RPC_MS = 14_000;

/** A gym server function, called with the public app key: {status, data}. Throws when it cannot be reached or stays silent. */
async function rpc(fn, args) {
  const signal = AbortSignal.timeout(RPC_MS);
  const r = await fetch(`${SUPABASE}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal,
  });
  let data = null;
  try {
    data = await r.json();
  } catch (e) {
    if (signal.aborted || (r.ok && r.status !== 204)) throw e; // stopped or broken half-way: not an empty answer
    data = null;
  }
  return { status: r.status, data };
}

/**
 * gym_preview (migration 0007), or another kind's preview function (F147: friend_invite_preview, 0056),
 * kept 5 minutes per code. undefined = could not ask.
 */
const PREVIEW_MS = 3000;

async function preview(code, ctx, fn = 'gym_preview') {
  const cache = caches.default;
  const cacheKey = new Request(`https://cache.forgeai/${fn === 'gym_preview' ? 'preview' : fn}/${code}`);
  const hit = await cache.match(cacheKey);
  if (hit) return hit.json();
  try {
    // R-1013: at most 3 seconds; no answer = undefined (the page's "could not load", or Google Play with the code on Android).
    const r = await fetch(`${SUPABASE}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_code: code }),
      signal: AbortSignal.timeout(PREVIEW_MS),
    });
    if (!r.ok) return undefined;
    const gym = await r.json();
    const value = gym && gym.gymName ? gym : null;
    // R-1328: a join page that says "no" is asked again after 30 seconds: the owner may have just switched it on.
    const saysNo = fn === 'self_join_preview' && value && (value.closed || (!(value.plans || []).length && !value.trial));
    ctx.waitUntil(cache.put(cacheKey, new Response(JSON.stringify(value), { headers: { 'Cache-Control': `max-age=${saysNo ? 30 : 300}` } })));
    return value;
  } catch {
    return undefined;
  }
}

/** The two gym pages: what each one is called, and which static page it fills in. */
const JOIN = {
  asset: '/join',
  title: (g) => `Join ${g.gymName} on MettleUp`,
  // R-911 (owner, 5 Dec 2026 ~13:05 IST, "Yes, all 3"): no gym code in the WhatsApp or search preview either; the line is
  // the page's own (board words).
  desc: () => 'A free app to track your workouts, see your progress every week and send feedback or questions to your trainers.',
};
/** F147: a member's invite for a friend. The page names the member by first name only. */
const FRIEND = {
  asset: '/friend',
  fn: 'friend_invite_preview',
  title: (g) => (g.inviter ? `${g.inviter} invites you to ${g.gymName}` : `You are invited to ${g.gymName}`),
  desc: (g) => `Leave your name and number, and ${g.gymName} will call you about joining.`,
};
/** R-513: "Become a member" on the person's own phone. The page shows the gym's own plans and prices (read here). */
const SELFJOIN = {
  asset: '/join-online',
  fn: 'self_join_preview',
  title: (g) => `Become a member of ${g.gymName}`,
  desc: (g, env) => selfJoinDesc(g, env),
};

/**
 * The join page's preview line (WhatsApp, search). R-555: "Pay at the gym desk." is said only while join payments are
 * off (JOIN_PAY): once on, a gym may take the payment online, so the line says nothing about how they pay. PURE.
 */
export function selfJoinDesc(g, env) {
  if (g.closed) return `${g.gymName} is not taking sign-ups online right now.`;
  // F210 (supabase 0088): the owner's free trial is said first, only when it is on.
  const days = g.trial && Number.isInteger(g.trial.days) && g.trial.days > 0 ? g.trial.days : 0;
  // R-1325: nothing to pick (no plan, no free trial): the page itself sends them to the desk, so the preview says the same.
  if (!days && Array.isArray(g.plans) && g.plans.length === 0) return `${g.gymName} is not taking sign-ups online right now.`;
  const pick = days
    ? `You can try ${g.gymName} free for ${days} ${days === 1 ? 'day' : 'days'}, or pick a plan and send your details.` // owner yes 15 Nov 2026 ("yes to the trial words")
    : `Pick a plan and send your details to ${g.gymName}.`;
  return `${pick}${joinPayOpen(env) ? '' : ' Pay at the gym desk.'}`;
}
const CHECKIN = {
  asset: '/checkin',
  title: (g) => `Check in at ${g.gymName}`,
  desc: (g) => `Open this in the MettleUp app to check in at ${g.gymName}. Gym code ${g.joinCode}.`,
};

async function joinPage(request, env, ctx, url, code, kind = JOIN) {
  // html_handling serves /join.html at /join (and /checkin.html at /checkin). Never a "not modified" answer: the page carries this
  // gym's name and logo, so a browser's copy of another visit must not be reused.
  const ask = new Request(new URL(kind.asset, url), request);
  ask.headers.delete('If-None-Match');
  ask.headers.delete('If-Modified-Since');
  const page = await env.ASSETS.fetch(ask);
  if (!page.ok) return page;
  const gym = code ? await preview(code, ctx, kind.fn) : null;
  let rw = new HTMLRewriter();
  // R-579: the invite page shows each kind of phone its own way to the app (the visitor's kind and the stores).
  // R-911: the check-in page too (R-1239: an iPhone sees where to get the app).
  const byDevice = kind === JOIN || kind === CHECKIN;
  const ua = request.headers.get('User-Agent');
  if (byDevice) rw = rw.on('head', { element: (e) => e.append(appBoot(env, deviceOf(ua), ownView(ua)), { html: true }) });
  // R-1334: the gym link page shows "how to join" in Hindi, once that video is on YouTube.
  const video = kind === JOIN ? videosNow().join : '';
  if (video) rw = rw.on('head', { element: (e) => e.append(`<script>window.__VIDEO__=${JSON.stringify(video)};</script>`, { html: true }) });
  if (gym !== undefined) {
    // Inside a <script>: "<" escaped so a gym name can never close the tag.
    const json = JSON.stringify(gym).replace(/</g, '\\u003c');
    rw = rw.on('head', { element: (e) => e.append(`<script>window.__GYM__=${json};</script>`, { html: true }) });
  }
  if (gym) {
    const title = kind.title(gym);
    const desc = kind.desc(gym, env);
    rw = rw
      .on('title', { element: (e) => e.setInnerContent(title) })
      .on('meta[property="og:title"]', { element: (e) => e.setAttribute('content', title) })
      .on('meta[property="og:description"]', { element: (e) => e.setAttribute('content', desc) })
      .on('meta[name="description"]', { element: (e) => e.setAttribute('content', desc) });
    const logo = gym.brand && gym.brand.logoUrl;
    if (typeof logo === 'string' && logo.startsWith(`${SUPABASE}/storage/v1/object/public/gym-logos/`)) {
      rw = rw.on('head', { element: (e) => e.append(`<meta property="og:image" content="${logo.replace(/"/g, '&quot;')}">`, { html: true }) });
    }
  }
  const out = rw.transform(page);
  const headers = new Headers(out.headers);
  headers.set('Cache-Control', 'no-cache');
  headers.delete('ETag');
  headers.delete('Last-Modified');
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (byDevice) headers.set('Vary', 'User-Agent');
  return new Response(out.body, { status: !code || gym === null ? 404 : 200, headers });
}

/**
 * /dl/<tag>.aab: the release's Play bundle, passed through with a CORS header for the Play Console
 * page only (R-121, 25 Oct 2026). The browser tool cannot hand a 56 MB file to the console's upload
 * box, so the console page fetches it from here. The bundle is a public release file anyway.
 * /dl/<tag>/store-*.png does the same for the store icon, banner and screenshots attached to that release.
 */
async function playBundle(request, tag, file, type) {
  const cors = { 'Access-Control-Allow-Origin': 'https://play.google.com', Vary: 'Origin' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET' } });
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const r = await fetch(`${REPO}/releases/download/${tag}/${file}`, { headers: { 'User-Agent': 'forgeai-panel' } });
  if (!r.ok) return new Response('Not found', { status: 404, headers: cors });
  const headers = { ...cors, 'Content-Type': type, 'Cache-Control': 'no-store' };
  if (r.headers.get('Content-Length')) headers['Content-Length'] = r.headers.get('Content-Length');
  return new Response(r.body, { headers });
}

/** 302 to the newest release's APK; the tag is looked up at most every 10 minutes. */
async function latestApk(ctx) {
  const cache = caches.default;
  const cacheKey = new Request('https://cache.forgeai/latest-tag');
  let tag = null;
  const hit = await cache.match(cacheKey);
  if (hit) tag = await hit.text();
  if (!tag) {
    try {
      const r = await fetch(`${REPO}/releases/latest`, { redirect: 'manual', headers: { 'User-Agent': 'forgeai-panel' } });
      const m = /\/releases\/tag\/(v[0-9][0-9A-Za-z.\-]*)$/.exec(r.headers.get('Location') || '');
      if (m) {
        tag = m[1];
        ctx.waitUntil(cache.put(cacheKey, new Response(tag, { headers: { 'Cache-Control': 'max-age=600' } })));
      }
    } catch {
      tag = null;
    }
  }
  const to = tag ? `${REPO}/releases/download/${tag}/mettleup-${tag}.apk` : `${REPO}/releases/latest`;
  return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store' } });
}

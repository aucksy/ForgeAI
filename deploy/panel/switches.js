// Switches that open a built feature to everyone at once (the owner's hard rule "show a feature only when it is on":
// no menu row, step, label, assistant page or help article for something that does not work yet).
// Each is a var of this Worker (wrangler.jsonc vars, or the Cloudflare dashboard). A new value takes effect on the next
// request; the admin app asks GET /api/switches when it opens and at most once an hour after that (R-1264)
// (apps/dashboard/src/crm/gympage/pagesOpen.ts), so everything appears together with no reload.
//
// GYM_PAGES = "live": F207 gym web pages are open to visitors (join.mettleup.fit/<gym>, gymPageServe.js). The same
// switch shows the admin app's "Your web page" row and screen, Set up your gym's step, "Asked on your web page" on an
// enquiry, the assistant's "Your web page" page (assistCatalogue.js) and the help article (helpArticles.js).
//
// JOIN_PAY = "live" (R-555, 15 Nov 2026): pay online on the join page (joinPay.js: app.mettleup.fit/m/<CODE> and the gym
// web page's "Become a member"). Held by the owner ("HOLD that deploy for payments until a full payment test sweep
// passes"): while off, every join page says pay at the desk, exactly as before, and the admin app hides the owner's
// "Take payments when people join online" switch, the help article and the Approve line on Today's "Joined online".
// Even when live, visitors are offered a payment company's link only when payments are live (PAY_LIVE "on"): never a
// test-mode payment for the public. A plain UPI ID needs no company, so it is offered either way.
//
// PAGE_AI = "live" (F208, R-538, 15 Nov 2026): the AI helper chat on the gym web page (pageChat.js). It needs GYM_PAGES
// live too (no page, no chat). Off: the page shows no chat box, the chat addresses are "not here", and the admin app
// hides the owner's "AI helper on your page" switch and the chat inside an enquiry. The gym server's 0094 is not live
// either (it needs the owner's yes).
//
// LOCATION_APP_OUT = "live": app 0.89.0 is on Google Play for everyone, so the live help has the 2 articles about check-in
// by location (helpArticles.js). It opens by itself, with no deploy: while the var is "off", the help asks HQ
// (withNewApp below; deploy/hq/newAppOut.js says yes from the tap "Start the offer" on). The admin app hears the same as
// `newApp` (R-1424: the step "Let members check in by location" of "Set up your gym" waits for it).
//
// AI_CREDITS_CHARGE = "on" (questionCredits.js; its own value, older than this file): members' AI answers are taken
// from the gym's AI credits. The admin app shows the credits sheet's "AI answers for members" and the question counts
// only while it is on (aiCharge below): with it off nothing is charged, so nothing is shown about charging.

/** Is the switch named `name` on? Only the value "live" is on; an unknown name, no env or any other value is off. */
export function switchOn(env, name) {
  return typeof name === 'string' && Boolean(env) && env[name] === 'live';
}

/** F207: are gym web pages open to visitors? */
export function gymPagesOpen(env) {
  return switchOn(env, 'GYM_PAGES');
}

/** R-555: is pay online on the join page open? (held: off until the owner's payment sweep passes) */
export function joinPayOpen(env) {
  return switchOn(env, 'JOIN_PAY');
}

/** F208: is the AI helper chat on gym web pages open? Only with the pages themselves open. */
export function pageAiOn(env) {
  return gymPagesOpen(env) && switchOn(env, 'PAGE_AI');
}

const HQ_NEW_APP = 'https://hq.mettleup.fit/new-app/status';
const NEW_APP_WAIT_MS = 1_500;

/** R-1408: `env` for the help and for GET /api/switches, with LOCATION_APP_OUT "live" when HQ says that the new app is out. No answer = as before. Never throws. */
export async function withNewApp(env) {
  if (switchOn(env, 'LOCATION_APP_OUT') || !env?.HQ_PUSH) return env;
  try {
    const res = await env.HQ_PUSH.fetch(HQ_NEW_APP, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(NEW_APP_WAIT_MS) });
    if (res.ok && (await res.json()).out === true) return { ...env, LOCATION_APP_OUT: 'live' };
  } catch (e) {
    console.warn('[switches] is the new app out? HQ did not say', e instanceof Error ? e.message : 'error');
  }
  return env;
}

/** R-555: are AI questions charged on the gym's credits? questionCredits.js reads the same value. */
export function aiChargeOn(env) {
  return Boolean(env) && env.AI_CREDITS_CHARGE === 'on';
}

/** GET /api/switches: what the admin app may show. Never cached for long: switching on shows within minutes. */
export function switchesAnswer(env) {
  return new Response(JSON.stringify({ gymPages: gymPagesOpen(env), joinPay: joinPayOpen(env), aiCharge: aiChargeOn(env), pageAi: pageAiOn(env), newApp: switchOn(env, 'LOCATION_APP_OUT') }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

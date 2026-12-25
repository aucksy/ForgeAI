# Design: fewer-calls-from-a-desk (R-1264)

All paths are at commit 3b841ea36. "Our server" = the Cloudflare Worker forgeai-panel. "Gym server" = Supabase.

## 1. What is true about the limit

| Question | Answer | Proof |
| --- | --- | --- |
| How large, and when does it start again? | 100,000 a day on the free plan; midnight UTC = 05:30 India time | Cloudflare docs, Workers limits (read 25 Dec 2026). deploy/hq/usage.js counts all our Workers together |
| Do plain files count? | No, "free and unlimited", but only when they do not start our Worker. We set `run_worker_first: ["/*", "!/assets/*"]`, so all files except /assets/ do count | Docs, Static assets billing; deploy/panel/wrangler.jsonc |
| Does an answer from the cache count? | Yes. "Billed at the same per-request rate". So caching does not help | Docs, Workers pricing |
| Calls that our Worker makes itself | Do not count (subrequests, service bindings) | Docs, Workers pricing |
| Timer runs of a Worker (crons) | NOT PROVEN from the docs. We count them, to be safe | The pricing page shows an hourly cron as "720 requests/month" |
| Which gym server calls go through us? | All of them: panel (lib/serverAddress.ts `serverBase`) and app (apps/mobile/app.json `supabaseProxyUrl`). The direct address is used only for 10 minutes after ours failed | Code |
| Over the limit, what does a visitor see? | Every path that starts our Worker gets an error answer (docs: 429 for `run_worker_first` paths; the limits page names error 1027). So the panel page, the website, /j/, /c/, /m/ and /api/ stop. Files in /assets/ still come | Docs, both pages. NOT PROVEN on our own site |
| "Fail open"? | Not set. The docs offer the switch on a "route". All our 7 addresses are custom domains, and the docs name no such switch for them. With no Worker there is also nothing behind them that could answer | wrangler.jsonc; docs |
| Do open apps stop on a limit day? | Not fully. The answer has no `X-Forge-Proxy` stamp, so both apps go direct for 10 minutes. The request that met the limit fails, again every 10 minutes. Payments, check-ins and member changes of the panel do NOT fail: `pushOnce` sends the same push again after 1.5 seconds with the same push id, and that one goes direct. The other saves (an answer to a member, an order, an offer) and the opening of the panel fail | serverAddress.ts `proxyFailed`; data/cloud.ts lines 1205 to 1224; mobile cloud/address.ts |
| May the panel's page talk to the gym server directly? | Yes. The page's own security rule already names that address in `connect-src` | apps/dashboard/public/_headers |
| Does the gym server see the right caller on the direct way? | Yes. `_caller_ip()` (0178) takes our signed header first, else the address that the gym server's own Cloudflare saw. No look of D1 uses the address: only sign-in and the first whole load do, and both stay on our address | supabase/migrations/0178, lines 57 to 84 and 169 to 173. If 0178 is live: NOT PROVEN, and not needed here |
| Does the gym server allow the call from another address (CORS)? | Expected (the 10-minute second way depends on it). NOT PROVEN: task 0.4 reads it one time, with the time that the browser may remember the permission (`access-control-max-age`) | - |
| What did Cloudflare measure? | 25 Dec 2026, 05:30 to 06:42: 3,154 requests with 2 real gyms = about 2,630 an hour. If every hour were like that: about 63,000 a day. Which part comes from open panels is NOT KNOWN: task 0.5 reads it before the build | Told by the main chat, 25 Dec 2026 |

## 2. Every repeated request of one open panel

"Hidden" = the tab is not in view. Per hour, owner, Today page open, no online payments.

| No | Look | Where | Every | In view | Hidden | After, in view |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Records (`crm_pull`) | store.tsx `REFRESH_MS` | 15 s | 240 | 0 | 0 |
| 2 | A new PIN waits (`staff_new_pin_asks`) | auth/NewPinAsks.tsx | 30 s | 120 | 0 | 0 |
| 3 | Alerts (`owner_alert_list`) | ui/NeedsYou.tsx | 60 s | 60 | 0 | 0 |
| 4 | Shop orders (`owner_orders`) | shop/ShopProvider.tsx | 60 s | 60 | 0 | 0 |
| 5 | Rewards to give (`owner_offers`), Today only | ui/screens/Today.tsx | 60 s | 60 | 0 | 0 |
| 6 | Five lists of Needs you (`owner_plan_requests`, `owner_phone_links`, `owner_question_count`, `owner_talk_count`, `owner_alert_settings`) | logic/needsPoll.ts | 5 min | 60 | 0 | 0 |
| 7 | Alerts again, 3 s after those lists | ui/NeedsYou.tsx | 5 min | 12 | 0 | 0 |
| 8 | Menu count of messages (`owner_talk_count`) | ui/MemberMessageParts.tsx | 3 min | 20 | 0 | 0 |
| 9 | AI credits, owner only (`owner_ai_wallet`) | assistant/useAssistant.ts | 5 min | 12 | 0 | 0 |
| 9b | Counted AI questions, owner only (`owner_ai_questions`; found by the count test after the review) | assistant/useAssistant.ts | 5 min | 12 | 0 | 0 |
| 10 | Birthday wish (`owner_auto_reminders`, `owner_app_members`), Today | shop/birthdayAuto.ts | 5 min | 24 | 0 | 0 |
| 11 | Who opened WhatsApp (`desk_message_marks`), Today | shop/messageMarks.ts | 5 min | 12 | 0 | 0 |
| 12 | Renewal payments (/api/pay/renews), Today | ui/PlanRequestsCard.tsx | 2 min, also with payments off | 30 | 0 | 0 (12 with payments on) |
| 13 | Features that are on (/api/switches) | gympage/pagesOpen.ts | 5 min, **also hidden** | 12 | 12 | 1 |
| 14 | News of MettleUp (/api/hq-news) | ui/WhatsNew.tsx | 15 min | 4 | 0 | 4 |
| 15 | The "new version" question (/) | logic/panelUpdate.ts | 1 h | 1 | 0 | 1 |
| | **Sum** (727 without row 9b, which was found later; the sums below and in the proposal use 727) | | | **739** | **12** | **6** |

Rows 1 to 11 = 680, all through /sb. On another page than Today the sum is 601. A trainer also has the menu count of questions (20). A gym with online payments also has the paid-online look (12) and, with a join waiting, the join payments (30).

**Looks that run only on another page or for a short time.** They are part of the count of task 1.6 too.

| Look | Where | Every | Way after this change |
| --- | --- | --- | --- |
| Is the new PIN ready (`staff_new_pin_state`), only while a signed-out person waits on that page | auth/NewPinWaiting.tsx | 5 s (720 an hour) | direct (in `LOOKS`) |
| App members (`owner_app_members`), Members page | shop/AppMembers.tsx | 60 s | direct |
| Products (`owner_products`), Shop page | shop/ShopScreen.tsx | 60 s | direct |
| Sent messages (`owner_messages`, `owner_app_members`), Messages page | shop/MessagesSection.tsx | 2 min | direct |
| Offers (`owner_offers`), Messages page | shop/OffersSection.tsx | 2 min | direct |
| Menu count of questions (`owner_question_count`) | ui/QuestionParts.tsx | 3 min | direct |
| Move to the new address (/api/moved one time, then the "is it up" check), only on the old address | move/MoveBanner.tsx | 5 s | ours, not changed |
| A payment link on the screen (/api/pay), only while it is open | pay/CollectOnline.tsx | 4 s | ours, not changed |
| Paid online, join payments, closing of requests (/api/pay), only with payments on | pay/paidOnlineJob.tsx, ui/JoinedOnlineCard.tsx | 5 min, 1 min | ours, not changed |
| Answer to a help question (our server), only while one waits | ui/screens/Feedback.tsx | 5 s | ours, not changed |
| Open questions to trainers (`owner_questions`), in the round of the five lists, while one waits | ui/NeedsYou.tsx | 5 min | direct (in `LOOKS`) |
| Alerts of another branch on this device (`owner_web_push_on`) | ui/NeedsYou.tsx | 5 min | direct (in `LOOKS`) |
| Verify with WhatsApp (/api/phone-code/inbound/status), a chain of `setTimeout` (found at the build) | auth/WhatsAppVerify.tsx | 2.5 s | ours, not changed: it is part of a sign-in |
| "Send a test alert" (`owner_test_alert`), only after that tap, a chain of `setTimeout` (found at the build) | ui/AlertsCards.tsx | 5 s, later 20 s | ours, not changed: rare and short |

Timers that ask no server: assistant/ui/VoiceSheet.tsx, assistant/voice.ts, auth/WhatsAppVerify.tsx (the 1-second clock), shop/ShopProvider.tsx line 131, store.tsx line 211, ui/RefreshButton.tsx, ui/screens/EntryMachines.tsx, ui/screens/Trainers.tsx.

**One gym, one day** (three devices open for 14 hours):

| Part | Today | After |
| --- | --- | --- |
| Device A in view 14 h | 10,178 | 84 |
| Device B in view 4 h, hidden 10 h | 3,028 | 24 |
| Device C in view 1 h, hidden 13 h | 883 | 6 |
| Opening the page 10 times on each: files (5 each, after: 1 each) | 150 | 30 |
| One-time reads at each opening (about 10; estimate) | 300 | 300 |
| Saves of the desk (estimate) | 150 | 150 |
| **Sum** | **14,689** | **594** |
| Worst case, all three in view 14 h | 31,134 | 732 |

**One member a day** (R-815 read this from the code on an older commit; not counted again): about 15 calls each time the app comes to the front, about 7 for each visit of the Gym tab, with waits of 1 minute to 1 hour between some of them = about 50 a day. The WhatsApp step in "find my gym" asks every 3 seconds (20 a minute), only while a person verifies. 120 of 300 members in the app = 6,000 a day; all 300 = 15,000.

**Our own robots, a day** (fixed, no growth with gyms): HQ timers 1,442, panel timers 145, HQ's own outage look 720, the GitHub watch 1,296, one open HQ page 1,440 = about 5,040. The phone tests in the cloud also use the live address: number NOT KNOWN.

**So:** (100,000 - 5,040) / 10,178 = 9 desks today. Gyms of 300 members: (100,000 - 5,040) / (14,689 + 6,000) = 4 today; / (594 + 6,000) = 14 after this change; / (594 + 1,200) = about 50 after the app change. In the worst case (31,134 and all 300 members): 2, then 6, then about 25.

## 3. The changes, largest effect first

### D1. The repeated looks go to the gym server directly (680 of 727)

File: apps/dashboard/src/lib/serverAddress.ts. The callers and the timers do not change. Copy this code; only the words of the warnings are free.

New, exported:
```ts
/** R-1264: what an open panel asks again and again. Only reads: sending one two times changes nothing. */
export const LOOKS: ReadonlySet<string> = new Set([
  'crm_pull', 'staff_new_pin_asks', 'staff_new_pin_state', 'owner_alert_list', 'owner_alerts', 'owner_alert_settings',
  'owner_orders', 'owner_offers', 'owner_plan_requests', 'owner_phone_links', 'owner_question_count', 'owner_talk_count',
  'owner_ai_wallet', 'owner_auto_reminders', 'owner_app_members', 'owner_products', 'owner_messages', 'desk_message_marks',
  'owner_ai_questions', 'owner_questions', 'owner_web_push_on',
]);
/** The direct address has this long for the first sign of an answer, and this long for the whole answer. */
export const DIRECT_WAIT_MS = 4_000;
export const DIRECT_WHOLE_MS = 8_000;
/** After the second failure in a row the direct address is tried again only after this long (after the first: FALLBACK_MS). */
export const AGAIN_MS = 60 * 60_000;
/** A save that Cloudflare refused is sent again only this soon: later the screen has given up (shop/api.ts, 15 seconds). */
export const RESEND_WITHIN_MS = 5_000;
/** The name of the look, or null. `path` starts after the base. The first whole load (p_since 0) is no look: the gym's log keeps it. PURE. */
export function lookOf(path: string, body: unknown): string | null {
  const fn = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(path)?.[1];
  if (fn === undefined || !LOOKS.has(fn)) return null;
  if (fn === 'crm_pull' && !(typeof body === 'string' && /"p_since":\s*[1-9]/.test(body))) return null;
  return fn;
}
```

`routedFetch`, the whole new body (`call` and the types stay as they are):
```ts
  let directUntil = 0; // our address failed: the direct one until then (as today)
  let ourUntil = 0; // R-1264: the direct address failed: ours until then
  let fails = 0; // failures of the direct address in a row
  let proven = false; // a look came back the direct way since the last failure
  let recordsUntil = 0; // the records hung the direct way, though smaller answers pass: ours for them until then
  let trying = false; // after a failure one look at a time tries again
  const fail = (why: string, e?: unknown) => {
    if (now() < ourUntil) return void console.warn(`[server] our address failed (${why}); the direct one does not work here either`, e ?? '');
    directUntil = now() + FALLBACK_MS;
    console.warn(`[server] our address failed (${why}); the direct one for 10 minutes`, e ?? '');
  };
  /** The whole answer of the direct address, or null when the direct way did not work. Throws only when the caller cancelled. */
  const tryDirect = async (path: string, init?: RequestInit): Promise<Response | null> => {
    const stop = new AbortController();
    const given = init?.signal;
    const pass = () => stop.abort();
    if (given?.aborted) stop.abort();
    given?.addEventListener('abort', pass);
    const first = setTimeout(pass, DIRECT_WAIT_MS);
    const whole = setTimeout(pass, DIRECT_WHOLE_MS);
    try {
      const res = await call(direct + path, { ...init, signal: stop.signal });
      clearTimeout(first);
      const text = await res.text(); // the whole answer inside the time: a half-blocked network must not hold the desk
      if (!/json/i.test(res.headers.get('Content-Type') ?? '')) return null; // the gym server always answers a look in JSON
      return new Response(text, { status: res.status, statusText: res.statusText, headers: res.headers });
    } catch (e) {
      if (given?.aborted) throw e;
      return null;
    } finally {
      clearTimeout(first);
      clearTimeout(whole);
      given?.removeEventListener('abort', pass);
    }
  };
  return (async (input: unknown, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    const ours = url.startsWith(proxyBase + '/') && (typeof input === 'string' || input instanceof URL);
    const path = ours ? url.slice(proxyBase.length) : '';
    const startedAt = now();
    const look = ours ? lookOf(path, init?.body) : null;
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    // 1. A look: the direct address first. The records (crm_pull) hold the desk's queue, so they never try a way that is not proven.
    if (look && online && now() >= ourUntil && (look === 'crm_pull' ? proven && now() >= recordsUntil : fails === 0 || !trying)) {
      trying = true;
      let res: Response | null;
      try {
        res = await tryDirect(path, init);
      } finally {
        trying = false;
      }
      if (res) {
        if (now() >= ourUntil) {
          proven = true;
          fails = 0;
        }
        return res;
      }
      // 2. The same look through our address, whatever `directUntil` says: the direct one just failed.
      proven = false;
      const second = await call(input, init); // no answer here too: the internet is gone, nothing is remembered
      if (proxyFailed(second)) throw new TypeError('Failed to fetch');
      // A network can let small answers through and hold the records: each new try of them would hold a save (R-1264 review).
      if (second.status < 500 && look === 'crm_pull') recordsUntil = now() + AGAIN_MS;
      if (second.status < 500 && now() >= ourUntil) {
        fails += 1;
        proven = false; // another look may have come back between the two asks (test j2)
        ourUntil = now() + (fails === 1 ? FALLBACK_MS : AGAIN_MS);
        directUntil = 0;
        console.warn('[server] the direct address did not answer; ours for a while');
      }
      return second;
    }
    // 3. Everything else: as before R-1264, and not the direct address while it is known not to work (but see `refused`).
    if (ours && now() < directUntil && now() >= ourUntil) return call(direct + path, init);
    const viaProxy = url.startsWith(proxyBase + '/');
    try {
      const res = await call(input, init);
      if (viaProxy && proxyFailed(res)) {
        // D3a: Cloudflare refused it before our code ran (the free requests of the day are used up), so the gym server never got
        // it. Our address stays shut until 05:30, so the direct one is used now, also when it failed before.
        const refused = ours && res.status === 429 && res.headers.get(STAMP) === null;
        if (refused) ourUntil = 0;
        fail(`answer ${res.status} without the gym server's stamp`);
        if (refused && now() - startedAt <= RESEND_WITHIN_MS) return call(direct + path, init);
      }
      return res;
    } catch (e) {
      if (viaProxy && !(e instanceof DOMException && e.name === 'AbortError')) fail('no answer', e);
      throw e;
    }
  }) as unknown as Fetch;
```

Why it is so:
- **The whole answer has a limit, not only its first sign.** Each panel call gives up after 15 seconds (shop/api.ts `TIMEOUT_MS`). A network that lets the first part through and holds the rest would use up these 15 seconds, our address would never be asked, and the desk would stand on "offline" with every look (critic, find 1).
- **`crm_pull` only on a proven way.** All records and saves of the desk stand in one queue (data/cloud.ts `serial`). A look that hangs there makes a payment wait. The other looks run beside the queue, so they do the test. On a blocked network a save waits at most one time, when the block begins.
- **10 minutes, then 1 hour.** No switching back and forth: on a blocked network one look loses up to 8 seconds after 10 minutes, then one in each hour.
- **Both ways never point at each other.** While the direct address is known not to work, a short fault of ours does not send the desk there for 10 minutes (today it does). One exception: a 429 without the stamp is no short fault. Our address stays shut until 05:30, so the direct one is used at once, also when it rests (code review, find 1).
- **The records rest longer.** On a network that lets small answers through and holds the records, each new try of them would hold a save. After one such failure the records use our address for an hour, whatever the other looks say (code review, find 2).
- **Not JSON = not the gym server** (a login page of a wifi, a page of a filter): our address is asked.

Why a list of names and not "all reads": a new function goes through our address until somebody puts its name here and has seen that it only reads. Seen for all 21 in supabase/migrations: 17 only read. `owner_questions` deletes questions older than 180 days (0053), each time the same. `crm_pull` marks the sign-in as used at most once an hour (0178). `owner_offers` tidies old offers (0025). `owner_ai_wallet` gives the free credits of the month, under a lock (0071). All four run again and again today from several devices.

**No older data than before.** Both ways end at the same database; there is no copy that lags. Records and record saves stand in one queue, so they never overtake each other. The other lists drop an old answer by a turn number that is taken when the look starts (NewPinAsks `turn`, ShopProvider and Messages `gate`, NeedsYou `step`), so it does not matter which way is faster. App members and Offers have no such guard today; nothing changes for them.

What stays on our address: every save, sign-in, the first whole load, pictures, and each function that is not in the list. So the phone message after a save (proxy.js `pushAfter`) works as today.

What the direct way does not have, and why no look needs it: the signed caller address (only sign-in and the first load read it), the `nosniff` and `sandbox` headers (they matter only when an answer is opened as a page; these are read by code), the push to phones (only 4 saves). Paused gyms, ended sign-ins and roles are decided in the database, on both ways. The support window and its log are in the database too.

What the desk loses: nothing on a good network. The browser first asks for permission (one extra short call for each function; how often: task 0.4).

### D2. The panel asks our server only what it needs (41 of 727 in view, 12 of 12 hidden)

a. apps/dashboard/src/crm/ui/PlanRequestsCard.tsx: read `state` with `useDeskPay()` (as JoinedOnlineCard.tsx does). **Changed at the build:** `state.on` is true for EVERY gym (deploy/panel/pay.js `deskState`), so it cannot say "takes online payments". `payOn = takesRenewPays(state, joinPay, upiId)`, the same rule as our server's `renewOffer`: JOIN_PAY live, the owner's app switch on, and a company or a UPI ID. Load the renewals one time when the card opens, for every gym (an old payment never gets lost from the screen); when no answer came, the next look asks again until one comes. Repeat only while `payOn`. While nobody knows the payment state (no internet, a server error) it goes on too, when JOIN_PAY is live (`asksRenewsAgain`). The rule and the timer are in logic/renewLooks.ts (`RENEW_PAYS_EVERY_MS = 5 * 60_000`), because the test lane draws no page. Loss: a renewal that was paid online shows up to 3 minutes later on this card. An alert still makes it look at once. Online payments are off for all gyms today.

a2. (code review, finds 4 and 5) The same timer in two more places. pay/paidOnlineJob.tsx: again and again only in a gym that has, or had, a payment company (`hasPayCompany`: a connection row, also a disconnected one, because a late payment can still come); the one look at the start, the look after a failed save and Refresh stay for every gym as before. ui/JoinedOnlineCard.tsx: again every 2 minutes while JOIN_PAY is live or a payment of the list is open; else until one answer came. The owner's own switch does not stop it, because "Make member" trusts this list.

b. apps/dashboard/src/crm/gympage/pagesOpen.ts: `watch()` uses `startVisiblePoll` with `LOOK_MS = 15 * 60_000`, in place of its own focus, visibility and interval code. New `CHECK_GAP_MS = 60 * 60_000`: a look asks only when the last REAL answer is an hour old or there is none. The time of the last real answer is `Date.now()` in a module variable; `setSwitchesForTests` sets it back to none. A direct call of `checkPagesOpen()` asks always, as today. A switch changes only with a deploy (wrangler.jsonc, "SWITCHES CHANGE IN THIS FILE"), and after a deploy the "new version" line also comes. Loss: an open panel shows a new feature within 75 minutes, not 5. The same is true for a feature that is switched OFF: an open panel can show it for up to 75 minutes more. A reload shows it at once, both ways.

c. The same file, `checkPagesOpen`: an answer with status 429 or 500 and more keeps what was known (today it turns all features off on the screen). Any other answer without JSON stays "off", as today.

### D3. A limit day does not stop a desk (0 of 727; the largest effect for people)

a. serverAddress.ts, step 3 of D1: an answer with status 429 and WITHOUT the stamp was given by Cloudflare before our code ran, so the request never reached the gym server. The same request goes ONE time to the direct address, at most 5 seconds after its start, also while the direct address rests: nothing was saved yet, and our address cannot answer before 05:30. Every other answer without a stamp, and no answer at all: as today, never sent again. A 429 with the stamp comes from the gym server: given back as it is.

**A payment, step by step** (read in the code, 25 Dec 2026). `crm_push` carries a push id. In the database it locks the gym's row, looks for the push id, and gives the old version back when it is there (0024, lines 63 to 67 and 160 to 163). So:
- Cloudflare says 429: the payment goes direct at once, one time.
- The direct way gives no answer after the gym server saved it: `pushOnce` sends the same push id again; the gym server answers "I have it" and saves nothing.
- Both ways give nothing: the payment is kept on the device with its push id, and sent when a way works (`keepIfStuck`, outbox.ts).
- Another status than 429 (an error page of Cloudflare with 5xx): not sent again here; `pushOnce` does it, with the same push id.
Saves without a push id (an answer to a member, an order step, an offer) go again only after an unstamped 429, which means that the gym server never saw them. No answer is never sent again.

b. apps/dashboard/public/sw.js, `page(req)`: when the answer has status 429 or 500 and more, give the kept page (`caches.match(SHELL)`) if there is one; else the answer. Not for other statuses. Nothing is kept from such an answer (as today).

c. The same file, `file(req)`: when the path starts with /assets/ and the answer is not ok, or is a page (`isPage`), give the kept file (`caches.match(req)`) if there is one; else the answer. Without this, a panel that was last opened before a deploy stays EMPTY on a limit day: the kept page names old script files, our site answers a file that is gone with the normal page and status 200, and today `file` gives that page back as the script although the right file is kept.

d. The same file, `SKIP`: `/dl/` (our release files) is never answered by the kept panel.

What still does not work on a limit day, and we say it: the AI Assistant, online payments, help questions, the news of MettleUp, the website and the join pages. A message to a member after a save leaves with the timer of HQ and not at once; if that timer runs over the limit is NOT PROVEN.

Loss: none. A new device on a limit day still sees the error page. The words of Cloudflare's page are not ours.

### D4. Small files do not start our server (4 of 5 files for each opening)

deploy/panel/wrangler.jsonc: `"run_worker_first": ["/*", "!/assets/*", "!/sw.js", "!/manifest.webmanifest", "!/favicon.ico", "!/favicon.svg", "!/icons/*", "!/brand/*", "!/vendor/*", "!/move.js"]`. Change the comment above it and the first lines of worker.js to say the same.

Seen in hosts.js: these paths are served the same on all hosts, except that the other three names (www.mettleup.fit, mettleup.in, www.mettleup.in) now give the file and not a redirect, which nobody sees. When join.mettleup.fit gets its address later, these files answer there too; its pages start no offline helper (read in join-online.html and friend.html), so nothing happens. The rules of _headers stay for them. The test deploy/panel/hosts.test.mjs line 218 holds the old list word for word: change it to the new list. /home/, /member-site/, the legal pages and every page keep our code, because of the host rules and the LANDING switch.

### D5. The same turn in the member app (linked change, next app release)

Not built here. File: apps/mobile/src/cloud/address.ts, `routedFetch`: the same step 2 for a list of the app's reads, and the same rule for 429. The list must be made from the app's code at that time, with the same rule (only reads). Android and iPhone in one release; the watches make no server calls. Condition: D1 is live for 7 days, and the panel shows no rise of "our address" warnings. Guess of the effect: 50 to about 10 requests for each member a day. Phones that do not update keep the old way.

### D6. What the gym server (Supabase) gets

The number of looks there does not change: today our server passes each one on. New are only the permission calls of the browser: about 14 functions on Today, each again when the browser forgets (Safari: after at most 10 minutes = up to 84 an hour beside the 680 looks; Chrome: after at most 2 hours). If the gym server gives no time (`access-control-max-age`), each look becomes two: task 0.4 stops the build then.

The free plan of the gym server has its own limits, and this change does not make them smaller: 5 GB of outgoing data a month (from memory; read it again in task 0.5), and 1 GB of log lines a month (above it Supabase does not bill the free plan, but sends a mail and starts a "grace period"; reading of logs is limited to 100 times the log size, not enforced yet; docs read 25 Dec 2026). So "14 gyms fit" is true for Cloudflare only. For the gym server it is NOT KNOWN: task 0.5 reads its usage page. MettleUp pays nothing on the free plan; a change of plan there is the owner's decision.

## 4. Impact map

| Place | What the change touches | Scenario |
| --- | --- | --- |
| Alerts in seconds (R-1256: sw.js `tellPages`, logic/panelNews.ts, visiblePoll.ts) | Same timers and same ring; only the address changes | still works: a new alert shows in seconds |
| "New version" line (panelUpdate.ts, UpdateLine.tsx) | Asks "/" as today; sw.js answers only page openings, not this question | still works: the new version line |
| Paused gym, ended sign-in | The gym server decides on both ways | still works: a paused gym; still works: a sign-in that ended |
| Offline desk (data/cloud.ts `pullNow`, outbox.ts) | An error of both ways must still be a network error (`isNetworkFailure`) | still works: a desk without internet |
| Two devices of one gym | Same 15 seconds | still works: two desks see each other |
| Demo gym (demoLock.ts) | Asks nothing, as today | still works: the demo gym |
| Test server of the panel journeys, previews | Not on our hosts, so `serverBase` gives the direct address and no new code runs | unit tests and the live read prove D1 |
| Gym web pages parts (usePagesOpen, useJoinPayOn, useAiChargeOn, usePageAiOn) | Later news of a switch | still works: features that are on |
| Website, join, check-in and receipt pages | Icons and vendor files come without our code | still works: the public pages |
| Old address forgeai.aakashpahuja.in | Same code (`OUR_HOSTS`) | still works: the old address |
| The desk's queue of records and saves (data/cloud.ts `serial`) | A look that hangs would hold a save | a save never waits for a test of the direct way |
| Phone message after a save (proxy.js `pushAfter`) | Not run for a save that went direct on a limit day; HQ's timer sends it | a save |
| Tests that switch a feature on and only bring the page to the front (e2e webpage-uat lines 187 and 204, pagechat-uat lines 97 and 257) | They wait for a new answer at once; D2b asks only after an hour | task 1.5 |
| HQ weekly count (deploy/hq/usage.js) | Smaller numbers | none needed |
| Privacy notice | The data goes to the same two companies as today; the notice names both, and its words stay true | none needed (task 5.4, read) |

Source of truth: the gym server for records and alerts; our server for switches and MettleUp's news. Refresh: the timers of section 2, the ring, focus, and the Refresh button. Android and iPhone: the panel is the same web page on both; an iPhone keeps the page only when it was put on the home screen or opened before.

## 5. Risks

- **CORS or a network blocks the direct way.** Then the panel works as today through our address, and the sum for such a desk is that of today. Lost time: up to 4 seconds when nothing comes, up to 8 seconds when half an answer comes; for the looks at the opening, then for one look after 10 minutes, then for one look in each hour. Never for the records after the first failure.
- **A look is sent two times** (the time was over, but the gym server did the work). All names in the list are safe for that.
- **A computer that slept** can count one look as failed when it wakes. Then our address is used for 10 minutes. No harm.
- **An old open tab** keeps the old code and asks our server as before, until somebody loads it new. The "MettleUp was updated" line asks for that within an hour. So the numbers fall over some days, not at once.
- **The way back:** empty the list `LOOKS` and deploy. A tab that is open then keeps the direct way until it is loaded new; its second way through our address still works by itself.

## 6. A smaller first step?

Looked at, not taken. The danger is in one function (`routedFetch`), not in the number of names, so a shorter list is not safer. With only the 15-second and 30-second looks (plus D2 to D4): about 6,700 requests for one gym a day in place of 594, and 7 gyms in place of 14. With only D2 to D4 and no new way: 6 of 100 looks less.

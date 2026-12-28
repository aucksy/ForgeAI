# Tasks: pause-request-told

Part A is the Admin lane (database, HQ, panel). Part B is the Mobile lane. Part B needs 0199 live before its release, not before its build.
Base of part A: branch desk-small (or main when desk-small is on it). PlanRequestsCard.tsx differs between the two.


Join of the newest main (27 Dec 2026, 77dd88918): it carries finished work of other changes, nothing of this one. Areas that the join carries: .github, apps/dashboard, deploy/hq, scripts, supabase. Proof: the full build check of this branch.

## 0. Papers
- [x] A0 (24 Dec 21:04, done by Admin) (proof: the 3 rows in gap-register.md) Main chat: three rows in D:/Brain/Dev-Framework/gap-register.md (F402, F401, F403) with this change id.

## 1. Database (supabase)
- [x] A1 (on main, Admin lane, card R-1206; proof: the database test in ci.yml) New `supabase/migrations/0199_pause_stays.sql`. Header in the form of 0191: what, why, "NOT APPLIED LIVE", undo. `set lock_timeout = '3s';` then:
  ```sql
  create or replace function public._plan_pause(p_gym uuid, p_roster text) returns jsonb
    language sql stable security definer set search_path = public as $$
    select jsonb_build_object('from', to_char(q.freeze_from, 'YYYY-MM-DD'), 'to', to_char(q.freeze_to, 'YYYY-MM-DD'))
      from public.gym_plan_requests q
      join public.crm_records m on m.gym_id = q.gym_id and m.kind = 'membership' and m.id = q.membership_id
       and not m.deleted and coalesce(m.data->>'cancelled', 'false') <> 'true'
     where q.gym_id = p_gym and q.roster_id = p_roster and q.kind = 'freeze' and q.status = 'approved'
       and q.freeze_to >= public._ist_today()
     order by q.freeze_from, q.decided_at limit 1
  $$;
  revoke all on function public._plan_pause(uuid, text) from public, anon, authenticated;
  ```
  Then `member_plan_requests` with the exact body of 0154 and one more key after `'day'`: `'pause', public._plan_pause(g, roster),`. Its revoke and grant lines as in 0154. Last: `notify pgrst, 'reload schema';`.
  New `supabase/tests/0199_pause_stays.sql` in the form of `supabase/tests/0182_request_done_by_hand.sql`. Cases: running pause; `seen_at` set (still there); starts later; last day is today (there); last day was yesterday (null); declined (null);
  waiting (null); plan cancelled (null); plan deleted (null); two pauses (the first to start); a member of another gym (null); a renewal (null); anon cannot call `_plan_pause`; `plans` and `requests` equal 0154's answer.
  Scenarios: Got it on an approved pause; the pause starts later; the pause is over; the paused plan is cancelled; second phone or new install; old app, new server; still works: renewing in the app.
  Red with the test alone, green with the file; tests 0044, 0149, 0154, 0182 unchanged and green.

## 2. HQ and panel Workers
- [x] A2 (on main, Admin lane, card R-1206; proof: proxy.test.mjs) `deploy/panel/proxy.js`: `PUSH_RPCS` keeps its 3 names and gets `owner_decide_plan_request`, `owner_request_report`, `owner_set_order_status`, `owner_talk_reply`, `owner_save_diet_plan`, `owner_save_measurement`. One comment line says why, and why `owner_save_challenge` is not in it (design D4).
  `deploy/panel/proxy.test.mjs`: (a) `wantsPush` is true for the 6 new names with 200, and false with 400 and with GET. (b) New test "every note for a member goes at once, or says why not". It holds this table, kind -> call or reason:
  `plan_request: 'owner_decide_plan_request'`, `report_request: 'owner_request_report'`, `order: 'owner_set_order_status'`, `gym_reply: 'owner_talk_reply'`, `diet_plan: 'owner_save_diet_plan'`, `measurement: 'owner_save_measurement'`,
  `workout_plan`, `joined`, `desk_added`, `desk_ask`: `'minute run: written by a save of the gym records (crm_push), which every desk calls all day'`, `fee_request: 'minute run: HQ writes it in that same run'`, `challenge: 'minute run: one save can write 3,000 notes, and nobody waits for it'`.
  The test reads every file `supabase/migrations/*.sql`. It collects the quoted third argument of `_push_note(` with `/_push_note\(\s*[^,]+,\s*[^,]+,\s*'([a-z_]+)'/g`, and for each `_push_note_rosters(` the first line up to the next `;` that fits `/^\s*'([a-z_]+)',/m`. It fails when a kind found is not in the table, when a table kind is not found, and when a call named in the table is not in `PUSH_RPCS`. Today it finds 12 kinds.
  Scenarios: approve, app closed; a refused answer; the other answers of the desk; still works: messages, offers and answers go at once. Red before.
- [x] A3 (on main, Admin lane, card R-1206; proof: push.test.mjs) `deploy/hq/push.js`, `handlePushKick`:
  One inner function `runSoon()`: `out = await runPush(env, deps)`; when `out.skipped === 'busy'` (line 327): wait 3000 ms, then `runPush` one more time; then `notePushRun` with the final `out`. `wait` is `deps.wait`, by default a promise on `setTimeout`.
  A call 3000 ms or more after `lastKick`: `lastKick = t`, `ctx.waitUntil(runSoon())`. A call sooner, with no late run waiting: `lateRun = true` and `ctx.waitUntil` of: wait for the rest of the 3000 ms, `lateRun = false`, `lastKick = now()`, `runSoon()`. A call sooner while a late run waits: nothing. With no `ctx.waitUntil`: no late run. `resetKick` also clears `lateRun`. The answer stays 202.
  `deploy/hq/push.test.mjs`: the test "answers at once and runs at most once every 3 seconds" becomes: 3 calls in 3 seconds make 2 runs, the second at 3000 ms. New test: a call while a run is still going (its `fetchImpl` is held) runs again after 3000 ms and sends the note; still busy then: no third try.
  Scenarios: two answers within 3 seconds; the sender is busy; still works: the sender is never called too often. Red before.

## 3. Panel (apps/dashboard)
- [x] A4 (on main, Admin lane, card R-1206; proof: needsYou.test.ts, planRequests.test.ts and join-answer-bell.spec.mjs) `src/crm/logic/planRequests.ts`: new `requestKindWords(kind)` = "Pause request" for `freeze`, "Renewal request" for `renew`; new `requestName(r)` = `r.memberName`, but "a member" when it is "A member" (the word of `planRequestRowFrom` for a missing name); new `requestTitle(r)` = `${requestKindWords(r.kind)} from ${requestName(r)}`.
  `src/crm/logic/needsYou.ts`: `needsLines(items, plans: readonly Pick<PlanRequestRow, 'id' | 'kind' | 'memberName'>[] = [])`. For `plan-request`: all waiting ids found in `plans` and one id: `requestTitle(row)`. More ids: "2 pause requests and 1 renewal request from the app to answer"; one kind only: "3 pause requests from the app to answer". An id that is not in `plans`: the words of today.
  `src/crm/ui/NeedsYou.tsx`: `needsLines(items, planRows ?? [])` in the card. English only, no `t(...)`: the lines of this list have none.
  Tests in `test/crm/needsYou.test.ts`: one pause, one renewal, 2 + 1, 3 of one kind, an unknown id (old words), a missing name ("Pause request from a member"). In `e2e/join-answer-bell.spec.mjs` the 3 places with "1 plan request from the app to approve" get the words for the row that the test itself makes.
  Scenarios: one pause request waits; one renewal request waits; several requests wait; the name is missing; still works: a tap on the line opens the request.
- [x] A5 (on main, Admin lane, card R-1206; proof: request-names-kind.spec.mjs and its pictures) `src/crm/ui/PlanRequestsCard.tsx`, first line of a row: `{requestKindWords(r.kind)} from <span data-testid="plan-request-name">{requestName(r)}</span>`, English only, no `t(...)`. The second line and every button label stay.
  New state `gone: { name: string; saved: 'days' | 'plan' | null } | null`. Who sets it:
  - `readAgain`: `!row` sets `gone` with `saved: null`, and no `problem`. A row that is there and not waiting keeps `ASK.answered`.
  - catch of `approve`, error with the code GONE: `saved: 'days'` for `freeze`, `'plan'` for `renew`, and no `problem`.
  - catch of `closeDone` and of `decline`, error with the code GONE: `saved: null`, and no `problem`. (Nothing new was sold or given there.)
  It shows at the place of `stillArchived`, `role="status"`, `data-testid="plan-request-gone"`. The next answer clears it. The line that returns null also needs `gone === null`. Its words go through `t(...)`, as `stillArchived` does, with these 3 new pairs in `src/crm/lang/hinglish.ts`:
  - always: "The request from {name} is no longer there. They may have taken it back." = "{name} ki request ab yahan nahi hai. Shayad unhone use wapas le liya hai."
  - `'days'`: "Their plan is changed already. Open their page and look at the last day." = "Unka plan pehle hi badal chuka hai. Unka page kholein aur plan ka aakhri din dekhein."
  - `'plan'`: "A new plan is already saved for them, and its fee is due. If they do not want it, open their page and cancel that plan." = "Unke liye naya plan pehle hi save ho gaya hai, aur uski fee baaki hai. Agar unhe yeh plan nahi chahiye, to unka page kholein aur woh plan cancel karein."
  New `e2e/request-names-kind.spec.mjs` (server stand-in of `request-done-by-hand.spec.mjs`): both kinds; gone before the answer (nothing is saved); gone after the days of a pause; gone after the sale of a renewal; gone at "Yes, close the request" and at Decline (only the first sentence). Pictures at 1280 and 390 wide.
  Scenarios: one pause request waits; the four "taken back" scenarios; still works: the question before a second sale or pause. `request-done-by-hand.spec.mjs` and `desk-request-parts.spec.mjs` stay green.
- [x] A6 (on main, Admin lane, card R-1206; proof: the help and news tests) `src/crm/logic/whatsNew.ts`, one line in the entry of this deploy: "Requests from the app now say what they are and who asks, for example \"Pause request from Ravi Kumar\". Your member gets your answer on their Android phone within seconds." `deploy/panel/helpArticles.js`, Today article, after "Tap Approve or Decline.": "Each request says if it is a pause or a renewal, and who asks."
- [x] A7 (on main, Admin lane, card R-1206; proof: the system-map check in ci.yml; files docs/system-map/features.json and journeys/) F-panel-508, F-panel-711, F-server-102, F-server-230 say the new behaviour. Same push.

## 4. Proof of part A
- [ ] A8 (proof: verify.md and the dated live reads) Push to a land/ branch, read ci.yml. Pictures read by a fresh helper (role: front desk). Fresh code review (Full lane).
  Before 0199, after his yes: read the live text of the function `member_plan_requests` in the SQL editor (`pg_get_functiondef`; function text only, no rows) and compare it with 0154. When they differ: stop, change nothing, and tell the main chat what differs.
  Then 0199, HQ, panel, in this order.
  Then in the test gym Crispy Curves (his standing yes; say that it was a direct read), with a test member on an Android phone: at least 4 answers: decline a pause, approve a pause, decline a renewal, approve a renewal. The sender also runs at the start of each minute, so tap each answer between second 5 and second 40 after such a run; else a pass could be the minute run.
  Read `kind, created_at, done_at, why_done` of these notes in `member_push_notes`. PASS: every one has `why_done = 'sent'` and at most 10 seconds between the two times, and every pop-up is on the phone. One that fails is a fail: write it under "Open from build". This is the part of F402 that the code cannot prove. After it, cancel the plan that the approved renewal made.
  A fresh agent writes verify.md, one row per scenario of part A.
- [ ] A9 (proof: ci.yml, tests named here) Neighbours of part A, run again in the same ci.yml: app versions in the shops read the same list (tests 0044, 0149, 0154); every call of both apps goes through it (proxy.test.mjs); gym messages, offers and help replies (push.test.mjs); red number on Today (needsYou.test.ts); money of a renewal (renewPay.test.ts of the panel).

## 5. Member app (apps/mobile) - Mobile lane
- [x] B1 (built 27 Dec, a1a0a800b; proof: planRequest.test.ts) `src/shop/planRequest.ts`: `PlanPause { from: string; to: string }`; the ok answer gets `pause: PlanPause | null` (two days that can be read and `to` not before `from`, else null). `planRequestButtons`: `pause` is also false when `a.pause` is set, and when an approved pause in `requests` ends on `a.day` or later.
  New `pauseLines(pause, today)`: starts later: "Your plan will be paused from 3 Nov to 9 Nov." (one day: "Your plan will be paused on 3 Nov."); else "Your plan is paused until 9 Nov."; second line "To change this pause, ask the front desk."; after `to`: no lines.
  `requestLine` for an approved pause: "The desk approved your pause. Your plan now ends 25 Jan 2027."; without an end day: "The desk approved your pause and added the days to your plan."
  `membershipQa.ts`: `qaPlanRequestsAnswer` gets `pause: null`.
  Three lines of `test/shop/planRequest.test.ts` change: line 68 expects `pause: null` in the empty answer; line 129 expects `{ pause: false, renew: true }` (it held the fault); line 157 expects "The desk approved your pause. Your plan now ends 25 Jan 2027." New cases: with `pause`, without it (old server), an unreadable `pause`, the last day itself, the day after.
  Scenarios: Got it on an approved pause; the pause starts later; the pause is over; new app, old server. Red before.
- [x] B2 (built 27 Dec, a1a0a800b; proof: planRequest.test.ts, new planRequestNews.test.ts and pictures of B7) `PlanRequestPanel.tsx`, `load`: uses `newestOnly()` (`membershipRecheck.ts:39`); only the newest read is drawn. `send`, "Got it" and "Take back" also take a new number when they change the list, so a read that began before them changes nothing. With `offline` or `timeout` the shown answer stays (today it is removed). When renew-info gives null, the info that shows stays.
  Test: a read that began before the take back and ends after it changes nothing.
  Scenarios: an old read comes late; still works: renewing in the app; still works: paying online for a renewal.
- [x] B3 (built 27 Dec, a1a0a800b; proof: planRequest.test.ts and pictures of B7) "Take back my request" is `NamedGhost` with the same testID `plan-request-panel-take-back`. Tap: `askConfirm({ title: 'Take back your request?', body, confirmLabel: 'Yes, take it back', cancelLabel: 'Keep my request' })`. Body: "The desk will not see it any more. You can ask again later."; paid or said paid: "You already paid for this request. The desk still sees your payment. Ask the front desk about your money."
  On yes: label "Taking it back...", disabled; the 30-second reads wait. Then the two calls of today, then a fresh read.
  New pure `takeBackResult(id, fresh, cancelled)`; `cancelled` is what the call said (true, false, or null for no answer):
  the fresh list has it, waiting: `failed`; has it, answered: `answered`; does not have it: `answered` when `cancelled === false`, else `taken`; no fresh list: `taken` when `cancelled === true`, else `failed`.
  Words: `taken` "Your request is taken back."; `answered` "The desk already answered this request."; `failed` with `offline` or `timeout` "We could not take it back. Check your internet and try again."; `failed` with anything else "We could not take it back. Please ask the front desk."
  The result line has testID `plan-request-panel-taken-back`. Only a new focus of the tab clears it; a pull, a 30-second read or a return to the app does not.
  No phone flow in apps/mobile/qa or .maestro names this button (searched 24 Dec 2026); the B7 flow taps it, so its line in `scripts/ci/test-name-exempt.txt` goes.
  Scenarios: all of "Take back my request". Tests for every row of `takeBackResult` and for both `failed` words. Red before.
- [x] B4 (built 27 Dec, a1a0a800b; proof: new test/shop/planRequestNews.test.ts, with a fake clock) Read again (design D6). New `src/shop/planRequestNews.ts`: a small store with a counter, and `bumpPlanRequestNews(key)`, which counts a key once (it keeps the newest 20 keys).
  From a push: `src/tracker/services/workoutAlerts.ts` received listener, first line, and `src/shop/noticeAlertsRun.ts` `onPushArrived` inside `if (!p)`: when `noteKindFromTap(data) === 'plan_request'`, bump with `note:<noteId>`. New `noteIdFromTap` in `pushPlan.ts`, the same walk as `noteKindFromTap`. Both places hear the same push, so one noteId is one bump.
  From a read: new pure `answeredSince(before, fresh)` in `planRequest.ts` gives `answer:<id>:<status>` for each request that waited in `before` and is answered in `fresh`. The one place in `PlanRequestPanel` that takes a fresh list calls it and bumps, whichever read found it: the 30-second read, a pull, a return, or the read after a take back.
  `MembershipCard`: `news` (the counter) joins `asked`, the `recheck` test and the dependency list (lines 92, 107, 108, 166), so it reads the plan again and its new last day shows. `PlanRequestPanel` gets `refreshKey={refreshKey + comeBacks + tries + news}`.
  New `watchWaiting({ read, onDone, timers })` in `planRequestNews.ts`: while a request waits, the tab has focus and the app is in front, every 30 seconds, at most 20 times. It calls only `apiPlanRequests`, never renew-info.
  Tests: the 30-second read finds an approved pause: one bump, the plan is read again, the timer stops; the same noteId twice: one bump; 20 reads, then none; nothing waits: no read.
  Scenarios: the Gym tab is open; no pop-ups; pull down or come back; still works: gym messages during a workout. r501 and r590 tests green. Red before.
- [x] B5 (built 27 Dec, a1a0a800b; proof: new test/shop/pauseKept.test.ts) The pause line has one home: `MembershipCard`, under the line with the plan's last day. First line `type.bodySemi`, `color.ink`, testID `plan-paused-line`; second line as the small text. It shows when the answer on screen is ok, has a current plan and has no pass.
  New `src/shop/pauseKept.ts`: `readKeptPause(memberId)` and `keepPause(memberId, pause)`, key `forgeai-plan-pause`, `{ memberId, from, to }`; null removes the key. `MembershipCard` draws the kept pause as soon as the card shows, also before the server answers, until the first good read replaces it.
  Writer: only `MembershipCard`, in `onPause(pause)`, which `PlanRequestPanel` calls after each good read that is the newest. It never writes when `qaMembershipOn()`, and the made-up list (`qaPlanRequestsAnswer`) never calls `onPause`. Another member on the phone: the kept pause is not used.
  Day for `pauseLines`: the server's `day` for a fresh answer, `todayISO()` for a kept one. Remove the key at `src/onboarding/eraseDevice.ts` and `src/shop/gymActions.ts`, beside `MEMBERSHIP_STORAGE_KEY`.
  Scenarios: no internet; the card opens. The erase test names the key.
- [x] B6 (written 27 Dec; proof: the help tests) `deploy/panel/helpArticles.js`, article `my-membership`, live with the app release: after 'Tap "Take back my request".' add 'After the desk says yes to a pause, "My membership" says until which day your plan is paused. To change the pause, ask the front desk.' Member What's new: "My membership now says until which day your plan is paused. If you take back a request, the app asks you first and tells you when it is done." Both through the member-words skill. Built words, 28 Dec (all help texts together must stay under 47,500 letters): 'During a pause, "My membership" shows when it ends (newest app).'; the article is shorter in five more places.
- [x] B8 (built 28 Dec; proof: planRequest.test.ts 31 of 31, drawnPlanRequest.test.ts 18 of 18) `src/shop/planRequest.ts`: `pauseNow`, `pauseMessageText`, word `pauseMessage` "Message your gym". `src/shop/PlanRequestPanel.tsx`: that button, testID `plan-paused-message`, in the place of "Pause my plan" when `pauseNow` gives a pause and `useGymTalk` has a mode for this member; the tap puts the ready text in new `src/shop/talkDraft.ts` and opens /shop/message. `src/shop/GymTalkScreen.tsx` takes the text one time. Both phone flows of B7 tap it (pictures 06b and 06c). Scenarios: the member wants to change the pause; the pause starts later, and she wants other days; the gym takes no messages in the app; an old ready text.
- [ ] B7 (proof: verify.md and pictures, run ids) Preview build and his words in this file; then Android and iPhone runs (360 x 800, dark, text 1.0, and his own phone's setting) with the live test gym and a desk: waiting, question, taken back, approved with "Got it", paused after leaving and coming back, starts later, no internet, declined. Neighbours run again: front desk button, reports and fees (membership tests), rest alerts (r720IphoneRestAlert.test.ts, r775HoldAlert.test.ts). One timed journey with a desk: approve to pop-up, approve to changed card. Pictures read by a fresh helper. PARITY.yaml, system map (F-phone-314, F-phone-313, F-phone-410), verify.md.

## Open from build
- 25 Dec 00:30 (Admin), fresh code review of part A: Answer: no serious find. Repaired: the notice also says what is saved when an answer got lost before (new `savedFromRequest`); front desk staff, who may not cancel a plan, read "ask the owner to cancel that plan"; a run that waited gets less time to claim; a waiting run is kept as a time, not as yes/no.
- 25 Dec (Admin), older behaviour that part A does not repair: Answer: it stays for a later change of the panel: (a) desk B declines while desk A approves: desk A reads "Someone already answered this request" although the days or the plan are saved; (b) an archived member whose renewal was taken back in the same second stays archived and the notice does not say it; (c) the notice has no cross to close it.
- 27 Dec (Mobile), hiding "Pause my plan" while a plan is paused: Answer: built as task B1 says. Decided on 28 Dec 2026 with his words of 08:54: the button goes, and "Message your gym" stands in its place (B8, design D12). It is no question any more.
- 27 Dec (Mobile), a desk for the phone tests: Answer: the live server cannot answer in a cloud test, so `mettleup://qa-plan?mship=plan&ask=none|waiting|late|approved|declined|paused|later` (QA builds only, `membershipQa.ts`) makes each answer. The flows are `apps/mobile/qa/uat-r1206-pause.yaml` (last stage of the part u1014) and `apps/mobile/qa/ios-sub-r1206-pause.yaml` (end of ios-r1014-declined.yaml, trial ios-r1014). They need .github only as it is.
- 27 Dec (Mobile), help article: Answer: the article has a limit of 120 words, so the sentence about the days is shorter now and "To change the pause, ask the front desk." is only on the card.
- 27 Dec (Mobile), the join with smooth-loading (R-1287): Answer: both change `PlanRequestPanel.tsx` and `MembershipCard.tsx`. The later one of the two joins the other and runs r1287PlanRoom, r1287MembershipPlace and drawnPlanRequest again.
- 27 Dec (Mobile), fresh code review of part B: Answer: no serious find; 4 finds repaired in apps/mobile (`PlanRequestPanel.tsx`, `ios-sub-r1206-pause.yaml`, drawnPlanRequest.test.ts, new drawnPauseCard.test.ts), 2 accepted; see review.md.
- 27 Dec (Mobile), phone pictures of run 52112904629: Answer: "Got it" left the line "The desk already answered this request." on the card. Repaired in `apps/mobile/src/shop/PlanRequestPanel.tsx`; drawnPlanRequest.test.ts and both phone flows look for it now.

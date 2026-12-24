# Tasks: pay to join is safe

Build in a fresh chat that has only this folder. Fresh worktree of origin/main. Nothing heavy on the laptop: tests run in
GitHub Actions; locally at most one small test file. No push to land/, lab/ or preview/ and no workflow until the
chat "Faulty tests: root cause and a framework to end them" answers GO for the slot (send it the SLOT line it asks
for, after `python scripts/ci/card_check.py --base origin/main` and `python scripts/ci/test_faults.py check`).
Frozen until the launch release: ci.yml, ios.yml, qa-device.yml, qa-tryout.yml, run-device-qa.sh, run-journeys.sh,
land.py, robot scripts, prepush_fast.py. A change card docs/changes/R-<row>.json lists every file (card_check).

## 1. Slice 1: "See request" (F432). apps/dashboard only. Ships for the launch.
Covered by R-1124 (openspec/changes/bell-opens-request, F469, 22 Dec 2026): do not build tasks 1.1 to 1.8 again. Same
scenarios, one difference: a request another desk finished shows a small card on Today ("This request is already
finished.") with the button "Open Enquiries", where this plan went to Enquiries at once. The push tap is covered too.
- [ ] 1.1 apps/dashboard/src/crm/logic/bellGroups.ts: BELL_ANCHOR becomes
      { desk_ask: 'needs-desk-asks', online_join: 'needs-online-joins' }. Update its comment. (design D1)
- [ ] 1.2 apps/dashboard/src/crm/ui/JoinedOnlineCard.tsx: wrap each row's <Row> in
      <div data-join-name={enquiry.name.trim().toLowerCase()}>; listen for window event 'mettleup:join-pays-refresh'
      and reload join payments at once (the same load the 2-minute poll runs); remove the listener on unmount.
- [ ] 1.3 New pure helper in apps/dashboard/src/crm/logic/bellGroups.ts: joinRowMatches(rowName, person): true when
      rowName === person or rowName.split(' ')[0] === person (both lower case, trimmed). Tests: "sita rao"/"sita"
      true; "ramesh"/"ram" false (negative); "a visitor"-less null person false.
- [ ] 1.4 apps/dashboard/src/crm/ui/WhatsNew.tsx: new landOnRequest(person, fallback) per design D2-D3 (100 ms look,
      3 s limit, landOn(row, null) then ringRow(row) from ../ui/landOn; no person -> landOn on #needs-online-joins;
      not found -> navigate(fallback)); dispatch 'mettleup:join-pays-refresh' first. openCardPage calls it for kind
      online_join with person = alertPerson(a) and fallback = person ? enquiriesFindPath(person) :
      enquiriesPath('all') (import both from where alertInbox.ts cardRoute gets them). Check both bell lists (~512 and
      ~600) reach openCardPage with the alert; desk_ask unchanged.
- [ ] 1.5 Tests (node, apps/dashboard): bellAnchor({kind:'online_join'}, '/') === 'needs-online-joins' (fails before:
      null); desk_ask unchanged; any other route null (negative); joinRowMatches cases. The DOM part is proven by
      UAT 1.7 (dashboard tests run in node, vitest.config.ts:21) and by a Playwright step in the existing Today e2e
      spec that already uses #needs-online-joins, if that spec runs in the CI parts the slot names.
- [ ] 1.6 ADMIN_NEWS (apps/dashboard/src/crm/logic/whatsNew.ts): "See request on an online join now opens that
      person's request on Today." (member-words pass.) No help article change.
- [ ] 1.7 UAT on the live panel, test gym Crispy Curves (his standing yes for direct reads): a pay-at-the-desk
      request from the join page; "See request" with Today open, with Members open, after handling it in a second
      tab (lands on Enquiries with the name), with two waiting people sharing a first name. Pictures at 360x800 and
      desktop, read. Still works: 1b's desk ask See request; the Today e2e spec.
- [ ] 1.8 Slot, land/ push, CI green, panel deploy from main after earlier panel deploys are on main; live read, time.

## 2. Slice 2: online payment with proof (F429, F430, F431). Only after his answer to question 1. Tasks are for
##    question 2 A; if he picks 2 B, stop and add 2 B tasks from design D5b with openspec-update-change first.
### 2a. Database (supabase). His yes naming the migration number before it goes live; applied in the browser.
- [ ] 2.1 One migration supabase/migrations/<next free>_join_told.sql per design D7a (1) to (5), in that order. Read
      0089, 0140, 0148 first. Re-create self_join_send's 10-arg version with its EXACT signature and defaults (copy
      its header from 0089 line 22 area); never add a parameter to any existing self_join_send. join_quiet: RLS on, no
      grants, primary key enquiry_id. Grants to anon, authenticated: self_join_send_paying, self_join_told,
      self_join_overdue. End with notify pgrst, 'reload schema'.
- [ ] 2.2 SQL checks in the nearest existing migration test style (find the one for 0167 or 0148): the public
      self_join_send still alerts at once (still works); self_join_send_paying with a bad signature -> BAD_SIG and no
      request (negative); signed -> no alert, a join_quiet row; told 'paid' twice with the same ref -> one alert
      (negative); told 'paid' with a new ref -> a second alert; told for a closed request -> the Money words;
      overdue after tell_by -> one "Do today" line, urgent false; wrong gym -> NO_REQUEST.
### 2b. Panel Worker (deploy/panel)
- [ ] 2.3 joinPay.js per D5: webOffer conn null -> NO_COMPANY; attachJoinPay returns {why, gymId}; any link failure
      cancels the row and returns {why:'LINK_FAILED', gymId}; pay-said 404 for join rows. Header comment updated.
- [ ] 2.4 joinPay.js: tellDesk(env, rpc, {gymId, enquiryId, how, ref, rowId}) signs per D7a (4) with
      hmacHex(PHONE_CODE_SECRET), calls self_join_told, sets told_at on rowId when given; never throws; logs no name,
      number, amount or id. tellDeskPaid(env, rpc, row) = tellDesk with how 'paid', ref row.id, rowId row.id.
- [ ] 2.5 deploy/panel/migrations/<next>_join_told.sql: ADD COLUMN told_at TEXT; UPDATE ... SET told_at = created_at
      WHERE kind = 'join' AND status = 'paid'. tellDesk skips the told_at write when the column is missing.
- [ ] 2.6 selfJoin.js per D7b: body pay === 'online' AND offerForCode online -> self_join_send_paying (signed
      'sjpay2.' + code + '.' + at); fallback order on PGRST202/404: photo path, once, plain, all without quiet,
      logged once. Only when the send answered quiet:true: attachJoinPay {why} -> tellDesk(how 'desk').
- [ ] 2.7 joinPay.js handleJoinPay: pay-check -> fresh 'paid' join row with told_at empty -> tellDeskPaid. New
      routes pay-desk and pay-again per D7b and D8. worker.js scheduled: after scheduledPay, a joinTellCron(env, rpc)
      that tells paid join rows with told_at empty (at most 10 per run) and calls self_join_overdue once
      (signed 'sjover.' + at). Count every call in the run's budget. Do NOT add calls to checkWithCompany or the webhook.
- [ ] 2.8 RENEW_PAY per D9: switches.js renewPayOpen + switchesAnswer renewPay; pay.js 1546-1549; wrangler.jsonc
      "RENEW_PAY": "off" with a comment; switches.test.mjs switch-value test adds RENEW_PAY 'off'; renewPay.test.mjs
      env gets RENEW_PAY 'live'; apps/dashboard/src/crm/gympage/pagesOpen.ts reads renewPay (ALL_OFF false), additive.
- [ ] 2.9 Tests (node --test deploy/panel): his F429 case by name (quiet send, no alert; paid -> one told 'paid');
      pay-desk -> told 'desk'; link failed -> told 'desk'; non-quiet send with {why} -> no told (negative); cron tells
      a paid untold row once and never an old one (negative); UPI-only gym -> online false; pay-said 404.
### 2c. Join page (apps/dashboard/public/join-online.html)
- [ ] 2.10 Remove the UPI branch for joins (#pay-upi, #pay-said, upiLink use, 'said' lines). "Pay at the desk
      instead" posts pay-desk; "Try again" posts pay-again; visibilitychange to visible and "Check again" post
      pay-check. D8's words exactly, incl. the no-network line; buttons disabled with "Checking…"/"Opening…" until
      the answer. Every new line through the member-words skill; other languages follow the page's existing pattern.
### 2d. Desk (apps/dashboard)
- [ ] 2.11 logic/joinPay.ts per D6 (canApprove paid only; approveQuestion no 'bank'); JoinedOnlineCard payLine said
      words; ENQUIRY_PAY_WORDS.said. Update every test that checks the old words in the same commit (grep the old
      strings across apps/dashboard and deploy/panel tests and e2e).
- [ ] 2.12 logic/alertInbox.ts PERSON_AT_START.online_join also matches "^(.+?) (?:paid online and asked to join|paid
      online after their join request|asked to join your gym online and has not paid)".
- [ ] 2.13 deploy/panel/helpArticles.js 'join-pay-online-admin': a payment company is needed for online payment at
      join; no plain UPI route. ADMIN_NEWS only when JOIN_PAY is live (nothing switched off goes in).

## 3. Proof, review and ship (each slice)
- [ ] 3.1 Slot from the testing chat, then land/ push; read CI.
- [ ] 3.2 Panel deploy from main only after the earlier panel chats' deploys are on main; read GET /api/switches and
      the changed routes live, with the time. The database migration only after his yes naming it, applied in the
      browser (Supabase dashboard), then read back.
- [ ] 3.3 UAT, Full lane, Android emulator in the cloud and iPhone (simulator or his phone): the member's join page
      from the app on both, every scenario in specs/join-payment, pictures read. Slice 2 needs a payment company in
      test mode on a test gym AND a way to show it to a tester only: until PAY_LIVE is on, the public never sees a
      company link (R-555); prove slice 2 with the Worker's tests plus a lab Worker if the testing chat allows one.
- [ ] 3.4 Fresh-eyes review of the changed panel and page pictures (fresh-eyes-screens), and a fresh high agent
      proves every scenario (verify.md) before any link to him.
- [ ] 3.5 Archive: openspec/specs/join-payment, docs/system-map rows for join pay, bell and renewal.

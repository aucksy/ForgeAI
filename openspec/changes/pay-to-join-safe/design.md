# Design: pay to join is safe

## How it works today (code facts, origin/main 3601ae50f, 21 Dec 2026)
- The member app's "Become a member" opens the gym's join page, app.mettleup.fit/m/<CODE> (apps/mobile/src/shop/
  frontDesk.ts joinPageUrl), the same web page on Android and iPhone. The page is apps/dashboard/public/join-online.html.
- Send: the page posts to the panel Worker (deploy/panel/selfJoin.js), which calls the gym server's self_join_send
  (latest body: supabase 0089, wrapped by 0140 and 0148). self_join_send raises the 'online_join' alert AT ONCE with
  route '/' (0089 line 132-134): "{first} asked to join your gym online ({plan}, from {day}). Make them a member on Today."
- Pay: after the send, selfJoin.js calls attachJoinPay (deploy/panel/joinPay.js): a D1 pay_requests row, kind 'join',
  ref = enquiry id, through the gym's payment company link (only with PAY_LIVE "on") or else its plain UPI ID.
  The page shows "Pay now" (company page) or "Pay by UPI app" (upi:// link) plus "I have paid" (pay-said) for UPI.
- Proof: a company payment becomes 'paid' only through markPaid (deploy/panel/pay.js:324), called by the page's
  pay-check (checkWithCompany, pay.js:533), the 10-minute cron, and the webhook (pay.js:1832). A plain UPI payment
  is never proven: "I have paid" only sets a "said" mark (paySwitches.js markSaid).
- Desk: Today's "Joined online" (apps/dashboard/src/crm/ui/JoinedOnlineCard.tsx) reads the join payments
  (logic/joinPay.ts joinPayFor): paid -> "Approve" (member + plan + receipt); said -> "{total} paid by UPI, they say ·
  Check your bank before approving" and Approve too (canApprove); failed/started -> "Not paid", "Make member".
  Enquiries shows "Says they paid {total} by UPI (check the bank)" (ENQUIRY_PAY_WORDS.said).
- Bell: "See request" (bellGroups.ts BELL_VERB.online_join) opens the alert's route '/'. When Today is already open,
  openCardPage (ui/WhatsNew.tsx:75) only scrolls to the top: the Joined online card is further down, so the tap looks
  dead (F432). 1b added a section jump for desk_ask only (BELL_ANCHOR, Today's <div id="needs-desk-asks">). A handled
  online_join already opens Enquiries with the name (alertInbox.ts cardRoute). Alerts carry no enquiry id to the
  panel (0075 _alert_json: id, kind, line, route, urgent, at), only the name at the start of the line (alertPerson).
- Switches: JOIN_PAY gates join payments AND online renewal (pay.js:1546-1549 renewOffer open = joinPayOpen).
  Slice 0 (join-pay-desk-only) sets it "off".

## Decisions (every choice made here; tasks only follow them; round 2 after review.md)

### Slice 1: "See request" lands on the request (F432). Ships for the launch, any answer to the questions.
- D1. BELL_ANCHOR gets online_join: 'needs-online-joins' (Today.tsx:230 already wraps the card in that id; the e2e
  specs use it; no new id).
- D2. In JoinedOnlineCard each row's <Row> is wrapped in a plain <div data-join-name="<full name, trimmed, lower
  case>"> (Row passes no data attributes, kit.tsx:1232-1248). openCardPage, for kind online_join only, calls
  landOnRequest(person, fallback) instead of landOnSection: it looks every 100 ms for up to 3 s for the first
  [data-join-name] inside #needs-online-joins whose value equals person OR whose first word equals person (lower
  case; "Ram" never lights "Ramesh"). Found: landOn(row, null) then ringRow(row) (landOn.ts:66, 109). Not found
  after 3 s: navigate(fallback). No person ("A visitor"): landOn(#needs-online-joins section) only, no fallback.
  It also dispatches window event 'mettleup:join-pays-refresh'; JoinedOnlineCard listens and reloads the join
  payments at once (it polls every 2 minutes today), so a "paid" alert never lands on a stale "Not paid".
- D3. fallback = person ? enquiriesFindPath(person) : enquiriesPath('all') (what cardRoute opens for a handled
  request). No new words. Both bell lists (WhatsNew.tsx ~512 and ~600) go through openCardPage.
- D4. No database or Worker change in slice 1. The push notification tap still opens Today's top: a follow-up row.

### Slice 2: online payment at join only with proof (F429, F430, F431). Built per question 1.
- D5 (question 2 A). No online payment at join without a payment company. webOffer: conn null -> {online:false,
  why:'NO_COMPANY'} even with a UPI ID. attachJoinPay: no company -> {why:'NO_COMPANY', gymId}; a link that fails ->
  the row is cancelled and it returns {why:'LINK_FAILED', gymId} (no UPI fallback any more; joinPay.js:229-238).
  Every {why} carries gymId when known. pay-said for a 'join' row answers 404. The join page loses the UPI branch.
- D5b (only if he picks 2 B). Keep UPI; the member types the 12-digit UPI reference; the desk must tick "I found
  ₹{total} with reference {utr} in our bank account" before Approve. Tasks for 2 B are written only after his pick.
- D6. Old 'said' rows are no longer proof: canApprove is true only for 'paid'; approveQuestion drops 'bank'; the
  card line reads "Says they paid {total} by UPI. Not proven: check your bank, then use Make member."; Enquiries'
  said line reads "Says they paid {total} by UPI. Not proven." Make member as for "Not paid".
- D7. The alert waits for the money when the member chose online payment (F429):
  - D7a. Database, one new migration (next free number at build; newest today 0168). NO public signature changes:
    (1) private public._self_join_core(<0089's 10 params>, p_quiet boolean): 0089's 10-arg body, raising the
    'online_join' alert only when not p_quiet; when p_quiet it inserts (gym_id, enquiry_id, tell_by = now() + 30
    min) into new table public.join_quiet (told_at null), RLS on, no grants. (2) self_join_send with 0089's exact
    10-arg signature and defaults is re-created (create or replace, same identity, no new overload) as a call to
    the core with p_quiet false. 0140 and 0148 wrappers stay untouched and keep calling it by position.
    (3) New public.self_join_send_paying(<the same params as 0148's newest self_join_send, in the same order, incl.
    p_once and p_photo>, p_at bigint, p_sig text): NO defaults; checks |now - p_at| <= 300 and
    _phone_sig_ok('sjpay2.' || code || '.' || p_at, p_sig), else {error:'BAD_SIG'}; then does exactly what 0148's
    version does (once-write, photo) but calls the core with p_quiet true; answers as 0148 plus 'quiet': true.
    (4) public.self_join_told(p_gym uuid, p_enquiry text, p_how text, p_ref text, p_at bigint, p_sig text):
    signature 'sjtold.' || gym || '.' || enquiry || '.' || how || '.' || ref || '.' || p_at. p_how 'paid' (p_ref =
    the payment request id) or 'desk' (p_ref = ''). Checks the enquiry is this gym's self-join request, else
    {error:'NO_REQUEST'}. Tags: 'online_join:' || eid || ':paid:' || ref and 'online_join:' || eid || ':desk', so
    each event alerts once and a later payment still alerts. Sets join_quiet.told_at. Words (no amount, 0075 rule):
      paid, request still open: "{first} paid online and asked to join ({plan}, from {day}). Approve them on Today."
      paid, request already closed or made a member: "{first} paid online after their join request was closed.
        Open Money to add the payment or refund it." route '/money', urgent.
      desk: "{first} asked to join your gym online ({plan}, from {day}). Make them a member on Today."
    (5) public.self_join_overdue(p_at bigint, p_sig text) for the Worker cron ('sjover.' || p_at): for each
    join_quiet row with told_at null and tell_by < now(), raises "{first} asked to join your gym online and has
    not paid yet ({plan}). See them on Today." with urgent false (the "Do today" group, no instant push), tag
    'online_join:' || eid || ':late', and sets told_at. Grants: anon, authenticated on (3), (4), (5) only.
  - D7b. Worker. selfJoin.js: when the body's pay is 'online' (join-online.html:753) AND offerForCode is online,
    it sends through self_join_send_paying (signed 'sjpay2.'); else through today's path. Fallback order when the
    gym server lacks self_join_send_paying (PGRST202 or 404): today's photo path, then once, then plain, all
    WITHOUT quiet (the alert then comes at once, as today), logged once. The Worker tells only when the send
    answered quiet:true: attachJoinPay {why} -> tellDesk(gymId, enquiry, 'desk', ''). Paid is told from exactly
    two request handlers in handleJoinPay (they have rpc: worker.js:140): pay-check when the fresh row is 'paid',
    and pay-desk when settleOpen finds it paid; and from the 10-minute cron (scheduledPay; build the gym-server
    rpc the way worker.js builds the one it passes to handleJoinPay) for 'join' rows status 'paid' with told_at
    null. Never from checkWithCompany or the webhook (they have no rpc and run under the call budget). Each tell
    counts as 1 outside call in the run's budget (countedFetch).
  - D7c. Overdue: the cron calls self_join_overdue once per run (1 call). This covers a closed tab, no network,
    a failed desk tell and a payment page left open: nobody waits more than 40 minutes unseen. This CHANGES his
    F429 words "A member who gives up halfway sends nothing": a quiet "Do today" line (no push) instead of silence,
    so no request is ever lost. His yes: question 3 A, "Yes to all your recommendations" (21 Dec 2026).
  - D7d. D1 migration: ALTER TABLE pay_requests ADD COLUMN told_at TEXT; UPDATE pay_requests SET told_at =
    created_at WHERE kind = 'join' AND status = 'paid' (old rows are never told again). tellDesk sets told_at by
    the row id when it has one.
- D8. The member's answer (F431). The payment page opens in a new tab of the phone's browser (join-online.html:1023);
  the member comes back to our tab by hand. On coming back (visibilitychange to visible) and on "Check again", the
  page asks pay-check (the Worker asks the company again, at most every 5 seconds; pay.js:508). States:
    paid: "Paid {total}. {gym} will add you as a member soon." (green), then "Back to the app" when opened from the app.
    failed: "The payment did not go through. No money was taken." + "Try again" + "Pay at the desk instead".
    open, 2 minutes after "Pay now" with no result: "We are waiting for {company} to confirm your payment. If
      money left your account, it is safe: {company} confirms it or returns it." + "Check again" + "Pay at the
      desk instead".
    no network: "No internet. Your request is sent. Check again when you are back online." + "Check again".
  "Try again": POST /api/self-join/pay-again {id}: settleOpen the old row (keeping one just paid -> paid); else a
  new pay_requests row and link for the same enquiry and amount (attachJoinPay's insert + makeLink path); answer
  {pay}. Buttons show "Checking…" / "Opening…" and are disabled until the answer.
- D9. RENEW_PAY: a new Worker switch, "off". pay.js 1546-1549 use switchOn(env,'RENEW_PAY') instead of
  joinPayOpen. GET /api/switches adds renewPay; pagesOpen.ts reads it, additive.
- D10. JOIN_PAY goes back to "live" only with his yes, after slice 2 is live and PAY_LIVE is "on". Not in this change.

## Words (member-words rules; final pass at build)
Join page: "Pay at the desk"; "You pay when you come to the gym. Nothing is paid on this page." (existing).
D8's three lines. Desk: D6's line, D7's alert lines. Never "check" for the WhatsApp verify; "Previous"/"Next" n/a.

## Impact map

| Place beyond this change's own screen | Why touched | Still works scenario |
|---|---|---|
| Today, "Members not on your list" (1b) | Same bell jump code (BELL_ANCHOR, landOnSection) | still works: desk ask See request |
| Today e2e specs using #needs-online-joins | same id, now a bell target | still works: Today e2e |
| self_join_send callers (0140, 0148, selfJoin.js, once.js) | core moves, signature kept | still works: pay at the desk |
| Bell History, handled requests | cardRoute opens Enquiries for done alerts | still works: handled request opens Enquiries |
| Enquiries "Joined online" line | ENQUIRY_PAY_WORDS.said changes (slice 2) | still works: paid online line |
| Member app Gym tab "Request sent to {gym}" (R-950, joinWaiting) | reads the request, not the payment | still works: request card in the app |
| Free trial join (F210) | same send; never paid online | still works: free trial |
| Online renewal (renewPay) | own switch RENEW_PAY (slice 2) | still works: renewal held |
| Shop and fee payments in the app (memberPay) | share pay.js markPaid | still works: fee and shop payments |
| Receipts sweep (joinLeftover) | paid join rows | still works: no receipt twice |
| Owner's Payments settings switches | "Take payments when people join online" hidden while JOIN_PAY off | still works: settings |
| 10-minute cron | calls tellDeskPaid retry (slice 2) | still works: cron pay check |

## Who sees what

| Who | What they see | What they can do |
|---|---|---|
| Member, gym without a company (or JOIN_PAY off) | "Pay at the desk" | Send; pay at the gym |
| Member, gym with a company (slice 2, switches on) | "Pay {total} now" / "Pay at the desk" | Pay; see paid, failed or waiting; switch to desk |
| Member opened from the app (Android, iPhone) | Same page; "Back to the app" after paid or desk | Return to the app's Gym tab |
| Desk, pays at desk | Alert at once; row "Pays at the desk {total}" | Make member |
| Desk, paid online | Alert after proof; row "Paid online {total}" | Approve in one tap |
| Desk, online not finished | No alert; row "Not paid" | Make member when they pay |
| Desk, old "said" row | "Says they paid by UPI. Not proven..." | Make member after checking the bank |
| Owner, trainer | Same alerts (audience 'all') | Same as desk by role |

## Other side

| Action | Who must know | Their screen | How told | How fast |
|---|---|---|---|---|
| Send, pay at desk | owner, staff, trainers | Today row | bell + push (0075 urgent) | under 20 s (17 s measured 17 Dec) |
| Send, pay online | nobody yet | Today row "Not paid yet" (no alert) | none; after 30 min unpaid: a "Do today" line, no push | 30 to 40 min |
| Company confirms | owner, staff, trainers | row "₹X paid online", Approve | bell + push | under 20 s when the member's page is open; else at most 10 min (cron) |
| Paid after the request was closed | owner, staff | Money | bell + push | at most 10 min |
| "Pay at the desk instead" | owner, staff, trainers | row "to pay at the desk" | bell + push | under 20 s |
| Desk approves | member | app: membership verified (1b note) | app to front, push | under 20 s |
| Desk taps See request | desk | Today at the row (or Enquiries if handled) | n/a | under 3 s |

## Sources of truth and refresh
- Payment state: D1 pay_requests (proof only from markPaid). Request: Supabase enquiries. Alerts: Supabase gym_alerts.
- Panel: Today asks join payments every 2 minutes while a row waits (existing); bell refresh as today.
- Join page: pay-check on return and on "Check again".

## Android and iPhone differences
No app code changes. The app opens the join page in the phone's browser (gymFirstApi.ts:785) and the payment page
opens in a new tab; coming back to our tab works differently (Android: tab switcher or back; iPhone Safari: tabs
button). That is why the page re-asks on visibilitychange and has "Check again". UAT proves both phones.

## Design call
No new design: slice 1 adds a scroll and a highlight; slice 2 changes words and buttons inside the join page's
existing payment box. Same layout.

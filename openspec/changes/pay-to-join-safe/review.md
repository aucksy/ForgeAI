# Review: pay-to-join-safe (goldfish-critic, 21 Dec 2026)

Reviewer: goldfish-critic (fresh, read the change, the config, the slice-0 change and the code). Result: 3 SERIOUS,
5 A, 6 B, 4 C. Every SERIOUS, A and B is answered below and fixed in design.md, specs and tasks (round 2).

| Find | What | Answer (where fixed) |
|---|---|---|
| S1 | Adding defaulted params to self_join_send makes PostgREST/Postgres overloads ambiguous: every join send fails | Fixed: no public signature changes. 0089's 10-arg body moves into a private core with p_quiet; the 10-arg public version is re-created with the SAME signature calling the core (create or replace, no new overload). New signed public function self_join_send_paying with its own name and NO defaults. Fallback order spelled out (design D7, task 2.1, 2.6) |
| S2 | Quiet requests can end with no alert (link fail with UPI fallback, no gym id in {why}, desk alert never retried, tab closed, offline) | Fixed: 2 A has no UPI fallback (any link failure cancels and returns {why, gymId}); a quiet request gets a tell-by time (30 min) in a new table; the 10-minute cron raises a "Do today" alert for every quiet request not told by then (design D7c). This changes his F429 words "a member who gives up halfway sends nothing": put to him in the owner summary |
| S3 | One "told" tag per request forever: a payment after "Pay at the desk instead", or a later request, is never told; double payment | Fixed: separate tags per event (paid per payment id, desk per request), and a paid-after-closed alert that points to Money (design D7d) |
| A1 | Slice 1 code facts wrong: Today already has id needs-online-joins; wrapper always present so fallback never runs; Row drops data attributes; landOn only scrolls (ringRow highlights); dashboard tests run in node | Fixed: design D1-D3 and tasks 1.1-1.5 rewritten |
| A2 | The page sends pay 'online', not 'now' | Fixed (D7, task 2.6) |
| A3 | pay.js:533 sits inside checkWithCompany with 14 callers and no rpc | Fixed: told from exactly two places with an rpc (the page's pay-check and pay-desk in handleJoinPay) plus the 10-minute cron; never from checkWithCompany or the webhook (D7b) |
| A4 | Alert line must not carry an amount (0075 rule) | Fixed: "{first} paid online and asked to join ..." |
| A5 | Missing user states: offline, slow network, tab closed, second phone | Fixed: scenarios added |
| B1 | The page opens in the phone's browser; the payment page opens in a new tab | Fixed: owner summary and Android/iPhone section; UAT on both |
| B2 | "Try again" remake only for expired PhonePe | Fixed: new pay-again route (D8) |
| B3 | Today stale for up to 2 minutes after the paid alert | Fixed: See request on online_join refreshes join payments (D2) |
| B4 | Push tap and the older bell list still open '/' | Older bell list: fixed (same openCardPage). Push tap: out of scope, follow-up row (owner summary says so) |
| B5 | Cron retry would re-alert old paid rows; told must check the request is open | Fixed: D1 migration fills told_at for existing paid rows; told checks the request state (D7d) |
| B6 | Desk alert on any {why} even when not quiet; push timing 17 s measured | Fixed: send answers quiet:true and the Worker tells only then; targets now under 20 s |
| C1 | Row words differ from Today's real words | Fixed in the summary tables |
| C2 | Gate cites a missing review.md | This file |
| C3 | renewPay.js never calls joinPayOpen | Fixed: task 2.9 names pay.js 1546-1549 only |
| C4 | Check again vs the 5 s throttle; tellDesk has no row id | Fixed: words say "asks the company again (at most every 5 seconds)"; tellDesk takes the row id when there is one |

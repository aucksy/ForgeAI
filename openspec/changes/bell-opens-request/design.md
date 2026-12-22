# Design

## How it works
1. `src/crm/logic/openRequest.ts` (pure, new):
   - `REQUEST_KINDS` = online_join, desk_ask, phone_link, plan_request (every bell kind with a verb whose alert opens "/").
   - `requestRoute(alert, route)`: `/request/<alert id>` when the route is "/" and the kind is one of the four; else the
     route as it was. A finished enquiry or number keeps `cardRoute` (Enquiries or Members at the person).
   - `findRequest(id, facts)`: finds the alert in the bell's open list, its history, or the older alerts list, then its row:
     - online_join: the enquiry whose `selfJoin.at` is the alert's time; else the one whose `createdAt` is (within 2 s) and
       which has a `selfJoin`. Never by `updatedAt`, never by a name: a wrong person is worse than none.
     - desk_ask: `alertEnquiry` (its own rule). If that person also sent "Become a member", their join row is used.
     - phone_link, plan_request: the row with the nearest `createdAt` within 2 s.
     Answers: `open` (row id, which card), `done` (the alert, how), `none`, `today` (another kind: only Today).
   - `joinOpenStep(...)`: `approve`, `make` or `row` for a join request.
2. `src/crm/ui/openRequest.ts` (new): `openPanelRoute(route)`: a `/request/<id>` route goes to Today and asks for that id
   (a small store with a counter, so a second tap on the same card asks again); any other route navigates as before.
3. `src/crm/ui/RequestLander.tsx` (new), on Today under the page title: reads the asked id. A row found at once is
   opened at once. If not, it reads fresh data (the gym's records and the alert lists, the same reads as Refresh), shows
   "Opening the request…", and says "finished", "not found" or "offline" only after that read ends (or 10 s pass).
   Landing: finds `[data-request-row="<row id>"]` for up to 3 s, `landOn` and `ringRow` (they exist), and moves the
   keyboard focus to the row. Once landed the ask is over, so the desk's own answer never brings the "finished" card.
4. The four cards mark each row with `data-request-row`. `JoinedOnlineCard` gets `open: {id, n} | null`: it reads the join
   payments FRESH, then does `joinOpenStep`:
   - offline, payments could not be read, or an online payment is still open -> `row` (the "Make member" tap closes that
     payment, so only a person's tap may do it);
   - paid or said paid -> `approve` (the same state as its Approve button);
   - else (pay at the desk, a trial, payments off) -> `make` (the same state as its Make member button).
   A form opens by itself only within 8 s of the tap, and never when another form is open.
5. The address `/request/<id>` (push alert, or the panel closed): `CrmApp` draws Today for it; Today asks for the id and
   puts "/" in the address, so Refresh and Back do not open the request again.
6. `public/sw.js`: a push with route "/" and tag `mettleup-alert-<uuid>` opens `/request/<uuid>`. Summaries (tag
   `mettleup-digest`) and tests (`mettleup-test-…`) open as before. No server change: the tag already carries the id.
7. "Needs you": a line for online joins, `#needs-online-joins`.
8. `BELL_ANCHOR`, `bellAnchor` and `landOnSection` are removed: rule 1 replaces them.

Source of truth: the gym's records (enquiries), the check-in numbers and plan requests lists (Needs you), the alert list
(owner_alert_list). Refreshed on the tap when the row is not there yet; else by the panel's own polls.
Android and iPhone: the panel is a web page; same on both. An iPhone shows alerts only for the installed panel, as today.

## Other verbs (the family check)
| Verb (kind) | Opens | Same fault? |
|---|---|---|
| See request (online_join) | top of Today | Yes, fixed |
| See request (desk_ask) | the section, not the person | Yes, fixed |
| Confirm number (phone_link) | top of Today | Yes, fixed |
| Review (plan_request) | top of Today | Yes, fixed |
| Check staff (pin_reset) | Staff & sign-in | No: news about a sign-in, its page is the place |
| See order (shop_order) | Shop, new orders first | No: the orders page is the job |
| Reply (complaint, feedback, question) | Member messages on that type | No: its waiting list |
| Reply (trainer_question) | Member questions | No: its waiting list |
| Reply (page_question), Open enquiry (friend_referred) | Enquiries | No: its call list |
| See who (fee_due) | Money, Dues | No: the list is the job |

## User states
| State | What happens |
|---|---|
| Several requests wait | The tapped one opens |
| Another staff member finished it | "This request is already finished." and what happened |
| The person took it back, or it was deleted | The same card, with "The request was taken back or deleted." or "The enquiry was deleted." |
| Panel open on Today | Opens without a page change |
| Panel open on another page | Goes to Today, then opens |
| Panel closed (push) | Opens after the panel has read its data; after sign-in when a sign-in is asked |
| Owner, front desk | Both; the owner-only button stays owner-only |
| Trainer with no right | Does not apply: every trainer sign-in is a desk sign-in (0127) |
| No internet | Known request: its row, buttons off as today. Unknown: the offline words and Try again |
| Phone width, computer width | The same |
| Hinglish | Every new sentence has its twin |
| An alert from another branch | "We could not find this request…" with a way on |

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| Bell taps (WhatsNew.tsx, BellInbox.tsx) | history lines, payment cards, reply cards | still works: history lines, payment cards and reply cards | bell-history-open.spec.mjs (history, payment), bell-a-uat.spec.mjs (reply cards) |
| Joined online card | approve a paid join, trial join, make member | still works: approve a paid join, trial join and make member by hand | joinpay-uat.spec.mjs (approve paid join), jointrial-uat.spec.mjs (trial), selfjoin-uat.spec.mjs (make member) |
| Desk ask card | add, update number, close | still works: add, update number and close a desk request | r1082-desk-ask.spec.mjs |
| Check-in numbers card | poster check-in | still works: poster check-in numbers | poster-checkin-visit.spec.mjs |
| Plan requests card | renewal payments | still works: renewal payments on plan requests | r950-renewpay-uat.spec.mjs |
| Needs you (needsYou.ts, NeedsYou.tsx) | latest from members, tab count | still works: latest from members and the tab count | alerts-uat.spec.mjs, today-handled-uat.spec.mjs, needsYou.test.ts |
| Service worker (sw.js) | test alert, summary push, offline start | still works: test alert, summary push and offline start | webPush.test.ts (test alert, summary), offline.spec.mjs |
| Panel routes (CrmApp.tsx) | demo gym | still works: the demo gym | demo.spec.mjs |

## Who sees what
| Who | Sees | Can do |
|---|---|---|
| Owner | the person's form or ringed row | approve, make member, decline, add, update number, close |
| Front desk and trainers | the same without "Update number on this record" | the rest |
| Member, HQ | no change | no change |

## Other side
| Action | Who must know | Their screen | How told, how fast |
|---|---|---|---|
| Open a request | nobody | no change | not told: opening is not an answer |
| Answer it (existing buttons) | the member | as today | as today |

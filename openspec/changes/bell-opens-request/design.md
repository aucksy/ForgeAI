# Design

## How it works
1. `src/crm/logic/openRequest.ts` (pure, new):
   - `REQUEST_KINDS` = online_join, desk_ask, phone_link, plan_request (every bell kind with a verb whose alert opens "/").
   - `requestRoute(alert, route)`: `/request/<alert id>` when the route is "/" and the kind is one of the four; else the
     route as it was. A finished enquiry or number keeps `cardRoute` (Enquiries or Members at the person).
   - `findRequest(id, facts)`: finds the alert in the bell's open list, its history, or the older alerts list, then its row:
     - online_join and desk_ask: the enquiry with that block (`selfJoin` / `deskAsk`) whose block time is the alert's
       time; else whose `createdAt` is (within 2 s; two equally near: none); else the ONE enquiry with the same first
       name whose first and newest send lie around the alert (a person who sent it again). Never by a name alone, never
       `alertEnquiry` (it guesses among several). A desk request with a join block uses its join row.
     - phone_link, plan_request: the row with the nearest `createdAt` within 2 s.
     Answers: `open` (row id, which card; a row that still waits always wins over a "done" alert), `done` (the alert,
     how), `list` (the alert waits, and so do requests of its kind, but which one is not sure: the section, no ring),
     `none`, `today` (another kind: only Today).
   - `joinOpenStep(...)`: `approve`, `make` or `row` for a join request.
2. `src/crm/ui/openRequest.ts` (new): `openPanelRoute(route)`: a `/request/<id>` route goes to Today and asks for that id
   (a small store with a counter, so a second tap on the same card asks again); any other route navigates as before.
3. `src/crm/ui/RequestLander.tsx` (new), on Today under the page title: reads the asked id. A row found at once is
   opened at once. If not, it reads fresh data (the gym's records and the alert lists, the same reads as Refresh), shows
   "Opening the request…", and says "finished", "not found" or "offline" only after that read ends (or 10 s pass). A
   read that failed says so, never "not found". An open form (`[aria-modal="true"]`) is never covered or robbed of the
   keyboard: the landing waits until it closes, and then shows only the row. A row that is not drawn in 3 s: "not found".
   Landing: finds `[data-request-row="<row id>"]` for up to 3 s, `landOn` and `ringRow` (they exist), and moves the
   keyboard focus to the row. Once landed the ask is over, so the desk's own answer never brings the "finished" card.
4. The four cards mark each row with `data-request-row` and `tabIndex={-1}` (on a plain div; the kit's Row drops unknown
   attributes). `JoinedOnlineCard` gets `open: {id, at} | null`: it waits for the pay state, reads the join payments
   FRESH, then does `joinOpenStep`:
   - offline, the pay state not known (never "off"), payments could not be read, a free trial that has not ended, or an
     online payment still open -> `row` (the "Make member" tap closes that payment, so only a person's tap may do it);
   - paid or said paid -> `approve` (the same state as its Approve button);
   - else (pay at the desk, an ended trial, payments off) -> `make` (the same state as its Make member button).
   A form opens by itself only within 8 s of the LANDING, never when another form is open, and never after the desk
   touched the screen, a key or the wheel since the landing.
   Code review, 22 Dec 2026: EVERY tap reads the gym's records again before it lands (another desk may have finished the
   person). After 3 s without an answer the row shows, but no form opens. A touch after the tap, or a card that already
   said how it ended, leaves only the ring: nothing scrolls or opens. A server error on the pay state is `FAILED`, not
   "payments off" (`payApi.ts deskPay`). A person whose first name is not the alert's is never matched.
5. The address `/request/<id>` (push alert, or the panel closed): `CrmApp` draws Today for it; Today asks for the id and
   puts "/" in the address, so Refresh and Back do not open the request again. `addressChanges.ts` counts `/request/<id>`
   as Today, so the news lines on Today do not vanish.
6. `public/sw.js`: a push with route "/" and tag `mettleup-alert-<uuid>` opens `/request/<uuid>`. Summaries (tag
   `mettleup-digest`) and tests (`mettleup-test-…`) open as before. No server change: the tag already carries the id.
7. "Needs you": a line for online joins, `#needs-online-joins`; not a trial that has not ended, and not a request with a
   follow-up day after today. (All "Needs you" lines are English in the panel today; this one is too.)
8. `BELL_ANCHOR`, `bellAnchor` and `landOnSection` are removed: rule 1 replaces them.

Source of truth: the gym's records (enquiries), the check-in numbers and plan requests lists (Needs you), the alert list
(owner_alert_list). Refreshed on every tap, and by the panel's own polls.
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
| Another staff member finished it | "This request is already finished." and what happened. The button names the same page as the words: "Open Members" for a person made a member, else "Open Enquiries" |
| The person took it back, or it was deleted | The same card, with "The request was taken back or deleted." or "The enquiry was deleted." |
| Panel open on Today | Opens without a page change |
| Panel open on another page | Goes to Today, then opens |
| Panel closed (push) | Opens after the panel has read its data; after sign-in when a sign-in is asked |
| Owner, front desk | Both; the owner-only button stays owner-only |
| Trainer with no right | Does not apply: every trainer sign-in is a desk sign-in (0127) |
| No internet | Known request: its row, buttons off as today. Unknown: the offline words and Try again |
| Phone width, computer width | The same |
| Hinglish | Every new sentence has its twin |
| A free trial that runs | The row with the ring: "Let them in until ..." |
| The pay state or the payments are not known | The row with the ring, no form |
| The person sent the request twice | Both alerts open the same person |
| A form is open already (push tap) | The form stays; the row shows when it closes |
| A slow or failed read | "We could not load your requests..." and Try again |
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

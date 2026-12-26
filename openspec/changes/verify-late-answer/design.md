# Design

## One clock

`v` = the moment the message arrived at our server. `end` = the end of the code, 10 minutes after the start. `v` is never later than `end`.

| Who | Asks or keeps until, live since 26 Dec 2026 (R-1325) | After this change |
|---|---|---|
| Server, number not fetched yet | `end` + 5 min, then the next 10-minute job. A question before that job still made a proof, so the box could stay 37 min | `v` + 17 min (`pin`: `v` + 10 min). `status()` itself refuses and empties, also when the job is late |
| Server, proof given already | 2 min more, then the next job | the same |
| Longest time in our store after `v` | 37 min | 17 + 2 + 10 = 29 min with the job on time; each new start of any person empties too; HQ tells us when a box is older than 60 min |
| Join page | `end` + 5 min | `end` + 17 min |
| Gym panel, new gym | `end`, no question after it | `end` + 17 min |
| Gym panel, Forgot PIN | `end`, no question after it | `end` + 10 min |
| Member app | asks while the page is open; a closed app goes on until `end` + 60 min | the same; the server decides |

Why Forgot PIN has the shorter time: the desk computer is often shared. The one who holds that open tab can set the owner's PIN. 10 minutes after the message covers the usual case (back a few minutes late) and is no longer than the card is open today.

## The late question (one rule for the panel and the join page)

1. The late time starts when `Date.now() >= expiresAt`. It ends at `expiresAt` + the time of the table. After that: "expired", no question.
2. A REAL answer = HTTP 200 with `ok: true`. Everything else is NO ANSWER: a failed fetch, our own 15-second end, 4xx, 5xx, 429, 503.
3. A real answer to a question that LEFT in the late time is final. Verified with a proof: the person goes on, also when "expired" stands there. Any other real answer: "expired" ("too_many" stays "too_many"), and no more questions, also not after a return.
4. No answer: ask again 5 seconds later, for 2 minutes from the first late question (`LATE_TRY_MS = 120_000`), only while the page is visible.
5. A return to the page or `online` starts these 2 minutes again and asks at once.
6. When 5 seconds pass in the late time with no real answer, "expired" shows. The questions of rule 4 go on in silence behind it.
7. A question that left before `end` is not a late question: its answer "waiting" never ends the asking. The next question is then the late one. So the card never stands at 0:00 with nothing on the way.

The server gives the same proof for 2 minutes (R-1325), so the second question gets it when the first answer is lost.

## Server: `deploy/panel/phoneInbound.js`

- `LATE_MS` goes. New: `export const KEEP_MS = 17 * 60_000;` ("how long after the message arrived a person can still come back") and `export const KEEP_PIN_MS = 10 * 60_000;` ("the same for a new PIN: a shared desk computer").
- `status()`: after `if (!row.sender_box) …`, before `openPhone`, new: `const keep = row.purpose === 'pin' ? KEEP_PIN_MS : KEEP_MS;` and if `now - Number(row.verified_at) > keep`: `UPDATE phone_inbound SET sender_box = NULL WHERE id_key = ? AND proof_at IS NULL`, then answer `{ok: true, state: 'verified'}` with no proof. `AND proof_at IS NULL` keeps a proof that another question made in the same moment.
- `emptyGivenProofs()`: the second half becomes `(proof_at IS NULL AND verified_at < ?)` with `nowMs - KEEP_MS`, for all purposes. `verified_at` is written in the same UPDATE as `sender_box`, so it is never empty there.
- `start()`: after the new row is written, `await emptyGivenProofs(env.WEB, now)` in its own try; an error is one `console.warn` and never changes the answer. The daily job stays.
- The comments on top and at `emptyGivenProofs` name 17 + 2 + 10.
- No new table, no new column. Rows that wait during the deploy have `verified_at` already.

## HQ: `deploy/hq/cleanupWatch.js`, `panelLeftovers()`

- One more read: `SELECT 1 AS x FROM phone_inbound WHERE sender_box IS NOT NULL AND verified_at < ? LIMIT 1` with now minus 60 minutes. A row = `old: true`. The words in HQ stay as they are (part "codes").

## Panel: `apps/dashboard/src/crm/auth/phoneCode.ts`, `inboundStatus(id, signal?)`

- An `AbortController` ends the question after `STATUS_WAIT_MS = 15_000` (the app's number). Our own end throws `PhoneCodeFailure('TRY_AGAIN')`, so the panel never says "no internet" for a slow server. The caller's `signal` ends it too, with the same code. Any other failure of fetch stays `OFFLINE`. The timer also covers the reading of the body, and it is cleared at the end.

## Panel: `apps/dashboard/src/crm/auth/WhatsAppVerify.tsx`

- `export const LATE_MS = 17 * 60_000; export const LATE_PIN_MS = 10 * 60_000; export const LATE_TRY_MS = 120_000;` `WhatsAppWaiting` gets a new prop `lateMs` (needed, no default): `LATE_PIN_MS` in `ForgotPin.tsx`, `LATE_MS` in `SignInForms.tsx`.
- In the effect: `asking` becomes `running: { ctl: AbortController; at: number; late: boolean } | null`, and `lateFrom = 0` is new.
- `ask()`: `late = Date.now() >= start.expiresAt`, read when the question leaves. The rules above. An answer whose `running` is not this question any more changes nothing.
- `schedule()`: sets the timer when `live`, not `finished` and visible; `POLL_MS` before the end, 5 seconds in the late time; in the late time only while `Date.now() - lateFrom < LATE_TRY_MS`.
- `wake()`: `lateFrom = 0`. When a question runs and it left more than 1 second ago, `ctl.abort()`, `running = null`, and ask at once. (Focus and visibility come together; the 1 second stops a double question.)
- "expired" after 5 seconds: one `setTimeout` at the first late question; the clean-up of the effect clears it.

## Panel: `ForgotPin.tsx` `verify()` and `SignInForms.tsx` `beginCheck()`

- New `const turn = useRef(0)`. The start: `const my = ++turn.current;`; after the `await`, in the good and in the bad case, `if (my !== turn.current) return;`.
- `onVerified`: `turn.current++` and `setBusy(false)` first, then as today. So when the old good answer lands while a new start runs, the good answer wins, and the new start changes nothing. The person sends no second message. (On a phone WhatsApp can still open; back on the page the next card is there.)
- A failed start keeps the old `begun` (the `setBegun(null)` in the catch goes when a `begun` is there): the card with "This code has run out" and its button stay, and the reason stands under it.
- `onChangeNumber`: `turn.current++` too.

## Join page: `apps/dashboard/public/join-online.html`

- `var LATE_MS = 17 * 60000, LATE_TRY_MS = 120000, lateFrom = 0, lateAt = 0;`. The two places with `5 * 60000` (start of the page, `online`) use `LATE_MS`.
- `check()`, late part: it no longer stops the timer at once. First late question: `lateFrom = now` and the 5-second `timeUp`. Later ticks: nothing when `now - lateAt < 5000`; `stopPolling()` when `now - lateFrom >= LATE_TRY_MS` or `now >= S.wa.expiresAt + LATE_MS`.
- The answer: `r.ok` and `a.ok === true`, else it is no answer (the next tick asks again). A real answer in the late time that is not a proof goes the way of `expired`: `stopPolling(); S.wa = null; S.waState = ''`, and the words. So a return asks nothing more.
- A question that left before the end and says "waiting" changes nothing in the late time.
- Return to the page and `online`: `else if (S.wa && S.wa.expiresAt + LATE_MS > Date.now()) { lateFrom = 0; startPolling(); }`. A new start (`waStartAgain`) sets `lateFrom = 0; lateAt = 0`.
- The comments that say 5 minutes say 17.

## News for the gym owners (ADMIN_NEWS), the words

Title: "Come back late from WhatsApp? You are still verified". Text: "When you verify your number with WhatsApp and come back a few minutes late, the panel now goes on. Before, you had to send the message again." It goes through the member-words skill in task 1.7.

## Risks

| Risk | Answer |
|---|---|
| Shared desk computer: another person sits at the open "Forgot your PIN?" card after the owner sent the message | It needs the owner's own message and the open tab. Before: until minute 10 after the start. Now: until 10 minutes after the message, so minute 20 at the latest. The owner gets the notice about the new PIN as before (R-1188) |
| A late proof on a shared computer | the id lives in the memory of that page only; a reload of the panel starts again, and that owner sends a second message (as today) |
| The clock of the computer is wrong | the server decides; the page only chooses if it asks |
| More questions to the server | only in the late time and only with no answer: at most 24 in 2 minutes for one page |
| The proof's own life (15 minutes) | it starts when the proof is made, as today; the gym server's check is not changed |
| Two chats change `join-online.html` | build on the newest main; since 26 Dec 2026 the live page is the one of d76034db1 |
| Way back | the panel and HQ versions before; no data to repair |

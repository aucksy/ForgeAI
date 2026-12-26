# Design

## One clock

`v` = the moment the message arrived. `end` = the end of the code, 10 minutes after the start. `v` is never later than `end`.

| Who | Asks or keeps until, after R-1325 | After this change |
|---|---|---|
| Server, number not fetched yet | `end` + 5 min, then the next 10-minute job. A question before that job still made a proof, so the box could stay 37 min | `v` + 17 min, also when the job is late: `status()` itself refuses and empties |
| Server, proof given already | 2 min more, then the next job | the same |
| Longest time in our store after `v` | 37 min | 17 + 2 + 10 = 29 min |
| Join page | `end` + 5 min | `end` + 17 min, one question |
| Gym panel | `end`, no question after it | `end` + 17 min, one question |
| Member app | asks while the page is open; a closed app goes on until `end` + 60 min | the same; the server decides |

## Server: `deploy/panel/phoneInbound.js`

- `LATE_MS` goes. New: `export const KEEP_MS = 17 * 60_000;` "how long after the message arrived a person can still come back".
- `status()`: after `if (row.proof_at != null) …`, new: if `row.sender_box` and `now - Number(row.verified_at) > KEEP_MS`, set `sender_box = NULL` for this id and answer `{ok: true, state: 'verified'}` with no proof.
- `emptyGivenProofs()`: the second half becomes `(proof_at IS NULL AND verified_at < ?)` with `nowMs - KEEP_MS`. `verified_at` is written in the same UPDATE as `sender_box`, so it is never empty there.
- The comments on top and at `emptyGivenProofs` name 17 + 2 + 10.
- No new table, no new column. Rows that wait during the deploy: they have `verified_at` already.

## Panel: `apps/dashboard/src/crm/auth/phoneCode.ts`, `inboundStatus(id)`

- An `AbortController` ends the question after `STATUS_WAIT_MS = 15_000` (the app's number). Our own end throws `PhoneCodeFailure('TRY_AGAIN')`, so the panel never says "no internet" for a slow server. Any other failure stays `OFFLINE`. The timer also covers the reading of the body.

## Panel: `apps/dashboard/src/crm/auth/WhatsAppVerify.tsx`, the effect of `WhatsAppWaiting`

- `const LATE_MS = 17 * 60_000;` and `const late = Date.now() >= start.expiresAt`.
- `ask()`: more than `LATE_MS` after `expiresAt`: `finished = true`, "expired", no question (as today).
- `ask()` when `late`: ONE question. While it runs, a 5-second timer sets "expired" when no answer came.
  - Verified with a proof: `onVerified`, also when "expired" stands there already.
  - Any other answer: `finished = true`, "expired" ("too_many" stays "too_many").
  - No answer: "expired" stands; no new timer. `online`, or a return to the page, asks one more time until `LATE_MS` is over.
- `schedule()` sets no timer when `late`.
- "Verify with WhatsApp" for a new code mounts a new `start.id`: the old effect is over (`live = false`), so a late answer for the old code changes nothing.

## Join page: `apps/dashboard/public/join-online.html`

- The two places with `5 * 60000` use one `var LATE_MS = 17 * 60000`. Nothing else.

## Risks

| Risk | Answer |
|---|---|
| A late proof on a shared computer | the id lives in the memory of that page only, as today; a reload of the panel starts again |
| The clock of the computer is wrong | the server decides; the page only chooses if it asks |
| The proof's own life (15 minutes) | it starts when the proof is made, as today; the gym server's check is not changed |
| Two chats change `join-online.html` | this branch stands on 9007b6c94, the version in the one next panel |
| Way back | the panel version before; no data to repair |

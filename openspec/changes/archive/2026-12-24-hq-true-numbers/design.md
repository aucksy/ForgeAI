# Design: true numbers in HQ (R-1236)

## A. The AI Assistant's daily limit (`deploy/hq/web.js`, `deploy/hq/api.js`, `apps/hq/public/app.js`)

A1. `assistLimit` gives the gym's own numbers; null = the normal number. `assistNormal` gives the normal numbers: 50 requests with a paid plan, 20 without, 10 spoken minutes. "Paid" is the gym server's own rule (`_ai_paid`, 0071): a lifetime plan, or `paid_until` in the future.
A2. When only one of the two is set, the other one is kept as -1 in `assist_limits` (its columns take no NULL). The live panel already reads a number under 0 as "the normal one of this gym" (`gymAllowance`, `deploy/panel/assist.js`), so that rule in the panel does not change. A trial gym with its own minutes keeps 20 requests and gets 50 on the day it pays.
A3. The boxes: empty = normal, the grey text in the box says the number. 0 = off. A box with something that is not a number is refused (400), as before.
A4. Both empty removes the gym's row. On 24 Dec 2026, 03:26 IST the live table had no row, so no gym has a wrong 0 or 50 today.
A5. The answer field has a new name (`assistOwn`). An HQ tab that was open during the deploy shows no limit form at all, so it cannot save 0 for an empty answer.
A6. `hqAllowance` (`deploy/panel/assist.js`): a trial gym that got only spoken minutes keeps its share of the trial money pot. Only an own number of requests lifts it, as before.

## B. The AI cost of the month (`deploy/hq/web.js`, `deploy/hq/api.js`, `apps/hq/public/logic.js`, `apps/hq/public/app.js`)

B1. System gets `aiCost` with four parts: AI Assistant, column matching, help answers (`help_usage`), English helper (KV). A part that cannot be read says so, and the total says "at least".
B2. The box "AI reads this month" becomes "AI cost this month". Its numbers (reads, failed) stay in the list below.
B3. Spoken feedback (kind `voice`) is no longer counted as a read of a member list. It has no cost of its own here.

## C. The nightly clean-up (`deploy/hq/cleanupWatch.js`, `deploy/hq/worker.js`, `deploy/hq/api.js`, `apps/hq/public/logic.js`)

C1. After each night one small record in KV (`cleanup/last`): for each part that failed, how many nights in a row and since when. A part that works is taken out.
C2. From the second bad night of the same part the line shows in "Needs you", with the count, the sound and the pop-up of the other lines. One bad night is no line: each part deletes by age, so the next night makes it good.
C3. When the gym server's own clean-up fails, the parts after it do not run (as today), so all of them count. Counted as bad: the gym server's clean-up, the website database, the keep-for rules (also when they were skipped because there was no copy), old door visits, old AI requests, our own test gyms. All the functions are live (0071, 0111, 0120, 0136), so "not there" is bad too. No record for 54 hours gives its own line: a night that was stopped in the middle writes nothing.
C5. The panel has its own clean-up in another Worker (crash reports 90 days, WhatsApp codes 2 days; audit row FN-L14-server-panel-worker-03). HQ reads its result: a row that is two days older than its time means that it does not work. It is one more part ("codes") with the same rule of two nights.
C4. The clean-up itself does not change. A record that cannot be written never stops it.

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| The owner asks the AI Assistant | none: the panel reads the same table; only a stored -1 is new, and no gym has one yet | still works: the daily limit of a gym (`deploy/hq/hq.test.mjs`, `deploy/panel/assist.test.mjs`) |
| The nightly copy and the clean-up | none: the same calls in the same order | still works: the nightly run (`deploy/hq/hq.test.mjs`, `deploy/hq/backup.test.mjs`) |
| Other lines in "Needs you" and the email about them | none: one more key; the email reads its own keys | still works: other HQ lines (`apps/hq/test/logic.test.mjs`, `deploy/hq/failedAlerts.test.mjs`, `deploy/hq/needsMail.test.mjs`) |
| The column matching limit on a gym's page | none: spoken feedback was never on a gym's name | still works: AI reads of a gym (`deploy/hq/hq.test.mjs`) |

## Who sees what

| Who | Sees |
|---|---|
| Aakash in HQ | the right numbers, and one line when the clean-up stops |
| Owner, desk, trainer, member | nothing |

## Other side

| One side | The other side |
|---|---|
| HQ sets a gym's own number | the owner's AI Assistant follows it from the next question, as before |
| HQ taps "Back to normal" | the gym has the normal numbers from the next question |
| The clean-up fails two nights | HQ shows the line within a minute of opening |

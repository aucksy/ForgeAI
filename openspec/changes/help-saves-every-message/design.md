# Design: Help saves every real message (F553, R-1225)

Files: deploy/panel/feedback.js and deploy/panel/help.js. No migration, no app release, no panel screen.

## A. Saving (feedback.js)

A1. Numbers: PER_ADDRESS = 100 (24 hours), ALL_PER_DAY = 1000 (as today), BUSY_FROM = 800, FIRST_WHEN_BUSY = 3, DELETE_PER_ADDRESS = 3. PER_DAY goes. An install id is not a limit on saving any more: a caller makes it up, and the address count holds for each network.
A2. Order in `takeMessage`, after the message is checked:
1. Address: `SELECT COUNT(*) AS n FROM (SELECT 1 FROM feedback WHERE ip_hash = ? AND at > ? AND status <> 'crash' LIMIT 100)` (index feedback_ip). n = 100 or more: stop "here".
2. A delete request (source 'admin' and screen 'settings/delete-request') counts only its own kind: the same query with `AND screen = 'settings/delete-request'`, LIMIT 3. 3 or more: stop "here". It skips steps 1 and 3.
3. All: `SELECT COUNT(*) AS n FROM feedback WHERE id > (SELECT COALESCE(MAX(id), 0) FROM feedback) - 4000 AND at > ? AND status <> 'crash'`. It reads at most 4,000 rows by the primary key (a day holds at most 1,000 messages and 2,000 crash reports), not the whole year as today.
   n >= 1000: stop "all". n >= 800 and the address count of step 1 is 3 or more: stop "all".
A3. A stop is one `console.warn` with its name (here, all, delete), never the text or the address.
A4. Words, status 429: here: "This message was not sent, because too many came from here today. Try again tomorrow, or email contact@mettleup.fit." all: "This message was not sent, because we got too many messages today. Try again tomorrow, or email contact@mettleup.fit." Both apps show the server's words as they are, and the text stays in the box.
A5. `takeMessage` also returns `ipHash`.
A6. A refused try must not write. Before `withOnce`, handleFeedback and handleHelp call `stoppedHere(request, env, now)`: all limits, not the address alone. When it says stop, one read by primary key looks for this once-only id in once_keys (scope 'help', any state); found: go on, so a retry gets its first answer or "Still saving"; not found, or the table does not answer: answer 429. A body that is not JSON goes on as today.
A7. The count of the day (step 3) stays in the Worker's memory for 60 seconds, and each message saved there adds one. So a flood reads the table once a minute in each Worker, not once for each try.
A8. Delete requests are not part of the 1,000. All of them together have DELETE_PER_DAY = 200; that stop is a `console.error`.
A9. The address code changes at 00:00 UTC, so the limits of an address are for each UTC day.

## B. Free AI answers (help.js `answerHelp`)

B1. Only when `credits.state` is 'skip' (no key, a false key, the gym server did not answer, charging held). 'ok' and 'none' stay exactly as today.
B2. New function `takeFreeAnswer(env, sender, ipHash, now)`: one row in once_keys for each free answer (scope 'help-free', gym_id = install id, actor = address code, key = random; the nightly clean-up deletes it after 2 days). One INSERT ... SELECT ... WHERE counts and takes in the same step: 5 for one install id, 60 for one address, 300 in all, in 24 hours. So questions at the same moment cannot pass the limit, and an answer that a gym pays uses up nothing. The AI fails: the row is deleted again. An error = no free answer, and a warning in the log.
B3. False: no AI call. The help pages answer: `pagesAnswer(text, source, '', helpArticlesFor(env))`, trimmed, `ai: false`. The message is saved already.
B4. A delete request never goes to the AI and takes no question of the gym; its answer is NO_ANSWER. The panel shows its own words as today.

## C. Papers

docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md line 18 (the new limits) and lines 13, 111-112 (credit charging is ON: deploy/panel/wrangler.jsonc:115); docs/launch/FEEDBACK.md:15; the head comments of feedback.js, help.js:3. The privacy notice already says that a random number for the install and
a coded internet address are used to stop misuse, and no new thing is stored: no change. No news line: nobody can notice it. No help article names a limit.

## Who sees what

| Person | What they see | When |
|---|---|---|
| Member with a gym, on the gym Wi-Fi | the message is sent; the AI or the help pages answer, as today | at once |
| Member with no gym, or a gym in a browser only | the same; from the 6th question of the day, help pages in place of the AI | at once |
| Owner or desk | as today | at once |
| Owner, "Delete our gym" | "sent", as today, also on a busy day | at once |
| Anybody over a stop | the words of A4; the text stays in the box | at once |

## Other side

| One side does | The other side sees | How fast |
|---|---|---|
| The 21st person on one Wi-Fi sends a message | HQ shows it with the others | as today |
| An owner asks to delete the gym on a busy day | HQ's list of delete requests shows it | as today |
| A script sends thousands | HQ shows at most 1,000 that day, as today; the log names the stop | at once |

## Impact map

| Part | Today | After | Scenario |
|---|---|---|---|
| A retry with the once-only id | the retry gets the first answer | same, also when the address is at its limit | still works: the retry (`help.test.mjs`) |
| AI answers that the gym pays | the gym pays | same | still works: answers the gym pays (`help.test.mjs`) |
| Crash reports | crash reports have own limits | not counted, as today | still works: crash reports (`crash.test.mjs`) |
| HQ: inbox, delete requests | HQ lists them | same | still works: HQ lists (`hq.test.mjs`) |
| Team replies and "Did this solve it?" | team replies work with the install id and the secret | not touched | still works: team replies (`help.test.mjs`) |

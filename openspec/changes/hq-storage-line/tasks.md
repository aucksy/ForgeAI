# Tasks (deploy/hq, apps/hq, scripts)

Read design.md first. Each test is red on the old code first; write the red line under its task. Commit subject: "R-1187 HQ: storage line: ...".

## 1. HQ server
- [x] 1.1 `deploy/hq/room.test.mjs`: 40, 59.9, 60, 79.9, 80%; 60, 59, 60 is one alarm and 57 ends it; no record gives nothing and is due; the first try fails: nothing before 150 minutes, blind after; failed check at last level 80 keeps the line, no blind line; failed at level 60: after 150 minutes the 60 line and blind; storage at 60 for 3 days and pictures at 60 now: look true; look false while urgent; look false after 48 hours; `fileMb` null gives no picture line; the actor is an address; the status body has only the two keys; KV fails: 503. Proof: `node --test deploy/hq/room.test.mjs`.
  Red on the old code: `Cannot find module 'deploy/hq/room.js'`, 0 of 1 pass.
- [x] 1.2 `deploy/hq/room.js`: `ROOM_ACTOR`, `roomDue`, `runRoom`, `judgeRoom`, `roomNotice`, `roomAlert`, `roomStatus`, in the form of `deploy/hq/readLogAlert.js`. Proof: 1.1 green.
  Green: 13 of 13 pass.
- [x] 1.3 `deploy/hq/worker.js`: `GET /room/status` beside `/readlog/status`; in `everyMinute`, after the read log, `runRoom` in its own try, its server call added to `spent`. `deploy/hq/api.js`: `/api/needs` gets `room` (the list of `judgeRoom`, left out when empty), `/api/system` gets `room` (the record or null). `deploy/hq/hq.test.mjs`: a throwing check still lets `runPush` run; the other values of `/api/needs` are as before. Proof: `node --test deploy/hq/hq.test.mjs`.
  Red on the old code: the 3 new "storage line" tests fail. Green: 54 of 55 pass; the last one (AI Assistant daily limit) fails here only because the package `@anthropic-ai/sdk` is not installed on this laptop, and it failed the same way before this change.

## 2. HQ page
- [x] 2.1 `apps/hq/public/logic.js`: `roomLines` with the exact words of the design, in the list and in the red number. `apps/hq/public/app.js`, `systemPage`: the two lines in the card "Gym server storage", none without a record. `apps/hq/test/logic.test.mjs`: every sentence, and no line for an empty or odd value. Proof: `node --test apps/hq/test/logic.test.mjs`.
  Red on the old code: `logic.js does not provide an export named 'roomLines'`. Green: 34 of 34 pass.

## 3. Email
- [x] 3.1 `scripts/watch/outage.mjs`: `noticePlan(status, openIssues)` PURE, and `hqNotices(gh, fetchImpl, when)`, called after the key reminder in its own try. The address is `env.ROOM_STATUS_URL` when set, else the real one; `.github/workflows/watch.yml` gets one optional `workflow_dispatch` input `room_url` that fills it (empty on the schedule). `scripts/watch/watch.test.mjs`: look opens one; still look opens none; look to urgent closes one and opens one; both false closes; closed before and look again opens a NEW issue; sign-in page and no connection do nothing; three 503 = urgent; an outage at the same time keeps its own issue and words. Negative: no notice has "not affected", "Everything answers again", "storage", "database" or a digit. Proof: `node --test scripts/watch/watch.test.mjs`.
  Red on the old code: `outage.mjs does not provide an export named 'NOTICES'`. Green: 13 of 13 pass.

## 4. Live and close
- [x] 4.1 `docs/system-map`: the rows of the HQ every-minute run, "Needs you" and the watch. Push to a land/ branch; read the GitHub Actions result. Proof: run id. (cloud run 51485305965, 24 Dec 2026)
- [ ] 4.2 After the owner's yes: HQ deploy from `deploy/hq`. Live proof: `https://hq.mettleup.fit/room/status` gives both values false, with date and time; the answer of `/api/audit` in the signed-in browser has a "view_system" row of `storage-check@mettleup.fit` (the Log page does not draw these rows); a picture of the Log page with "The hourly storage check is not listed."; a picture of the System page with "Last good check".
- [ ] 4.3 One real email: start `.github/workflows/watch.yml` by hand with `room_url` = the raw address of a file on a lab/ branch that says look true, then the same with look false. Between the two runs a scheduled run may close the notice; that is the same proof. Proof: the time both emails arrived, and their words.
- [x] 4.4 A fresh agent runs openspec-verify-change and writes `verify.md`: a row for each scenario, exact title, proof (run id, picture or test name), PASS. (cloud run 51485305965, 24 Dec 2026)

## 5. Repairs after the fresh review (23 Dec 2026)
- [x] 5.1 A level that comes down from 80 to 60 sends no "new line" email (`storeDown`, `fileDown`). Red: `a level that goes DOWN to 60 sends no "new line" notice` fails. Green: room.test.mjs 15 of 15.
- [x] 5.2 HQ cannot read its own record: one line in "Needs you". Red: `no KV or a broken KV` and the hq.test.mjs "Needs you gets the list" test fail. Green: both pass.
- [x] 5.3 60 to 80 gives the sound and pop-up (one key for each level); 80 down to 60 does not. 5.4 The Log page does not draw the rows of the hourly check. Red: `logic.js` has no export `STORAGE_CHECK_ACTOR`. Green: logic.test.mjs 35 of 35.
- [x] 5.5 One log line for an unexpected answer. Red: `an unexpected answer leaves one log line` fails. Green: watch.test.mjs 14 of 14.
- [x] 5.6 Words: the blind line, "Last good check", and the true time of the email. After more space is bought, change the 500 MB in the database function `hq_system` (0026), else the alarm stays.

## Not checked
- Whether a full storage refuses the log line of `hq_system`. The rule for a failed check covers both cases.

## Open from build
Each answer is the builder's smallest safe way, under the order "take the smallest safe way that keeps the spec true, and go on". The main chat checks them.
- The plan said that an email comes in 90 minutes. The watch is set to every 10 minutes, but GitHub starts it only every 4 to 10 hours (10 timed runs, 21 to 23 Dec 2026). Answer: the tables now say that the email usually comes within 3 to 10 hours, and that HQ itself shows the line within about an hour. The code is as planned. A faster start of the watch is a separate piece of work.
- `judgeRoom` has `since` but no time of the last good check for a level-80 line. Answer: `since` holds that time on a storage or picture line too, and is null while the check is under 150 minutes old.
- "Three 503 = urgent" and "HQ being down does nothing" meet when Cloudflare itself answers 503. Answer: only HQ's own 503 with `{ "error": true }` counts as urgent; a 503 page does nothing.
- When HQ cannot read its record, the urgent email comes, but HQ has no line to show, so the words "There is an urgent line under Needs you" were not true in that rare case. Answer: repaired after the review: HQ shows "HQ could not read its last storage check. Ask Claude to look at it now." (5.2).
- The plan gives no names for the size of the pictures in the answer of `hq_system`. Answer: `fileBytes` and `fileLimitBytes`; both are missing today, so the picture line stays away.
- A gym server that never answers would hold up the pop-ups of that minute. Answer: the check stops waiting after 10 seconds.
- `deploy/hq/readLogAlert.test.mjs` counted every write to the store in one minute. Answer: it now looks at its own record only; what it proves is the same.

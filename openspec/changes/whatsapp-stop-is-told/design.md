# Design

Code read: main 1e7f7b7cb. No database change: the state is one small entry in HQ's KV store (binding BACKUP), as `readlog/health`.

## A. The panel Worker says how WhatsApp is: GET /api/whatsapp/status (new file deploy/panel/whatsappStatus.js)

Answer, no sign-in, no person, no number, no count: `{ "on": true, "down": null|"setup"|"database"|"number"|"silent", "replies": null|"token", "sure": true|false, "keyOk": true|false, "heardAt": <ms>|null }`.
`keyOk` = Meta answered and did not refuse the key (an answer of 500 or more says nothing about the key).
Routed in worker.js beside `/api/whatsapp/hook`. GET only.

**A1. The order for `down`** (the first that is true wins):
1. `PHONE_CODES` = "off": `{ "on": false }`. This is the one switch for "off on purpose"; docs/WHATSAPP-SETUP.md:80 stops to name an empty `WHATSAPP_INBOUND_NUMBER`.
2. `inboundConfigured(env)` (phoneInbound.js:85) is false: `setup`.
3. The D1 read fails: `database` (joining is dead then too: phoneInbound.js:227 answers 503).
4. `silent` (A3).
5. Meta says that the number is `DISCONNECTED`, `BANNED` or `DELETED` (A5): `number`. Every other word of Meta (FLAGGED, RATE_LIMITED, new ones) is only logged: people's messages may still come.

**A2. "We heard a message".** `inboundMessages` (phoneInbound.js:290) writes ONE row for all, for each signed webhook post that holds a message of any type:
`INSERT OR REPLACE INTO phone_inbound (id_key, phone_key, purpose, code_key, created_at, expires_at, state, verified_at) VALUES ('heard','heard','heard','heard', now, now, 'heard', now)`.
No new table or column, no person in it. In its own try: a fault here never stops the verifying. The existing queries do not see it (they ask for state waiting, wrong_number or
verified and for a keyed hash). The daily clean-up may delete it after 2 days; then A3 counts all rows that are left.

**A3. silent** = 5 or more different `phone_key` whose row was made AFTER `heardAt` and is 10 minutes old or more (rows live 2 days). `state` 'heard' and the robots' numbers (A4) do not count.
Before the first "heard" row exists, `heardAt` is the newest `verified_at`. The number is a constant, `SILENT_PEOPLE = 5`, in whatsappStatus.js.
Measured live on 23 Dec 2026, 19:14 (counts only): in 2 days 79 tries by 60 numbers, 16 with a message; rows of 10, 12, 19, 14 and 5 tries with no message between two messages. Our own
phone tests make most of them (each run uses new made-up numbers), so without A4 this alarm would be false several times a day. How often real people start and never send is read again when the robots use their own list (task 2.5).
Tries before `COUNT_FROM` (1 Jan 2027, 06:00 IST; the commit of task 1.6b brings it forward) are never counted: until then our robots use random numbers, and their rows stay up to 2 days. (It was 24 Dec, and a switch in HQ held the whole alarm back. A fresh verifier found on 24 Dec, 05:10 that GitHub's watch did not know that switch, so the panel deploy would have made a false alarm. Now one day holds only `silent`, for HQ and the watch together; the other causes work from the first deploy.)
Nobody tried since `heardAt`: `down: null, sure: false` when an alarm could be open; HQ then changes nothing (B).

**A4. Test robots.** The iPhone tests (ios.yml:1768, 2512) and one Android test (run-device-qa.sh, part u1023, flow uat1a) start real tries and never send. A number may start only a few times a day (TF-244), so one fixed number is too few. They use the list 9876500100 to
9876500199: `num = 98765001` + two digits made from the run id and the tag, as today's formula does (Android: from the clock). `deploy/panel/robotPhones.mjs` holds the list and `markRobot`: table phone_inbound keeps `robot-<key>` for a
number of the list and the plain key for all others. phoneInbound.js uses it when a try starts and when a message comes, so a real person who owns such a number still verifies. The status read
leaves out `phone_key LIKE 'robot-%'` and makes no keyed hash (the free plan gives a request 10 ms of CPU). The limits (phone_code_asks) keep the plain key.

**A5. Meta's own word**, one read: `GET graph.facebook.com/<version>/<WHATSAPP_PHONE_NUMBER_ID>?fields=status`, 2.5 s (HQ waits 6 s for the whole answer). HTTP 401 or error code 190: `replies: "token"` (people can still verify). Meta
did not answer or may not say: one log line with the code, never the token.

**A6. The memory of 5 minutes:** a second copy with `max-age=300` under a fixed key in `caches.default`, as worker.js:274-288 does; the answer that goes out has `no-store`. What the rows say is kept 60 seconds in the same way; "D1 could not be read" is not kept.

## B. HQ asks every 10 minutes and tells (new file deploy/hq/whatsappAlarm.js)

`runWhatsappAlarm(env, { fetchImpl, now })`, called in `everyMinute` (worker.js:305) when the minute ends in 5 (the read log uses 0), inside its own `try`, never throws. Its one call is taken off the
pop-ups' budget (`spent`). It asks `PANEL_ORIGIN + /api/whatsapp/status` with a 6 s limit, as `pagesLivePart` (api.js:158) does.
Two KV entries that never touch each other: `alarm/whatsapp-down` and `alarm/whatsapp-replies`: `{ badSince, why, badRuns, checkedAt, told, mailedAt, mailed, heardAt }`, written only when something changes; `badRuns`
stops at 2. `mailed` holds for each `why` when its last email went. `heardAt` (only for `silent`) is the last message: HQ's "since", the "since" of the email and "broken for about" all use it. A check counts only when the one before is 8 minutes old or more.

| What it sees for one entry | What it does |
|---|---|
| bad, first time | writes `badSince`. No email yet |
| bad, second time, not told | writes `mailedAt` and `told` FIRST; if KV refuses, no email. Then the email. If the send fails: writes `told: false`, so the next run tries again |
| bad, told, `mailedAt` 24 hours ago or more | reminder |
| no answer, a strange answer | changes nothing |
| `down: null` after `silent` was told | good only when `heardAt` is newer than the one in the entry (by hand, without one: newer than `badSince`); else changes nothing |
| other faults gone, 2 times in a row, and told | email "works again"; `told: false`, `mailed` stays. `number` needs `sure`; `token` needs `keyOk`, not `sure` |
| "works again", but the replies are still broken | the email gets one more sentence that says so |
| the same `why` again within 24 hours of its last email, after a "works again" | the red line on HQ, no new email until the 24 hours are over: at most one pair of emails a day for each fault |
| a different `why` within those 24 hours | its own email |
| an entry with `test: true` (set by hand, task 2.3) | sends the "stopped" email once with "TEST: " before the subject, then deletes the entry |
| `on: false` | clears both entries, no email; HQ shows a grey line "WhatsApp verifying is switched off" |

**B2. The email.** New file deploy/hq/alarmMail.js: `sendAlarmMail(env, { subject, text })` = `env.ALARM_MAIL.send({ from: { email: 'alarm@mettleup.fit', name: 'MettleUp alarm' }, to, subject, text })`.
wrangler.jsonc: `"send_email": [{ "name": "ALARM_MAIL", "destination_address": "simpleapps108@gmail.com" }]` (this address is in the public repo already; contact@mettleup.fit forwards there). `to` is a
constant, so HQ can never write to a member. No binding, or an error: one log line with the error's `code`, answer false. Words, plain text; `<heard>` = the last message in India time:
- silent: "WhatsApp stopped" / "People tried to verify with WhatsApp, but no message has reached MettleUp since <heard>. New members cannot join, and owners cannot reset their PIN. 1. Tell Claude: whatsapp alarm, silent. 2. Look at WhatsApp Manager on business.facebook.com for a warning on the number."
- setup: "WhatsApp stopped" / "MettleUp cannot verify with WhatsApp: a setting is missing on our server. New members cannot join, and owners cannot reset their PIN. Tell Claude: whatsapp alarm, setup."
- database: "WhatsApp stopped" / "MettleUp cannot verify with WhatsApp: our small database does not answer. New members cannot join, and owners cannot reset their PIN. Tell Claude: whatsapp alarm, database."
- number: "WhatsApp stopped" / "Meta says that the MettleUp number is not connected. New members cannot join, and owners cannot reset their PIN. 1. Tell Claude: whatsapp alarm, number. 2. Look at WhatsApp Manager on business.facebook.com."
- token: "WhatsApp replies stopped" / "Members can still verify, but MettleUp cannot answer them in WhatsApp. The key for WhatsApp ended or was removed. Tell Claude: whatsapp alarm, token."
- reminder: the same words, the subject starts with "Still: ". Works again: "WhatsApp works again" / "It was broken for about <n> minutes" or "about <n> hours". Replies still broken: + "Members can verify again, but MettleUp still cannot answer them in WhatsApp (tell Claude: whatsapp alarm, token)."

**B3. The red line on HQ.** `GET /api/needs` gets `whatsapp: { on, down, replies, since }` from the KV entries (bad 2 times). `renderBanner` (app.js:195) shows it through a new pure function `whatsappLines(w)` in logic.js in the
form of `readLogLines` (764). It counts in the needs list (746) and in `needsTotal` (854).

**B4. The second way, with no part of HQ in it.** scripts/watch/outage.mjs gets one more check that reads the panel's `/api/whatsapp/status` itself: bad when `down` is set, `members: true`, with `why` words for each fault; `replies`
alone is `members: false`. 404 or no JSON = not deployed yet, never an alarm (as `readLogOk`). 500 or more = an alarm with its own words ("whatsapp alarm, status"). Each check is tried 3 times, as the others.

## Who sees what

| Who | What |
|---|---|
| Aakash | the email; the red line on HQ; the GitHub issue as the second way |
| Members, owners, desk | nothing new |

## Other side

| Event | Who is told | How fast |
|---|---|---|
| Messages stop | Aakash, email | after 5 people tried since the last message, 20 to 30 minutes after the fifth try. In a slow hour this can take long |
| A setting is lost with a deploy | Aakash, email | 10 to 25 minutes |
| It works again | Aakash, email | up to 10 minutes after the first new message |

## Known limits

At night nobody tries, so "silent" sees nothing until 5 people tried. A stranger who starts 5 false tries can cause one false pair of emails a day, not more. From 10 pm to 8 am such an alarm is an email only, it rings no phone (R-1238).
**Writes that D1 refuses are not seen.** Over the free daily write limit (100,000 rows for the account, new at 05:30 IST) D1 still answers reads, so `database` stays quiet; no try and no message is written, so `silent` stays
quiet too; GitHub's watch asks the same address, so it does not see it either. Members then read "not available" when they start. What does see it: Cloudflare's own email when the daily limit is reached
(developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement), the D1 page of the account, and the Worker log line "[phone-inbound] D1 could not be used".
**An old branch** whose phone tests still make random numbers counts as people after `COUNT_FROM`, until it holds task 1.6. Task 2.5 reads the count before `COUNT_FROM`.

## Impact map

| What it touches | Today | After | Still works check |
|---|---|---|---|
| Verify with WhatsApp | works | one more small write for each message, in its own try | still works: verify with WhatsApp |
| HQ's every-minute job: pop-ups, staff alerts, read log | runs | one more call in 1 of 10 minutes | still works: the pop-ups of the same minute (the job still runs each minute; `deploy/hq/watch.test.mjs`) |
| HQ "Needs you" and its red lines | read log lines | one more line | still works: the read log's red line |
| GitHub's outage watch | 7 checks | 9 checks | still works: the outage watch |

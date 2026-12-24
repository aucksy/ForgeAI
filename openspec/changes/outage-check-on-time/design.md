# Design

Facts read in the code on 23 Dec 2026: `.github/workflows/watch.yml` has `*/10 * * * *`, and its job runs only when `github.event.schedule` is
that same text (line 25). `deploy/hq/wrangler.jsonc` has `* * * * *`; `everyMinute(env, deps)` (deploy/hq/worker.js:306) runs the feeds, the read
log (minutes that end in 3), the staff alerts, the pop-ups, and the WhatsApp alarm (minutes that end in 5). The calls to the gym server before the
pop-ups have no time limit. `sendAlarmMail` (deploy/hq/alarmMail.js, R-1223) never throws. The free plan allows 50 outside calls in one run;
`runPush` takes `spent` off its budget of 45. KV takes one write a second for one key.

## A. New file `deploy/hq/outageAlarm.js`, in the form of `whatsappAlarm.js`

- `outageAlarmDue(nowMs)`: the minutes that end in 8 (no other job uses them). `outageAlarmOn(env)`: the same test as `whatsappAlarmOn`, without D2.
- `PARTS`: 5 parts, asked at the same time, 8 seconds each, `cache: 'no-store'`, `User-Agent: mettleup-watch`. Key = the public app key of outage.mjs.

| Key | Address | Good when | Name in the email |
|---|---|---|---|
| site | https://mettleup.fit/ | 200 and `<html` | the website |
| panel | PANEL_ORIGIN/ | 200 and `id="root"` | the gym panel |
| data | PANEL_ORIGIN/sb/rest/v1/gyms?select=gym_id&limit=1 | 200 and starts with `[` | the gym server |
| signin | PANEL_ORIGIN/sb/auth/v1/health | 200 | the member sign-in |
| join | PANEL_ORIGIN/j/000000 (F564; the app makes no code with a 0) | 404 or 200, and `window.__GYM__=` in it: the page opens and the gym server answered | the join page |

- A bad part is asked one more time after 5 seconds. So one run uses 5 to 10 calls (`OUTAGE_CALLS = 10`).
- Each check writes one log line, good or bad: `[outage-alarm] site ok, panel ok, data BAD, signin ok, join ok`.
- One KV entry, key `alarm/outage`, binding BACKUP. No entry = all good. A good day writes nothing.

```
{ checkedAt: ms, parts: { <key>: { last, badSince, goodSince, told, mailedAt } } }
  last       up to 6 newest results, the newest at the end, for example "gbb"
  badSince   the first bad check of this trouble, else null
  goodSince  the first good check after an email, else null
  told       the "is down" email is out and "works again" is not
  mailedAt   when the last "is down" or "Still down" email of this part went, else null
```

**A1. One check, for each part alone.** Two runs closer than 8 minutes are one check (`checkedAt`): the second does nothing.
"In trouble" = this result is bad AND (the result before was bad too, OR 3 or more of the 6 newest are bad).

| Row of the part | Result | New row | Email |
|---|---|---|---|
| none | good | none | - |
| none | bad | last "b", badSince now, told false, goodSince and mailedAt null | - |
| told false | bad, not in trouble | last + "b"; badSince now if `last` held no "b" or ended in "gg", else kept | - |
| told false | bad, in trouble, mailedAt null or 2 hours old | last + "b", told true, mailedAt now | down |
| told false | bad, in trouble, mailedAt younger than 2 hours | last + "b" (quiet; the next bad check after the 2 hours sends) | - |
| told false | good | last + "g". When no "b" is left in it: the row goes away, or, if mailedAt is younger than 2 hours, last is "" and badSince null | - |
| told true | bad, mailedAt younger than 24 hours | last + "b", goodSince null | - |
| told true | bad, mailedAt 24 hours old | the same, mailedAt now | still down |
| told true | good, the result before was bad | last + "g", goodSince now | - |
| told true | good, the result before was good | last "", told false, badSince and goodSince null, mailedAt kept | works again |

An entry with no rows left is deleted. The entry is written only when it differs from the one before.

**A2. The email.** At most one email a check, for all parts together. The new entry is written first, then the email goes. When the send fails: wait
1.1 seconds, then write the entry again, where each part that was in the email gets back `told`, `mailedAt`, `badSince` and `goodSince` from before this
check, with its `last` including this result. For "works again" `last` ends in "gg", so the next good check sends it; for "is down" the next bad check sends it.
When KV cannot be read or written: no email, one log line.

**A3. Test by hand.** An entry `{ "test": true }` is deleted first; then two emails go with the real words of B: "TEST: MettleUp is down: the website"
(since now) and "TEST: MettleUp works again" (12 minutes).

## B. Words (plain text)

`<parts>` = the names joined with ", " and " and ". `<keys>` = the keys joined with ", ". `<time>` = the format of `heardWords` in whatsappAlarm.js:
"23 Dec 2026, 10:54 am (India time)", from the earliest `badSince`. `<long>` = `goodSince - badSince`, the longest of the parts: "1 minute", "<n> minutes"
under 90 minutes, else "<n> hours".

| When | Subject | Text |
|---|---|---|
| down | MettleUp is down: <parts> | Since <time> this does not answer: <parts>. Members or gyms may not be able to use it now. Tell Claude: outage, <keys>. You get one more email when it works again. |
| still down | Still down: <parts> | the same text |
| works again, all 5 parts good and none waits for its second good answer | MettleUp works again | <Parts>: down for about <long>. |
| works again, else | Works again: <parts> | <Parts>: down for about <long>. Not good now: <parts that are bad in this check>. |

Two kinds in one check: the subject of the first in the order down, still down, works again; the texts one below the other, each on its own line.

## C. `deploy/hq/worker.js`

In `everyMinute`, before the first feed: `outage = outageAlarmDue(now) && outageAlarmOn(env)`. When true, `spent += OUTAGE_CALLS` before `runPush`.
The check starts when the pop-ups have ended, or 20 seconds after the run began, if that is earlier (`deps.outageWaitMs`, default 20000), so a gym server
that hangs cannot hold back the check that watches it. `everyMinute` waits for both. The check has its own try. The timer is cleared when the pop-ups end first.

## D. Small parts beside it

- **D1. GitHub's watch stays**, for HQ itself. `watch.yml`: the timer becomes `7-57/10 * * * *` in BOTH places (line 14 and the `if` in line 25), because
  GitHub drops most runs at the full ten minutes. Its comment says what really happens ("GitHub starts it a few times a day"). `scripts/watch/outage.mjs`: "I check
  every 10 minutes" becomes "I check a few times a day" (2 places in `reportBody`, and the comment on top). A test in `scripts/watch/watch.test.mjs` reads
  watch.yml and fails when the timer text and the `if` text differ.
- **D2. The WhatsApp alarm gets its own switch**, so this alarm need not wait for its phone tests: `whatsappAlarmOn(env)` is false when
  `env.WHATSAPP_ALARM === 'off'`; since 24 Dec 2026, 05:20 `deploy/hq/wrangler.jsonc` does not set it: only the cause `silent` waits, by the day in `COUNT_FROM` (whatsapp-stop-is-told, A3), and that holds for GitHub's watch too.

## Who sees what

| Who | What |
|---|---|
| Aakash | the emails |
| Members, owners, desk | nothing new |

## Other side

| Event | Who is told | How fast |
|---|---|---|
| A part stops | Aakash, email | 10 to 25 minutes |
| It works again | Aakash, email | 10 to 25 minutes |
| It stops again within 2 hours of the email before | Aakash, email | when the 2 hours are over, if it is still bad |

## Known limits

- HQ down, or the whole Cloudflare account over its free daily limit: this alarm cannot run. GitHub's watch sees it, hours late. Cloudflare's own email comes when a limit is reached.
- HQ asks from inside Cloudflare. A fault only between India's networks and Cloudflare is not seen.
- The panel counts as good when its first page answers. A page whose app file is broken is not seen here; each deploy is looked at by hand.
- A short stop of less than about 10 minutes gives no email. That is wanted.
- A part that fails now and then all day: at most 12 "down" and 12 "works again" emails a day.

- Killed between the write and the email (very rare): the next email about that part is the reminder, 24 hours later.
- When Google does not answer the pop-ups for over 20 seconds, the check waits behind them, and two such checks could say "down" wrongly. A time limit for the pop-ups is its own small row.

## Impact map

| What it touches | Today | After | Still works check |
|---|---|---|---|
| HQ's every-minute job | the pop-ups of the same minute | up to 8 fewer in 1 of 10 minutes; the rest go one minute later | still works: the pop-ups of the same minute |
| The minutes that end in 3 | the read log | the same | still works: the read log |
| The minutes that end in 5 | the WhatsApp alarm | the same, with a switch | still works: the WhatsApp alarm |
| KV binding BACKUP | the nightly backup's status | one more entry with its own name | still works: the nightly backup's status |
| `.github/workflows/watch.yml` | GitHub's outage issue | the same, other minutes, true words | still works: GitHub's outage issue |
| The gym server | the public read gives no gym | 288 small reads a day, public key, no member rows | still works: the public read gives no gym |

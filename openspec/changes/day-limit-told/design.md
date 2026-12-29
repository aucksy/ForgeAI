# Design: day-limit-told

**D1. One question, for today.** `runDayLimit` in deploy/hq/usage.js uses the question of the Monday look (`usageQuery`) with one day: the current UTC day, because Cloudflare counts UTC days (a new count starts at 5:30 am in India). Both looks share one function for the call and its faults (it stops after 10 seconds).

**D2. When.** The every-minute trigger, each 10 minutes, at the minutes that end in 9. The other jobs use the minutes that end in 1, 3, 5, 7 and 8. 144 calls a day; they do not count for the limit. It runs after the pop-ups of that minute, and its calls (1, and those of one alarm) are taken off the pop-ups' budget first, as for the AI alarm (R-1263).

**D3. Told one time for each level and day.** Levels 80, 95 and 100. KV key `usage/day`: { day, level, told, pct, requests, at }, kept 30 days. Written before the email goes; when the email did not go, `told` goes back (tried two times) and the next look tries again. Below 80% one write an hour; from 80% on, each look writes, so HQ shows the newest count.

**D3a. The day before.** The first look of a UTC day asks for the day before too. When that day passed the limit and level 100 was not told, "went over its free limit yesterday" goes. This covers a jump of thousands of requests in a few minutes: HQ stops with the rest, so it cannot tell on the day.

**D3b. HQ cannot see.** 0 requests is a fault, not a quiet day: HQ alone runs each minute. No good look for 3 hours, or no key: HQ has one line in Needs you and on the System page. `firstTryAt` starts the 3 hours when there was never a good look.

**D4. HQ.** `usageAlert` gives today's entry, then "HQ cannot read", then the one of the week. The System page shows today's count with its time (`usageToday`). The line has the words that it has today. After 5:30 am it goes; the Monday look tells about that day again.

**D5. Night.** Between 10 pm and 8 am, 80% and "yesterday" go as an email alone (the rule of needsMail.js). 95% and 100%: all ways.

**D6. No key.** Without CF_ANALYTICS_TOKEN or the account number nothing runs, and HQ says that the key is missing.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| HQ (Aakash) | Email, alert, one line in Needs you | Take the paid plan, or ask Claude for the cause |
| Owner, front desk, trainer, member | Nothing | Nothing |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| Today passes 80,000 requests | Aakash | Email, alert (no sound at night), HQ line | Within about 10 minutes |
| Today passes 95,000, then 100,000 requests | Aakash | The same, once more each | Within about 10 minutes, if HQ still runs |
| The limit was passed and HQ stopped too | Aakash | Email | About 5:40 am, with the new count |
| HQ cannot read the count for 3 hours | Aakash | One line in HQ | When HQ is opened |
| A new day starts | Nobody | The line in HQ goes | At 5:30 am |

## States

- Over the limit already: HQ stops too, so the email of that day may not go. The first look of the next day tells it (D3a).
- From below 80% to over 95% between two looks: one email, with the words of the level.
- Cloudflare does not answer: a line in the log, the next look asks again.
- The store does not take the entry: no email, a line in the log.

## Impact map

| Part | Neighbour that uses it | How it stays right |
| --- | --- | --- |
| usage.js | the Monday look | still works: the Monday look (deploy/hq/usage.test.mjs, the first six tests; one line changed: a missing key is now said in HQ) |
| the every-minute run | the pop-ups of members | still works: the pop-ups of members (deploy/hq/usage.test.mjs, deploy/hq/push.test.mjs) |
| the every-minute run | the AI alarm | still works: the AI alarm (deploy/hq/aiAlarm.test.mjs) |
| usageAlert | the Needs you page of HQ | still works: the Needs you page of HQ (deploy/hq/usage.test.mjs asks for its line and its number, apps/dashboard/e2e/hq-day-limit.spec.mjs opens it) |
| /api/system | the System page of HQ | still works: the System page of HQ (deploy/hq/hq.test.mjs, apps/dashboard/e2e/hq-day-limit.spec.mjs) |

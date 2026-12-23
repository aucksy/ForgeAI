# Design: hq-storage-line

## The check (`deploy/hq/room.js`, new)
- Runs in the every-minute run (`everyMinute` in worker.js). Due at minute 5 of each hour. Due in the next minute too when there is no record yet (a first deploy).
- Asks `hq_system` with the fixed actor `storage-check@mettleup.fit` (constant `ROOM_ACTOR`). `_hq_actor` (0026) refuses text that is not an address. Each call writes one line "view_system" with this name in the HQ log: 24 a day.
- Uses `dbBytes` and `dbLimitBytes`. The answer has no size of the picture space today: `fileMb` and `filePct` stay null, and the picture line shows only when a number is there. The words and the rules are built and tested now.
- Record in KV `BACKUP`, key `room/last`:
  `{ firstTryAt, at, failedAt, storePct, storeMb, storeLimitMb, storeLevel, storeAt, storeDown, filePct, fileMb, fileLimitMb, fileLevel, fileAt, fileDown }`.
  - A good check sets `at`, the numbers and the levels, and `failedAt` null.
  - A failed check keeps every number and level, and sets `failedAt` (and `firstTryAt` when there is no record). So a later check is due at minute 5, not each minute.
  - Percent is rounded DOWN. Level: 80 from 80%, 60 from 60%, else 0. It goes down only when the percent is 2 points under the level, so 60% to 59% to 60% is one alarm. `storeAt` / `fileAt` = when that space's level last went UP; null at level 0. `storeDown` / `fileDown` = true when that space's level came down from 80 to 60; false again when it goes up, or at level 0.
- No KV binding, or KV cannot be read: one log line that starts with `[room]`; the run goes on. Never throws.

## The answer (`judgeRoom(record, now)`, PURE)
Returns a list of lines `{ kind, space, level, pct, mb, limitMb, since }`:
1. No record: empty list. A first deploy says nothing.
2. A space at level 80 or 60: its line. It stays when later checks fail. A full storage takes no write, so the check itself fails then; the 80% line must not go away.
3. `blind` when the last good check (or `firstTryAt`, if none ever worked) is over 150 minutes old. When the store line of 80 is there, no blind line: the 80 line says it.
`roomNotice(record, now)`, PURE: `urgent` = any line of level 80, or blind. `look` = not urgent, and a space at 60 whose At is under 48 hours old and whose Down is false: a level that comes down is not a new line. So look is false while urgent is true.
`roomAlert(env, now)` gives this list to HQ. When HQ cannot read its own record it gives `[{ kind: 'unreadable' }]`, so the urgent email always has a line in HQ.

After more space is bought, change the 500 MB in the database function `hq_system` (0026), else the alarm stays.

## HQ (`apps/hq/public`)
`roomLines(list)` in logic.js, added to "Needs you" and to the red number the way `backupLine` is, `href: '#system'`:
| Line | Tone | Words |
|---|---|---|
| store 60 | warn | "Our storage is {pct}% full ({mb} of {limit} MB). Nothing is lost. Ask Claude to plan more space before it reaches 80%." |
| store 80 | bad | "Our storage is {pct}% full ({mb} of {limit} MB). When it is full, nothing new can be saved. Ask Claude for more space now." |
| pictures 60 | warn | "Our picture storage is {pct}% full ({mb} of {limit} MB). Ask Claude to plan more space." |
| pictures 80 | bad | "Our picture storage is {pct}% full ({mb} of {limit} MB). When it is full, new pictures cannot be saved. Ask Claude for more space now." |
| blind | bad | "HQ has not been able to check how full our storage is since {day and time, India}. Ask Claude to look at it now." |
| unreadable | bad | "HQ could not read its last storage check. Ask Claude to look at it now." |
A level-80 line whose `at` is over 150 minutes old ends with: " Last checked: {day and time, India}."
System page, in the card "Gym server storage": "Checked every hour. Last good check: {day and time, India}." and, only with a number, "Pictures: {mb} of {limit} MB."
Sound and pop-up (`needsRose`): each level has its own key (`room-store-60`, `room-store-80`, the same for files), so 60 to 80 rings. 80 down to 60 does not ring.
Log page: the rows of `storage-check@mettleup.fit` are not drawn (`logRows`), and one line says "The hourly storage check is not listed." "Show older" counts all rows, so it is there also when a page has only such rows.

## The email (`scripts/watch/outage.mjs`)
- `GET https://hq.mettleup.fit/room/status`, no sign-in: `{ "look": bool, "urgent": bool }` and nothing else. KV cannot be read: HTTP 503 with `{ "error": true }`.
- Not in the list `CHECKS`: the words of an outage would be false here. Two notices of their own on GitHub issues with the label `hq-notice`, one for each title. The watch looks at OPEN issues only: true and none open = open one; false and one open = comment and close. So a second alarm next month opens a new issue and sends a new email. (`reminderPlan` of today never opens a title twice; do not copy that part.)
| Notice | Title | Text | When it closes |
|---|---|---|---|
| look | "HQ has a new line for you" | "There is a new line under Needs you in HQ. Open hq.mettleup.fit and read it. This notice closes by itself after two days. If you close it before, a new one comes." | "This notice is closed. It does not mean that the line in HQ is solved. Open hq.mettleup.fit to see it." |
| urgent | "HQ has an urgent line for you" | "There is an urgent line under Needs you in HQ. Open hq.mettleup.fit and read it now. This notice closes by itself when the line is solved. If you close it before, a new one comes." | "The urgent line in HQ is gone." |
Each opening text ends with the line `@aucksy` (constant OWNER), as today.
- 503 in 3 tries = urgent. Any other answer that is not the two values (the sign-in page before the deploy, no connection) = do nothing: HQ being down is an outage check of today. An unexpected answer leaves one log line with its HTTP status, never its text.

## Impact map
| Touched part | Also used by | Still-works scenario | Test |
|---|---|---|---|
| everyMinute | Phone pop-ups, fee notes, web alerts, read log | still works: pop-ups go out | hq.test.mjs, push.test.mjs |
| /api/needs, the red number | All other "Needs you" lines | still works: the other lines | logic.test.mjs, hq.test.mjs |
| Log page | Every other row, "Show older" | still works: the Log page | logic.test.mjs |
| System page | Size, counts, Cloudflare card | still works: the System page | picture |
| outage.mjs | Outage emails, key reminder | still works: outage emails | watch.test.mjs |

### Who sees what
| Who | Sees |
|---|---|
| Aakash in HQ | The lines above |
| Anybody who opens the status address or the issue | Two yes or no values; "HQ has a new line for you" |

### Other side
| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| A level goes up | Aakash | HQ line | Email | Line: within about 1 hour. Email: usually 3 to 10 hours, because GitHub starts the watch late |
| The line is solved | Aakash | The line goes; the notice closes | Email of the closing words | Line: within about 1 hour. Email: usually 3 to 10 hours, because GitHub starts the watch late |

Source of truth: `hq_system`, once an hour; the HQ page asks each minute. Android and iPhone: not touched.

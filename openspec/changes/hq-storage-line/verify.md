# Verify: hq-storage-line (R-1187)

Fresh verifier (did not build it), 24 Dec 2026, 07:50 to 07:55 India time, on commit a1c6e3f30. Each named test was opened and read, and found green in the log.

Short names for the proof:

- **CI** = run 51485305965, commit 02765c2a0. Only docs/qa/fix-me.json differs from a1c6e3f30. All jobs are green. One browser test needed a second try (R861-2, not part of this change).
- **room** = deploy/hq/room.test.mjs. **watch** = scripts/watch/watch.test.mjs. **words** = apps/hq/test/logic.test.mjs. **hq** = deploy/hq/hq.test.mjs.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | The page of today | Picture hq-system-1-totals-light.png: "19 MB of the free 500 MB". It was already on this laptop (folder g5, saved 24 Dec, 07:51); its run number was not checked. The code line is unchanged since 23 Oct. No test reads this sentence | PASS |
| 2 | All fine | room "40, 59.9, 60 ..." (no line under 60) and "60, 59, 60" (57: no notice) | PASS |
| 3 | 60 percent | room "40, 59.9, 60 ...", words "the exact words of every line", watch "look opens one, still look opens none" | PASS |
| 4 | Two days later | room "look: 48 hours" (notice off, line stays); watch "the plan" and "look opens one" (its closing words) | PASS |
| 5 | 80 percent after 60 percent | room "look: 48 hours"; watch "look to urgent swaps" | PASS |
| 6 | A second alarm later | room "60, 59, 60" (500 hours later); watch "look again is a NEW issue" | PASS |
| 7 | Up and down around 60 percent | room "60, 59, 60 is one alarm" | PASS |
| 8 | Down from 80 percent | room "a level that goes DOWN to 60" (storage and pictures) | PASS |
| 9 | 60 to 80 percent with HQ open | words "the exact words of every line": the new line must ring. Browser test "R-1238: our website is down" shows the pop-up by the same code. No test hears the sound | NOT PROVEN (sound) |
| 10 | Pictures and storage at different times | room "look: 48 hours" (pictures on day 3) | PASS |
| 11 | A first deploy | room "no record" and "the every-minute run checks" | PASS |
| 12 | The check stops working | room "the first try fails" and "failed checks"; words (the line says since when) | PASS |
| 13 | HQ cannot read its own record | room "no KV or a broken KV" and "/room/status"; hq "Needs you gets the list"; words; watch "three 503 = urgent" | PASS |
| 14 | A full storage | room "failed checks: at 80"; words ("Last checked"). The time shows once it is over 150 minutes old, as designed | PASS |
| 15 | The check works again | room "the first try fails ... a good check ends it"; watch "both false closes" | PASS |
| 16 | A stranger | room "/room/status: public, two yes or no values"; watch "no notice says what the line is about" | PASS |
| 17 | True words | watch "no notice says what the line is about" | PASS |
| 18 | Still works: pop-ups go out | hq "whatever the check does, the pop-ups of that minute still go out" | PASS |
| 19 | Still works: the other lines | hq "every other value is as before"; words "no line for an empty or odd value" | PASS |
| 20 | Still works: the System page | hq "the System page gets the last check, or null"; words "storage line on the System page"; the picture of row 1 has no record | PASS |
| 21 | Still works: outage emails | watch "an outage at the same time" and "GitHub refusing the notice" | PASS |
| 22 | Still works: the Log page | words "HQ Log": the filter is run, but the sentence and "Show older" are only looked up in the code. No test and no picture opens the Log page | NOT PROVEN (the page itself) |

## Live later

| Look | What it proves |
|---|---|
| Task 4.2: a picture of the Log page | Row 22 |
| Task 4.2: /room/status, and System with "Last good check" | The check runs on the live server |
| Task 4.3: two emails arrive | GitHub really sends them (rows 3 to 6) |
| HQ open while a new line comes: the sound | Row 9 |

## Finds

No bug found in the storage code.

## Counts

22 scenarios: 20 PASS, 2 NOT PROVEN (9, 22), 0 LIVE LATER.

# Verify

Read on 24 Dec 2026, 08:50 IST. The server and word tests ran green in CI 51482600999 (6d5ab1c87, main). The page was opened in private run 51498521187: 2 of 2 browser tests green, 12 pictures read, phone 360 and computer 1280. That test file stands on the branch proof-parts and lands with R-1194.

Count: 22 scenarios, 22 PASS. LIVE OWED after the HQ deploy (tasks 4.2 and 4.3): the status address answers, the first check has a time on the System page, and one real email.

| Scenario (exact title) | Proof | Verdict |
|---|---|---|
| the page of today | `apps/dashboard/e2e/hq-storage-line-uat.spec.mjs`, "the System page says when the last good check was ..."; picture hq-storage-system-phone.png | PASS |
| all fine | `deploy/hq/room.test.mjs`, "40, 59.9, 60, 79.9 and 80 percent ..."; `apps/dashboard/e2e/hq-storage-line-uat.spec.mjs`, "Needs you" says how full our storage is ..." | PASS |
| 60 percent | `deploy/hq/room.test.mjs`, "40, 59.9, 60, 79.9 and 80 percent ..."; `scripts/watch/watch.test.mjs`, "look opens one, still look opens none ..."; `apps/dashboard/e2e/hq-storage-line-uat.spec.mjs`, "Needs you" says how full our storage is ..."; picture hq-storage-needs-60-*.png | PASS |
| two days later | `deploy/hq/room.test.mjs`, "look: 48 hours from the time that space went up ..."; `scripts/watch/watch.test.mjs`, "look opens one ... both false closes ..." | PASS |
| 80 percent after 60 percent | `scripts/watch/watch.test.mjs`, "look to urgent swaps ..."; `apps/dashboard/e2e/hq-storage-line-uat.spec.mjs`, "Needs you" says how full our storage is ..."; picture hq-storage-needs-80-*.png | PASS |
| a second alarm later | `scripts/watch/watch.test.mjs`, "look again is a NEW issue"; `deploy/hq/room.test.mjs`, "a later 60 is a new alarm" | PASS |
| up and down around 60 percent | `deploy/hq/room.test.mjs`, "60, 59, 60 is one alarm; 57 ends it ..." | PASS |
| down from 80 percent | `deploy/hq/room.test.mjs`, "a level that goes DOWN to 60 sends no "new line" notice; a real rise later does" | PASS |
| 60 to 80 percent with HQ open | `apps/hq/test/logic.test.mjs`, "storage line: the exact words of every line ..." (the line that rose starts the sound and the pop-up; the sound itself was not heard) | PASS |
| pictures and storage at different times | `deploy/hq/room.test.mjs`, "one space went down, the other goes up ..." and "look: 48 hours ... pictures count by themselves" | PASS |
| a first deploy | `deploy/hq/room.test.mjs`, "no record: nothing to show, no notice, and the check is due in the next minute" | PASS |
| the check stops working | `deploy/hq/room.test.mjs`, "the first try fails: nothing before 150 minutes, blind after ..."; picture hq-storage-needs-blind-*.png | PASS |
| HQ cannot read its own record | `deploy/hq/room.test.mjs`, "no KV or a broken KV ..."; `deploy/hq/hq.test.mjs`, "Needs you gets the list only when there is one"; picture hq-storage-needs-unreadable-*.png | PASS |
| a full storage | `deploy/hq/room.test.mjs`, "failed checks: at 80 the 80 line stays with the last good time ..." | PASS |
| the check works again | `deploy/hq/room.test.mjs`, "... a good check ends it"; `scripts/watch/watch.test.mjs`, "... both false closes ..." | PASS |
| a stranger | `deploy/hq/room.test.mjs`, "/room/status: public, two yes or no values and nothing else ..."; `scripts/watch/watch.test.mjs`, "no notice says what the line is about ..." | PASS |
| true words | `scripts/watch/watch.test.mjs`, "no notice says what the line is about, or uses the words of an outage" | PASS |
| still works: pop-ups go out | `deploy/hq/hq.test.mjs`, "whatever the check does, the pop-ups of that minute still go out, one call fewer" | PASS |
| still works: the other lines | `deploy/hq/hq.test.mjs`, "... every other value is as before"; `apps/dashboard/e2e/hq-storage-line-uat.spec.mjs`, "Needs you" says how full our storage is ..." (the lead line stays) | PASS |
| still works: the System page | `deploy/hq/hq.test.mjs`, "the System page gets the last check, or null; the rest as before"; `apps/dashboard/e2e/hq-storage-line-uat.spec.mjs`, "the System page says when the last good check was ..." (no record: the page as before) | PASS |
| still works: outage emails | `scripts/watch/watch.test.mjs`, "an outage at the same time keeps its own issue and words" and "GitHub refusing the notice never stops the outage alert" | PASS |
| still works: the Log page | `apps/hq/test/logic.test.mjs`, "the rows of the hourly storage check are not drawn; "Show older" still counts every row"; `apps/dashboard/e2e/hq-storage-line-uat.spec.mjs`, "the System page says when the last good check was ..."; picture hq-storage-log-*.png | PASS |

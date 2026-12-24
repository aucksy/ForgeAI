# Verify: outage-check-on-time (F559, F564, R-1228)

Fresh verifier (did not build it), 24 Dec 2026, 05:00 to 05:11 India time, on commit 298ce97c1. Each named test was opened and read, and found green in the log.

Short names for the proof:

- **CI** = run 51460357725, commit b65e07d1b. Since then only a comment (invite.ts), one news line tag (whatsNew.ts) and notes changed; nothing in deploy/hq, apps/hq, supabase or scripts. Red in it: one test in "panel" (R-1013, words of a comment) and one in "check" (the phone tag of a news line). Nothing else is red. The tag test is green here now; the words of the comment were read against the test (it cannot run here, a package is missing).
- **alarm** = deploy/hq/outageAlarm.test.mjs. **watch** = scripts/watch/watch.test.mjs.
- **own run** = a small test file of the verifier, run here on 24 Dec 2026 against the real code with made-up servers. It is not in the repo.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | A part stops | alarm "a part stops: asked twice in each check"; "the words" (name, since when, what to tell Claude) | PASS |
| 2 | The join page opens but cannot find gyms | alarm "F564 the join page" (page opens without a gym answer = bad). In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 3 | A part that fails now and then | alarm "3 bad of the 6 newest" (email at the third bad check). In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 4 | Two parts, one bad check each | alarm "two parts, one bad check each". In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 5 | One bad check only | alarm "two bad in a row tell" (row gone after 6 good); own run: the entry in the store is gone, no email. In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 6 | A slow first answer | alarm "a slow first answer" (wait of 5000 ms is checked in "a part stops"). In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 7 | A big fault after a small one | alarm "a big fault after a small one". In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 8 | It stays broken | alarm "it stays broken": 150 bad checks, one reminder after 24 hours. In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 9 | It works again | alarm "works again after 2 good in a row"; "a part stops" (30 minutes, to the first good check). In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 10 | A second stop in the evening | alarm "a second stop within 2 hours", second part. In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 11 | A second stop within 2 hours | the same test, first part: the email goes at exactly 2 hours. In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 12 | The email could not be sent | alarm "Cloudflare refuses the email", for "is down" and for "works again". In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 13 | KV does not answer | alarm "KV does not answer" and "written first, then sent". Pop-ups: own run, a whole minute with KV refusing everything: 19 pop-ups went, no email. In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 14 | The gym server hangs | alarm "the gym server hangs before the pop-ups" (2 cases, with a short wait); the 20 seconds read in deploy/hq/worker.js (OUTAGE_WAIT_MS). In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 15 | A test by hand | alarm "a test by hand". In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 16 | Still works: the pop-ups of the same minute | alarm "the pop-ups of that minute go before the check"; own run: the worst minute (all parts bad, pop-ups without end) uses 44 outside calls, 50 are free. In full: deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 17 | Still works: the read log | readLogAlert.test "the every-minute run notes a failed pull at :03"; alarm "it runs in the minutes that end in 8 only". In full: deploy/hq/readLogAlert.test.mjs, deploy/hq/outageAlarm.test.mjs; green in run 51501110120 | PASS |
| 18 | Still works: the WhatsApp alarm | whatsappAlarm.test "the every-minute run: at :05" and "its own switch". The switch is "off" in wrangler.jsonc today, as planned. In full: deploy/hq/whatsappAlarm.test.mjs; green in run 51501110120 | PASS |
| 19 | Still works: the nightly backup's status | deploy/hq/backup.test.mjs "/backup/status says the same with and without the entry of the outage alarm in the same store (R-1228)": the same answer before and after, and the entry is not touched; green in CI run 51563104224 | PASS |
| 20 | Still works: GitHub's outage issue | watch "an outage opens one issue" and "GitHub's timer and the job's condition hold the same text". That GitHub starts it by the new timer is a live look (task 2.3). In full: scripts/watch/watch.test.mjs; green in run 51501110120 | PASS |
| 21 | Still works: the public read gives no gym | supabase/tests/security.sql check 5: a visitor reads no row of any table. In full: supabase/tests/security.sql; green in run 51501110120 | PASS |

## Live later

| Look | What it proves |
|---|---|
| Task 2.1: the log line with all 5 parts "ok" in two minutes that end in 8 | The real addresses give the answers that the check wants |
| Task 2.2: both TEST emails are in his Inbox | Cloudflare really sends the email |
| Task 2.3: a run of "Watch" started by GitHub's timer, job not skipped | The new timer text works |

## Finds

1. Low. HQ's System page still says "Errors and outages: Not connected yet. App errors and site outages will show here." (picture hq-system-4-sign-out-phone). After this change outages are watched and emailed. Smallest fix: say there that outages come by email.
2. Low. No test in the repo covers the store entry going away (row 5), the pop-ups with KV down (row 13), or the number of calls in the worst minute (row 16). They hold today, by the own run.

## Counts

21 scenarios: 21 PASS, 0 NOT PROVEN, 0 LIVE LATER. Three live looks above stay open.

## Live (24 Dec 2026, Websites chat; his yes "1A" of 09:19 IST)

- The log of 12:08:58 and 12:18:58 IST: "[outage-alarm] site ok, panel ok, data ok, signin ok, join ok".
- TEST entry set by hand at 12:02: both TEST alarms left at 12:09:05 and 12:09:09, 2 of 2 devices took them, Cloudflare says "Delivered" for both emails, and the entry is gone (store list read at 12:24).
- GitHub's own timer started "Watch" on 24 Dec 09:13 IST (run 51502806979): green, its log has "[outage] OK". Not seen by us: whether Gmail put the emails in the Inbox or in spam.

## Full test names (24 Dec 2026, Websites chat)

- "In full" in a row writes out the short name of the list at the top; the judgement of the fresh verifier is not changed. Run 51501110120 is the full green run of 3358059ff, the build that is live. In its log I found each of these test files, or for deploy/hq and scripts the titles of their tests.

## Third look (24 Dec 2026, a fresh verifier, on commit 0bdc680be)

- Row 19 names its test now. The judgement is the same.

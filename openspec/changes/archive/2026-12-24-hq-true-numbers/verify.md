# Verify: hq-true-numbers (R-1236)

Fresh verifier (did not build it), 24 Dec 2026, 05:00 to 05:11 India time, on commit 298ce97c1. Each named test was opened and read, and found green in the log.

Short names for the proof:

- **CI** = run 51460357725, commit b65e07d1b. Since then only a comment (invite.ts), one news line tag (whatsNew.ts) and notes changed; nothing in deploy/hq, apps/hq, supabase or scripts. Red in it: one test in "panel" (R-1013, words of a comment) and one in "check" (the phone tag of a news line). Nothing else is red. The tag test is green here now; the words of the comment were read against the test (it cannot run here, a package is missing).
- **hq** = deploy/hq/hq.test.mjs.
- **screen** = apps/dashboard/e2e/hq-webpage-uat.spec.mjs "R-1236 HQ AI Assistant limit" and hq-system-uat.spec.mjs "R-945 HQ System totals". Pictures r1236-ai-limit-phone and hq-system-4-sign-out-phone (it shows the whole System page) looked at.
- **own run** = a small test file of the verifier, run here on 24 Dec 2026 against the real code with made-up servers. It is not in the repo.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | Only the minutes are set | hq "AI Assistant daily limit": what the panel's own code reads: 20 without a paid plan, 50 with one, 1800 seconds; screen: "Saved: 20 AI requests and 30 spoken minutes a day.". In full: deploy/hq/hq.test.mjs, apps/dashboard/e2e/hq-webpage-uat.spec.mjs; green in run 51501110120 | PASS |
| 2 | Switched off | the same tests: 0 stays 0; screen: "0 switches the AI Assistant off". In full: deploy/hq/hq.test.mjs, apps/dashboard/e2e/hq-webpage-uat.spec.mjs; green in run 51501110120 | PASS |
| 3 | Still works: the daily limit of a gym | hq "AI Assistant daily limit": 80 saved, read by the panel, written in the log. In full: deploy/hq/hq.test.mjs, apps/dashboard/e2e/hq-webpage-uat.spec.mjs; green in run 51501110120 | PASS |
| 4 | All parts are read | hq "R-1236 System" (88 + 22 + 8.80 + 0.40 = about 119); screen and picture: 41.20 + 18.40 + 3.05 + 0.60 = 63.25. In full: deploy/hq/hq.test.mjs, apps/dashboard/e2e/hq-system-uat.spec.mjs; green in run 51501110120 | PASS |
| 5 | A part cannot be read | hq "R-1236 System", second half; screen: "at least" and "could not be read right now". In full: deploy/hq/hq.test.mjs, apps/dashboard/e2e/hq-system-uat.spec.mjs; green in run 51501110120 | PASS |
| 6 | Still works: AI reads of a gym | hq "AI credits: the gym page shows the wallet": the card counts 3 reads, not the Assistant's. Spoken feedback is stored under a phone, never under a gym (deploy/panel/voice.js). In full: deploy/hq/hq.test.mjs; green in run 51501110120 | PASS |
| 7 | Two bad nights | hq "the Cron Trigger: Cloudflare clean-up first" (2 nights, since when, which part) and "R-1236 words". In full: deploy/hq/hq.test.mjs; green in run 51501110120 | PASS |
| 8 | No night came to its end | the same two tests. In full: deploy/hq/hq.test.mjs; green in run 51501110120 | PASS |
| 9 | One bad night | the same Cron Trigger test: one bad night, and two different parts on two nights, give no line. In full: deploy/hq/hq.test.mjs; green in run 51501110120 | PASS |
| 10 | Still works: the nightly run | the same test for the end of the run; own run: with each of the 4 parts failing alone, all the others were still asked. In full: deploy/hq/hq.test.mjs; green in run 51501110120 | PASS |
| 11 | Still works: other HQ lines | hq "storage line: Needs you ... every other value is as before"; "R-1236 words": no record gives no line. In full: deploy/hq/hq.test.mjs; green in run 51501110120 | PASS |

## Live later

| Look | What it proves |
|---|---|
| Task 2.1: a picture of System live, and a gym's limit box | The real numbers are read |

## Finds

1. Low. Row 10: hq.test.mjs:707 checks that a failed part is reported, not that the parts after it still run. It holds today, by the own run.

## Counts

11 scenarios: 11 PASS, 0 NOT PROVEN, 0 LIVE LATER.

## Live (24 Dec 2026, Websites chat; his yes "1A" of 09:19 IST)

- gym panel version faa8c9e3 (24 Dec 2026, 11:49 IST), the live files are the same as the tested build of 3358059ff (assist.js is in it)
- HQ version 569e347d (24 Dec 2026, 11:59 IST), from 3358059ff
- System read live at 12:01 IST: AI cost of this month about 33.01 rupees, with its 4 parts under it (0.50 + 2.99 + 29.52 + 0.00 = 33.01); storage 56 MB of 500 MB, "Last good check: 24 Dec 2026, 11:59".

## Full test names (24 Dec 2026, Websites chat)

- "In full" in a row writes out the short name of the list at the top; the judgement of the fresh verifier is not changed. Run 51501110120 is the full green run of 3358059ff, the build that is live. In its log I found each of these test files, or for deploy/hq and scripts the titles of their tests.

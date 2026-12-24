# Verify: hq-mails-what-waits (F565, R-1233)

Fresh verifier (did not build it), 24 Dec 2026, 05:00 to 05:11 India time, on commit 298ce97c1. Each named test was opened and read, and found green in the log.

Short names for the proof:

- **CI** = run 51460357725, commit b65e07d1b. Since then only a comment (invite.ts), one news line tag (whatsNew.ts) and notes changed; nothing in deploy/hq, apps/hq, supabase or scripts. Red in it: one test in "panel" (R-1013, words of a comment) and one in "check" (the phone tag of a news line). Nothing else is red. The tag test is green here now; the words of the comment were read against the test (it cannot run here, a package is missing).
- **mail** = deploy/hq/needsMail.test.mjs (the panel's real tables in a small database, made-up mail box).
- **words** = apps/hq/test/logic.test.mjs.
- **own run** = a small test file of the verifier, run here on 24 Dec 2026 against the real code with made-up servers. It is not in the repo.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | A gym asks for help | mail "a gym asks for help": the whole email is compared; the name, number and question are not in it | PASS |
| 2 | More within the hour | mail "at most one email an hour" | PASS |
| 3 | At night | mail "at night none": nothing at 10:37 pm and 7:57 am, one at 8:07 am | PASS |
| 4 | Answered, then a new one | mail "answered, and then a new one" | PASS |
| 5 | A new gym | mail "a new gym: told once" and "old gyms are deleted and a real one starts in the same hour" | PASS |
| 6 | Test robots | mail "a new gym" (gyms marked as test or demo) and "the question of our own phone test" | PASS |
| 7 | Feedback to read | mail "new feedback alone sends nothing" | PASS |
| 8 | A part cannot be read | mail "one part cannot be read" | PASS |
| 9 | The email could not be sent | mail "written first, then sent" and "the email is refused and the way back fails one time" | PASS |
| 10 | Still works: pop-ups go first | mail "the pop-ups of that minute go first"; own run: the worst minute that ends in 7 uses 43 outside calls, 50 are free | PASS |
| 11 | Still works: storage line | deploy/hq/room.test.mjs (15 tests), hq.test "storage line" (3 tests) | PASS |
| 12 | Still works: Needs you | The number and what must ring: apps/hq/test/logic.test.mjs "Needs you: lines in order of urgency". The pop-up of an open HQ page: apps/dashboard/e2e/hq-system-uat.spec.mjs "R-1238: our website is down" (one pop-up when something new comes in), green in CI run 51563104224. Missing: the sound; no test sees that `beep()` plays | NOT PROVEN (sound only) |

## Live later

| Look | What it proves |
|---|---|
| Task 2.1: a help question from the test gym gives one email in his Inbox within 10 minutes by day | Cloudflare really sends it, and it is not in spam |
| In the same minute, with HQ open: the sound, the pop-up and the number on the menu | Row 12 |

## Finds

1. Low. Row 12: apps/hq/public/app.js holds the sound and the pop-up, and no test opens them. Smallest fix: the live look above, one time.

## Counts

12 scenarios: 11 PASS, 1 NOT PROVEN (12), 0 LIVE LATER.

## Live (24 Dec 2026, Websites chat; his yes "1A" of 09:19 IST)

- HQ version 569e347d (24 Dec 2026, 11:59 IST), from 3358059ff
- A real one, no test: at 12:08:02 IST HQ sent "help, leads" (help questions and leads wait); 2 of 2 devices took it and Cloudflare says "Delivered".

## Third look (24 Dec 2026, a fresh verifier, on commit 0bdc680be)

- Row 12: the pop-up is proven now, the sound is not. To close: in that browser test, put a stand-in for AudioContext in the page and expect one start.

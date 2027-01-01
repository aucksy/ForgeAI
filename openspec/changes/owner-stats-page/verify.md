# Fresh check of owner-stats-page (task 4.3), 1 Jan 2027

Done by a fresh helper that built nothing, on the branch `build/owner-stats-2` (a8a95f599 and the 2 fixes after it). Written down by the planning chat 860e4894.

**Result: no serious find.** No way found to see another account, to learn if a name exists, to read a private field or to add script. No secret in the changed files. 25 scenarios PASS, 2 NOT PROVEN (each with its reason; the live page was proven after the deploy of 1 Jan 2027, 20:48). A landing needs a green run on the exact commit: run 53119859568 was red on 2 checks (the data list row, and a test that used setTimeout); both were repaired after it.

O = `deploy/panel/ownerStats.test.mjs` (24 of 24), H = `deploy/panel/hosts.test.mjs` (19 of 19), D = `supabase/tests/0241_public_stats_page.sql` (RESULT PASS, 24 checks), S = `supabase/tests/security.sql` (RESULT PASS, 15 checks). D and S ran in run 53119859568, job database.

| Scenario | Verdict | Proof |
|---|---|---|
| A visitor opens the page | PASS | O "the page"; the picture tests F689-1 at 360, at his phone and on a computer, green in runs 53112359784 and 53113778208, pictures read; live since 1 Jan 2027, 20:48 (see "Live reads") |
| The kilos agree with the app | NOT PROVEN by a test | D counts an example by hand (6,761, added again by the helper); the library list is compared in the mobile job. No test runs barSetKg and the SQL on the same sets. The build chat's live count is equal to the portfolio: 2,691,645 |
| Short address and spellings | PASS | O "big letters", H "F689" |
| A new workout in 7 hours | PASS | D part 4, O "kept 1 hour" |
| Another site reads the numbers | PASS | O "numbers for another site" |
| Another name | PASS | O "30 other names", no database call |
| Direct call of the function | PASS | D part 2 |
| Direct read of the row or a helper | PASS | D part 3, S 4h |
| Private things are filled in | PASS | D part 2 |
| Pull-ups | PASS | D part 2 |
| Database silent, older answer kept | PASS | O "silent" |
| Database silent, nothing kept | PASS | O "silent" |
| Slow database | PASS, in two halves | O "more than 3 seconds" and O "silent"; slow with a kept answer is not tested together |
| Two visitors at the first count | NOT PROVEN | O "busy" uses a made-up answer; the lock with two sessions never ran |
| One broken record | PASS | D parts 2 and 5 |
| First days of a year | PASS | O "so far" |
| Switched off | PASS | D part 1, O "switched off" |
| Account or workouts deleted | PASS | D parts 5 and 7 |
| still works: the member website | PASS | O "Worker", H |
| still works: the legal pages | PASS | H "F689", 8 addresses |
| still works: the demo form | PASS | H |
| still works: every other path to the panel | PASS | H |
| still works: gyms., app., join. and the old address | PASS | H "F689" |
| still works: a gym link on mettleup.fit | PASS | H "F689" |
| still works: the database safety check | PASS | S |
| still works: the nightly backup and the clean-up | PASS | tests 0136, 0179 and 0188 green |
| still works: the cloud copy | PASS | D part 4; test 0032 green |

## Small finds
1. **A title or a note that is cut in the middle of an emoji** (found by reading, not run): the app can read such a workout, PostgreSQL cannot, so that one workout leaves the count. No sign of it today: the count is equal to the portfolio. The repair needs a new database step with its own yes of the owner. Not a reason to hold the page.
2. Days before 1991, and a weight or reps of a million or more, are left out (agreed, see tasks.md).
3. A workout with a wrong date in the future stands first under "Previous workouts".
4. A browser keeps the page 5 more minutes: the real limit is about 7 hours and 5 minutes.
5. When an account has only workouts that cannot be read, nothing is kept and each call counts again.
6. `docs/changes/R-1435.json` still says that it waits for the yes to 0241.

**Not checked:** a restore of a backup with the new table.

## Live reads, 1 Jan 2027, after the deploy (panel 690d3336, commit 8aa7f78a9)

| Address | Build chat, 20:48 | Planning chat, 20:50 |
|---|---|---|
| /@aucksy | 200; 2,691,645 kg, 535 workouts, 665 hours, 58 weeks; the years add up to 535 | the same; also /@Aucksy and /@aucksy/ |
| /aucksy | 301 to /@aucksy | the same; also /AUCKSY |
| /@aucksy.json | 200, the same four numbers, updated 2027-01-01 | the same; open for other websites to read |
| /@someone | 404, "We can't find this page" | the same; also /@someone.json and /@aucksy2 |
| / and /privacy | 200, the same bytes as before the deploy | 200; also /pricing |
| /j/3A9DE2 | 301 to app.mettleup.fit, the same as before the deploy | not read (a made-up code only) |
| gyms.mettleup.fit, app.mettleup.fit | 200, the same bytes as before the deploy | not read |

Pictures of the live page were read at 360x800 by both chats and on a computer by the build chat: no sideways scroll, no console error, no layout fault. The page source holds no email, phone number, account id or clock time (planning chat).

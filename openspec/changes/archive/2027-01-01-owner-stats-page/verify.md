# Fresh check of owner-stats-page (task 4.3), 1 Jan 2027

Done by a fresh helper that built nothing, on the branch `build/owner-stats-2` (a8a95f599 and the 2 fixes after it). Written down by the planning chat 860e4894.

**Result: no serious find.** No way found to see another account, to learn if a name exists, to read a private field or to add script. No secret in the changed files. 27 scenarios PASS. Three rows were open after this check (the live page, the kilos, two visitors); a second fresh checker, who built nothing, graded them in the evening of 1 Jan 2027. A landing needs a green run on the exact commit: run 53119859568 was red on 2 checks (the data list row, and a test that used setTimeout); both were repaired after it.

O = `deploy/panel/ownerStats.test.mjs` (24 of 24), H = `deploy/panel/hosts.test.mjs` (19 of 19), D = `supabase/tests/0241_public_stats_page.sql` (RESULT PASS, 24 checks), S = `supabase/tests/security.sql` (RESULT PASS, 15 checks). D and S ran in run 53119859568, job database.

| Scenario | Verdict | Proof |
|---|---|---|
| A visitor opens the page | PASS | `ownerStats.test.mjs` "the page"; the picture tests F689-1 at 360, at his phone and on a computer, green in runs 53112359784, 53113778208 and 53159300319; live read by the second checker, 1 Jan 2027, 21:36 IST: status 200, every item of the spec is there; 3 live pictures 360 wide read, nothing cut off |
| The kilos agree with the app | PASS | Run 53159300319: `publicStatsCatalog.test.ts` (job mobile) reads the same saved texts as `0241_public_stats_page.sql` part 2 (job database) with the app's own readers and barSetKg; both give 6,761. The live count is equal to the portfolio: 2,691,645 |
| The short address and other spellings | PASS | `ownerStats.test.mjs` "big letters", `hosts.test.mjs` "F689" |
| A new workout | PASS | `0241_public_stats_page.sql` part 4, `ownerStats.test.mjs` "kept 1 hour" |
| Another site reads the numbers | PASS | `ownerStats.test.mjs` "numbers for another site" |
| Another name | PASS | `ownerStats.test.mjs` "30 other names", no database call |
| A direct call of the database function | PASS | `0241_public_stats_page.sql` part 2; run 53165400598 |
| A direct read of the row or of the helper | PASS | `0241_public_stats_page.sql` part 3, `security.sql` 4h; run 53165400598 |
| An account with all private things filled in | PASS | `0241_public_stats_page.sql` part 2; run 53165400598 |
| Pull-ups | PASS | `0241_public_stats_page.sql` part 2; run 53165400598 |
| The database does not answer | PASS | `ownerStats.test.mjs` "silent" |
| The database does not answer and nothing is kept | PASS | `ownerStats.test.mjs` "silent" |
| A slow database | PASS, in two halves | `ownerStats.test.mjs` "more than 3 seconds" and `ownerStats.test.mjs` "silent"; slow with a kept answer is not tested together |
| Two visitors at the first count | PASS | Run 53159300319: `supabase/tests/0241_two_visitors.sql`, RESULT PASS (6 checks), separate connections, the first one not saved yet, the second one hears "busy" inside 2 seconds; `ownerStats.test.mjs` "busy" and the picture test F689-2 show "This page did not open" with "Try again" |
| One broken record | PASS | `0241_public_stats_page.sql` parts 2 and 5; run 53165400598 |
| The first days of a year | PASS | `ownerStats.test.mjs` "so far" |
| The page is switched off | PASS | `0241_public_stats_page.sql` part 1, `ownerStats.test.mjs` "switched off" |
| The account is deleted | PASS | `0241_public_stats_page.sql` parts 5 and 7; run 53165400598 |
| still works: the member website | PASS | `ownerStats.test.mjs` "Worker", `hosts.test.mjs` |
| still works: the legal pages | PASS | `hosts.test.mjs` "F689", 8 addresses |
| still works: the demo form | PASS | `hosts.test.mjs` |
| still works: every other path to the panel | PASS | `hosts.test.mjs` |
| still works: gyms., app., join. and the old address | PASS | `hosts.test.mjs` "F689" |
| still works: a gym link on mettleup.fit | PASS | `hosts.test.mjs` "F689" |
| still works: the database safety check | PASS | `security.sql`; run 53165400598 |
| still works: the nightly backup and the clean-up | PASS | tests 0136, 0179 and 0188 green; run 53165400598 |
| still works: the cloud copy | PASS | `0241_public_stats_page.sql` part 4; test 0032 green; run 53165400598 |

## Small finds
1. **A title or a note that is cut in the middle of an emoji** (found by reading, not run): the app can read such a workout, PostgreSQL cannot, so that one workout leaves the count. No sign of it today: the count is equal to the portfolio. The repair needs a new database step with its own yes of the owner. Not a reason to hold the page.
2. Days before 1991, and a weight or reps of a million or more, are left out (agreed, see tasks.md).
3. A workout with a wrong date in the future stands first under "Previous workouts".
4. A browser keeps the page 5 more minutes: the real limit is about 7 hours and 5 minutes.
5. When an account has only workouts that cannot be read, nothing is kept and each call counts again.
6. `docs/changes/R-1435.json` still says that it waits for the yes to 0241.

**Not checked:** a restore of a backup with the new table.

## What the second checker says about the tests
- The kilos: made-up workouts only. The order "his setting, own exercise, library" is written again in the test, so a change of that order in the app would not be seen. By design the database leaves out a weight or reps of a million or more; the app does not.
- Two visitors: the first count is finished but not saved yet; no test stops it in the middle. The database and the page are tested apart.
- The first live picture shows a stand-in font, because the fonts were not loaded yet.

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

# Verify: leaderboard-kg-you-lift

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026, built nothing

Short names: CI = run 52273798018 (test file and test read, file green in the log). Phone = run 52311252438, pictures opened and read. "Lifted" = test/db/leaderboardLiftedReal.test.ts. "0037" = supabase/tests/0037_leaderboard.sql (221 checks, green in job database).

| Scenario | Grade | Proof |
|---|---|---|
| A send replaces the days before it | PASS | CI, 0037 "2rows", "2gone", "2kg": the second send replaces the days, one row for each day |
| Push day with dips | PASS | CI, Lifted (a): 3,540 kg, 1 workout |
| Pull-ups with an added weight | PASS | CI, Lifted (a): 2,400 kg. Phone, rel-boardkg-1-kg-lifted: Weighted Dip 3 x 8 with +10 kg shows 240 kg |
| An assisted machine counts nothing | PASS | CI, Lifted (a): 1,350 kg, help stored as -20 |
| Only body-weight training | PASS | CI, Lifted (a): 1 workout, 0 kg |
| Plate machine, pounds, warm-ups | PARTLY | CI, Lifted (a) and (d): a warm-up counts 0; boardWords.test.ts: the list shows lb. No test logs a plate machine in typed pounds |
| A member with pull-ups updates the app | PARTLY | Rule and replacing are proven apart (Lifted a, 0037). No run of old version, update, new number (task 6.4 open) |
| Offline at the first open | PASS | CI, leaderboardPush.test.ts: "a failure is not thrown and not shown; the next start or tab visit waits a minute", "a workout after a failure still tries at once"; leaderboardSync.test.ts: "offline ... keep what is held" |
| The app is not opened for weeks | PASS | CI, 0037 window edges (30 days); leaderboard.test.ts "covers the last 31 days" |
| An old version beside a new version | PARTLY | The server takes any version's number (0037); no run with two versions |
| A reinstall, and the gym joins the two entries | OPEN | No proof of the joined day in these papers |
| Two phones of one member | PARTLY | 0037: the latest send replaces. Not with two phones of one member |
| A kg challenge is running at the update | PARTLY | CI, boardWords.test.ts: a running kg challenge says what counts. The drop below the goal after an update is not shown |
| An old version in the same challenge | PARTLY | CI (panel), challengesHinglish and whatsNew tests: both texts say it. Behaviour with an old version is not shown |
| A challenge that ended, with a kept result | PASS | CI, 0037 "13kept", "13late", "13memberLate"; boardWords.test.ts: an ended kg challenge has no line. The panel's "Copy this list" on the live panel: not mine |
| A member opens "Kg lifted" | PASS | Phone, rel-boardkg-1-kg-lifted (line under the tabs) and rel-boardkg-2-workouts (no line) |
| A kg challenge is on top | PARTLY | CI, boardWords and leaderboardCardWords tests: the rule and its places in the source. No picture |
| An ended kg challenge is on top | PARTLY | The same tests. No picture |
| A member who is not on the kg list | PARTLY | CI: the words and their place in the source. No picture |
| Nobody logged a weight | PARTLY | CI: the words and their place in the source. No picture |
| The owner sets a kg goal | PASS | CI (panel), challengesHinglish.test.ts "the kg goal says what counts and from which app version", both languages. Live panel: not mine |
| The owner reads the news | PASS | CI (panel), whatsNew.test.ts "both lines name old and new versions". Live panel: not mine |
| The panel's kg list is empty | PASS | CI (panel), challengesHinglish.test.ts "an empty kg list says how it fills". Live panel: not mine |
| still works: the Profile chart, history, the finish screen, reports, badges and the Next line | PARTLY | CI, Lifted (b): the own total keeps 3,660 kg (1,440 of it pull-ups); Profile and badges read this. Finish screen, reports and Next line have no proof in this lot |
| still works: the gym mate's page and the trainer's chart | PASS | CI, r1143SharedNumbers.test.ts "pull-ups share no body weight, though the own total has it" |
| still works: the share picture and the share text | PASS | CI, r858OutboundBodyWeight.test.ts: picture and text the same at 60 and 95 kg |
| still works: the Workouts list and a workouts challenge | PASS | CI, Lifted (a): the body-weight day is 1 workout; phone, rel-boardkg-2-workouts: 1 workout |
| still works: a deleted, edited, imported or watch workout | PARTLY | CI, Lifted (c) deleted, (e) edited. Imported and watch are not shown |
| still works: name switch off, hidden member, under 18, no gym, sample data | PASS | CI, 0037 "4off", "6others"; termsReask.test.ts (under 18 stops the send, read from the source); leaderboardPush.test.ts (no gym, sample data) |
| still works: a day above 60,000 kg and a fourth workout on one day | PASS | CI, leaderboard.test.ts: both cases |
| still works: What my gym can see, the join screen and the privacy notice | PASS | CI, boardWords.test.ts: settings words and page intro word for word; the diff from v0.87.0 changes none of them. "The total weight you lifted" is now true. The privacy notice itself was not read here |

## Screen finds
| Screen | What | Picture | Bad |
|---|---|---|---|
| Ranking, Kg lifted | The line that says what counts is 5 lines long, and the first row stands close under it (much closer than the tabs above) | rel-boardkg-1-kg-lifted | small |
| Ranking | The title says "last 30 days"; the app's rule keeps "Last" away from workouts. Old words, not new here | both | small |

# Verify: slow-line-never-hangs

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026 00:26, built nothing

Code judged: b531552d5. "suite" = run 52273798018, job mobile, green. "stalled" = apps/mobile/test/cloud/stalledLine.test.ts (16 of 16, read; the real server library on a made-up line and clock).
**No phone run shows a stalled line.** The flows xc-2e, xc-2f, xc-2g (Android) and ios-slow-line (iPhone) are written, but they are in none of the runs of the brief, and tasks 5.1 to 5.4 say "not run". Every PASS on a stalled line below is a unit test.

| Scenario | Grade | Proof |
|---|---|---|
| check-in with an old sign-in on a stalled line | PASS | suite, stalled "the check-in ends with "the gym did not answer" in 30 seconds, and never leaves the phone later"; the words: checkIn.test.ts "says offline and slow plainly, and logs only the unplanned" and joinTrueWords.test.ts "check-in: a server that answered slowly is not "Your phone is offline"" |
| the line is back | PASS | suite, stalled "the line is back: one tap checks in at once; the renewal comes after its minute, one time" (one check-in request; the visit in the gym panel: not mine) |
| join in the minute after a failed renewal | PARTLY | suite, stalled "in the minute after it, a join and "which gyms added me" are not sent; then the join goes once, with the sign-in". Not shown: that the join page says "The gym didn't answer. Try again in a moment." (the test I found with these words is for the gym preview) |
| member who is not signed in | PASS | suite, stalled "a silent line: the check-in ends with the same words, not with "offline"" |
| no internet at all | PASS | suite, stalled "no internet at all: "offline", at once"; the exact words in checkIn.test.ts "says offline and slow plainly, and logs only the unplanned" |
| sign-in on a stalled line | PARTLY | suite, stalled "Google: it ends with words, and a second try starts" and "the phone number: ...". Not shown: Apple through the sign-in button, and the words themselves |
| the answer stops half-way | PASS | suite, stalled "the answer stops half-way: the same"; fetchTimeout.test.ts "the server answers, then the body never comes: given up at the limit" |
| restore from Google Drive (Android) | PASS | suite, backupSafety.test.ts, group ""Restore from Google Drive" on a line that is silent (R-1142)", 4 cases (Drive, half answer, both sign-in steps; busy ends at 15 seconds) |
| a slow line that moves | PASS | suite, stalled "a slow line that still moves: the answer after 12 seconds counts" |
| a new call without a limit | PASS | suite, everyCallHasALimit.test.ts "a raw call in a file that is not in the list is told with file and line" and "a second call in a listed file is told too" |
| still works: sign in and renewal | PARTLY | suite, stalled "the line is back: ..." shows the renewal. Not shown here: a normal sign-in with the real library |
| still works: join and shop order | PASS | run 52273798018, job database: supabase/tests/0020_gym_side_retries.sql "RESULT PASS (30 checks)" (one member per join, one order per tap); suite, c6OrderOnce.test.ts "a retry after a dropped answer returns the same order, not a second one" |
| still works: feedback, help replies, what's new and member pay | PARTLY | run 52311252438, pictures rel-r1145-07-no-internet and rel-r1145-08-sent-once (gym message); suite, fetchTimeout.test.ts "status, headers and body of a normal answer are kept", helpHistoryStore.test.ts. Not shown: what's new and member pay with a whole answer |
| still works: the second server address | PASS | suite, address.test.ts "our address failing to answer: that request is NOT sent again; the next ones go direct for 10 minutes", "a request cancelled quickly keeps our address; one cancelled after 10 s of silence switches", "R-1142: a stopped call of Expo ... counts as stopped by us too" |
| the cloud copy after a failed renewal | PASS | suite, stalled ""no internet", never "sign in again"; nothing is sent" |
| a sign-in that is really gone | PASS | suite, stalled "negative: the server refuses the renewal: "signed out", as before"; cloudCopy.test.ts "DATA LOSS: it fails (signed-out): ..." holds needsSignIn true only for that answer. No picture |
| still works: cloud copy, restore and account delete | PARTLY | suite, cloudCopy.test.ts (63 of 63, names read, not each case). Not shown by me: the account delete |
| first how-to on a stalled line | PARTLY | suite, clipFsLimit.test.ts "...: it is a foreground download, which stops after 60 seconds without data" checks only the kind of download; "iPhone, the app was in front all the time: one download, then the drawings" gives no clip after a failure. Not shown: the 60 to 90 seconds, and the drawings on a screen |
| she leaves the app during the download (iPhone) | PASS | suite, clipFsLimit.test.ts "iPhone, she left the app: one new download, only when the app is in front again, and the clip is there" and two more cases (unit test, no iPhone) |
| a big clip on a slow line | OPEN | no test and no run has a download that needs more than 60 seconds while data keeps coming |
| still works: exercise page and how-to sheet | PASS | run 52311252438, pictures clip-on-01-summary, clip-on-03-how-to, clip-on-04-sheet, clip-offline-03-how-to, clip-offline-04-sheet |
| page left open, scan on the next day | PARTLY | suite, checkIn.test.ts "a check-in of another day is old" tests the rule only; the page is checked by looking for lines in its source. No page or picture on a next day |
| another gym's poster | PARTLY | suite, checkIn.test.ts "another poster makes a new page, ..." only looks for lines in the source |
| posters of two gyms that are not hers | PARTLY | same source check. Not shown: gym B on the page, "Join this gym" for gym B, and a late answer for gym A |
| scan twice, Done, Back (R-835) | PARTLY | phone run 52382420594, pictures p88-10 to p88-12: the same check-in link two times, then one Back: the workout is there, no second check-in page lies under it. The code was of no gym, so "Done" after a real check-in is not shown |
| still works: poster scan again the same day, and check in after join | PASS | run 52311252438, pictures rel-r781-c3-first-check-in and rel-r781-e3-result-offline-10min ("already checked in", the same 10:03 pm); suite, checkIn.test.ts "the same day stays, and a page that shows no check-in is never old". The number of visits in the panel: not mine |

## Screen finds
| Screen | What | Picture | Bad: high/middle/small |
|---|---|---|---|
| Continue with your phone number, waiting | "Still waiting for your WhatsApp message..." runs through the inner margin up to the right edge of its card | rel-r658-4-slow | small |

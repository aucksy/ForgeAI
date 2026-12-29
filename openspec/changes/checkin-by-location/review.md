# Review: check-in by location

**A second read followed on the same evening: review-2.md. Where the two differ, review-2.md wins.**

## Fresh critic, first read, 24 Dec 2026: NOT READY. All finds repaired the same evening (papers only)

The main chat accepted every find and made the first part smaller. Each find was read in the code (origin/main ef4910616) before the plan changed. No test ran; nothing is built.

| No | Find | How it was tested in the code | What was done |
|---|---|---|---|
| A | The change is too big | - | Own gym only, one spot, two pasted numbers or "Use this spot", one sheet, one line, one row, the 24-hour waiting visit stays. The rest is the list "Later parts" in proposal.md |
| 1 | The newest body of `member_check_in` is not 0048:61 | Right. 0104:87-101 changes the live text twice. 0105:42 also replaced the helper `_member_roster_pick`. Searched to 0192 (main), 0196 and 0197 (desk-small) and 0200 (terms commit f5cb185d2): no other change | D2: `_member_check_in` = 0048 plus both changes; the file stops when the live text lacks them; the same pick in `member_checkin_spots`; tasks 1.1, 1.3, 1.6 (father and son, QR and location), 4.1 (live text compared before his yes) |
| 2 | Free days would count visits by location | Right. 0025:614-620 counts every visit with `source` 'app'; claimMatch.ts:42 too | Left out in both (D2, D13; tasks 1.7 and 2.7). They count in challenges, because the owner confirms those prizes. proposal.md corrected; owner question 1 |
| 3 | "150 m" was not the true distance | Right: 150 plus up to 100 m of the phone's own error | D5 with examples; the owner reads "150, up to 250" (question 2). "Use this spot" only at 50 m or better, also in the table's own check |
| 4 | A look could start or end while the app is behind another app | Right, the first plan did not say it | D6: only in front, only a finished look counts; tests for both in 3.4 |
| 5 | Android can show its own "turn on location" box | Right: the package shows it by default | D6: `mayShowUserSettingsDialog: false`; "location is on" is read first; off = no look |
| 6 | "Only this time" was missing | Right. Also found: on Android the package then says "may not ask again", although the phone would ask (its own code) | D7: how the app knows it, the row "Your phone allowed this one time only." with "Set up", one more sheet by itself. iPhone: no ×, no tap beside it. Android: closing means "Not now" |
| 7 | A workout cannot start on the watch | Right: the watch says "Start a workout on your phone" (WatchLayout.kt:221) | The watch is out of all four places; "the app was killed" stays |
| 8 | Refuse only when the undone record itself says how = 'near' | The aim is right; the way cannot work: an undo empties the record (0010:411, 0094:135) | D3: the visit by location gets its own id `<person>:near:<day>`; a deleted record with that id means "undone". QR and desk use other ids and still work |
| 9 | "Far" and "cannot tell" were mixed; the line could nag | Right | D5: far only when distance minus the full error is over 150 m. The "could not find" line at most once a day |
| 10 | The real walk came too late | Right | Task 3.14: with the first lab build; the test build shows distance and error; no server needed |
| 11 | Kept values of the old gym could stay | Right: `lostKey` (gymActions.ts:100) and `joinFromInvite` (:197) were not in the plan. Also found: a sign-out and "Delete my account" keep the gym link on the phone (cloud/account.ts:214 and 236) | Task 3.9: cleared in all of them; each value holds the gym's id and the account's id; D6: no look without a signed-in account |
| 12 | Reminders would not know the visit | Right: a QR scan refreshes them (gymActions.ts:225) | D9 and task 3.4; one new test row |
| 13 | Server answers without a plan | Right | D9: one row for each answer |
| 14 | The tag was missing in other places | gymExport.ts:96 and claimMatch.ts: right. VisitorsCard.tsx:144 shows only visitors of other branches | Tasks 2.5 and 2.7. VisitorsCard stays as it is, because branches are out (D13) |
| 15 | "No other sheet is open" had no way to know it | Right: sheetClock.ts knows only when a sheet closed | D7 and task 3.5: a count, one hook in the 8 parts with their own Modal, a test that finds a forgotten one |
| 16 | Open decisions | Right | Start time beside the try (D6); test switch `isQaPlanBuild()` (D10); under 18 and sample data never look (D6); place of the line (D8); approved-permissions.txt (3.1) |
| 17 | SQL tests must really call the functions | Right | Tasks 1.1 to 1.8 name real calls; security.sql is in 1.8 |
| 18 | A pretended location is not seen on an iPhone | Right: the package gives it on Android only | D10, the lock table and the mentor view say so |
| 19 | Store forms were not exact | Read again on both official pages, 24 Dec | "Store forms" in design.md: the exact answers, the words for Apple's reviewer, and one known limit |
| 20 | A clock time can be wrong | Right | D1: "minutes ago", counted from the look, 0 to 1440 |

## Found while repairing (not in the critic's list)
| No | Find | What was done |
|---|---|---|
| a | One visit a day is kept. A visit by location would make a later QR scan or desk check-in answer "already in", so a member in the workout offer could not earn that day at all | D4: a QR scan or a desk check-in takes the visit over. The desk keeps its "Check in" button for such a member. Tasks 1.3 and 2.6 |
| b | The sheet said "You do not need to scan the QR poster". With pick A of question 1 that is not true for a member in the workout offer | That sentence is out. The sheet and the line tell such a member to scan the QR too (D8; task 3.7) |
| c | A late message of an entry machine finds a visit by location and is skipped, so that day stays "Location" | Known limit, named in D4: the member passes the door first. The desk's "Check in" repairs it |
| d | The panel part goes live some days before the app | The card says "Members need the newest MettleUp app."; the news and the help article wait for the app (2.9) |
| e | Apple can ask for the "always" text although the app never asks for "always" | D11 says exactly what to do then |

## Still to do before his yes
A second fresh read of the repaired plan (goldfish-critic and goldfish-promises), and a fresh reader for the words.

## Fresh look at the phone pictures (27 Dec 2026)
Taken: the page for a rough location says what to turn on. Not taken: a check-in row or a sentence in the Gym tab (the owner, 27 Dec 2026: "I'm not explaining anything to the user").

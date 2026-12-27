# Design: how the parts of 0.88.0 come together

## The order

| # | Part | Stands under these plans | State on 27 Dec 2026, 02:05 |
|---|---|---|---|
| 1 | The app work of the night of 25 December (branch night-apps-3) | alerts-and-changes-in-time, alerts-are-heard, crashes-that-we-miss, data-holds-full-phone, file-fills-photos, gym-code-box-room, import-file-reader, iphone-gym-alerts, iphone-typing-room, leaderboard-kg-you-lift, log-reader-reads-less, member-choices-kept, names-and-numbers-agree, other-whatsapp-number, photo-addresses, previous-is-the-newest, saved-data-safe, share-always-names-gym, slow-line-never-hangs, words-match-what-happened, workout-small-truths | the base of the branch build/next-088 |
| 2 | Version 0.87.0 and all test repairs after it (1858c43ed = the landing land/fix-count) | the plans that main holds already | joined in the files, checks in design "The checks" |
| 3 | Kilo or pound and the gym on a new phone; the lost answer of a join | new-phone-keeps-units-and-gym, join-lost-answer-says-so | built, joins next |
| 4 | Check-in by location, the app part | checkin-by-location | built, waits for its pictures |
| 5 | The line about the hourly count in the privacy notice (a236177b6) | the plan of R-1265 | ready, joins after step 2 (task 2.1) |

A part that is not ready on its day stays out. The version does not wait for it.

## Each part and his own words for it

Every quote was looked up in the chat where he typed it (27 Dec 2026). Times are IST. Y1, Y2 and so on are used in the table.

- Y1: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23)
- Y2: "If most of the data issues and privacy issues and security issues, the serious ones are done, let's pick up the issues that I have shared from the backlog. Let's prioritize some of them too." (24 Dec 2026, 20:09). The condition: MAIN named these parts for the night of 25 December after the serious ones were on main or in work
- Y3: "All A", his answer to question 5 of the report of 20:00: the leaderboard counts only the kg on the bar, the dumbbells or the machine (24 Dec 2026, 20:08)
- Y4: "F444: all my picks" (18 Dec 2026, 13:54)
- Y5: "I want the onboarding fixes and any other fixes which are ready to be released ASAP." (25 Dec 2026, 16:29)
- Y6: "Build it, but just double check with the MetalUp Agents Manager chat once that is managing all these build decisions. I do prefer that you can build it in the chat. I don't mind, but do double check and get that permission from the manager." (24 Dec 2026, 14:46, chat d1d0a19b; its own plan writes 15:20). The manager's yes of 24 Dec stands in log-reader-reads-less, with its condition: on land only after land/websites-together is on main. It is on main
- Y7: "And yes, if you do believe the quick cloud checks will be faster, go ahead, man, because I also need my laptop for game streaming these days." (24 Dec 2026, 17:38, chat a7b63c0c)
- Y8: "Yes", to question 24: 0.87.0 goes out with 5 rare join faults still in it (26 Dec 2026, 13:21:04). Two of the 5 are the pounds of R-1340 and the join calls of R-1341. "A", to question 25: the same for the sixth, F485, the gym name of R-1340 (26 Dec 2026, 17:46:41). MAIN put them first in the next version
- Y9: "Go", to question 27: 0.87.0 goes out with the 2 known problems TF-213 and TF-353, (26 Dec 2026, 19:14:00). The question said that both are repaired first in the next version

| Part (card) | Areas | Approved plan | His words |
|---|---|---|---|
| Alerts and changes in time (R-1136) | apps/mobile | alerts-and-changes-in-time, alerts-are-heard | Y1, audit list |
| Every crash is reported (R-1139) | apps/mobile, docs/legal | crashes-that-we-miss | Y1, audit list |
| Data on a full phone, whole saves (R-1132) | apps/mobile | data-holds-full-phone, saved-data-safe | Y1, open data problems |
| Join, refused sign-in, under 18 (R-1140, R-1148, R-1296) | apps/mobile | join-one-journey, found-member-gets-linked | Y1, join problems |
| Room for the keyboard on iPhone (R-1156) | apps/mobile | iphone-typing-room, gym-code-box-room | Y5, a fix that is ready (my own find, not one of the launch problems) |
| Import reader (R-1158) | apps/mobile | import-file-reader | Y1, audit list |
| The app keeps what the member chose (R-1143), WITHOUT "Muscle tips off hides the Balance check" | apps/mobile | member-choices-kept | Y1, audit list |
| Weights, reports and names agree (R-1147) | apps/mobile | names-and-numbers-agree | Y1, audit list |
| Slow lines end (R-1142) | apps/mobile | slow-line-never-hangs | Y1, audit list |
| True words (R-1145) | apps/mobile, deploy/panel | words-match-what-happened | Y1, audit list |
| Small workout truths (R-1141) | apps/mobile | workout-small-truths | Y1, audit list |
| Photos after a restore and after an iPhone move (R-1152, R-1153) | apps/mobile | photo-addresses, file-fills-photos | Y2, F327 |
| Previous shows the newest number (R-1151) | apps/mobile | previous-is-the-newest | Y2, F350 |
| Leaderboard shows the kg you lift (R-1157) | apps/mobile, apps/dashboard, deploy/panel | leaderboard-kg-you-lift | Y3 |
| Gym pop-ups on iPhone, switched off (R-1098) | apps/mobile, deploy/hq, docs/legal, apps/dashboard, deploy/panel | iphone-gym-alerts | Y4. Its plan asks for a "Preview yes" before the switch opens; see "Behind a closed switch" |
| HQ reads the database log less often (R-1262) | deploy/hq | log-reader-reads-less | Y6 |
| Three small repairs (R-1282, R-1292, the body-part tag of R-1133), listed under "The three small repairs" | apps/mobile | cards only, Light lane | Y5 |
| Pounds and gym name on a new phone (R-1340, F485) | apps/mobile | new-phone-keeps-units-and-gym | Y1, launch problems; Y8 |
| A lost answer from the gym says so (R-1341) | apps/mobile | join-lost-answer-says-so | Y1, join problems; Y8 |
| A new screen opens its own link; the backup card changes at once (R-1342, R-1343) | apps/mobile | small-true-repairs | Y1, open data problems; Y9 for R-1342 |
| "Erase all data" on the phone also clears the watch (R-1270, TF-353) | apps/mobile, the phone module and the watch app | erase-clears-the-watch | Y1, audit list; Y9 |
| The line about the hourly count in the privacy notice (R-1265) | docs/legal, apps/dashboard | card R-1265, text only, a236177b6 | Y1. It says what the server does; no member agrees again for it |
| Test and cloud tools (F614, R-1281, R-1284, R-1285, R-1286, R-1334) | .github, scripts, apps/mobile/qa, apps/mobile/test | quick-cloud-check and cards; nobody sees them | Y7 for the quick check; Y1 for the test repairs of the fixes |
| Plans only, no code (R-1137, R-1138) | openspec, docs | share-always-names-gym, other-whatsapp-number | not needed for a plan; the code comes later under its own words |
| Everything of main up to 1858c43ed | .maestro, apps/hq, deploy/mail, supabase and all others | the plans that main holds | on main already |

### The three small repairs

They hide nothing, remove nothing and add no control. The date fix of R-1149 is not in this list: it is commit 6d7e46381, on main and in 0.87.0 already.

| Card, commit | Wrong on the screen | Right now | Test, red before |
|---|---|---|---|
| R-1282, 32f276c13 | The question before "erase this phone" used the long words of its link as title. The phone cut them | Title "Erase this phone’s workouts?" (or "data?" with no workout). The text no longer says the question a second time. The buttons do the same | r1057SignIn.test.ts: 44 of 46 on the old code, 46 of 46 now |
| R-1292, fb4ae32da | A past workout that is being logged is saved nowhere. The question said "You are editing a saved workout" and "the saved workout stays as it was". Discard deleted all of it | "You are logging a past workout", "It is not saved yet", and the number of sets that Discard deletes. The buttons do the same | phase2PacketE.test.ts: 19 of 21 on the old code, 21 of 21 now |
| R-1133, 73d15b4dc | One exercise had two names for its body part: a treadmill was "Quads" in the routine and "Cardio" in the workout | The routine uses the name that the workout, the exercise list and the exercise page use | drawnRoutineTag.test.ts draws the routine and starts its workout on the real test database. Old page: treadmill "Quads" / "Cardio", 168 of 402 exercises with two names. Now 0 of 402 |

R-1133 is wider than the treadmill. The tag in a routine changes for 168 of the 402 exercises of the library: "Back" becomes "Lats", "Upper back", "Lower back" or "Traps" (56), "Core" becomes "Abs" or "Obliques" (46), "Shoulders" becomes "Front", "Side" or "Rear shoulders" (39), "Quads" becomes "Cardio" (18) or "Inner thighs" (3), "Glutes" becomes "Outer hips" (6).

Only the word changes. The old and the new page ran on the same 18 workouts, one time with a normal routine and one time with all 402 exercises: sets per muscle, exercises per muscle, the filter of each of the 20 muscles, six searches, the balance check, the muscle tip, the next workout with its targets, and the swap list of all 402 exercises. All values are the same. Two things are drawn by lot between equal exercises, with the old page and with the new one: the order of equal lines, and which of two calf exercises a tip names. The picture of the longest names is step 5 of the phone test uat-rel-r700-routine-rest.yaml (part u637). Commit 73d15b4dc holds this repair alone.

Stays out until he answers:

| Part | Why |
|---|---|
| With "Muscle tips" off, Charts hides the card "Balance check" | It hides something, and there are no words of his. Commit a4e6ab2d8 takes it out completely: the rule, the line under the switch, its tests, the map and the plan |
| Check-in by location, app part (R-1208) | His words of 25 Dec 18:37 ask for the build. The plan lets it land only after his yes to the real pictures |

### On a lab/ branch only: the pages that open in one go

R-1287 (plan smooth-loading, first part) and the exercise card R-1154 (plan simpler-exercise-card) are joined on the branch build/polish-1, for films and pictures. His words: "Yes, you can start with the polish build, But do let me know if you replace any text or any functionality changes." (25 Dec 2026, 19:54). Neither goes to a land/ branch before its own "Preview yes". Six files clashed, all lists or papers: flow_fault_lint.py and its test, flows_to_check.py, qa_shards.py (part u1154 is added to the tenth group), features.json (one row holds the entry points of both) and the AI review page. Both sides stay in each.

### Behind a closed switch

Gym pop-ups on iPhone (R-1098) are in the code, and the switch is off (OPEN = false in apps/mobile/src/shop/iphoneGymAlerts.ts; iphoneGymAlertsSwitch.test.ts holds it). A member sees nothing of it. The plan iphone-gym-alerts keeps his "Preview yes" on TestFlight before the switch opens (its task 5.10). What people do read is the notice and one news line for owners, which say "after 12 January 2027".

## Where two parts met

45 files clashed at step 2. clashes.md names each file, both sides, what stays and why, with the real choices first. These are the choices in short:

| Place | Side 1 | Side 2 | What stays, and why |
|---|---|---|---|
| Number search, the server gives no answer | "Try again in a few minutes." | "Try again in a moment." | "MettleUp did not answer. Try again in a moment." These words are live since 0.87.0 |
| The start of "Verify with WhatsApp", the call failed | "No internet" for each call that reached no server | "No internet" only when the phone has none | The second one (R-1145). It is true in more cases |
| The gym search after WhatsApp, the call failed | "No internet" when the call reached no server | the same | As in 0.87.0. With our server away and good internet this line is wrong. It is a small known fault, not a fault of the join |
| A 5xx answer with no word of ours, at the start of "Verify with WhatsApp" | "not open yet" | "did not answer" | "did not answer". A server in trouble is not a closed feature. The search after WhatsApp still says "That did not work. Try again.", as in 0.87.0: a small known fault, named here and not changed by a join |
| Sign-in calls | an end after 30 seconds, also for half an answer | an end for the sign-in itself, not for half an answer | Both ends, and both cover half an answer |
| Date of the notices | 26 December 2026 (live) | the night's new parts | The live text stays under 26 December. The new parts stand under 1 January 2027 until the panel of this version goes live; that day becomes the date (task 5.1). Each member agrees one time more |
| The day that owners were told | after 6 January | not known | after 12 January 2027. Owners must hear it 7 days before |
| News list of the panel | the line on Apple | 14 lines of 26 December | Both, as two entries; the line on Apple is the newer one |
| Lists of cloud tests | names of the night | names of main | Both lists in full |

## The checks

After each join, in this order:

1. No clash mark is left in any file. No function, import, test name or stand-in is in a file two times (a script reads all files that both sides changed). Each file that an older saved answer solved by itself is read by hand.
2. Each phone test file that main changed runs alone. A red one is compared with the same file on main. Red on both = a limit of the small runner, and the cloud decides. Red only here = the join is wrong.
3. The Python tests of the cloud lists, the fault list, the card check and the page builder run.
4. The quick cloud check (type check, all unit tests, database tests), after EACH join, before the next one.
5. One whole phone round on both Android profiles and the iPhone, after the last part, with the update runs (iPhone trial ios-update, Android workflow update-proof-try.yml).

## User states

A join can hurt a person who is between two versions. The whole round holds: a new member, a member who updates from 0.87.0 with a workout open, a member who updates with no internet, a member with two gyms behind, a person who signs in on a new phone, and a guest with no gym.

## Who sees what

| Who | What they see from this plan |
|---|---|
| Member | Nothing new from the join. The terms page one time, because the notice has a new date |
| Gym owner and desk | Two news lines of the parts: Apple, and the words of the leaderboard |
| HQ | Nothing on its pages. HQ reads its database log less often (R-1262), and it can send to iPhones when its two Apple keys are there. Both come only with an HQ deploy, which needs its own yes |

## Other side

| Action | Who must know | How and how fast |
|---|---|---|
| A new notice of 1 January 2027 goes live | Each member | The terms page at the first start of 0.88.0 |
| The same notice | Each gym owner | One line in "What's new" of the panel, 7 days before 12 January 2027 |
| A member asks a trainer or the desk something from 0.88.0 | The gym | As in 0.87.0: the bell and the pop-up of the panel, within about 2 minutes |

## Impact map

| Touched part | Also used by | Still works |
|---|---|---|
| Sign-in and number search (apps/mobile/src/onboarding, apps/mobile/src/shop) | sign-in with a number, joining a gym by QR | still works: sign-in with a number; still works: joining a gym by QR. Tests phoneSignIn, keptProof, drawnJoin, drawnJoinMore, drawnFindGym |
| Work that waits for internet (apps/mobile/src/lib/outbox.ts) | a gym link that waits, a records rebuild that waits | still works: a gym link and a records rebuild that wait for internet. Tests d46Outbox, gymLinkOwed |
| Terms and notices (docs/legal, apps/mobile/src/shop/joinTerms.ts) | the terms page after an update | still works: the terms page after an update. Tests termsReask, joinAgreement, legalPages |
| Panel news and help (apps/dashboard, deploy/panel) | "What's new" of the panel, the help articles | still works: "What's new" of the panel and the help articles. Tests whatsNew, helpArticles |
| HQ and mail (apps/hq, deploy/hq, deploy/mail) | pop-ups that HQ sends, mail to the contact address | still works: pop-ups that HQ sends and mail to the contact address. The unit tests of deploy/hq and deploy/mail in the quick cloud check |
| Database files (supabase) | the live gym server | still works: the live gym server. The join changes no file that is live; the database job runs all tests |
| Cloud tests (.github, .maestro, scripts) | the release check | still works: the release check. Tests test_phone_gate, test_release_items, test_ios_switches |

## The order of going live

1. The gym panel with the notice, the news line on Apple, the help articles and the leaderboard line: on or before 5 January 2027, with its own yes.
2. A live read of the notice page.
3. The app, with its own yes. Never before the panel: the link on the terms page opens the live notice.
4. HQ (deploy/hq: R-1262 and the Apple sender), with its own yes, before the iPhone switch opens. The app does not wait for it.

## Undo

The join is one branch. Until it lands, main does not have it. After it lands, each part goes back with its own undo.

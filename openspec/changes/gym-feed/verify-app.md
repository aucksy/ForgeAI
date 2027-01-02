# Verify: the member app of the Gym feed (gym-feed, R-1402)

Written on 2 January 2027, 14:09 (India time) by a fresh helper that did not build it. It covers the 215 scenarios of the four specs and the neighbours. Nothing was run again: I read the pictures, the server lines, the tests and verify-pages.md.

**Where a row names a test, I read the name of the test, not its whole text. That the runs are green was told to me; I did not open their logs. Of the database checks I read the text of the blocks list, read, numbers, deletes and ranking in part; the others by name only.**

## Names of the proof

| Short name | What it is |
|---|---|
| REAL | Run 53259724510: the real feed on a small test server, Android, text 1.3, light. Pictures `ufeed-NN`. "Server line" = its `timeline.txt` |
| LAB | Run 53246663222: the feed with made-up people, dark, text 1.0 and 1.3. Pictures `labgf-NN` |
| UGYM | Run 53246544949 (parts ugym and ulab1b) |
| U1405, U1422 | Runs 53246681474, 53246698901 |
| MK | Run 53246528532 |
| ROUND | Run 53246511472, the whole Android round |
| DB | `supabase/tests/0239_gym_feed.sql`; the words after it are the names of its checks |
| DB8 | `supabase/tests/0238_ranking_own_places.sql` |
| feedPart, rankingPage and so on | Unit tests in `apps/mobile/test`; green in 53245625702 and 53259698938 |
| see verify-pages.md | Taken over from that page, after I compared its row with the words of the scenario |

All pictures are in `D:/Apps/_tmp/mobile/proof`. "No picture" means: no person has seen this page, a test proves it.

## Spec gym-feed (74)

| Scenario | Result | Proof | Note |
|---|---|---|---|
| member of no gym | PASS | ROUND u1410-07-gym-rest-1.0 (from UGYM) | "Join your gym" with three ways to join; no row of tabs |
| joined but not verified | PASS | ROUND rel-f203-13; DB "switch verify", "switch verify on", "switch verify post" | Title and button word for word. The server side is proved by DB |
| verified but not on the gym's list | PASS | LAB 17; DB "switch not on list" | The button says "Ask the front desk", not "Ask the desk to add me". Same meaning |
| a number that two people on the list share | PASS BY TEST | feedWords "each has words and a next step"; DB "switch shared" | No picture. Words: "Ask the front desk to give you your own number." |
| on the list with no plan yet | PASS BY TEST | feedWords (closed states); DB "switch no plan", "list cancelled" | No picture |
| plan running | PASS | REAL 02, 04; DB "list running", "list pass" |  |
| paused plan | PASS BY TEST | DB "list paused" |  |
| plan ended a few days ago | PASS BY TEST | DB "list 15 days", "ranking plan over" |  |
| plan ended long ago | PASS BY TEST | DB "list 16 days", "switch ended"; feedWords | No picture of this closed page |
| renewed after a long break | PASS BY TEST | DB "list renewed", "deletes plan over" (kept on day 105, deleted on day 106) |  |
| taken off the list by the desk | PASS BY TEST | DB "list archived", "deletes off list" (hidden at once, deleted after 30 days) |  |
| left and came back | PASS BY TEST | DB "list left", "list left key"; feedStore "a switch-off: ... go" | Live, 08:33: both people stopped and left |
| stopped by the gym | PASS BY TEST | DB "switch stopped", "team stop"; feedWords | No picture of this closed page |
| under 18 on the gym's list | PASS BY TEST | DB "list 17", "list 18 today", "deletes minor"; feedWords | No picture |
| a fault while the gym's list is saved | PASS BY TEST | DB "list fault save", "list fault closed", "list fault counted", "list fault night" |  |
| feed switched off for all gyms | PASS BY TEST | DB "switch all off", "switch all off, off"; feedPart "a gym server without the feed, and a gym that switched it off" |  |
| gym on hold at MettleUp | PASS BY TEST | DB "switch hold", "switch hold off"; feedSwitch "sharing is paused at the gym" | No picture |
| a stranger with a code or an old key | PASS BY TEST | DB "list left key" (BAD_KEY in both cases), "team old key" |  |
| gym with one branch | PASS | REAL 04, 07; DB "read one branch" | No branch is named |
| two branches | PASS BY TEST | DB "read two branches", "read other gym"; feedScreens "two branches: the branch stands before the date" | No picture of a card with a branch |
| member changes the branch | PASS BY TEST | DB "list left" (leaving deletes all), "switch on again" | The two steps are proved apart, not as one journey |
| a branch leaves the business | PASS BY TEST | DB "read branch gone" |  |
| first opening of Feed | PASS | REAL 02, 03; LAB 01, 02, 02b; UGYM rel-r551-01 | With a photo the line names it; without one it does not. The fold also has "Turn it off at any time" |
| turning it on | PASS | REAL 04 and server line "the switch on the server: on photo, papers 2027-01-03"; feedSwitch "sends the version of the terms" | The preview workout as first post is proved by feedSwitch and DB "posts 7 and 8 days" |
| turning it on fails | PASS BY TEST | feedScreens "while the server works it stands on ..."; feedSwitch "it does not go on" |  |
| no workout for the preview | PASS | REAL 03 | "Your next workout will be your first post."; REAL 04 has no own post |
| not now | PASS BY TEST | feedSwitch "left without a tap: nothing is sent, the dot goes" |  |
| the switch in Settings | PASS | REAL 18, 20, 22; feedSwitch "from ...: all four work" | Stopped in "What my gym can see", off in Feed |
| no internet for days | PASS BY TEST | seesAlwaysThere "a member who shares with gym mates can stop it, also when the kept posts are too old" |  |
| only watching is not possible | PASS BY TEST | DB "read only watching" |  |
| photo choice in the fold | PASS BY TEST | feedScreens "Show my photo off: the example and the line say so at once"; feedPhoto | REAL 03 shows the switch |
| turned off again | PASS | REAL 21, 22; server lines: switch off, own newest post none, Asha R. sees nobody | The count goes from 6 to 5 |
| turned off without internet | PASS BY TEST | feedSwitch "without internet: the words stand ..."; feedOutbox "off without internet" |  |
| off and on again | PASS BY TEST | feedSwitch "off and on again: only the workout of the preview goes" |  |
| a removed workout does not come back | PASS BY TEST | DB block "what was taken away does not come back": "back on again", "back drop" |  |
| new terms are waiting | PASS BY TEST | feedSwitch "their page comes first and nothing is sent"; feedOutbox "after the terms" |  |
| a workout is finished | PASS | REAL 05, 06; server lines "waits", then "the next time came for 1 post", then Asha R. sees 1 post | The time was moved on the test server. Saved 12:05, shown for 3:00 pm: right |
| the hour stays private | PASS BY TEST | DB "times", "read no hour of a mate", "read random order"; feedText "no start, no end, no hour" |  |
| finished on the watch or from the notification | PASS BY TEST | feedEvents "a set logged on the watch, and Finish on the phone: one item" | Neither can finish a workout in this version (verify.md), so both end in the phone's own save |
| logged without internet | PASS BY TEST | feedOutbox "three saves without internet go out in one call" |  |
| logged days later | PASS BY TEST | DB "posts 7 and 8 days", "posts before the switch"; feedEvents "a past workout" |  |
| logged for a day longer ago, or imported | PASS BY TEST | DB "posts 7 and 8 days"; feedEvents "an import gives none" |  |
| workout edited after it was posted | PASS BY TEST | DB "posts put changed", "posts one row"; feedEvents |  |
| workout deleted after it was posted | PASS BY TEST | DB "posts drop"; feedEvents "a past workout, a saved edit and a delete" |  |
| workout with no done set | PASS BY TEST | feedOutbox "no done set left: the post goes"; feedText "no done set: no post" |  |
| very long workout | PASS | LAB 06b (3 shown, "See 9 more exercises"), 12, 12b; feedScreens | LAB 12: 13 sets = the card's 4 + 3 + 3 and 1 more exercise |
| body weight exercises | PASS BY TEST | r858OutboundBodyWeight "pull-ups and dips ...: the same post at 61 kg and at 97 kg"; feedReads | REAL 13 says "Total kg lifted does not count body weight." |
| member with pounds | PASS BY TEST | feedScreens "pounds: Total lb lifted"; feedWords | No picture |
| hide one workout after finishing | PASS BY TEST | feedHide "hide, then share it again"; feedScreens "the finished workout" | REAL 05 has the row with "Hide". No picture of the row after the tap |
| hide one workout later | PASS | REAL 09-menu-hide, 10, 09-menu-share; server lines "kept", KG=0 | Edit after hide: DB "posts edit after keep" |
| the same account on two phones | PASS BY TEST | DB "posts put again", "posts one row", "deletes both sides" |  |
| post older than 90 days | PASS BY TEST | DB "read 90 days" |  |
| feed with posts | PASS | REAL 04, 06, 11, 12; LAB 03, 06b | Newest first by day. "Record" 1, "Records" 2 or more: right |
| empty feed | PASS | LAB 16 |  |
| others share but no post shows yet | PASS BY TEST | feedPart "others share and none of their posts shows yet"; feedScreens | No picture |
| one post only | PASS BY TEST | feedScreens "the cards start at once: no count, no day headings, no end line" | No picture with one post of a gym mate |
| end of the list | PASS | LAB 06b | The list ends with the card of Kabir D. and no words |
| refresh | PASS BY TEST | feedPart "open, close, open inside 5 minutes = one call; a pull = one more" |  |
| no internet | PASS BY TEST | feedPart "no internet: the kept posts stay with the time of the answer" | No picture |
| a post that is gone leaves the phone | PASS BY TEST | feedStore "replaces the kept posts whole" |  |
| slow answer or fault | PASS BY TEST | feedPart "a slow server and no posts"; feedScreens | No picture |
| app closed in the middle | PASS BY TEST | feedOutbox "the app closed in the middle"; feedPart "a like that waits goes" |  |
| like and take back | PASS | REAL 11, server line "likes on the server: 1"; LAB 08 | Taking back: feedPart "7 taps = one call with the final state", DB "likes two" |
| own post | PASS | LAB 07, REAL 06 (no like button); feedScreens "menu: ... the own post can be hidden" | The open menu of an own post has no picture |
| names behind the likes | PASS BY TEST | feedScreens "likers: the names, a tap opens one"; DB "read likes", "read 62 likes" | LAB 03 shows "Liked by Rahul S. and 2 others" |
| the liker is gone | PASS BY TEST | DB "likes liker off", "read block" |  |
| the post is gone at that moment | PASS BY TEST | feedPart "the post is gone at that moment"; DB "likes gone" |  |
| how the poster hears of likes | OPEN | DB "likes hour", "likes note", "likes three"; feedTap | No pop-up of likes has ever come up on a phone. To prove: one like in the test gym before 19:00, then a picture of the notification and of what its tap opens |
| no likes, no pop-up | PASS BY TEST | DB "likes read", "likes switch", "likes all back" |  |
| under 18 | PASS BY TEST | feedPart "under 18 ...: no tab and no call"; DB "deletes under 18"; under18Job "F153" |  |
| account deleted | PASS BY TEST | DB "deletes account"; phoneAccount "F153: the Gym feed leaves the phone only after the server deleted the account" |  |
| new phone | PASS BY TEST | DB "deletes new phone" (2 posts, one each); feedSwitch "a new phone" |  |
| phone erased and never set up again | PASS BY TEST | DB "read 90 days", "deletes new phone" |  |
| old app version | PASS BY TEST | DB "old list", "old list at the save"; feedOldSwitches |  |

## Spec gym-feed-safety (42)

| Scenario | Result | Proof | Note |
|---|---|---|---|
| rude word in a workout name | PASS BY TEST | DB "posts rude names", "words caught" |  |
| rude word in an exercise the member made | PASS BY TEST | DB "posts rude names" |  |
| line about the person | PASS BY TEST | DB "switch rude line"; feedPhoto "a refused bio" | No picture |
| normal words stay | PASS BY TEST | DB "words fine" |  |
| terms before the first post | OPEN TONIGHT | REAL 02, UGYM rel-r551-01 show the line with both links | The papers that the links open must hold the feed's rules. They go live tonight |
| nobody else is asked | OPEN TONIGHT | termsReask "the yes at the share switch ...; nobody else is asked"; What's new draft 0.90.0 | The new date (3 Jan 2027) is on the papers that go live tonight |
| report a post | PASS | REAL 15, 16, server line "reports on the server: 1" | The button names the person: "Block Meera I. too". Live 08:21: 1 report saved |
| report a person | PASS BY TEST | DB "safety person"; feedSafety "a person, from the profile" |  |
| the reported person | PASS BY TEST | DB "safety silent" |  |
| two reports | PASS BY TEST | DB "safety two" |  |
| reported again after "Keep it" | PASS BY TEST | DB "safety kept", "safety after kept" |  |
| same member reports again | PASS BY TEST | DB "safety same again", "safety 11th"; feedSafety |  |
| report without internet | PASS BY TEST | feedSafety "without internet: hidden at once" |  |
| contact | FAIL | REAL 18, LAB 13; `FeedSettings.tsx` | The menus of a gym mate's post and profile have "Write to MettleUp" (feedSafety). "Gym feed settings" and the menu of an own post do not. See finding 1 |
| block | PASS | REAL 17, 19, server line "blocks on the server: 1"; DB "safety block", "read block" | An old open screen: DB, feedSafety |
| silent | PASS BY TEST | DB "safety block silent" |  |
| take a block back | PASS | REAL 19, server line "blocks on the server: 0"; feedSafety "take it back" |  |
| a block stays | PASS BY TEST | DB "safety block stays", "deletes block", "read block by number" |  |
| like, report or block with the id of a stranger | PASS BY TEST | DB "likes strange", "safety stranger", "read unknown person" |  |
| owner opens "Gym feed" in the panel | PASS | see verify-pages.md |  |
| desk | PASS | see verify-pages.md | The spec now says "own gym only", as it is built. Live 2 Jan: the desk saw and answered a report |
| trainer | PASS | see verify-pages.md |  |
| owner of another gym | PASS | see verify-pages.md |  |
| remove a post | PASS | see verify-pages.md; feedScreens "a removed post: which one, who removed it" | The line on the phone is proved by test only |
| put back | PASS | see verify-pages.md |  |
| stop and allow a member | PASS | see verify-pages.md |  |
| a report in the bell | PASS | see verify-pages.md | "Within 60 seconds" was not measured |
| a report about the gym's own team | PASS | see verify-pages.md |  |
| feed off for the gym | PASS | see verify-pages.md; feedPart "a gym that switched it off: no tab" |  |
| gym with nobody sharing | PASS | see verify-pages.md |  |
| owner without internet | PASS | see verify-pages.md |  |
| demo gym and try-out gym | OPEN | verify-pages.md: the demo gym passes | The try-out gym was not looked at, and that page says it shows nobody sharing, while the spec promises made-up members. To prove: open "Gym feed" in a try-out gym, or change the spec |
| report arrives | PASS | see verify-pages.md | Live 2 Jan: the owner saw it in HQ. "Within 60 seconds" was not measured |
| HQ answers the report | PASS | see verify-pages.md |  |
| HQ is told in time | PASS | see verify-pages.md |  |
| many blocks | PASS | see verify-pages.md |  |
| gym decided first | PASS | see verify-pages.md |  |
| report kept | PASS | see verify-pages.md |  |
| direct table read | PASS | see verify-pages.md |  |
| too many calls | PASS BY TEST | DB "read limit", "likes too many", "ranking limit" |  |
| impossible numbers | PASS BY TEST | DB "posts tomorrow", "posts 4th of a day"; feedText "the most that the server takes" |  |
| post for another member | PASS BY TEST | DB "posts other member", "posts keep of a stranger" |  |

## Spec gym-mate-profile (19)

| Scenario | Result | Proof | Note |
|---|---|---|---|
| tap on a name or picture in a post | PASS | REAL 13; feedSafety "a tap on the name in a post" | That Back returns to the same place in the list is not in a picture |
| tap in the list of likes | PASS BY TEST | feedSafety "... and on a name in the likes, opens it" |  |
| tap on the own name | PASS BY TEST | feedSafety "the own name opens the own Profile" |  |
| full profile | PASS | REAL 13, 14; LAB 10, 10b against LAB 09; DB "read profile months", "numbers three times" | Rohan D.: 6,200 + 3,000 = 9,200 in the ranking and 9.2k at the final point; the points add up to 92,200. Empty weeks stand on zero |
| a workout was hidden | PASS BY TEST | DB "numbers hidden"; feedOutbox |  |
| no workouts yet | PASS BY TEST | feedSafety "no workouts yet"; feedScreens | No picture |
| the gym removed the only post | PASS BY TEST | DB "numbers removed", "numbers only post gone" |  |
| what never shows | PASS BY TEST | DB "read what never shows", "ranking what never shows"; feedSafety | The pictures of the profile agree |
| no followers and no Compare | PASS | REAL 13, 14; LAB 10 |  |
| photo missing | PASS | REAL 04, 07, 13, 19 | Initials in the same size in each place |
| photo does not load | PASS BY TEST | feedScreens "a photo that does not load: the initials too" |  |
| photo changed | PASS BY TEST | feedPhoto "feed on: a new photo goes in one call, and so does a new bio" | No picture of the line in "Your profile" with the feed on. REAL 01 is with the feed off and rightly has no line |
| photo switched off | PASS BY TEST | feedPhoto "Show my photo off: the server gets no photo at once"; feedStore |  |
| photo of the gym's desk | PASS BY TEST | DB "read photo"; file 0239 never reads a photo from the gym's list (searched) | There is no test of its own for this |
| name | PASS | REAL 01, 06: the member typed "Priya", the feed says "Priya S." as on the gym's list |  |
| wrong name | PASS | LAB 02b; DB "list name" (Asha R. becomes Asha S.) |  |
| two people with the same short name | FAIL | REAL 07, LAB 04; `FeedFace.tsx` | A tap opens the right one (each has an own number). But all initials have the same grey, so two "Asha R." without a photo look the same. See finding 3 |
| gym mate stopped sharing | PASS BY TEST | feedSafety "stopped sharing, or a number that does not exist: the closed page, never why" | No picture |
| profile without internet | PASS BY TEST | feedSafety "no internet: what the phone has with its time" | No picture |

## Spec gym-tab (80)

| Scenario | Result | Proof | Note |
|---|---|---|---|
| baseline of the parts (today) | PASS | `gymTab.ts` on main (bef9135ac): Shop, My gym, Ranking, and the first one opens | History, read in the code of the old version |
| gym with a shop | PASS | LAB 01, 03; REAL 02 |  |
| gym without a shop | PASS | LAB 20, 20b |  |
| sharing switched off by the gym | PASS BY TEST | gymSections "a gym without a feed"; feedPart "a gym that switched it off" | ROUND rel-night-g-light-5 shows "Shop" and "My gym" without Feed, but there because of sample data |
| first visit after the update | PASS BY TEST | gymSections "the first visit opens Feed, also with the switch off" |  |
| which tab opens for a member who shares | PASS BY TEST | gymSections, the same test |  |
| which tab opens while the switch is off | PASS BY TEST | gymSections, the same test |  |
| a new member | FAIL | Right in ROUND rel-r1023-a-5 (My gym first, dot on Feed). Wrong in ROUND rel-f203-13 | A member who comes in by the sign-in with the phone number gets Feed first ("Verify your gym membership ..."), not My gym. See finding 2 |
| the member's pick | PASS BY TEST | gymSections "the member's tab holds while it is there"; gymPageDrawn |  |
| names fit on a narrow phone | PASS | REAL 02 and LAB 19 (360 wide, text 1.3) |  |
| the page is moved to its end | PASS | LAB 06, 06b; REAL 12; UGYM rel-f79-1 (looked at enlarged) | The page is cut cleanly under the line. The end of Shop has no picture |
| another tab from far down | PASS BY TEST | gymTabsStay "another tab starts at its own top"; gymPageDrawn |  |
| gym without its own logo | PASS | REAL 12, 11 |  |
| baseline of the missing names (before this change) | PASS | The owner's picture of 31 Dec 2026, named in the spec | History. I did not see that picture |
| the row in Feed | PASS | REAL 06, 07; LAB 03, 04 | 6th of 6 and 3rd of 12, the same in the list. Back to the same place: not in a picture |
| both lists | PASS | REAL 07, 08; LAB 04, 04b, 04c | 12,150 / 9,200 / 3,300 / 2,600 / 1,900 / 200: each agrees with the posts that I could read |
| own place under the ten | PASS | LAB 04c | "You: 14th · 4 workouts" under ten rows, 16 people share |
| tap on a row | PASS BY TEST | rankingPage "a tap opens the person, the own row the own Profile" |  |
| nobody else shares yet | PASS | LAB 16 for the row | The page behind it: feedScreens "alone: You are the first" |
| others share but have no number | PASS BY TEST | feedScreens "five share and nobody has a number yet" | No picture |
| no workout in the 30 days | PASS | REAL 04 for the row | The page: rankingPage |
| pounds | PASS BY TEST | rankingPage "pounds: Lb lifted and the numbers in pounds" | No picture |
| old link while the switch is off | PASS | LAB 18 | 23 workouts and 250,490 kg, the same as "You" in LAB 04 and 04b |
| closed for this member | PASS | LAB 17 (no row in Feed); rankingPage "an old link while Feed is closed or switched off" | The old link itself: test only |
| gym without the ranking pack | PASS BY TEST | rankingPage "a gym without the ranking pack"; feedScreens "no row without the ranking pack" |  |
| ranking without internet | PASS BY TEST | rankingPage "no internet: the newest lists of this run with their time" | No picture |
| only people who share | PASS | REAL 07: 6 people share, 6 rows with names, nobody is "A member"; DB "ranking answer" |  |
| a member who does not share asks the server | PASS BY TEST | DB "ranking off", "ranking off keys", "ranking not verified" |  |
| all branches in one ranking | PASS BY TEST | DB block "ranking"; feedScreens (two branches) | No picture |
| blocked, stopped or gone | PASS BY TEST | DB "ranking blocked", "ranking stopped, places close up", "ranking plan over" |  |
| hidden by the owner | PASS BY TEST | DB "ranking hidden by the owner" |  |
| equal workouts | PASS | see verify-pages.md; REAL 07: four people with 1 workout stand 3rd to 6th, more kg first |  |
| equal kg | PASS | see verify-pages.md |  |
| equal in both | PASS | see verify-pages.md |  |
| the own place agrees with the list | PASS | see verify-pages.md; REAL 06, 07; rankingPage "the same place everywhere" |  |
| a workout counts for others at 10:00, 15:00 or 22:00 | PASS BY TEST | DB "times", "ranking with the post", "numbers three times" | The clock was moved in the test. Nobody has watched a real 22:00 in the live gym |
| the own number goes up at once | PASS | REAL 06, 07, 08: "You" 1 and 200 at 12:06, while the server line says that Asha R. sees nobody |  |
| a workout that is kept private | PASS BY TEST | DB "ranking kept private"; REAL server lines KG=200, KG=0, KG=200 |  |
| two workouts wait at the same time | PASS BY TEST | DB "numbers three times" (20, 21, 22), "ranking with the post" |  |
| the first day with the switch on | PASS BY TEST | ranking "base: newest first, without the workouts with a post, those that wait"; DB "numbers from the first minute" | The example 8 then 9 is not a test of its own |
| two friends compare their phones | PASS | REAL 07, LAB 04c |  |
| a post that the gym removed | PASS BY TEST | DB "ranking removed post" |  |
| a person who shares in the old list | PASS BY TEST | DB "old list at the save", "old list with the post" |  |
| nothing of the old ranking is left | PASS BY TEST | oldRankingGone (both tests) | None of the pictures I opened has the old words |
| member who had the old switches on | PASS BY TEST | feedOldSwitches (all) |  |
| old app versions | PASS BY TEST | DB "old list", "old list, own row" | What comes after the 60 days is a change of its own (task 4.7), not built |
| old and new versions in one gym | PASS BY TEST | DB "old list", "ranking answer"; leaderboardSync "the name still goes as false" |  |
| join screens | PASS BY TEST | joinSharing "the join line names the 2 day numbers" | I did not open a picture of this page |
| the owner reads what members see | OPEN | Task 3.7: cloud check 53007247785 green | The new line waits for the release day (task 3.14). To prove: a picture of "Challenges" after that deploy |
| papers | OPEN TONIGHT | termsReask; the files in docs/legal have the date 3 Jan 2027 | Read the live pages after 20:00 |
| people are told | OPEN | What's new draft 0.90.0: one line on Feed with "Open Feed", one on the ranking and the challenge | It happens at the release. To prove: a picture of What's new in the release build, and the panel's news |
| running challenge | PASS | LAB 05; challengeCard "the goal is reached" | The reached state: test only |
| no challenge | PASS | ROUND rel-r1023-a-5: no card and no gap; challengeCard "ended 7 days ago" |  |
| challenge and switch are apart | PASS BY TEST | challengeCard; leaderboardPush (unchanged) |  |
| challenge without internet | PASS BY TEST | challengeCard "no internet: the answer in memory" |  |
| still works: links into the Gym tab | PASS BY TEST | gymSections, gymPageDrawn, alertRoute, feedTap | The sign-in way of finding 2 is no link |
| still works: the monthly challenge | PASS | LAB 05; database tests 0037, 0047 | LAB 05 has sample numbers |
| still works: the other rows of tabs | PASS | ROUND rel-look-dark-04-exercise; REAL 07, 08 |  |
| still works: day totals | PASS BY TEST | leaderboardPush, leaderboardSync |  |
| still works: the old list in old apps | PASS BY TEST | DB8; DB "old list" |  |
| still works: a member whom the owner hid | PASS BY TEST | DB "ranking hidden by the owner", "old list, hidden, feed off, switch off" |  |
| still works: a challenge that counts visits | PASS BY TEST | Database tests 0091, 0223; challengeCard |  |
| still works: the page "What my gym can see" | PASS | UGYM rel-r551-01, rel-r551-02, rel-r1277-02 (no internet); seesAlwaysThere | Without internet the page says "We could not load your gym's settings" and keeps the change |
| still works: the trainer's summary | PASS | UGYM rel-r551-01 and 02: gym mates off, trainers on; mateShare, seesAlwaysThere |  |
| still works: joining a gym | PASS BY TEST | joinSharing "starts empty"; ROUND green; invite runs 53267260270, 53267280189 | After joining, sharing is off: REAL server line "the switch on the server: off" |
| still works: saving a workout | PASS | ROUND rel-r858-b2-finish; REAL 05; feedEvents "a feed that never answers" |  |
| still works: edit and delete without a feed | PASS BY TEST | feedOutbox "no gym, or sample data: nothing" |  |
| still works: leaving and coming back | PASS BY TEST | ug1LeaveWithOrders, c6LeavePending; database tests 0151, 0189; DB "deletes both sides" |  |
| still works: under-18 and account deletion | PASS BY TEST | Database test 0101; under18Job, phoneAccount; DB "deletes under 18", "deletes account" |  |
| still works: the nightly clean-up | PASS BY TEST | DB "tables keep_rules", "deletes no fault"; database test 0136 |  |
| still works: size of a try-out gym | PASS BY TEST | DB "deletes size"; database test 0202 |  |
| still works: other pop-ups | PASS BY TEST | Database test 0205; DB "likes note", "likes told" |  |
| still works: the panel's bell | PASS | see verify-pages.md |  |
| still works: HQ's list | PASS | see verify-pages.md |  |
| still works: the Challenges page | PASS | see verify-pages.md |  |
| still works: the price page | PASS BY TEST | `pricesOneSource`, `plans` tests in the whole run 53102512541 |  |
| still works: the terms page asks once | PASS BY TEST | termsReask; ROUND rel-r1140-03 shows the page |  |
| still works: my own profile photo | PASS BY TEST | feedPhoto "feed off: a new photo and a new bio stay on the phone" |  |
| still works: What's new and its dots | PASS BY TEST | whatsNew, newDots, gymSections; ROUND rel-f198-15 shows the page | "Open Feed" has no picture yet |
| still works: both phones | OPEN IPHONE | iPhone run 53132408526 (1 Jan) is green on fa50a69a3, before the new look of the post | To prove: one iPhone run on the present code, with the pictures read |

## Neighbours (24)

| Neighbour | Result | Proof | Note |
|---|---|---|---|
| Shop | PASS | LAB 01 to 03, REAL 02; ROUND rel-r1023-a-5 | Second tab, bag at the top. I did not open a picture of the Shop's own list |
| My gym | PASS | LAB 05, 06; ROUND rel-r1023-a-5 | Membership first, then Check in, Message your gym, Bring a friend |
| Monthly challenge card | PASS | LAB 05, 20b | "1 of 5 workouts · ends 31 Jan", the bar is at one fifth |
| Settings, "What my gym can see" | PASS | UGYM rel-r551-01, 02; REAL 20 |  |
| Trainer sharing and "Ask about your workout" | PASS | UGYM rel-r551-02, rel-r872-08 |  |
| Finish page after a workout | PASS | REAL 05; ROUND rel-r858-b2-finish; U1405 rel-r1405-line-r1 | The feed's row stands only for a member who shares |
| Own Profile | PASS | LAB 09, 09b; ROUND rel-look-dark-02-profile |  |
| Exercise page (the same tabs) | PASS | ROUND rel-look-dark-04-exercise |  |
| Share as a picture | PASS | UGYM rel-f146-20, rel-f146-22 |  |
| Invite link | PASS | UGYM rel-f79-1 (button); runs 53267260270, 53267280189 green | I did not read the pictures of those two runs |
| Joining a gym | PASS | ROUND rel-f203-13, uat-1a-09-gym-together | But see finding 2. In uat-1a-09 the row has no Feed yet: it comes with the gym's first answer |
| Workout offer of the gym (90 days) | PASS | U1422 u1422-60-1-card | Stands under My gym and is not cut |
| Offline | PASS | UGYM rel-r1277-02; ROUND rel-r1134-22-offline | Feed itself without internet: test only |
| Leave gym, sign out | PASS BY TEST | ug1LeaveWithOrders, c6LeavePending, feedStore | No picture opened |
| Backup and restore | PASS | ROUND rel-r942-03-backup-screen |  |
| Notifications and reminders | PASS | ROUND rel-r1145-02-gym-messages, rel-r951-09-machine-notification | The like pop-up is open, see above |
| Watch sync | PASS | ROUND rel-r723-02-watch-updated; feedEvents (a set from the watch) | The cloud phone has no real watch |
| Gym colours | PASS | LAB 01 to 20 (yellow gym), ROUND rel-look-dark-11-gym-workout-tab | The one red check of the round is a fault of the test (TF-699), as told to me |
| Terms page | PASS | ROUND rel-r1140-03-terms-page-first |  |
| What's new | PASS | ROUND rel-f198-15-whats-new-header-no-year | Shows 0.89.0. The new lines are a draft |
| Under 18 | PASS | MK rel-night-u-dark-1b-under18 | The app closes the way in; nothing of the gym shows |
| Panel: bell, Challenges, demo gym; HQ "Needs you" | PASS | see verify-pages.md |  |
| Price page | PASS BY TEST | `pricesOneSource`, `plans` |  |
| Nightly clean-up, size of a try-out gym | PASS BY TEST | DB "tables keep_rules", "deletes size"; database tests 0136, 0202 |  |

## What the builder decided (2 January 2027, after the check)

| Finding | Decision |
|---|---|
| 1. "Write to MettleUp" | Build the row in "Gym feed settings". The own post does not need it: the spec says so now. It goes in the follow-up after the landing |
| 2. A member who is verified at the sign-in lands in Feed | True: read in `_layout.tsx`, the branch of `takeLandVerified` does not ask for "My gym". No data is wrong. It goes in the same follow-up, with a check in the phone test of that sign-in |
| 3. Colour of initials | The look stays. The spec says so now |
| 4. Papers dated 3 January | Accepted: the day is also in the app, and a change would start all phone tests again |
| 5. Try-out gym | Open: one look at the panel page |
| 6. Words | The spec has the words of the app now |

The follow-up comes right after the landing and before the release. It shares one whole phone round with the repair of TF-699.

## Findings

I found no crash, no wrong number, no leak of private data and no loss of data.

1. **"Write to MettleUp" is missing in two places (sure).** The scenario "contact" promises it in the menu of a post, in the menu of a profile and in the feed's settings. "Gym feed settings" has four rows and not this one (REAL 18, LAB 13), and the menu of an own post does not have it. How bad: small. The round help button is on the same page, and a gym mate's post has the row. Place: `apps/mobile/src/shop/feed/FeedSettings.tsx`; `FeedPostMenu.tsx`. The design (D2.4) never had the row there, so the spec and the design disagree. Advice: add one row to the settings; for the own post, change the spec.
2. **A member who signs in with the phone number lands in Feed, not in My gym (the picture is sure, the cause is my reading of the code).** After the start, the first tap on "Gym" opens Feed with "Verify your gym membership to see your gym mates" (ROUND rel-f203-13). The spec says that a new member gets My gym with the plan first and a dot on Feed. How bad: small to medium. A new member meets Feed before the own plan. In this test build the number is not really verified; a real member who signs in this way may see the share switch there instead of the closed page (suspected). Place: `apps/mobile/src/app/_layout.tsx`, near line 727: `requestGymSection('gym')` is called only when the way in left a landing mark, and the sign-in "straight in" leaves none. The same may be true for "welcome back" and a restore (suspected). Advice: ask for My gym there too, and let that phone test read which tab is open.
3. **Two gym mates with the same short name look the same without photos (sure).** The spec promises an own colour for the initials. All initials have the same grey (REAL 07, LAB 04). A tap opens the right person. How bad: small. Place: `apps/mobile/src/shop/feed/FeedFace.tsx`. The owner approved this look, so the advice is to change the spec, not the look.
4. **The papers have the date 3 January 2027, and they go live on 2 January in the evening (sure, small).** A visitor reads a date of tomorrow for some hours. Advice: go live after midnight, or accept it.
5. **The try-out gym in the panel (suspected).** The spec promises made-up members there, verify-pages.md says that the page shows nobody sharing. Advice: look at it one time, or change the spec.
6. **Small differences of words (sure, no harm).** The spec says "Ask the desk to add me", the app says "Ask the front desk". The spec calls the switch "Likes in the Gym feed", the app calls it "Tell me about likes". Advice: put the words of the app into the spec before it is archived.

**Not seen by anybody yet:** the closed pages except "verify" and "not on the list"; Feed, profile and ranking without internet; pounds; two branches; the list of likers; the row after "Hide" on the finished workout; the pop-up of likes. Tests prove what they do, not how they look.

## Counts

| Result | Scenarios | Neighbours |
|---|---|---|
| PASS | 77 | 21 |
| PASS BY TEST | 127 | 3 |
| OPEN TONIGHT | 3 | 0 |
| OPEN IPHONE | 1 | 0 |
| OPEN | 4 | 0 |
| FAIL | 3 | 0 |
| All | 215 | 24 |

26 of the PASS scenarios are taken over from verify-pages.md.

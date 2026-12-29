# Verify: checkin-by-location

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026, 00:21 IST, built nothing

Part judged: the member app (specs/check-in-by-location, 51 scenarios) and the two rows of specs/gym-spot that need the app. The other gym-spot rows are the panel's: see openspec/changes/checkin-by-location/verify-panel.md ("not mine" here; no live read was made).

- P = run 52257377846, part u1208d, picture number. Pictures 01 to 13 were all opened. In these pictures the gym's spot, the server's answer and some phone settings are made up by the test build. The app code after that run differs only in the credits list and one catalog file.
- U = run 52273798018, job "mobile" (818 files passed). File names are in apps/mobile/test/shop unless a path is given. Run = nearCheckInRun, Rule = nearCheckIn, Sheet = drawnNearSheet, Offer = drawnNearOffer, Tab = nearGymTab (all .test.ts). The tests were read.
- iPhone: the three named iPhone runs hold no picture of check-in by location. iPhone is proven by the drawn tests only.
- Nobody has seen the phone's own location question in a picture, and no test used a real phone in a real gym.

| Scenario | Grade | Proof |
|---|---|---|
| the first workout after the gym set its spot | PARTLY | P 01: the sheet over the running clock, only "Continue", no x. U Sheet "2 seconds after the start..." (Android and iPhone) and "Continue: the sheet slides away first, then the phone asks". Not shown: the phone's real question, and the workout after yes or no; no iPhone picture |
| the app asks the gym for its spot | PASS | U Run "5 app starts and 2 workouts in 12 hours = one read", "12 hours later", "a new gym is asked at once", "no spot was said before the gym knew the member", "a failed read is tried again", "the clock was set back" |
| the member says no | PASS | P 08 (offer with both buttons). U Run "the phone says no: it is kept, nothing looks"; Rule "the first workout...: the sheet, once" |
| another pop-up is open | PASS | U Sheet "%s at 2 seconds: not in this workout... at the next start it comes" (4 pop-ups), "a question of the app comes while it is open"; components/ui/sheetClock "every sheet of the app is counted" |
| the phone asks about notifications first | PASS | U Sheet "the phone's question about notifications", "that question stays for more than 60 seconds"; nearLine "never in the middle of a workout" |
| allowed for one time only | PASS | U Rule "a yes for one time, over: the sheet comes one more time, then never"; Sheet "a yes for one time only"; Offer "refused" |
| nobody to ask | PARTLY | U Run "no gym, nobody signed in, under 18, sample data"; Tab "everybody else has Check in"; Rule "no look", "nobody to ask", "no offer"; P 13. Server (pass member, not verified, paused, second branch): SQL test 0208 rows 3 and 4. Not shown: waiting for the gym's yes, by name |
| another person signs in on this phone | PASS | U Run "saved with another account signed in", "the person of the gym link signs in", "a waiting visit of the first person"; Tab "another person is signed in" |
| still works: a workout starts at once | PARTLY | P 01: the clock runs under the sheet. Not measured: the start is as fast as before, for a routine, a repeat and a quick workout |
| still works: every sheet opens and closes as before | PASS | U Sheet "the exercise list or the keyboard: it waits"; components/ui/sheetClock "is off when nobody asks for it, so every other sheet closes as before"; whole round 52311252438 green |
| at the gym | PASS | P 03 (saving), P 04 (checked in). U Run "nothing is sent before the save; the save sends the time of the look", "the save call gives nothing back". The visit at a live gym: not mine |
| a workout that is not saved | PASS | U Run "no save = nothing is sent; a new workout after a discard does not use the old look". With no ticked set there is no save, so no call |
| the member leaves before the save | PASS | U Run "nothing is sent before the save..." (look at minute 0, save at minute 50, no new look) and "midnight" (30 minutes) |
| a second look | PASS | U Run "a second look after 10 minutes, never a third", "one look that cannot tell is kept" |
| a second workout on the same day | PASS | U Run "a second workout on the same day: no look, no visit", "a QR scan first = no look and no line"; Rule "already in: checked in" |
| at home | PASS | U Run "no save = nothing is sent..." (3 km), "a look that still runs at the save says nothing", "far on 3 days at most". The words: P 12 (same sentence) |
| the app goes behind another app during a look | PASS | U Run "a look that the app leaves does not count; it looks again when it is back" |
| no internet in the gym | PASS | P 06. U Run "offline then online", "%i hours after the look" (48 yes, 49 no), "two waiting days: both sent" |
| the dates arrive before the visit | PASS | U offerActions "the same dates again on the same day", "a workout on the last day of the window still goes"; Run "nothing is sent before the save..." (dates sent once more). The count at the live gym: not mine |
| midnight | PASS | U Run "midnight: the visit is of the day of the look, and the new day is free" |
| the app was killed | PASS | U Run, group "the app was killed" (4 tests) |
| a past workout or an edit | PASS | U Run "a past workout or an edit: no look"; Rule "no look: a past workout or an edit", "no sheet with no workout, in a past workout or an edit" |
| plan ended | PASS | P 05. U Rule "a new visit...", nearLine "plan ended"; Run "a visit that is sent later, with no page" |
| two people on one number | PASS | Server SQL test 0208: "4 son" = NOT_SURE, then "4 the son", "4 not the father" (database job of run 52273798018 green); U Run "a refusal... drop the visit, with no words" |
| an offer that counts only the desk | PASS | U Offer "an offer that counts only the desk: no Scan QR"; nearLine "its line stands under every line"; Rule "the desk-only line". No picture |
| still works: saving a workout | PASS | P 04, 06, 08, 11: saved with location on, no internet, refused and off. U Run "the save call gives nothing back", "a send that throws", "a store that breaks" |
| still works: records of a saved workout | PARTLY | The visit is sent after the save and changes no workout. No test or picture has a new best together with a visit |
| still works: streaks | PARTLY | No test or picture shows the weeks in a row together with a visit |
| still works: the watch | PARTLY | No test or picture shows the watch hearing "saved" together with a visit |
| the server says no | PASS | U Rule "what each server answer does"; Run "the server says %s: the spot goes", "the same with no internet for the read", "a refusal and a paused gym"; Tab "the gym turns it on, or off" |
| still works: the new record line | PARTLY | U Run "nothing is sent before the save..." (no line during the workout). No test or picture of a record in a workout with location on |
| still works: the gym reminders | PASS | U gymReminders "a visit by location asks the gym again, as a QR scan does"; Run "nothing is sent before the save..." (called once) |
| a gym with check-in by location | PASS | P 02 (no "Check in", no empty place). U Tab "no Check in: %s" (4 states); Run "no internet at the start" |
| the row never comes and goes | PASS | U Tab, group "the row never comes and goes" (3 tests); Run "does the Gym tab know what to show" (4 tests) |
| still works: "Check in" opens the scanner | PARTLY | P 13: the row is there; U Tab "everybody else has Check in". The tap that opens the scanner was not seen in the pictures of this change |
| cannot tell | PASS | P 07. U Run "the phone could not tell", "once a day"; Offer "Scan QR opens the scanner" |
| the member said no | PASS | P 08. U Run "the phone says no", "once a day" |
| the member said no, and the gym has a challenge that counts visits | PASS | U Offer "%s: the challenge, the offer, and neither"; Rule "why to check in by hand". No picture |
| allow location from the summary page | PARTLY | P 09 (new words in the same card). U Run "Allow location: %s" (6 cases), "the next workout looks". Not shown: the phone's real question and its settings page |
| not asked yet | PASS | P 12. U Run "the sheet did not come yet" |
| after the scan | PARTLY | U Run "a scan, a new workout and a new gym take it away"; Offer "after the scan the card goes"; server: verify-panel rows 1 and 23. Not walked: a scan from the summary page and back |
| a pretended location | PASS | U Rule "a pretended place counts only in a test build" (= cannot tell); its words: P 07 |
| only a rough location | PASS | P 10. U Run "location off, a rough one, or no permission = no look"; Offer "rough", "Open settings" |
| the member changed the phone's settings | PASS | U Rule "a yes that was seen on a later day too"; Run "a yes that is seen on a later day...", "the settings are read again at the save", "the app comes back"; P 11 |
| what is sent | PASS | U nearCheckInApi "the call holds exactly the key, the code and the minutes"; nearNoPosition "the call to the server names..." |
| what is kept | PASS | U Run "no kept value and no log line holds the place of the phone"; nearNoPosition (all files, with bad samples) |
| never in the background | PASS | U Rule "no look: the app is not in front"; test/lib/r1208LocationBasics "never in the background". Built app: run 52311252438, job build: the permission list has no background location |
| stopped by the member | PASS | U Run "location off, a rough one, or no permission = no look", "the settings are read again at the save"; P 08 (the workout is saved) |
| still works: nothing of the old gym stays | PASS | U nearForget (9 tests); Run, group "forgetNearCheckIn" |
| still works: the notice in English and Hindi | PASS | Run 52273798018, panel job: apps/dashboard/test/crm/legalPages.test.ts "R-1208 the privacy page". The live page: not mine |
| still works: no new permission but location | PASS | Run 52311252438, job build: "PASS: 43 permissions, same as approved-permissions.txt"; the list has approximate and precise location, and r1208LocationBasics refuses a background one |
| (gym-spot) still works: the QR check-in, app side | PARTLY | U checkIn.test.ts, unchanged answers and words. The scan page with a gym that has a spot: no picture |
| (gym-spot) a visit by location, app side | PARTLY | U Run "nothing is sent before the save..."; P 04. "On the Visits page within 60 seconds" was never timed with the real app and the real panel (verify-panel says APP PART) |

Count of the 51 app scenarios: 41 PASS, 10 PARTLY, 0 OPEN. The two gym-spot rows: 2 PARTLY.

## Screen finds
| Screen | What | Picture | Bad: high/middle/small |
|---|---|---|---|
| Workout complete | An empty strip at the bottom of the orange card under "Saving your gym visit..." and "You're checked in at QA Test Gym." (place kept for the longest sentence, on purpose) | u1208d-03, u1208d-04 | small |
| Workout complete | "Your visit at QA Test Gym is saved when the internet is back." can be read as "saved already"; "will be saved" is clearer | u1208d-06 | small |
| Gym tab | "Scan the gym's check-in QR at the desk to mark today's visit": the summary page says "Scan the QR to check in", so the app uses two wordings for one act | u1208d-13, u1208d-12 | small |

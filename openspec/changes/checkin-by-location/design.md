# Design: check-in by location, first part

App paths are under apps/mobile/src, panel paths under apps/dashboard/src/crm, database files under supabase/migrations, when no folder is named.

## Google's new rule for exact location (read this first)
From 27 January 2027 every app that asks for exact location on Android must file a form in Play Console. It has to say why "about here" (3 square kilometres or more) or Google's own location button (one tap by the user) is not enough. For apps that target Android 17 the button is required when exact location is needed only for a moment. Our app targets Android 16 (level 36) today.
- Our look comes by itself at the start of a workout. Google's pages allow "area specific actions", but they say nothing about a gym visit. **Google may refuse it.** Nobody can know before the form is filed.
- We build now (his order of 25 Dec). Task 4.6 files the form with the text of "Store forms" before the app is sent.
- **When Google refuses:** the automatic look goes out on Android. The member taps a button "I'm at the gym" on the workout screen, and the phone looks then. The database, the panel and most of the app stay as planned. It then needs one tap, so his yes is asked again.
- The iPhone has no such rule.

## How it works today (read in the code, origin/main ef4910616, 24 Dec 2026)
- The poster QR opens the app (shop/CheckInScreen.tsx), or the member taps "Check in" in the Gym tab (shop/ShopScreen.tsx:357, opens /scan). Both call `member_check_in(p_key, p_code, p_phone)`: 10 tries a minute, one visit a day with the id `<person>:<day>` and `source: 'app'`, and `planOk` in the answer. A second try on the same day answers `alreadyIn`.
- Its live text is 0048_security_fixes.sql:61 plus two changes by 0104:87-101. **This plan does not change it.**
- Free days come from two places. The workout offer counts a day when the desk or, by the owner's setting, the QR checked the member in (0025_workout_offer.sql:614-620). A challenge that counts visits gives free days as its prize (0091_challenge_checkins.sql, 0105:110 `_challenge_checkin_days`). An offer can give the days by itself (`auto_give`): `member_offer_days` and `member_offers` call `_offer_give(..., p_auto true, p_owner false)` and stay quiet when it raises an exception; the desk then sees "Ready for reward".
- A workout is saved in one place only: `finish()` in tracker/store/activeWorkoutStore.ts, called by `onFinish` in app/session/active.tsx. It gives back the id, or null when nothing was saved. An edit and a past workout never come through it.
- A member "counts" only with a proof or a person that the desk has named (0121_number_is_not_identity.sql:193-197).
- The app has no location part today (no package, no permission). expo is 56. The iPhone project is made in the cloud on each run; the Android project is in git.

**Traps**
1. The panel forbids location in the browser: `geolocation=()` in apps/dashboard/public/_headers:7. Without a change "Use this spot" always fails.
2. A desk undo empties the record, so an undone record cannot say how it was made (D3).
3. Only one visit a day is kept. A visit by location would close the door for a later desk check-in, also for a desk with no internet; an offer that counts only the desk would lose that day (D4).
4. "Only this time" on Android: after it ends, the package reports "may not ask again", although the phone would ask. So the app never trusts that answer before it has asked (D7).
5. After a sign-out the gym link stays on the phone. The next person to sign in would send visits for the first one (D6).
6. The test phones pretend their location, and the app refuses a pretended location (D10).

## Decisions
**D1. The phone compares; the server gets no position.** The server cannot test a position that the phone invents, so sending it adds no safety and creates data that we must protect. The phone sends the gym's code and "how many minutes ago" it was at the gym, and only after the workout is saved. Minutes and not a clock time, because a phone's clock can be wrong.

**D2. Database: one new file, the next free number at build time.** It can be run twice.
- Table `public.gym_checkin_spots`: `gym_id` uuid primary key, references gyms on delete cascade; `lat` double precision not null, 6 to 38; `lng` double precision not null, 68 to 98; `how` text not null, 'here' or 'paste'; `accuracy_m` int, 0 to 50 when `how` is 'here', null when it is 'paste' (one table check holds both); `is_on` boolean not null default true; `saved_at` timestamptz not null default now(). Row security on, no policy, all rights revoked.
- `_checkin_spot_live(p_gym)`, private: the row, only when it is on, the gym is not paused (`status` 'suspended') and the gym has one branch (`_branch_ids(p_gym)` holds one id).
- `_near_person(p_m gym_members)`, private: the person on the gym's list, or nothing when: there is no kept check-in number; there is no proof and no named person (`phone_checked_at` and `roster_id` both null, the rule of 0121); `_member_roster_pick` finds nobody; the number is shared and the person is not known (the test of 0104); or `_pass_company(data)` is not null (a pass member).
- `owner_checkin_spot(p_key)` -> `{spot: null | {lat, lng, on, savedAt}, branches: true | false}`. It uses `_owner_only_gym`, so a front desk key gets OWNER_ONLY.
- `owner_save_checkin_spot(p_key, p_lat, p_lng, p_accuracy_m, p_how)` -> the same answer; switches it on. Refusals: BRANCHES (more than one branch), BAD_SPOT (not a number, or outside 6 to 38 and 68 to 98), NOT_EXACT (`p_how` = 'here' and the accuracy is missing or over 50).
- `owner_set_checkin_spot_on(p_key, p_on)` -> the same answer. NO_SPOT when there is none.
- `member_checkin_spots(p_key)` -> `{spots: []}` or `{spots: [{code, gymName, lat, lng}]}`: the member's own gym, only when `_checkin_spot_live` and `_near_person` both answer. It is a list so that branches can come later with no new app.
- `member_check_in_near(p_key, p_code, p_minutes_ago)`, a function of its own: the same lock and the same 10 tries a minute as the QR; then TOO_OLD (null, under 0 or over 2880), OTHER_GYM (not the member's own gym), SPOT_OFF (`_checkin_spot_live` is empty), NOT_SURE (`_near_person` is empty). Then the gym's row lock, and: a visit of that day is there -> `alreadyIn`; D3; else it writes `{id, gymId, memberId, visitedOn, checkedInAt, source: 'app', how: 'near'}` with the id `<person>:near:<day>` and answers `{ok, alreadyIn, gymName, day, planOk}`. Day and time are now() minus the minutes.
- `_near_only_days(p_offer, p_roster)`, private: how many rows of `offer_days` of this person have a visit record `<person>:near:<day>` of that gym (undone or not) and no other visit that is not undone, for that day. A record whose `how` is gone (D4) is another visit.
- `_offer_give`: the text of 0025 with one new line after the TAKEN_BACK line: when `p_auto` is true and `p_owner` is not, and `_near_only_days` is over 0, `raise exception 'BY_LOCATION'`. Both callers are quiet then, as with NO_PLAN, and the desk sees "Ready for reward".
- `owner_offers`: the text of 0025 plus `byLocation` (number, `_near_only_days`) for each member of an offer.
- **Challenges that count visits are not live today** (0091 is not live, docs/release/live-db.json). This change touches nothing of them. When 0091 goes live one day, a visit by location counts there by itself, like a QR visit. Before that step its own change must show the number by location beside each winner, keep that number when the winners are fixed, leave such winners out of "Give all", and fix the winners some days after the end, because a visit can come up to 48 hours late.
- `member_check_in`, `member_offer_days`, `member_offers` and `_challenge_checkin_days` do not change: a visit by location has `source` 'app', so it counts wherever a QR visit counts, and an offer with `count_app_checkins` false leaves it out.
- Before the live step: the md5 of the live text of `_offer_give` and `owner_offers` must be the md5 of the text that the tests built.
- Rights: the two member functions as `member_check_in`; the three owner functions as the other owner functions; the four new private ones for nobody; `_offer_give` and `owner_offers` keep theirs.

**D3. An undone visit by location stays undone.** When a deleted record with the id `<person>:near:<day>` is there, a location call writes nothing and answers `alreadyIn`. The desk and the QR use other ids and still work on that day. The id ends with the date, so the 13-month clean-up of 0111 finds it.

**D4. The desk takes over a visit by location.** The record stays one; only `how` goes away.
- QR scan: nothing changes. The answer is `alreadyIn`, and the visit stays "Location"; it counts the same. Most scans come at the door, before the save, so the visit is a QR visit already.
- Desk: "Check in" stays usable for a member whose only visit of that day came by location (Visits page and the member's page). A tap sets `source` to 'desk' and removes `how`. The time stays the first one.
- Desk with no internet: data/outbox.ts sends nothing today when the server has any visit of that day (line 609), and hides its own on the screen (line 437). When the server's visit has `how` 'near', it now sends and shows that record with the desk's source and without `how`.
- Entry machine: nothing changes. It writes first, because the member passes the door before the save. When its message comes late, the visit stays "Location"; the desk's "Check in" repairs that day.
- Known limit: the small line "desk 5 · app 7" of an offer is written once and does not change when the desk takes a day over; the number by location does.
- An offer where only the desk counts: the desk's "Check in" after a visit by location makes the day count, because it is a desk visit then.

**D5. Near, far, cannot tell.** `distance` = metres between the phone and the spot; `error` = the phone's own error in metres.
| Answer | Rule | Example |
|---|---|---|
| Near | `error` is 200 or less, and `distance` minus the smaller of `error` and 100 is 150 or less | 140 m with 10 m error; 240 m with 100 m error |
| Far | not near, and `distance` minus the full `error` is over 150 | 3 km with 500 m error |
| Cannot tell | everything else, no position in 12 seconds, or a pretended one | 300 m with 160 m error |

So the limit is 150 m, up to 250 m when the phone is unsure. The saved spot itself may be 50 m off, so the real limit can reach about 300 m.

**D6. When the app looks.** All of these must be true:
- The gym's spot is in `near_spots`; the member said Continue for this gym; the switch is on; `profileUnder18()` and `isDemoData()` are false.
- An account is signed in, and it is the one in `near_owner`. That note holds the member id of the gym link and the account that was signed in when the app first saw this link. A new join has a new member id, so it gets its own owner. So a second person on this phone never sends a visit for the first one. Known limit: when a second person is already signed in on the day this app version is installed, the app takes that person for the owner.
- The phone's permission is granted **and exact**. With a rough one there is no look and no line, only the row.
- `hasServicesEnabledAsync()` is true. Off = no look and no line, only the row.
- `AppState.currentState` is 'active'; a workout is active (`useActiveWorkout`), `isCorrecting(state)` is false, and `startedAt` is less than 3 hours ago.
- This workout has no "near" look yet, this start has fewer than 2 finished looks, and no visit by location was sent and no `alreadyIn` came for the India day of this look.

How it goes:
- **The spot is read at most once in 12 hours.** A good answer stays valid for 12 hours, also the answer "this gym has no spot". In that time nothing asks the gym, not a workout start and not `checkGymNow`. After it, the next of the two asks (at a workout start for at most 4 seconds, else the kept copy). A read that failed is not an answer, so the next one asks again. A clock that was set back makes the answer old.
- **Read at once:** after a join, a leave or a switch of gym; when the person of the gym link signs in; and when the gym knows the member for the first time (verified, or added by the desk) and had said "no spot" before. So a member who has just joined or verified gets the sheet at the next workout start. A spot that the owner saves, moves or turns off reaches a phone with a valid answer within 12 hours; a visit after "off" is refused by the server at once.
- First look: at once. Second look: only after "far" or "cannot tell", 10 minutes or more after the first one, at the first moment when the app is in front.
- A look: `getLastKnownPositionAsync({maxAge: 30000, requiredAccuracy: 50})`; when that is not "near", `getCurrentPositionAsync({accuracy: High, mayShowUserSettingsDialog: false})` with our own limit of 12 seconds (the package has none). The `false` stops Android's own "turn on location" box.
- **A "near" look is only kept** (`near_try`: the start time of the workout, the number of looks, the time of the "near" look). Nothing is sent and nothing is shown, except the row in the Gym tab.
- **The save makes the visit.** `onFinish` in app/session/active.tsx calls `nearWorkoutSaved(before.startedAt)` directly after `finish()` gave an id, without waiting for it (after `finish()` the store's own start time is empty). When `near_try` belongs to that start and holds a "near" time, that time goes into the waiting visits and is sent at once (D9). The account check of `near_owner` runs again here. The save never waits for location or internet.
- A workout that is discarded, or never saved, gives no visit: the next start writes over `near_try`. **First it looks back:** at app start, and before `near_try` is written over, the app reads if a workout with exactly this start time was saved (tracker sessions, `started_at`); when it was, the visit is made now. So an app that was killed between the save and the send loses nothing. An edit, a past workout and an import never call this.
- When a look still runs at the save, the app waits for it (12 seconds at most) and then decides. When the app leaves the front in that time, that look is over and gives no visit; there is no look after the save.
- A QR scan on this phone that worked (`checkInAtGym`, shop/gymActions.ts:249, new or `alreadyIn`) marks the India day as done: no look, no line. A desk check-in is not known to the phone.
- **Only a finished look counts.** When the app leaves the front during a look, the answer is thrown away and the app looks again when it is back in front.
- The start time of the workout is the name of a try and is kept beside the number of looks. So an app that was killed goes on correctly. A workout cannot be started on the watch, so there is no watch part.

**D7. The question.** Our sheet first, then the phone's own question. It comes 2 seconds after the workout is on the screen; the workout and its clock run on.
- iPhone: one button, "Continue"; no × and no close by a tap beside the sheet, because Apple wants a page before its question to lead only to that question. The member can say no in the phone's question.
- Android: "Continue" and "Not now". The ×, the back key and a tap beside the sheet all mean "Not now".
- The sheet is for one gym. At a new gym it comes again; when the phone already allows location, "Continue" is enough and no phone question comes.
- After "Not now" or a no, the sheet never comes by itself again. The row stays.
- **"Only this time" / "Allow once":** when the phone had said yes, says no now, and never said yes on a later India day than the answer, it was for one time. Then the row says it, and the sheet comes one more time by itself at the next workout start. After that only the row. When the phone had said yes on a later day too, the member changed the settings: no sheet, only the row.
- "Set up" in the row opens the same sheet and then always asks the phone. Only when the phone still says no after that, the row changes to "Open settings".
- **Nothing may lie under or over the sheet.** It opens only when `frontScreen()` is the workout screen, `AppState` is 'active' (this also covers the phone's own questions), the keyboard is closed, `sheetOpenNow()` is false, `useConfirmStore` has no request, `useVerifyPrompt` has no gym, and `useGymTheme` has no opening. When one of them is not true, it tries again each second for 60 seconds, then waits for the next workout start.
- `sheetOpenNow()` is a count in components/ui/sheetClock.ts that never goes under 0. One hook, `useCountsAsSheet(visible)`, counts up and down and notes the closing time. Sheet.tsx and DoneSheet.tsx use it **in place of** their own calls of `noteSheetClosed()`; the 7 other parts with their own Modal on the workout screen use it too.

**D8. What the member sees**
| When | Result | Seen |
|---|---|---|
| During the workout | At the gym | Nothing in the workout. The row: "You're at {gym}. Your visit is saved when you save this workout." |
| During the workout | Far | Nothing in the workout. The row says it, with "Scan QR" |
| After the last look | Cannot tell both times, or once "cannot tell" and once "far" | In the workout: "We could not find your location. At the gym? Scan the QR to check in.", button "Scan QR" and a close cross. It stays until closed or until the workout ends. **At most once a day** |
| Summary page, after the save | A "near" look is kept, or a look still runs | At once "Saving your gym visit…", then one of the lines below, at the same place, so nothing jumps |
| | Saved | "You're checked in at Iron Temple." |
| | Plan ended | "Your visit is saved. Your gym membership is not active today. Please see the desk." |
| | Already in today, or the running look was not "near" | The line goes away in place (its height stays) |
| | The look was on an earlier India day | "Your visit on {day} is saved." |
| | No internet, no answer in 15 seconds, TOO_MANY or an unknown error | "Your visit at Iron Temple is saved when the internet is back." |
| | A refusal of D9 | The line goes away in place |
| | No "near" look | No line at all |

A visit that is sent later says nothing by itself. Only "plan ended" then stands in the row of the Gym tab until the next visit: "Your visit is saved. Your gym membership is not active today. Please see the desk." The page shows the line only when `data.session.startedAt` is the start time of the kept look.

The line on the summary page is one row of small text with the check mark icon, in app/session/finish.tsx directly under the answer line of the hero card (`finishAnswer`, line 386). Test id `near-saved-line`. Opening an old workout never shows it.

**The desk-only line** comes from one pure function, `deskOnlyLine(offer, consent, today)`: "For your workout offer, check in at the desk." It shows under the row and under the line of the summary page, only when the member's own offer runs (`mayShareDates(consent, keptOffer, memberId)` is true, today is not after `windowEndsOn`) and `countAppCheckins` is false. The sentences of the offer card stay as they are.

Place of the "could not find" line: in app/session/active.tsx directly before `<RecordToast />` (line 1108), in the same spot on the screen. A new record and the "+2.5 kg" line (`lastTime` in `useWorkoutUi`) always win: while one of them shows, this line waits. It is drawn on the workout screen only; when the member is somewhere else for 2 minutes, it is dropped.

**D9. What each server answer does.** "The day" is always the India day of the look, not of the answer. Known limit: a workout that starts at 11:55 pm with its "near" look after midnight belongs to the first day and its visit to the second, so an offer does not count it.
| Answer | The app does |
|---|---|
| ok, new | The line of D8 on the summary page; the day is done; **the offer dates go again**: wait for a running `syncOfferDates` (shop/offerActions.ts:182), remove `OFFER_SENT_KEY`, then call it once more, because the save sends the dates before the visit is on the server and the server drops a day without a visit; `syncGymRemindersQuietly()`, as after a QR scan |
| ok, `alreadyIn` | Says nothing; the day is done |
| TOO_MANY | Keeps the visit, sends it again after 60 seconds while in front, and at each next time in front |
| No internet, a timeout, an unknown error | The same; the line "when the internet is back" shows for no internet and for a timeout |
| BAD_KEY | `gymLetGo(key)` (shop/gymActions.ts:125) with the key that was **sent**, never the key of now; `beginGymJob` (shop/gymJob.ts:24) before every write, so a late answer never touches a new gym |
| SPOT_OFF, NOT_SURE, OTHER_GYM, TOO_OLD, SUSPENDED (a paused gym) | Says nothing, drops the visit, the day is done |
| The function is not there yet | No feature until the next time the app asks the gym |

A waiting visit holds the gym's code and the time of the "near" look, for 48 hours. There is one place for each day, so at most three; the oldest is sent first. When a visit of that day waits already, the first time stays. The minutes are counted when it is sent. It is sent when the app comes to the front, when the internet is back, and when the app asks the gym.

**D10. A pretended location** is noticed on Android only (`mocked`); the package has no such answer on an iPhone. `mocked === true` = "cannot tell", with no accusing words. Builds where `isQaPlanBuild()` is true accept it; no other build does. In such builds only, `mettleup://qa-plan` also takes `near=here` or `near=<lat>,<lng>` (sets the spot), `nearanswer=ok|already|planended|offline|off` (a made-up server answer), `nearwait=<seconds>` (the wait before the second look), and the row shows one more line: "Test build: 84 m away, error 23 m, near".

**D11. No background.** Android: ACCESS_BACKGROUND_LOCATION, FOREGROUND_SERVICE_LOCATION and the package's LocationTaskService come out of the merged manifest (`tools:node="remove"`; FOREGROUND_SERVICE is out already). iPhone: only the when-in-use text, no background mode. When Apple's upload answers ITMS-90683 for the "always" text, that key gets the same when-in-use sentence; it is never shown, because the app never asks for "always".

**D12. Panel spot.** The browser gives the spot (`enableHighAccuracy: true, timeout: 20000, maximumAge: 0`). An error over 50 m is not saved: a desk computer often knows only the area. Paste takes two numbers with a comma or a space, in or out of round brackets; any link gets the "Link" words. Before saving, both ways ask "Is this {gym}?" with the map link. When the spot is on, the card counts the visits with `how` 'near' of 7 days, so a wrong spot shows as 0. The panel part goes live some days before the app; the card says that members need the newest app.
- **No location from the browser:** the "Blocked" words come only for a "no" (error code 1) and for a browser that cannot give a location at all. Codes 2 (not available) and 3 (too slow) are about the device and get the "Not exact" words, which also name the paste.
- **"We could not load this" needs a mark.** The first good answer sets a small mark on this device (localStorage `mettleup.checkinSpot.seen.v1`, one for all gyms); a server without the calls takes it away. With no mark, a failed first read keeps the card hidden, because the device cannot know if the server has the calls.
- **Read again after a lost answer.** When a save, "Turn on" or "Turn off" fails with no clear refusal (BRANCHES, NOT_EXACT, BAD_SPOT, SUSPENDED), the card reads the spot once more, with its buttons locked. The server has what was asked (the spot is on and both numbers are equal within 0.000001; or on / off as asked): the card shows it as done, with no error. If not: the card shows the server's answer, when there is one, with the "Failed" words.

**D13. Tags.** `visitSourceTag` gets the whole visit: `how: 'near'` = "Location", title "Checked in by location with the MettleUp app". The gym's Excel file writes "location" in the column "How". (The workout code left the panel on 26 Dec 2026, R-1321, so nothing is needed there.) branches/VisitorsCard.tsx stays as it is, because a gym with branches has no visits by location in this part.

**D14. Gyms with more than one branch are left out of this part.** Two branches can lie 200 m apart: a member of one who trains at the other would get a visit at the wrong branch, and the other branch's desk would only read "already in" (0031_branches.sql:493-499). For such an owner the card shows one sentence, the server refuses a spot, and members see nothing new. When an owner opens a second branch later, the spot stops by itself. On that one day a visit by location can still be there; the desk of that gym takes it over as in D4.

## Words (exact; written by hand, Google AI has no credit left, so a fresh reader reads them before the build)
**Panel card**
- Title: "Check-in by location"
- No spot: "Set the spot of {gym} once. After that, a member who allows location, works out at your gym and saves the workout in MettleUp is checked in automatically. They do not need to tap anything."
- Under it, always (Aakash, 27 Dec 2026, question 34: no check-in option in the Gym tab): "When this is on, the Gym tab of the newest member app has no check-in button. If a member does not allow location, or the app cannot find them at your gym, the app offers to scan the QR poster after the workout. A member who does not save a workout can scan the QR poster with the phone’s camera, or check in at the front desk."
- Under that, always: "Members need the newest MettleUp app. A new or changed spot reaches their phones within 12 hours. These visits also count for a workout offer, and you see how many came by location."
- Buttons: "Use this spot" (while it reads: "Finding this spot…"); "Paste it from Google Maps"
- Under the button: "Stand inside your gym with your phone, then tap “Use this spot”."
- Paste box: label "Spot from Google Maps", hint "In Google Maps, hold your finger on your gym. Copy the two numbers and paste them here.", button "Next"
- Before saving: "Is this {gym}?" Line "Open the map. If the pin is on your gym, tap “Yes, save”." Link "See the spot on Google Maps"; buttons "Yes, save", "No, go back"
- Set: "Members check in by location at {gym}. Saved on {day}. Visits by location in 7 days: {n}." Link "See the spot on Google Maps"; buttons "Set the spot again", "Turn off"
- Off: "Check-in by location is off. Your spot is saved." Button "Turn on"
- More than one branch: "Check-in by location is for gyms with one branch for now. Members of your branches use the QR poster or the desk."
- Turn off asks: "Turn off check-in by location? Members then check in at the desk or with the QR poster." Buttons "Turn off", "Keep it on"
- Not exact: "This device cannot find the exact spot. Open this page on your phone, inside your gym, and tap again. Or paste the spot from Google Maps."
- Blocked: "Your browser does not share its location with this page. Allow location for this page, then tap again. Or paste the spot from Google Maps."
- Bad paste: "We cannot read a spot in this text. Paste two numbers, for example 19.0760, 72.8777."
- Link: "Please paste the two numbers, not a link. In Google Maps, hold your finger on your gym to see them."
- Outside India: "This spot is not in India. Please copy the two numbers again."
- Failed: "Could not save. Check your internet, then tap again." Not loaded: "We could not load this. Check your internet." with "Try again"

**Desk:** pill beside the member on the Visits page: "In by location". The button "Check in" stays (D4: the desk can take the visit over, for an offer that counts the desk only), but it is the quiet button, not the orange one.

**Free days**: when a member has more workouts than the offer asks for, the line above says all of them, "12 workouts, 10 needed · desk 7 · app 5", so desk and app add up to the first number; at or under the goal it stays "10 of 10 workouts". (workout offer, beside "Give"; {total} = `counted` of the member, also when it is more than the goal): "1 of the {total} workouts was checked in by location only." / "{n} of the {total} workouts were checked in by location only." No line at 0. On an offer that gives the days by itself, under it: "Please look, then tap Give."
- **Only when check-in by location is in use at this gym** (`locationInUse` in logic/checkinSpot.ts): the spot is on, or a visit has `how` 'near', or a member of an offer has a day by location only. The owner's page reads the spot once; a failed read counts as "not on". The front desk may not read the spot and goes by the visits and the members. Not in use: every sentence of the offer page is as before this change ("Desk and QR poster", "Desk and QR poster check-ins count.", "The days are given by themselves when a member qualifies.").
- shop/OffersSection.tsx:298, after "the days are added to their plan at once": a new sentence "When a workout was checked in by location only, the member waits under "Ready for reward" for your tap."
- logic/workoutOffer.ts:252: "The days are given by themselves when a member qualifies. When a workout was checked in by location only, you give the days with one tap."
- shop/OffersSection.tsx:399 and the choice at :287: "Desk and QR poster check-ins count." becomes "Desk, QR poster and location check-ins count."

**App sheet**
- Title: "Get checked in by itself"
- Text: "When you work out at {gym} and save the workout, your gym visit is saved too."
- Points: "Your gym sees that you came, also when you forget to scan." / "Your position never leaves this phone. Your gym sees only that you came, and when." / "We look only while you work out with the app open, never in the background."
- Buttons: "Continue"; Android also "Not now"

**iPhone's own question:** "MettleUp looks if you are at your gym during a workout, so your visit is saved with it. Your position stays on this phone."

**Row in the Gym tab, under "Check in":** title "Check-in by location", with a switch
- On: "Your visit is saved when you work out at {gym} and save the workout." Under it the desk-only line, when it is true
- During a workout, after a "near" look: "You're at {gym}. Your visit is saved when you save this workout."
- After a far look: "At {time} you were not near {gym}. Are you there? Scan the QR." Button "Scan QR"
- After "cannot tell": "At {time} we could not find your location. Scan the QR to check in." Button "Scan QR"
- Switched off: "Off. Scan the QR to check in."
- Not set up yet: "Let your gym visits be saved by themselves." Button "Set up"
- One time only: "Your phone allowed this one time only." Button "Set up"
- Phone says no: "Your phone does not let MettleUp see your location." Button "Open settings"
- Only a rough location: "Your phone shares only a rough location, so we cannot tell if you are at the gym. Turn on precise location for MettleUp." Button "Open settings"
- Phone's location is off: "Location is off on this phone. Turn it on, or scan the QR." Button "Scan QR"

**Privacy notice (new paragraph, English; the Hindi says the same):** "Check-in by location (only if you switch it on). When you start a workout, and once more about 10 minutes later, the app looks at your phone's exact location for a few seconds, only while the app is open. Your phone compares it with your gym's spot. Your position itself is not sent to us or to your gym, and it is not kept. When you were at the gym and save the workout, your gym gets a visit: that you came, and when. You can switch this off in the Gym tab at any time, and use the QR poster."

**For the help articles:** no saved workout means no visit. The desk sees the visit after the save, not when the member comes in. A home next door to the gym can count as a visit; the desk can undo it.

## Store forms
"At this gym at 6:42 pm" is worked out from the location and leaves the phone. So there are two possible answers. **Pick: A**, because it can never be called hidden. The app, the sheet and the notice are the same for both.
| Form | A (pick): say it | B: do not say it |
|---|---|---|
| Google Play, Data safety, precise location | Collected: yes. Shared: no (as the QR check-in times today). Not only for a moment. Optional: the member can choose. Purpose: app functionality | Not collected: "only processed locally on the user's device" |
| Google Play, Data safety, approximate location | Not collected | Not collected |
| Google Play, app activity, other actions | Stays; the reason becomes "QR check-in times, and visits by location: the gym and the time" | The same |
| Apple, App Privacy, precise location | Collected, linked to the person, not for tracking, app functionality. The line "Not collected: precise or coarse location" in docs/ios/APP-STORE-LISTING.md changes | Not collected: "processed only on device" |
| Cost | The store pages show "Location" under collected data; a few people may not like it | A strict reviewer can say that we hid it; then a new review and lost days |

- **Google Play, form for exact location (required for every such app from 27 January 2027). The text to paste:** "MettleUp is a gym workout app. When a member of a gym works out there and saves the workout, the app also saves the gym visit. To do this it must know if the phone is inside the gym's own area, about 150 metres. Approximate location covers 3 square kilometres or more, so it cannot tell the gym from the next street. The location button does not serve this: the app looks at the start of each workout and once more about 10 minutes later, while the member is training and does not hold the phone; members forget to act at the door, and that is the problem this feature solves. Location is read only while the app is open on the screen, for a few seconds, and only for members who switched it on after our own page told them why. The position is compared on the phone, is never sent and is never kept. Members can switch it off at any time and use a QR code instead."
- **The same in one line (when the box is short):** "Saves a member's visit to their own gym, about 150 metres wide, when they work out there. Approximate location is too rough. Read only while the app is open, compared on the phone, never sent."
- **Google Play, background location:** no form; the app has none.
- **Apple, notes for the reviewer:** "Location is used only while a workout is open, to see if the member is at their own gym. The phone compares the position itself. The position is never sent or kept; only the visit (the gym and the time) is saved, together with the workout."

## Who sees what
The same as in proposal.md, with the place of each thing.
| Who | Sees | Can do | Where it is decided |
|---|---|---|---|
| Member: linked, verified, 18 or over, the gym's spot is on, not asked yet | The sheet, 2 seconds after the first workout start | Continue; on Android also Not now | D6, D7 |
| Member who allowed exact location | After the save one line on the summary page; a row with a switch in the Gym tab | Switch it off | D8 |
| Member who said no, allowed it one time only, shares a rough location, or has location off | The row in the Gym tab with the reason | "Set up", "Open settings" or "Scan QR" | D7, Words |
| Member in an offer that counts only the desk | The same, plus "For your workout offer, check in at the desk." | Go to the desk | D8 |
| Member with no gym, not verified, under 18, a pass member, or whose gym has no spot or more than one branch | Nothing new | Desk or QR, as today | D2, D6, D14 |
| Owner, no spot yet | The card "Check-in by location" in Settings | "Use this spot", or paste two numbers | D12 |
| Owner, spot set | The gym's name, the day it was saved, the visits by location of 7 days, a map link | Set again, turn off, turn on | D12 |
| Owner with more than one branch | The card with one sentence: for gyms with one branch for now | Nothing new | D14 |
| Front desk | No card; the tag "Location" on a visit, "In by location" beside the member | "Check in" (the visit becomes the desk's), undo a visit | D3, D4, D13 |
| Owner or desk, a member earned free days | "{n} of the {total} workouts were checked in by location only." beside "Give" | Give, or not | D2, Words |

## Other side
| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| The owner saves the spot, or turns it on | Linked members of that gym | The sheet, for a member who was not asked yet | In the app, no message | At the first workout start after the phone has read the spot: at most 12 hours later (D6) |
| The owner turns the spot off | Linked members | No more visits; the row goes away | In the app, no message | The server refuses at once; the row goes when the phone reads the spot again, at most 12 hours later while the app is used (D6) |
| A member saves a workout done at the gym | Owner and desk | The visit with the tag "Location" and the time of the look | The Visits page; no alert, like a QR visit | 60 seconds after the save (target, the same as a QR visit); with no internet when the app is next in front with internet, 48 hours at most |
| A member discards the workout, or was not near | Nobody | The gym sees nothing | Not told | Never |
| A member whose plan has ended saves a workout done at the gym | The member, and the desk | Member: "Your visit is saved. Your gym membership is not active today. Please see the desk." Desk: the visit | A line in the app, once; the Visits page | 15 seconds for the member |
| A member earns free days, some by location only | Owner and desk | "Ready for reward" and the line with the number | The offer list, as today | When the list is opened next |
| The desk taps "Check in" for a member who is in by location | The member | Nothing changes: the same day, counted once | Not told, as today | - |
| The desk undoes a visit by location | The member | "Days at the gym this month" goes down | Not told, as today | When the Gym tab is opened next |

## Impact map
| Touched part | Also used by | Still-works scenario | Test that proves it |
|---|---|---|---|
| Visits with `source` 'app' | QR check-in (poster, old app, a number of two people) | still works: the QR check-in | 0015_qr_checkin.sql, 0048_security_fixes.sql, 0917_claim_any_plan.sql, not edited; the function does not change |
| "Check in" in the Gym tab | the scanner | still works: "Check in" opens the scanner | the Gym tab flow, run again |
| `_offer_give`, one new line | giving free days by hand | still works: free days | 0025_workout_offer.sql, not edited; new rows in the new SQL test |
| `_offer_give`, one new line | giving free days by itself | still works: giving free days by itself | 0025_workout_offer.sql, part 11 ("11 auto", "11 once"), not edited; the new SQL test: 0 days by location = given |
| `_offer_give`, one new line | taking back free days | still works: taking back free days | 0025_workout_offer.sql, part 9 ("9 back", "9 desk regive"), not edited; the new SQL test: the owner gives after a take-back |
| `owner_offers`, one more number | the offer list of the panel, old open pages | still works: free days | 0025_workout_offer.sql, not edited; an old page does not read the number |
| `finish()` of a workout (called, not changed) | saving a workout | still works: saving a workout | the save flows, run again; nearCheckInRun.test.ts: the save is done before the visit is sent |
| `finish()` of a workout (called, not changed) | records | still works: records of a saved workout | test/db/finishReal.test.ts and test/tracker/recordStart.test.ts, not edited |
| `finish()` of a workout (called, not changed) | streaks | still works: streaks | test/tracker/history.test.ts and test/tracker/phase3Numbers.test.ts, not edited |
| `finish()` of a workout (called, not changed) | the watch | still works: the watch | test/tracker/watchWorkoutSaved.test.ts, not edited |
| app/session/finish.tsx, one line | the summary page | still works: the summary page | a picture with and without the line |
| Visit records | Losing the habit | still works: Losing the habit | attendance.test.ts, one new row |
| Visit records | busy hours | still works: busy hours | attendance.test.ts, one new row |
| Visit records | the member's number of days at the gym this month | still works: the member's own number of days | 0023 test and the new SQL test, one row |
| Visit records | entry machine | still works: the entry machine | machines/entryMachine.test.ts and 0111_door_punch_keep.sql, run again |
| Visit records | Excel file of the gym | still works: the Excel file of the gym | gymExport.test.ts, one new row |
| Desk `checkIn` in data/local.ts and data/outbox.ts | desk check-in with no internet | still works: the desk check-in | local.test.ts and offlineDesk.test.ts, new rows, both orders |
| `visitSourceTag` | Visits page | still works: the Visits page tags App, Imported and Machine | attendance.test.ts |
| Pass list | Monthly list of a pass company | still works: the pass company list | passMembers.test.ts, not edited |
| `_headers` | desk camera | still works: the desk camera and the microphone | new panelHeaders.test.ts |
| `_headers` | microphone for the assistant | still works: the desk camera and the microphone | new panelHeaders.test.ts |
| Workout store (read only) | Workout start | still works: a workout starts at once | the start flows, run again; the store file is not edited |
| Sheet.tsx, DoneSheet.tsx, sheetClock.ts | Every sheet of the app | still works: every sheet opens and closes as before | sheetClock test, and the sheet flows, run again |
| active.tsx | New record line | still works: the new record line | nearLine test, and the record flow, run again |
| `syncGymRemindersQuietly` | Gym reminders | still works: the gym reminders | gymReminders test, one new row |
| Android manifest, app.json | Permission list in the store answers | still works: no new permission but location | release_checks.py with approved-permissions.txt |
| Privacy notice | Notice on the website | still works: the notice in English and Hindi | docs/legal tests; dated live read |
| Privacy notice | Notice opened from the app | still works: the notice in English and Hindi | the app opens the same page; dated live read |
| Erase device, leave gym, lost key, join another gym, delete account | What stays of the old gym | still works: nothing of the old gym stays | one new test row for each path |

HQ shows only a count of visits; its rule (one record is one visit) does not change.

## Where the truth is
Spot: the server table; the phone keeps a copy. Visit: the server record. Permission: the phone's own answer, read each time. Newest look: this phone only.
**The seven kept values** (settings table, this phone only, never in the backup):
| Key | Holds | Ends |
|---|---|---|
| `near_spots` | code, gym name, lat, lng, when read | read anew after 12 hours (D6); with the gym link |
| `near_owner` | member id of the gym link, the signed-in account; after "Delete my account" the mark "nobody" | with the gym link; only a new join sets an owner after "nobody" |
| `near_ask` | for this gym: not asked, yes, no; the day of the answer; the newest day on which the phone said yes; if the sheet came a second time | with the gym link |
| `near_on` | the switch | with the gym link |
| `near_try` | one workout: its start time, number of finished looks, time of the "near" look or none | the next workout start writes over it, after the look back of D6 |
| `near_day` | the day that is done; the day of the "could not find" line; time and result of the newest look; "plan ended" of the newest visit | a new start never clears it |
| `near_wait` | up to three waiting visits: day, time of the look, gym code, key, start time of the workout | sent, refused, or 48 hours |

## Android and iPhone
Same rules and words. Different: the second button on the sheet (D7); a pretended location (D10); how "rough" is read (`android.accuracy` 'coarse', `ios.accuracy` 'reduced'); the settings page that opens; Google's form.

## Cloud time
Two new phone parts (one Android, one iPhone). Their minutes are measured in the first try-out round and written here before the land push.

## Sources (read 24 Dec 2026)
- Google Play, exact location and the location button: support.google.com/googleplay/android-developer/answer/17033915, answer/18100766 (announcement of 29 October 2026), answer/16909972 (the new policy text)
- Google Play, Data safety: support.google.com/googleplay/android-developer/answer/10787469
- Apple, App Privacy: developer.apple.com/app-store/app-privacy-details. A refusal for "Not Now" before the question: developer.apple.com/forums/thread/817672. ITMS-90683 for a when-in-use app: developer.apple.com/forums/thread/721395
- expo-location page: docs.expo.dev/versions/latest/sdk/location. Its permission code: PermissionsService.kt in expo-modules-core (github.com/expo/expo)

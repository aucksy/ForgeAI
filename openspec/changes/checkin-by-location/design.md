# Design: check-in by location, first part

App paths are under apps/mobile/src, panel paths under apps/dashboard/src/crm, database files under supabase/migrations, when no folder is named.

## Google's new rule for exact location (read this first)
From 27 January 2027 every app that asks for exact location on Android must file a form in Play Console. It has to say why "about here" (3 square kilometres or more) or Google's own location button (one tap by the user) is not enough. For apps that target Android 17 the button is required when exact location is needed only for a moment. Our app targets Android 16 (level 36) today.
- Our look comes by itself at the start of a workout. Google's pages allow "area specific actions", but they say nothing about a gym visit. **Google may refuse it.** Nobody can know before the form is filed.
- So task 0.1 reads the form before anything is built, and task 4.6 files it before the app is sent.
- **When Google refuses:** the automatic look goes out on Android. The member taps a button "I'm at the gym" on the workout screen, and the phone looks then. The database, the panel and most of the app stay as planned. It then needs one tap, so his yes is asked again.
- The iPhone has no such rule.

## How it works today (read in the code, origin/main ef4910616, 24 Dec 2026)
- The poster QR opens the app (shop/CheckInScreen.tsx), or the member taps "Check in" in the Gym tab (shop/ShopScreen.tsx:357, opens /scan). Both call `member_check_in(p_key, p_code, p_phone)`: 10 tries a minute, one visit a day with the id `<person>:<day>` and `source: 'app'`, and `planOk` in the answer. A second try on the same day answers `alreadyIn`.
- Its live text is 0048_security_fixes.sql:61 plus two changes by 0104:87-101. **This plan does not copy that text; it changes one line in it** (D2).
- Free days come from two places. The workout offer counts a day when the desk or, by the owner's setting, the QR checked the member in (0025_workout_offer.sql:614-620). A challenge that counts visits gives free days as its prize (0091_challenge_checkins.sql, 0105:110 `_challenge_checkin_days`).
- A member "counts" only with a proof or a person that the desk has named (0121_number_is_not_identity.sql:193-197).
- The app has no location part today (no package, no permission). expo is 56. The iPhone project is made in the cloud on each run; the Android project is in git.

**Traps**
1. The panel forbids location in the browser: `geolocation=()` in apps/dashboard/public/_headers:7. Without a change "Use this spot" always fails.
2. A desk undo empties the record, so an undone record cannot say how it was made (D3).
3. Only one visit a day is kept. A visit by location would close the door for a later QR scan or desk check-in, also for a desk with no internet (D4).
4. "Only this time" on Android: after it ends, the package reports "may not ask again", although the phone would ask. So the app never trusts that answer before it has asked (D7).
5. After a sign-out the gym link stays on the phone. The next person to sign in would send visits for the first one (D6).
6. The test phones pretend their location, and the app refuses a pretended location (D10).

## Decisions
**D1. The phone compares; the server gets no position.** The server cannot test a position that the phone invents, so sending it adds no safety and creates data that we must protect. The phone sends the gym's code and "how many minutes ago" it looked. Minutes and not a clock time, because a phone's clock can be wrong.

**D2. Database: one new file, the next free number at build time.** It can be run twice.
- Table `public.gym_checkin_spots`: `gym_id` uuid primary key, references gyms on delete cascade; `lat` double precision not null, 6 to 38; `lng` double precision not null, 68 to 98; `how` text not null, 'here' or 'paste'; `accuracy_m` int, 0 to 50 when `how` is 'here', null when it is 'paste' (one table check holds both); `is_on` boolean not null default true; `saved_at` timestamptz not null default now(). Row security on, no policy, all rights revoked.
- `_checkin_spot_live(p_gym)`, private: the row, only when it is on, the gym is not paused (`status` 'suspended') and the gym has one branch (`_branch_ids(p_gym)` holds one id).
- `_near_person(p_m gym_members)`, private: the person on the gym's list, or nothing when: there is no kept check-in number; there is no proof and no named person (`phone_checked_at` and `roster_id` both null, the rule of 0121); `_member_roster_pick` finds nobody; the number is shared and the person is not known (the test of 0104); or `_pass_company(data)` is not null (a pass member).
- `owner_checkin_spot(p_key)` -> `{spot: null | {lat, lng, on, savedAt}, branches: true | false}`. It uses `_owner_only_gym`, so a front desk key gets OWNER_ONLY.
- `owner_save_checkin_spot(p_key, p_lat, p_lng, p_accuracy_m, p_how)` -> the same answer; switches it on. Refusals: BRANCHES (more than one branch), BAD_SPOT (not a number, or outside 6 to 38 and 68 to 98), NOT_EXACT (`p_how` = 'here' and the accuracy is missing or over 50).
- `owner_set_checkin_spot_on(p_key, p_on)` -> the same answer. NO_SPOT when there is none.
- `member_checkin_spots(p_key)` -> `{spots: []}` or `{spots: [{code, gymName, lat, lng}]}`: the member's own gym, only when `_checkin_spot_live` and `_near_person` both answer. It is a list so that branches can come later with no new app.
- `member_check_in_near(p_key, p_code, p_minutes_ago)`, a function of its own: the same lock and the same 10 tries a minute as the QR; then TOO_OLD (null, under 0 or over 1440), OTHER_GYM (not the member's own gym), SPOT_OFF (`_checkin_spot_live` is empty), NOT_SURE (`_near_person` is empty). Then the gym's row lock, and: a visit of that day is there -> `alreadyIn`; D3; else it writes `{id, gymId, memberId, visitedOn, checkedInAt, source: 'app', how: 'near'}` with the id `<person>:near:<day>` and answers `{ok, alreadyIn, gymName, day, planOk}`. Day and time are now() minus the minutes.
- `_visit_taken_over(p_gym, p_person, p_day)`, private: takes `how` away from a visit with `how` 'near' and gives it a new version number, so every desk sees it.
- `_text_swap(p_def, p_from, p_to, p_mark)`, private: gives the text back unchanged when `p_mark` is already in it, and stops with an error when `p_from` is not in it exactly once. With it, three live functions get one changed line each:

| Live function | One line | Becomes |
|---|---|---|
| `member_check_in` | `if prev is not null then` | the same, plus `perform public._visit_taken_over(g.gym_id, roster.id, day);` |
| `member_offer_days` | `(o.count_app_checkins or coalesce(r.data->>'source', 'desk') <> 'app')` | the same, plus `and r.data->>'how' is distinct from 'near'` |
| `_challenge_checkin_days` | `and v.data->>'memberId' = s.roster_id` | the same, plus `and v.data->>'how' is distinct from 'near'` |

- Rights: the two member functions as `member_check_in`; the three owner functions as the other owner functions; the four private ones for nobody.

**D3. An undone visit by location stays undone.** When a deleted record with the id `<person>:near:<day>` is there, a location call writes nothing and answers `alreadyIn`. The desk and the QR use other ids and still work on that day. The id ends with the date, so the 13-month clean-up of 0111 finds it.

**D4. A stronger check-in takes over a visit by location.** The record stays one; only `how` goes away.
- QR scan: `_visit_taken_over`; the answer stays `alreadyIn`. From then on it is a QR visit, and it counts where a QR visit counts.
- Desk: "Check in" stays usable for a member whose only visit of that day came by location (Visits page and the member's page). A tap sets `source` to 'desk' and removes `how`. The time stays the first one.
- Desk with no internet: data/outbox.ts sends nothing today when the server has any visit of that day (line 609), and hides its own on the screen (line 437). When the server's visit has `how` 'near', it now sends and shows that record with the desk's source and without `how`.
- Entry machine: nothing changes. It writes first, because the member passes the door before the workout. When its message comes late, the visit stays "Location"; the desk's "Check in" repairs that day.
- An offer where only the desk counts: a scan closes the day for the desk, exactly as a scan with no visit by location does today (see "Out of scope" in proposal.md). It is not worse: such a member reads "check in at the desk", never "scan the QR" (D8).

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
- No visit was saved or answered `alreadyIn` for the India day of this look, and this start has fewer than 2 finished looks.

How it goes:
- The spots are read again at each workout start (at most 4 seconds, else the kept copy) and in `checkGymNow`. So a member who has just joined or verified, and a spot that the owner has just saved, work at the next workout start.
- First look: at once. Second look: only after "far" or "cannot tell", 10 minutes or more after the first one, at the first moment when the app is in front.
- A look: `getLastKnownPositionAsync({maxAge: 30000, requiredAccuracy: 50})`; when that is not "near", `getCurrentPositionAsync({accuracy: High, mayShowUserSettingsDialog: false})` with our own limit of 12 seconds (the package has none). The `false` stops Android's own "turn on location" box.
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

**D8. What the member sees after a look**
| Result | Seen |
|---|---|
| At the gym, saved | A line for 4 seconds: "You're checked in at Iron Temple." |
| Same, and free days are running for this member | 6 seconds: the same line plus the free-days line below |
| Plan ended | 6 seconds, once a day: "Your visit is saved. Your gym membership is not active today. Please see the desk." |
| Already in today | Nothing |
| At the gym, no internet | 6 seconds: "You're at Iron Temple. Your visit is saved when the internet is back." |
| Far | Nothing in the workout. The row in the Gym tab says it, with "Scan QR" |
| Cannot tell | "We could not find your location. At the gym? Scan the QR to check in.", button "Scan QR" and a close cross. It stays until closed or until the workout ends. **At most once a day**; it comes after the first look |

**The free-days line** comes from one pure function, `freeDaysLine(offer, consent, board, today)`, and shows in 3 places: the last point of the sheet, the line after a saved visit, and the row. It is empty when nothing runs.
- A workout offer runs when `mayShareDates(consent, keptOffer, memberId)` is true and today is not after `windowEndsOn`. So a member whose offer is earned, given or ended never reads it.
- A challenge runs when `peekBoard(link)` holds one with the measure 'checkins' and today is inside its days. `ensureBoardRead(link)` runs beside the reading of the spots.
- Words: "For {what}, {how}." {what} = "your workout offer", "your gym's challenge" or "your workout offer and challenges". {how} = "scan the QR or check in at the desk"; when `countAppCheckins` is false: "check in at the desk".
- The offer card's sentence "Counts on days you check in at the gym." (shop/offerWords.ts:63) becomes "Counts on days you scan the QR or check in at the desk."; for a desk-only offer "Counts on days you check in at the desk."

Place of the line: in app/session/active.tsx directly before `<RecordToast />` (line 1108), in the same spot on the screen. A new record and the "+2.5 kg" line (`lastTime` in `useWorkoutUi`) always win: while one of them shows, this line waits. It is drawn on the workout screen only; when the member is somewhere else for 2 minutes, it is dropped.

**D9. What each server answer does.** "The day" is always the India day of the look, not of the answer.
| Answer | The app does |
|---|---|
| ok, new | The line of D8; the day is done; `syncGymRemindersQuietly()`, as after a QR scan |
| ok, `alreadyIn` | Says nothing; the day is done |
| TOO_MANY | Keeps the visit, sends it again after 60 seconds while in front, and at each next time in front |
| No internet, a timeout, an unknown error | The same; the line "no internet" shows for no internet and for a timeout |
| BAD_KEY | `lostKey`: the gym link goes, as with every other call |
| SPOT_OFF, NOT_SURE, OTHER_GYM, TOO_OLD, SUSPENDED (a paused gym) | Says nothing, drops the visit, the day is done |
| The function is not there yet | No feature until the next time the app asks the gym |

A waiting visit holds the gym's code and the time of the look, for 24 hours. There is one place for each day, so at most two; the older one is sent first. The minutes are counted when it is sent.

**D10. A pretended location** is noticed on Android only (`mocked`); the package has no such answer on an iPhone. `mocked === true` = "cannot tell", with no accusing words. Builds where `isQaPlanBuild()` is true accept it; no other build does. In such builds only, `mettleup://qa-plan` also takes `near=here` or `near=<lat>,<lng>` (sets the spot), `nearanswer=ok|already|planended|offline|off` (a made-up server answer), `nearwait=<seconds>` (the wait before the second look), and the row shows one more line: "Test build: 84 m away, error 23 m, near".

**D11. No background.** Android: ACCESS_BACKGROUND_LOCATION, FOREGROUND_SERVICE_LOCATION and the package's LocationTaskService come out of the merged manifest (`tools:node="remove"`; FOREGROUND_SERVICE is out already). iPhone: only the when-in-use text, no background mode. When Apple's upload answers ITMS-90683 for the "always" text, that key gets the same when-in-use sentence; it is never shown, because the app never asks for "always".

**D12. Panel spot.** The browser gives the spot (`enableHighAccuracy: true, timeout: 20000, maximumAge: 0`). An error over 50 m is not saved: a desk computer often knows only the area. Paste takes two numbers with a comma or a space, in or out of round brackets; any link gets the "Link" words. Before saving, both ways ask "Is this {gym}?" with the map link. When the spot is on, the card counts the visits with `how` 'near' of 7 days, so a wrong spot shows as 0. The panel part goes live some days before the app; the card says that members need the newest app.

**D13. Tags.** `visitSourceTag` gets the whole visit: `how: 'near'` = "Location", title "Checked in by location with the MettleUp app". The gym's Excel file writes "location" in the column "How". A workout code does not match such a day and says how many days have only a check-in by location. branches/VisitorsCard.tsx stays as it is, because a gym with branches has no visits by location in this part.

**D14. Gyms with more than one branch are left out of this part.** Two branches can lie 200 m apart: a member of one who trains at the other would get a visit at the wrong branch, and the other branch's desk would only read "already in" (0031_branches.sql:493-499). For such an owner the card shows one sentence, the server refuses a spot, and members see nothing new. When an owner opens a second branch later, the spot stops by itself. On that one day a visit by location can still be there; the QR and the desk of that gym take it over as in D4.

## Words (exact; written by hand, Google AI has no credit left, so a fresh reader reads them before the build)
**Panel card**
- Title: "Check-in by location"
- No spot: "Set the spot of {gym} once. After that, a member who starts a workout at your gym is checked in by itself. Members can always use the QR poster too."
- Under it, always: "Members need the newest MettleUp app. These visits count for attendance. For free days, members check in at the desk or with the QR poster."
- Buttons: "Use this spot" (while it reads: "Finding this spot…"); "Paste it from Google Maps"
- Above the button: "Stand inside your gym with your phone, then tap."
- Paste box: label "Spot from Google Maps", hint "In Google Maps, hold your finger on your gym. Copy the two numbers and paste them here.", button "Next"
- Before saving: "Is this {gym}?" "Open the map first. If the pin is on your gym, tap “Yes, save”." Link "See the spot on Google Maps"; buttons "Yes, save", "No, go back"
- Set: "Members check in by location at {gym}. Saved on {day}. Visits by location in 7 days: {n}." Link "See the spot on Google Maps"; buttons "Set the spot again", "Turn off"
- Off: "Check-in by location is off. Your spot is saved." Link "See the spot on Google Maps"; button "Turn on"
- More than one branch: "Check-in by location is for gyms with one branch for now. Members of your branches use the QR poster or the desk."
- Turn off asks: "Turn off check-in by location? Members then check in at the desk or with the QR poster." Buttons "Turn off", "Keep it on"
- Not exact: "This device cannot find the exact spot. Stand inside your gym with your phone, near a window, and tap again. Or paste the spot from Google Maps."
- Blocked: "Your browser does not share its location with this page. Allow location for this page, then tap again. Or paste the spot from Google Maps."
- Bad paste: "We cannot read a spot in this text. In Google Maps, hold your finger on your gym. Then copy the two numbers, for example 19.0760, 72.8777."
- Link: "Please paste the two numbers, not a link. In Google Maps, hold your finger on your gym to see them."
- Outside India: "This spot is not in India. Please copy the two numbers again."
- Failed: "Could not save. Check your internet, then tap again." Not loaded: "We could not load this. Check your internet." with "Try again"

**Desk:** pill beside the member on the Visits page: "In by location". Workout code: "1 other workout day has only a check-in by location. It does not count here." / "{n} other workout days have only a check-in by location. They do not count here."

**App sheet**
- Title: "Get checked in by itself"
- Text: "When you start a workout at {gym}, your gym visit is saved by itself."
- Points: "Your gym sees that you came, also when you forget to scan." / "Your position never leaves this phone. Your gym sees only that you came, and when." / "We look only when you start a workout, never in the background."
- Last point, only when free days run: the free-days line (D8)
- Buttons: "Continue"; Android also "Not now"

**iPhone's own question:** "MettleUp looks if you are at your gym when you start a workout, so your visit is saved. Your position stays on this phone."

**Row in the Gym tab, under "Check in":** title "Check-in by location", with a switch
- On: "Your visit is saved when you start a workout at {gym}." Under it the free-days line, when free days run
- After a far look: "At {time} you were not near {gym}. Are you there? Scan the QR." Button "Scan QR"
- After "cannot tell": "At {time} we could not find your location. Scan the QR to check in." Button "Scan QR"
- Switched off: "Off. Scan the QR to check in."
- Not set up yet: "Let your gym visits be saved by themselves." Button "Set up"
- One time only: "Your phone allowed this one time only." Button "Set up"
- Phone says no: "Your phone does not let MettleUp see your location." Button "Open settings"
- Only a rough location: "Your phone shares only a rough location, so we cannot tell if you are at the gym. Turn on precise location for MettleUp." Button "Open settings"
- Phone's location is off: "Location is off on this phone. Turn it on, or scan the QR." Button "Scan QR"

**Privacy notice (new paragraph, English; the Hindi says the same):** "Check-in by location (only if you switch it on). When you start a workout, the app looks at your phone's exact location for a few seconds, only while the app is open. Your phone compares it with your gym's spot. Your position itself is not sent to us or to your gym, and it is not kept. When you are at the gym, your gym gets a visit: that you came, and when. You can switch this off in the Gym tab at any time, and use the QR poster."

**For the help articles:** a visit stays when the member discards the workout, because the member was at the gym. A home next door to the gym can count as a visit; the desk can undo it.

## Store forms
"At this gym at 6:42 pm" is worked out from the location and leaves the phone. So there are two possible answers. **Pick: A**, because it can never be called hidden. The app, the sheet and the notice are the same for both.
| Form | A (pick): say it | B: do not say it |
|---|---|---|
| Google Play, Data safety, precise location | Collected: yes. Shared: no (as the QR check-in times today). Not only for a moment. Optional: the member can choose. Purpose: app functionality | Not collected: "only processed locally on the user's device" |
| Google Play, Data safety, approximate location | Not collected | Not collected |
| Google Play, app activity, other actions | Stays; the reason becomes "QR check-in times, and visits by location: the gym and the time" | The same |
| Apple, App Privacy, precise location | Collected, linked to the person, not for tracking, app functionality. The line "Not collected: precise or coarse location" in docs/ios/APP-STORE-LISTING.md changes | Not collected: "processed only on device" |
| Cost | The store pages show "Location" under collected data; a few people may not like it | A strict reviewer can say that we hid it; then a new review and lost days |

- **Google Play, form for exact location (required for every such app from 27 January 2027):** "MettleUp saves a member's visit to their own gym when they start a workout there. The gym's area is about 150 metres, and approximate location covers 3 square kilometres or more, so it cannot tell the gym from the next street. The visit is saved at the start of each workout without a tap, because members forget to act at the door; so the location button does not serve it. Location is read only while the app is open, for a few seconds, only for members who switched it on. The position is compared on the phone and is never sent."
- **Google Play, background location:** no form; the app has none.
- **Apple, notes for the reviewer:** "Location is used only while a workout is open, to see if the member is at their own gym. The phone compares the position itself. The position is never sent or kept; only the visit (the gym and the time) is saved."

## Impact map
| Touched part | Also used by | Still-works scenario | Test that proves it |
|---|---|---|---|
| `member_check_in`, one line | QR check-in from the poster | still works: the QR check-in | supabase/tests/0015_qr_checkin.sql and 0048_security_fixes.sql, not edited |
| `member_check_in`, one line | QR check-in in old app versions | still works: the QR check-in | the same two files: same name, same 3 values, same answers |
| `member_check_in`, one line | QR check-in with a number that two people share | still works: the QR check-in | 0917_claim_any_plan.sql, not edited; the new SQL test, father and son |
| `member_check_in`, one line | "Check in" in the Gym tab | still works: "Check in" opens the scanner | the Gym tab flow, run again |
| `member_offer_days`, one line | workout offer | still works: the workout offer | 0025_workout_offer.sql, not edited; new rows in the new SQL test |
| `_challenge_checkin_days`, one line | Challenges that count visits | still works: challenges count desk, QR and machine visits | 0091_challenge_checkins.sql, not edited; new rows in the new SQL test |
| `checkClaim` | workout code | still works: the workout code | claimMatch.test.ts, new rows |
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
| offerWords.ts | Offer card | still works: the workout offer | offerWords test, both sentences |
| `syncGymRemindersQuietly` | Gym reminders | still works: the gym reminders | gymReminders test, one new row |
| Android manifest, app.json | Permission list in the store answers | still works: no new permission but location | release_checks.py with approved-permissions.txt |
| Privacy notice | Notice on the website | still works: the notice in English and Hindi | docs/legal tests; dated live read |
| Privacy notice | Notice opened from the app | still works: the notice in English and Hindi | the app opens the same page; dated live read |
| Erase device, leave gym, lost key, join another gym, delete account | What stays of the old gym | still works: nothing of the old gym stays | one new test row for each path |

HQ shows only a count of visits; its rule (one record is one visit) does not change.

## Where the truth is
Spot: the server table; the phone keeps a copy. Visit: the server record. Permission: the phone's own answer, read each time. Newest look: this phone only.
Kept on the phone with `setMeta`, each with the member id of the gym link inside, and ignored when that is not the current link: `near_spots`, `near_try` (start time, looks, time, result, done day, day of the "could not find" line, day of the plan line), `near_waiting` (at most two: code, time of the look), `near_ask` (sheets shown, said Continue, day of the phone's yes, seen on a later day), `near_off`, `near_owner` (the account).

## Android and iPhone
Same rules and words. Different: the second button on the sheet (D7); a pretended location (D10); how "rough" is read (`android.accuracy` 'coarse', `ios.accuracy` 'reduced'); the settings page that opens; Google's form.

## Cloud time
Two new phone parts (one Android, one iPhone). Their minutes are measured in the first try-out round and written here before the land push.

## Sources (read 24 Dec 2026)
- Google Play, exact location and the location button: support.google.com/googleplay/android-developer/answer/17033915, answer/18100766 (announcement of 29 October 2026), answer/16909972 (the new policy text)
- Google Play, Data safety: support.google.com/googleplay/android-developer/answer/10787469
- Apple, App Privacy: developer.apple.com/app-store/app-privacy-details. A refusal for "Not Now" before the question: developer.apple.com/forums/thread/817672. ITMS-90683 for a when-in-use app: developer.apple.com/forums/thread/721395
- expo-location page: docs.expo.dev/versions/latest/sdk/location. Its permission code: PermissionsService.kt in expo-modules-core (github.com/expo/expo)

## Design check of the real pictures (25 Dec 2026, skills impeccable and ui-ux-pro-max, then a fresh screen-critic)
- P2, repaired: the question "Is this {gym}?" had only a link; it now says what to look at. The line "Stand inside your gym" stands above its button. "Not exact" told a person on a phone to open the page on a phone. A wrong paste now says where the two numbers are. The map link stays when the check-in is off.
- P2, repaired in the desk package (R-1207): on Visits at 360 wide, two tags lay on the member's name.
- P2, open for the owner of the plan: "In by location" beside a bright "Check in" does not say why a second check-in helps (free days).
- P3, open: on a computer "Paste it from Google Maps" could be the first button; the cards "Gym timings" and "Entry machines" have no Hinglish.

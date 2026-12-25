# The watch start journey as it is now (row F353, card R-941)

Read on 24 Dec 2026 in the code of 053378ab9: the main code plus all watch work that waits for a release.
**Seen** = I looked at a real picture of the build. **Read** = I read it in the code; no test and no watch has shown it.
Android phone and Wear OS watch only. There is no Apple Watch app yet (row F318).
Code folders: `W` = apps/mobile/android/wear/src/main/java/com/forgeai/wear, `P` = apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest, `S` = apps/mobile/src.

## The steps, in order

| # | What the member does | On the phone | On the watch | Picture | When it fails or he skips it | Code | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | Has a watch paired with his phone. He does nothing. | Nothing. The app asks Android about a watch only when a workout starts, on the Workout tab after his first saved workout, and in Settings. | Nothing | none (no screen exists) | No answer in 2 seconds: no card at this workout. The Workout tab card is the second chance. | S/tracker/services/watchInstall.ts:246, S/tracker/components/WatchStartCard.tsx:24 | good |
| 2 | Starts his first workout | A card on top of the workout: a big watch with a rest timer, the next set and the heart rate, "Install MettleUp on your watch", "Not now" | Nothing | no picture yet (N1) | "Not now": the same card comes one more time, after his first saved workout. After that only Settings has it. | WatchStartCard.tsx:52, watchInstall.ts:65 | good |
| 3 | Taps Install, then Install on the watch | "Check your watch: its Play Store is open on MettleUp. Tap Install there." and "Got it" | The watch's Play Store, on the MettleUp page | no picture yet (N1, N4) | The card counts as finished when the Play Store opens, not when the app is there. If he misses it, no card comes again. Nothing tells him that the app arrived. | watchInstall.ts:77, :89; P/WearSync.kt:536 | weak |
| 4 | Opens MettleUp on the watch the first time | Nothing tells him to do this | The first question (step 5) | W1 | He does not open it: the next workout on the phone opens it, and step 9 happens. | W/MainActivity.kt:1092 | weak |
| 5 | Answers "Heart rate", "1 of 2" | Nothing | "Shows how hard your heart works while you rest." Allow, Not now. Then the watch's own question. | W1 | "Not now": no heart rate, and MettleUp does not ask again. The rest works. | W/WatchScreens.kt:1128 | good |
| 6 | Answers "Rest alerts", "2 of 2" | Nothing | "Your watch buzzes when rest is over." Then, on newer watches, "2 of 2" comes a second time with "Open settings", which opens a list in the watch's settings. | W2, W3 | "Not now" skips both. The phone's own rest alert is then copied to the watch. | W/MainActivity.kt:1107, W/Bridging.kt:56 | weak |
| 7 | Answers "Steps" (new, waits for a release) | Nothing | "See your daily steps while you rest." It comes 3 seconds later, only when no workout is open. | W4 | "Not now": that side of the rest screen stays empty. | W/WatchLayout.kt:65, W/DaySteps.kt:44 | good |
| 8 | Looks at the watch with no workout open | Nothing | "Start a workout on your phone. Open MettleUp on your phone. Your rest timer shows up here." There is no button. | W5 | He cannot start from the watch. The words do not say that he can log his sets here. | W/WatchScreens.kt:921 | weak |
| 9 | Starts a workout on the phone, watch app never opened | The workout screen | The app opens by itself. "Rest alerts, 2 of 2" covers his first set, and he never saw "1 of 2". Then "Open settings" covers it again on newer watches. Heart rate is not asked, so it is missing in this workout. | W2, W3 | He must answer before he sees a set. | W/WatchLayout.kt:52, W/WatchScreens.kt:254, W/WatchLog.kt:569 | weak |
| 10 | The same, but the watch refuses to open (locked, off the wrist) | The workout screen | A card "Workout started. Tap to open MettleUp" with one buzz | no picture yet (N2) | The card needs the notification permission from step 6. If he never opened the app, no card comes. | W/WorkoutStarted.kt:163, :191 | weak |
| 11 | Logs his first set on the watch | The set is ticked, and the rest starts | Name, "Set 1 of 4", weight and reps, "Tap a number, then turn the crown", the orange tick | W6 | In the app that members have now, a first-time exercise with no numbers cannot be logged on the watch: the tick stays grey. Fixed in the waiting code (F510). | W/WatchLog.kt:567 | good |
| 12 | Rests, then does the next set | The same rest | The rest ring with "Saved", then "Rest over" and the next numbers | W7, W8 | The phone does not answer for 10 seconds: "Not saved. Log this set on your phone." (W9) | W/WatchLog.kt:118 | good |
| 13 | Taps Finish on the phone | "Workout complete" | "Workout saved. Well done." for 4 seconds. After step 9 the heart rate question takes its place, so he does not see it the first time. | W10, P1 | Nothing is lost. | W/WatchLayout.kt:51, :59 | weak |

**How the watch learns that a workout runs.** The phone sends two things at the start: the workout itself, and "open". The watch acts on whichever comes first, one time for each workout (P/WearSync.kt:383, W/WorkoutStarted.kt:49). The switch is Settings, Your watch, "Open MettleUp on my watch" (on from the start).
**Can the first workout start from the watch?** No. The watch only follows the phone.
**How many questions?** The screens say "of 2". A new watch can show 4: heart rate, rest alerts, Alarms & reminders, steps.

## Every way it can stop

| What is wrong | What the member sees now | Dead end? |
|---|---|---|
| Watch not near when he taps Install | Phone: "Your watch is not connected. Open Play Store on your watch and search MettleUp." | No, but there is no "Try again" |
| Watch not near when he opens Settings | The "Your watch" row is not there at all, with no reason (S/components/settings/settingsLines.ts:126) | Yes: "Not now" sends him to Settings, and Settings shows nothing |
| Phone not near during the workout | Watch: "Phone not connected. Keep your phone near you with Bluetooth on." (W11). A running rest still shows and buzzes. | No |
| Watch's Play Store has another account | Phone says that the Play Store is open. The app is free, so another account should work. Not tested. If the watch shows an error, the phone never knows. | Maybe. The phone says "Got it" and stops |
| The watch cannot open its Play Store | Phone: "Open Play Store on your watch and search MettleUp." | No |
| Android closed the phone app, workout open | The watch still logs. The phone saves the sets when he opens the app (F510, waiting). | No |
| Phone app closed, no workout open | Watch: "Start a workout on your phone" (W5) | Yes: no button |
| MettleUp is not on the phone | Watch: "Get MettleUp on your phone" with "Open on phone" (W12) | No |
| No heart rate permission | No heart rate; everything else works. The watch never says where to switch it on. | No |
| No notification permission | No MettleUp card on the watch face, and no "Workout started" card. The rest alert comes from the phone. | No |
| Member on the Basic plan (no gym, after his 30 free days) | The phone still offers "Install MettleUp on your watch". The watch says "Start a workout on your phone". He starts, and the watch does not open. He opens it: "MettleUp Plus. The watch app is part of Plus. It is free if your gym uses MettleUp. Keep logging on your phone." (W13) (P/WearSync.kt:386, W/WatchLayout.kt:49) | Yes, and he learns it after the install, in a workout |
| Old watch app | Phone pop-up "Your watch app has an update", never during a workout (P2). It then says "Check your watch" (P3), "The update did not start" (P4), or "Your watch is updated" (P5). After one tap on "Update on watch" it never asks again for that version. | No. Row F222 adds a lasting sign |
| Two watches | One has the app, one has not: Settings says "Install on watch" and does not say which one. Both watches open at a workout start. | No |
| iPhone member with a Wear OS watch | Phone: "Not on iPhone yet: reminders, your watch, Health apps and widgets." Watch, if he installs it himself: "Get MettleUp on your phone" or "Phone not connected". Not tested. | Yes, by design. Rare |

## Pictures (I opened each one)

Watch folder: C:/Users/Aakash Pahuja/AppData/Local/Temp/claude/s/954301055544/scratchpad/f378run2/screens/
Phone folder: C:/Users/Aakash Pahuja/AppData/Local/Temp/claude/s/954301055544/scratchpad/f353/art5/ (green run 51265558011, 23 Dec 2026, artifact qa-out-5-uat-b)
Both folders are temporary. Before the drawing for him, copy the pictures to a place that stays.

| Id | File | Shows |
|---|---|---|
| W1, W2, W3 | 226dp-08-permission-heart-rate-round.png, 226dp-09-permission-alerts-round.png, 226dp-09b-permission-alarms-round.png | The 3 first questions |
| W4, W5 | 226dp-21-permission-steps-round.png, 226dp-07-nothing-open-round.png | Steps question; no workout open |
| W6, W7 | 226dp-L23-dial-tip-round.png, 226dp-L58-rest-saved-round.png | Set 1 with the tip; rest with "Saved" |
| W8, W9, W10 | 226dp-L09-rest-over-round.png, 226dp-L11-not-saved-round.png, 226dp-14-workout-saved-round.png | Rest over; Not saved; Workout saved |
| W11, W12, W13 | 226dp-12-phone-not-connected-round.png, 226dp-13-get-mettleup-on-phone-round.png, 226dp-20-needs-mettleup-plus-round.png | Phone not connected; no phone app; Basic plan |
| P1 | rel-look-light-10-workout-complete.png | Phone after Finish |
| P2, P3, P4, P5 | rel-r438-02-offer.png, rel-r438-07-check-your-watch.png, rel-r438-08-did-not-start.png, rel-r723-02-watch-updated.png | The watch update pop-up |

**No picture yet, and what could make it**
- N1. The install card (before and after the tap) and Settings, "Your watch": the cloud phone test `qa-device.yml`, owner phone, new part `uf446`. Its flow `uat-f446-watch.yaml` is planned (desk-adds-missing-member, task 7.10) and not written. The app already has the test link `mettleup://qa-watch?watch=missing`.
- N2. The "Workout started" card: the cloud watch test `watch-feel.yml` (scripts/ci/watch_feel.sh), with the message `/forge/open` and the app closed. No step for it exists.
- N3. The watch's own permission questions, and a question over a running workout: the same test, without the lines that give the permissions first.
- N4. The watch's Play Store: a cloud watch has no Google account. Only a real watch can show it.

**Why no test saw step 9:** the cloud watch scripts give all permissions and mark the questions as answered before they start (scripts/ci/watch_dim_uat.sh:116 to :136). The first real open is never tested.

## How Hevy and Strong do it

| Subject | Hevy | Strong |
|---|---|---|
| Install | From the phone's Play Store, "Available on more devices", or on the watch (search text of help.hevyapp.com, "What types of smartwatches is the Hevy app compatible with?") | iPhone: Strong Settings, Apple Watch, "wait for your existing workouts to transfer over" (help.strongapp.io, "Set up Strong for Apple Watch / Pairing Issues") |
| Start from the watch | Yes on Wear OS: "saved routines, empty workouts" (search text of hevyapp.com/compare/strong) | Apple Watch: a workout can be done on the watch (same page). Its start steps: not found |
| First-open questions on the watch | Not found | Not found |
| Wear OS app | Yes | Not found |

Hevy's pages refused a direct read (error 403), so the Hevy lines come from the search result text, not from the open page.

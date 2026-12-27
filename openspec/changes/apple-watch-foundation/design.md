# Design: Apple Watch foundation

Marks: [CODE] read in our code on 23 Dec 2026 (origin/main 5f1e15360). [SRC n] a named source, list at the end. [RUN n]
a finished GitHub run. [NOT KNOWN] nobody has proven it; a probe or a real watch answers it. [CHOICE] my decision.

## 1. The target

1. A SwiftUI watch app, `com.mettleup.app.watchkitapp`, inside the iPhone app; watchOS 11.0 or later. [CHOICE]
2. The phone owns the workout. The watch shows it, freezes each set at Done and hands it over. [CHOICE, same as Wear OS]
3. One shared Swift package holds the messages, the counter, the outbox and the inbox. The watch app and the iPhone app
   compile the same files, so the two sides cannot drift apart. [CHOICE]
4. Our existing TypeScript rules decide what a set does to the workout; Swift never edits a workout. [CHOICE]
5. A switch, `METTLEUP_WATCH=1`, puts the watch into a build. It is off everywhere except our own watch workflow until
   step 4. [CHOICE]

## 2. The link contract (version 1)

Two dictionaries, one per direction. Apple keeps only the newest one per direction and replaces the older [SRC 1], so each
holds everything the other device needs. Each is `["v": 1, "json": "<text>"]`: Apple accepts only property-list values
[SRC 2], and text has no problem with empty fields.

### 2.1 Phone to watch: `PhoneState`

| Field | Meaning | Twin on Wear OS |
|---|---|---|
| `v` | Version of this message | none (new) |
| `link`, `seq` | Install id of the phone app and saved counter | `link`, `seq` (added to Wear OS by `watch-and-phone-agree`) |
| `at` | When it was written, ms | none |
| `settings` | `ringThroughDnd`, `openOnWatch`, `accent` ("#RRGGBB" or ""), `unit` ("kg" or "lb"), `askEffort` | the same values |
| `lock` | `title`, `text`, or absent: the member needs MettleUp Plus | `locked` with `title` and `text` |
| `workout` | Absent = none open. `id` (start time, ms; `workoutStart` on Wear OS), `title`, `text`, `paused`, `rows` | `/forge/workout` |
| `workout.rows` | The next rows in order, at most 40: `exKey`, `setKey`, `label`, `title`, `set`, `last`, `goal`, `values`, `open`, `wOn`, `rOn`, `w`, `r`, `step`, `warm`, `wNeed`, `askEffort`, `rest` | the first row only |
| `ended` | `id` and `how` ("saved" or "discarded") of the workout that closed; kept until the next one starts | `active` false with `saved` |
| `rest` | `startedAt`, `endsAt`, `next`; absent = no rest | `/forge/rest` |
| `answers` | One per handled set: `id`, `a` (table 3), `label`, `w`, `r`, `unit` (the phone's numbers when they differ) | none (new) |

`livePlan` builds such rows for the Android phone card, but it stops at the first row with no numbers [CODE livePlan.ts:78-81]. A new member or a
new exercise would then get one row. So the Apple side has its own list, `rowsAhead`: the same order, and a row with no numbers is sent with empty
`w` and `r`, `open` true, and the list goes on behind it. The Apple
Watch gets all of them, because it must move to the next set with no phone near. That is the one thing it does more than
Wear OS; the meaning of each field is the same.

### 2.2 Watch to phone: `WatchState`

| Field | Meaning |
|---|---|
| `v`, `watch`, `seq` | Version, the watch's install id, its saved counter |
| `app` | Watch app version and build number |
| `sets` | The whole outbox, oldest first, at most 100 per message, with `more` = how many wait behind them |

One set (`WatchSet`): `id` (UUID made at Done), `n` (outbox counter),
`workout`, `exKey`, `setKey`, `label`, `values`, `w`, `r`, `rpe`, `unit`, `at` (Done time, ms).

The rest buttons are not in version 1 of this message. They come with the screens in step 3, as a new field that an older phone ignores. There
will be no skip: the owner removed that button (F378). [CHOICE]

### 2.3 Rules

1. **Two roads, always both.** Every change goes by `updateApplicationContext`; when `isReachable` is true it also goes by
   `sendMessage` at once. A message from the watch wakes the iPhone app in the background; a message from the phone does
   not wake the watch app [SRC 2]. `transferUserInfo` is not used: Apple says the simulator does not support it [SRC 4],
   so the cloud could never test it, and the outbox in the context already repeats every waiting set. [CHOICE]
2. **Counter.** New `seq` = the larger of (saved `seq` + 1) and the clock in ms, saved before it is sent. A message is used when its
   `seq` is higher than the last one, or when it is a new delivery with another `link`. The same rule as `watch-and-phone-agree`.
   The list of left-behind ids in R-825 is dropped there and here: a wrong entry would lock out the real phone for ever.
3. **Install id kept out of backups.** A file with "exclude from backup" set [SRC 6]. The file also stores
   `identifierForVendor`; Apple gives another value on another device and after a reinstall [SRC 5]. When the stored value
   differs, a new install id is made. So a copied file can never pass as the old phone. The id stays on the two devices.
4. **Version.** Unknown fields are ignored. A phone always accepts sets of an older version. A set with a newer version
   than the phone knows gets the answer `update` and stays in the outbox.
5. **Two watches, one phone.** The iPhone side implements inactive and deactivated and activates again; without that Apple
   ends the app when the member switches watches [SRC 1].
6. **Speed.** Changes go out at most every 400 ms, and at once for a tick, a rest start or end, and an answer: the same rule
   as the Android card (`LIVE_CARD_EVERY_MS`). [CODE]

## 3. No lost and no double sets

**At Done** the watch freezes row, weight, reps, time and a new id, and writes them to its outbox file before anything else.
The effort question changes only `rpe` on that saved entry; after 4 seconds, or if the app dies, it goes without effort. So
the "phantom set" of the Android watch (A3 in R-825) cannot happen here.

**Custody.** The set stays in the outbox until the phone gives a final answer.

| Moment | On the watch | On the phone |
|---|---|---|
| Done | In the outbox file | nothing |
| Arrives | Still in the outbox | In the inbox file; the phone replies "got it", which is NOT an answer |
| The app reads it | Still in the outbox | The rule below runs; the app waits for its write queue; the saved workout is read back from the database; only when the row is there, ticked, the id is written to the table `watch_sets` |
| Answer arrives | Leaves the outbox | The inbox entry goes only after the id is written |

A tick in memory is no proof: a failed save leaves the row ticked on the screen only, and the app tries again later [CODE activeWorkoutStore.ts:797-821]. So `saved`, `already` and `differs` for an open workout all need
the read-back. A death at any point repeats the step, and the id makes the repeat harmless. The phone repeats an answer in every
`PhoneState` until the watch's own message no longer lists that id.

**The rule for each set.** There is no age limit. Age changes only the rest: a set that reaches the workout more than 10 minutes
after Done starts no rest; within 10 minutes the rest runs from the Done time, or not at all when it has already ended.
A late set never touches a newer rest: when any set, from the phone or the watch, was ticked with a later time, or the running rest began after this set's Done time,
the rest that runs stays as it is, with its alert and its "over" count. (Today's `afterTickRest(null)` would stop it [CODE restTimerStore.ts:190-196].)

The words in the last two columns are the first draft. The final words stand in `apple-watch-screens` (design.md 4 and 8, 24 Dec 2026) for the watch, and in `watch-set-needs-answer` (R-1169) for the phone's card.

| Case | What the phone does | Answer | Watch will say (step 3) | Phone will show (step 3) |
|---|---|---|---|---|
| Workout open, row not ticked, any age | Ticks the row with the frozen numbers, at the Done time | `saved` | "Saved" | The ticked row, as today |
| Workout open, row already ticked, same numbers (weight, reps, seconds and metres) | Nothing | `already` | "Saved" | Nothing new |
| Workout open, row already ticked, other numbers | The phone's numbers stay; the watch's are kept beside them | `differs` | "Your phone already saved this set: 60 kg × 8" | Nothing: the phone's numbers stay, and the watch says so (page W24, "Already logged") |
| Workout open, the row was removed or its exercise swapped | Keeps the set; adds nothing by itself | `kept` | "This set was removed on your phone. Your phone kept your numbers." | Card "1 set from your watch": "Bench Press, set 3: 62.5 kg × 8", "Add it", "Leave it out" |
| Workout finished, and this row was saved in it (ticked on the phone, or saved with "Save them") | Nothing; the phone's numbers stay | `already` or `differs` | As in the two rows above | As in the two rows above, on the finished workout |
| Workout finished, and this row is not in it | Keeps the set; never changes a finished workout by itself | `kept` | "This workout is finished. Bench Press, set 3 is waiting on your phone." | The same card on that workout and on the Workout tab. It shows the saved sets of that exercise beside "Add it" |
| The row needs a number the set does not have | Keeps the set | `kept` | "Add the weight on your phone." | The same card, opening that row |
| The phone read its database and found neither an open nor a finished workout with this start time | Saves nothing | `noWorkout` | "This workout is no longer on your phone, so this set was not saved: 62.5 kg × 8" | Nothing (it stores only the id, the answer and the time) |
| This id was handled before | Nothing | The first answer again | The same words again | Nothing |
| The phone is correcting an old workout, is still starting, is saving a finish, or could not read its saved workout | Waits, no answer yet | none | "Saved on your watch. It goes to your phone when it is near." | Nothing |
| Newer version than the phone knows | Waits in the outbox | `update` | "Update MettleUp on your iPhone to save these sets." | Nothing |
| Cannot be read | Saves nothing | `unreadable` | "Not saved. Log this set on your phone: 62.5 kg × 8" | Nothing |

Why a finished workout asks first: adding a set by itself would change records, the summary the member has seen, and
the copy already sent to Health apps. Why the phone's numbers win: the first tick wins today on Android [CODE restDone.ts:288, 329].
The words in the last two columns are the plan for step 3; they go through the member-words skill there. In this change only
the answers exist.

Today's Android rule is untouched: `decideRestDone` saves a watch set up to 3 hours after the tap, at its own time, and ignores an
older one (R-1164) [CODE restDone.ts, `LATE_MAX_AGE_MS`].
The Apple side never calls it; it uses `decideQueuedTick`, which has no age limit [CODE restDone.ts:274-301].

**Known edge, accepted:** a workout is found by its start time. If the member finishes it, changes its start time by hand, and only
then a late set arrives, the answer is `noWorkout` and the watch shows the numbers.

**Known loss, accepted:** if the member deletes MettleUp from the iPhone while sets wait on the watch, the watch app goes with it, and those sets are lost.
No Apple page read says this in so many words: suspected, [NOT KNOWN]. No code of ours can save them. Finished workouts are safe in the cloud copy as today.

**Unticked on the phone:** if the member unticks a set that came from the watch, a second delivery of the same id does not tick
it again. Logging it again on the watch makes a new id and ticks it.

## 4. Source of truth and refresh

| Data | Truth | Refresh |
|---|---|---|
| The open workout, the finished workouts | The phone's local database | The app's own stores, as today |
| Sets not yet answered | The watch's outbox file | Sent on Done, on launch, when the phone becomes reachable, on each new `PhoneState` |
| Which ids were handled, and how | Table `watch_sets` on the phone | Read for every arriving set; `saved`, `already`, `noWorkout` and `unreadable` rows are deleted after 90 days, others stay until the member acts |
| Which rows a workout had, and their numbers | Table `watch_workouts` on the phone, one line per workout | Written with each saved draft while the link is on and a watch app may be there; deleted for the open workout when Apple says that there is none; kept after Finish for 90 days |
| What the watch shows | The newest `PhoneState`, minus the rows in the outbox | On each message, and read again at launch |

Both tables stay on the phone. They are listed in `TABLES_LEFT_OUT`, so the backup file and the cloud copy leave them out on purpose. An erase and loading the demo
both delete the key `watch_link_schema_version` with the other keys [CODE dataActions.ts:321-324]; when the key is gone, both tables are emptied before the next use.

## 5. Parts

| Part | Where | Notes |
|---|---|---|
| Shared package `WatchLink` | `apps/mobile/modules/forge-rest/ios/Link/` | Foundation only, no Apple-only import, so its tests run on Linux with the Swift 6.4.3 of GitHub's ubuntu-24.04 image [SRC 9] |
| iPhone side | `apps/mobile/modules/forge-rest/ios/` | A new Expo module named `ForgeAppleWatch`. NOT `ForgeRest`: `gymAlertRing.ts` looks that name up [CODE], and an iPhone must go on finding nothing there |
| Asleep unless wanted | Info.plist key `MettleUpWatchLink` | Written only when the switch is on. Without it the module never touches WatchConnectivity. With it the link is still off where Apple has no watch link (iPad), and it sends and notes nothing while Apple says that the watch app is not installed; it wakes when that changes |
| Rules in TypeScript | `apps/mobile/src/tracker/services/appleWatch/` | Reuses `liveCardContent`, `afterSetCompleted`, `decideQueuedTick`, `tickFromWatch` |
| Watch app | `apps/mobile/targets/watch/` | In this change one plain test page |
| Target maker | `apps/mobile/plugins/apple-watch/withAppleWatch.js` | Returns the config unchanged when the switch is off. The package `@bacons/apple-targets` is never in `package.json`: it has an iPhone part that Expo would link into every build |
| Cloud build | `.github/workflows/apple-watch.yml` | New file of the watch lane; `ios.yml` and `ios-release.yml` are not changed |

**A build without the watch stays possible and is the normal one.** `ios.yml` and `ios-release.yml` never set `METTLEUP_WATCH`. The
plugin then changes nothing: no watch target, no `MettleUpWatchLink` key. What does reach those builds is one small pod whose
code checks the key once and stops.

**The kept-app key.** `scripts/ci/ios_app_key.py` hashes every tracked file under `apps/mobile/` except `qa/` and `test/` [CODE], so the
new folders move it. No change is needed there.

## 6. Slice 0: the probe, and what each answer does

Branch `try/apple-watch-probe`, never merged. The workflow starts on a push to that branch, because GitHub starts a workflow by
hand only when its file is on the main branch [SRC 12]. Not a `lab/` branch: a push there starts a whole phone try-out round
[CODE qa-tryout.yml:11]. Every answer is a log line `PROBE <id> <answer>`.

| Id | Question | Known now | If yes | If no |
|---|---|---|---|---|
| P1 | Does `@bacons/apple-targets` 5.0.0 make a watch target with Expo 56 that builds for the simulator? | Its source has a watch type, the "Embed Watch Content" step and a companion-id setting; it depends on Expo 55 parts [SRC 7]. With Expo 56: [NOT KNOWN] | Go to P7 | Our plugin makes the target itself (task 3.2 B). Folder and files are the same |
| P2 | Is the watch app inside the built iPhone app, with the right companion id, bundle id and version? | [NOT KNOWN] | Go on | Same as P1 no |
| P3 | Do a paired iPhone and watch simulator on macos-26 exchange `sendMessage` and `updateApplicationContext` both ways? | Watch simulators are on the image [SRC 13]; pairing there: [NOT KNOWN] | Slice 1 has the paired test (tasks 5.3, 5.4) and lands on main | Slice 1 is built, but stays on its `try/` branch. It lands only after the real-watch check of section 8, together with steps 3 and 4 |
| P4 | Does a watch message start the JavaScript of a closed iPhone app (simulator)? | Apple says it wakes the app [SRC 2]; our JavaScript: [NOT KNOWN] | Nothing changes | Nothing changes: the inbox file keeps the set until the app is opened. Step 3 then says "Open MettleUp on your iPhone" for a set waiting there over 1 minute |
| P5 | Does an export with our cloud key make the watch App ID and a profile with HealthKit? | [NOT KNOWN] | Step 4 needs nothing from the owner | One more try: the same key makes the App ID and turns HealthKit on through Apple's API [SRC 8]. If Apple refuses that too, section 9 goes on the owner's list |
| P6 | How large may one message be, by each road? (16 KB and 64 KB tried) | The Apple pages read give no number: [NOT KNOWN] | 64 KB fits by both roads: 40 rows and 100 sets per message | Only 16 KB fits by one road: 20 rows and 30 sets per message on both |
| P7 | Can the package be installed only inside our watch workflow, with a normal build free of it? | The package has its own iPhone part, `ExtensionStorage` [SRC 7], which Expo links into every build when the package is listed | Task 3.2 A: `apple-watch.yml` installs it; `package.json` stays untouched | Task 3.2 B: our own plugin, no package at all. `package.json` stays untouched here too |

**Answers, round 1 (run 51351120994, 23 Dec 2026, about 55 minutes on 1 Mac):**
- P1 = **yes**: prebuild makes the watch target, pod install passes, the iPhone app with the watch target builds for the simulator (the build step alone: 26 minutes).
- P2 = **yes**: one app in `Watch/`, id `com.mettleup.app.watchkitapp`, companion `com.mettleup.app`, version 0.86.0 (1) in both, `WKApplication` true.
- P7 = **yes**: `Podfile.lock` is the same with and without the package, no `ExtensionStorage`; with the switch off `watchos` stands 0 times in the project. So task 3.2 is built as **A**.
- P3, P4 and P6 = **no answer yet**. The step ran out of its 20 minutes: the cloud Mac needed 7 minutes only to start the two devices, and it was still installing the apps. This is a fault of the probe, not a "no".
- 25 Dec 2026, the small probe without our app (run 51647418991): **P3 = yes, but late.** The pair compared its lists of apps for 20 minutes after the start. Until then the watch says active=false and nothing crosses. Then the iPhone put the watch app on the watch by itself, and the watch got the first message 3 seconds before the probe gave up and wrote "NO" [MEASURED in the system log of the watch, 19:22:51]. So the test now waits up to 10 minutes for the app and 20 for the first message, and it starts no device again in between. P4 and P6: still open.
  Round 2 has 45 minutes for that step and writes the time of each part. Learned for tasks 5.2 and 5.4: a paired test needs more than 20 minutes on this Mac, so its limit must be 45 or more.
- 27 Dec 2026, the talk test with our app (run 52045580366): **red, by all signs a fault of the test, not of the app** (the times are MEASURED in the system log of the iPhone; the reason is a conclusion, and the next run must prove it). The iPhone compared its list of apps 17 minutes after the pair was made (03:35:47, "App database is out of sync") and started to put the watch app on the watch by itself only at 03:42:07, 24 minutes after the pair was made. The test had put the app there by hand after 10 minutes, and Apple's list of iPhone apps with a watch app was still empty at 03:47:35. While Apple says "no watch app" our app sends nothing, as planned. Second fault: from the second start on, the iPhone stood on its sign-in page (the demo has no account). Both repaired: the test waits 35 minutes, starts its parts only when the iPhone app has sent its state, and writes the answer "Not now" itself.
- 27 Dec 2026, **P3 = yes, proven with our app: run 52108379874 on 206938980, all 7 parts PASS.** The conclusion above was right: three more runs were red by faults of the test (52072915374: Apple's own try to put the watch app on the watch had failed, now the test puts it there again; 52084889544: the test looked for the iPhone app's first word before its Welcome page was closed; 52099423223: Apple had opened the watch app without our words, and the test saw only 2 of 9 taps). None of them was a fault of the app. A second clean run is needed before landing.
- 27 Dec 2026, the same run 52108379874: **P4 = no** on the simulators: the set did not reach the closed iPhone app within 90 s; it was ticked when the app was opened. So the plan of the table counts: the set waits, and the watch asks to open the app. A real iPhone may be woken; only a real watch can show it. **P6 = yes**: 65,536 bytes went from the watch to the iPhone by both roads, and 68,391 bytes back. 40 rows stay.
- P5 (signing) is task 1.4: it waits for his yes to a new App ID (READY-FOR-MY-YES.md). Answer, 25 Dec 2026: **P5 = yes**, run 51742494510 (R-1275), export only.

P5 stops before any upload (`destination` = `export`). It can create a lasting App ID in the owner's Apple account, so it needs the
main manager's OK first. The id is the final one, so nothing is wasted.

## 7. Cloud time

Five Macs at once for a Pro account [SRC 10]. Measured minutes come from the facts file; the rest are marked (e) = estimate.

| Job | Machine | Minutes | How often |
|---|---|---|---|
| Probe build and pair (P1 to P4, P6, P7) | 1 Mac | 45 (e) | 1 to 2 rounds, once ever |
| Probe signing (P5) | 1 Mac | 24 (e; the same work for the iPhone app took 18.0 [RUN 51079846552]) | 1 to 2 rounds, once ever |
| Package tests | Linux | 4 (e) | Each push that touches the link |
| Watch build and paired test | 1 Mac | 35 (e; the iPhone build alone took 17.9 [RUN 51303562844]) | Each push that touches the link; about 4 rounds in slice 1 |
| Signed export with the switch off, before landing | 1 Mac | 24 (e; the same work with the upload took 18.0 [RUN 51079846552]) | Once |
| Whole iPhone run before landing slice 1 | 5 Macs | 348 in all [RUN 51303562844] | Once, because `app.json` changes and a new part is linked in |

Slice 0: about 138 Mac minutes at 2 rounds (e: 2 x 45 + 2 x 24). Slice 1: about 512 (e: 4 x 35 + 24 + 348). No money: the repo is public. The Watch lane chat asks for the Mac
slot; slice 0 runs when no iPhone run of another lane waits (main manager, 23 Dec 2026).

**The wait.** The night run holds one Mac for 17.9 minutes and then five. The first of the five ends after 43.1 minutes [RUN 51303562844], so a watch
job that starts just then waits about 43 minutes. The watch job uses one Mac, never runs at night, and a newer push
replaces an older one. So it can delay one other Mac job by at most 35 minutes (e).

## 8. What proves what

| Proven in the cloud | Only on a real iPhone and Apple Watch |
|---|---|
| Freeze at Done, outbox, order, repeats, lost messages, app deaths (Linux tests) | Waking the iPhone app from a pocket, also after the member closed it by hand |
| What each late set does to the workout (our unit tests) | The set arriving with the phone in another room for 20 minutes |
| The watch app builds inside the iPhone app; both talk (paired simulators, if P3 is yes) | The buzz; the dim screen and how often it updates |
| The normal iPhone build has no watch in it | Opening the watch app from the phone; pulse; battery |

**The 2-minute check (step 4, before any release):**
1. Start a workout on the iPhone. Put the phone in another room.
2. Log two sets on the watch.
3. Come back and open MettleUp on the phone. Both sets are ticked once, with the numbers from the watch.

## 9. Only the owner can do (needed only if P5 says no twice)

1. Open developer.apple.com and sign in. Open "Certificates, Identifiers & Profiles", then "Identifiers", then "+".
2. Pick "App IDs", then "App". Description: `MettleUp Watch`. Bundle ID, explicit: `com.mettleup.app.watchkitapp`.
3. Tick "HealthKit". Press "Continue", then "Register".

## 10. The dim screen (for step 3)

Apple's page says to hide health data on the dim screen, and that a member can turn the dim screen off per app. The same page
describes Apple's own Workout app: on the dim screen its pulse row stays, with a still heart in place of the beating one
[SRC 11]. **My pick for step 3: show the pulse with a still heart**, as the owner asked on 28 Nov 2026 for Android. The pulse is not
marked private, seconds stay, and nothing smaller than a second moves. Buttons still work on the dim screen [SRC 11], so
Done there only wakes the screen; a second tap logs the set. How often the screen updates: [NOT KNOWN], real watch.

## 11. Android and iPhone

Android: no change in look, words or link. The new TypeScript runs only when the iPhone part says the watch link is on. iPhone: no
change to see. Later: Wear OS drops a set when the phone is away, and the Apple Watch keeps it. Wear OS gets the same outbox in its
own change; it is not part of this one.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| The native rest module gets an iPhone part | Android live workout card and rest card | still works: Android live workout card and rest card | `restCard.test.ts`, `liveCard.test.ts`, `offlineTick.test.ts` |
| The native rest module gets an iPhone part | Wear OS watch link | still works: Wear OS watch link | `watchBridge.test.ts`, the Wear build |
| The native rest module gets an iPhone part | Gym alert ring looks for the module by name | still works: gym alert ring on iPhone | `r590GymRing.test.ts`, new check in `appleWatchSwitch.test.ts` |
| `tickFollowUp.ts` gets one optional argument | Tick on the phone: rest timer, record alert, superset | still works: tick on the phone starts the rest timer, record alert and superset step | `auditC1LiveWorkout.test.ts`, `r358CountingRecords.test.ts`, `r638DropSet.test.ts` |
| `WorkoutPresenceHost.tsx` gets one start line | Open workout restored at app start; alert taps | still works: open workout restored at app start and alert taps | `f445TapRoute.test.ts`, `ios-full-workout` flow |
| `app.json` gets one plugin line, one more iPhone part is linked | TestFlight build | still works: TestFlight build without the watch | `appleWatchSwitch.test.ts`, the switch-off step and the signed export of `apple-watch.yml`, the whole iPhone run |
| `app.json` gets one plugin line | Demo gym reads the app version from it | still works: demo gym reads the app version | dashboard type check in `ci.yml` |
| `eraseDevice.ts` gets one step | Erase or start over | still works: erase or start over | `eraseCoverage.test.ts` |
| Two new local tables, two lists in `backupCoverage.ts` | Backup and restore, cloud copy | still works: backup, restore and cloud copy | `backupCoverage.test.ts`, `backupRoundTrip.test.ts`, `cloudCopy.test.ts` |
| The two tables are emptied after a wipe | Load the demo | still works: load the demo | `dataActions.test.ts`, new case in `watchSetsRepo.test.ts` |
| The link lives beside the account | Sign out | still works: sign out | new case in `appleWatchLink.test.ts` |
| The words "Apple Watch" | Website "Coming soon"; Plus words on iPhone | still works: website and Plus words on iPhone | `planWords.ts` and the website files are not in the change's file list |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member with an iPhone | The same app as before | The same as before |
| Member with Android and Wear OS | The same apps as before | The same as before |
| Owner, staff, trainer, HQ | Nothing new | Nothing new |
| Builder, in a test build | A plain test page on the watch simulator | Send test sets |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Set logged on the watch, phone near | iPhone app | The ticked row | `sendMessage` and the context | 2 s |
| Set logged on the watch, phone away | iPhone app, later | The ticked row at the Done time | Context; again when reachable | 10 s after both can talk |
| Phone answers a set | Watch app | The answer | Context, plus a message when reachable | 2 s |
| Workout changes on the phone | Watch app | The next rows | Context, plus a message when reachable | 2 s |

## Sources

1. https://developer.apple.com/documentation/watchconnectivity/wcsession
2. https://developer.apple.com/documentation/watchconnectivity/wcsession/sendmessage(_:replyhandler:errorhandler:)
3. https://developer.apple.com/documentation/watchconnectivity/wcsession/updateapplicationcontext(_:)
4. https://developer.apple.com/documentation/watchconnectivity/wcsession/transferuserinfo(_:)
5. https://developer.apple.com/documentation/uikit/uidevice/identifierforvendor
6. https://developer.apple.com/documentation/foundation/urlresourcevalues/isexcludedfrombackup
7. https://github.com/EvanBacon/expo-apple-targets (`with-xcode-changes.ts`, `configuration-list.ts`, `package.json`, read 23 Dec 2026)
8. https://developer.apple.com/documentation/appstoreconnectapi/post-v1-bundleids and /post-v1-bundleidcapabilities (that our key's role may call them: [NOT KNOWN])
9. https://raw.githubusercontent.com/actions/runner-images/main/images/ubuntu/Ubuntu2404-Readme.md
10. https://docs.github.com/en/actions/reference/limits
11. https://developer.apple.com/documentation/watchos-apps/designing-your-app-for-the-always-on-state
12. https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows (workflow_dispatch)
13. All other facts: apple-watch-facts.md of 23 Dec 2026, which names its own sources
